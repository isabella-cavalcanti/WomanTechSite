-- =============================================================
-- WomanTech — configuração do banco (Supabase)
-- Cole tudo no Supabase: SQL Editor → New query → Run.
-- Pode rodar de novo sem problema.
--
-- PAPÉIS (cada um inclui tudo do anterior):
--   aluna (1) → integrante (2) → lider (3) → admin (4)
--
-- PERMISSÕES EXTRAS (dadas a pessoas específicas, sem precisar ser admin):
--   publicar_projetos  → publica em Projetos & Eventos
--   mentora_carreira   → posta avisos/dicas e modera a comunidade de Carreira
--   aprovar_vagas      → aprova vagas indicadas no portal de Carreira
--   postar_aulas       → publica aulas e provas nos cursos
-- =============================================================

-- 1) Perfis -----------------------------------------------------
create table if not exists public.perfis (
    user_id          uuid primary key references auth.users (id) on delete cascade,
    email            text not null,
    nome             text not null default '',
    papel            text not null default 'aluna'
                     check (papel in ('aluna', 'integrante', 'lider', 'admin')),
    permissoes       text[] not null default '{}'
                     check (permissoes <@ array['publicar_projetos', 'mentora_carreira', 'aprovar_vagas', 'postar_aulas']),
    grupo            text,
    consentimento_em timestamptz,
    criado_em        timestamptz not null default now()
);

alter table public.perfis enable row level security;

-- Campos novos (cadastro do site novo). "if not exists" deixa rodar de novo.
alter table public.perfis add column if not exists ra                text;
alter table public.perfis add column if not exists semestre          text;
alter table public.perfis add column if not exists nascimento        date;
alter table public.perfis add column if not exists email_responsavel text;
-- true = a pessoa entrou com a senha inicial (Mack@ + RA) e precisa trocar
alter table public.perfis add column if not exists trocar_senha      boolean not null default false;

-- 1b) Pré-cadastro: lista importada da planilha de inscrição --------
-- A admin importa (aba "Importar integrantes" do painel). Quando a pessoa
-- cria a conta com o mesmo e-mail, ela já entra com este papel e grupo.
create table if not exists public.pre_cadastros (
    email           text primary key check (email = lower(email) and email like '%@%'),
    nome            text not null default '',
    ra              text,
    grupo           text,
    semestre        text check (semestre is null or semestre ~ '^[0-9]{4}/[12]$'),
    papel           text not null default 'integrante'
                    check (papel in ('aluna', 'integrante', 'lider')),
    importado_em    timestamptz not null default now(),
    conta_criada_em timestamptz
);

alter table public.pre_cadastros enable row level security;

-- Nível numérico do papel
create or replace function public.nivel_do_papel(p text)
returns int language sql immutable as $$
    select case p when 'aluna' then 1 when 'integrante' then 2 when 'lider' then 3 when 'admin' then 4 else 0 end;
$$;

-- Nível de quem está logado (0 = visitante)
create or replace function public.meu_nivel()
returns int language sql stable security definer set search_path = public as $$
    select coalesce((select public.nivel_do_papel(papel) from public.perfis where user_id = auth.uid()), 0);
$$;

create or replace function public.eh_admin()
returns boolean language sql stable security definer set search_path = public as $$
    select public.meu_nivel() = 4;
$$;

-- Admin tem todas as permissões automaticamente
create or replace function public.tem_permissao(p text)
returns boolean language sql stable security definer set search_path = public as $$
    select public.eh_admin()
        or exists (select 1 from public.perfis where user_id = auth.uid() and p = any (permissoes));
$$;

-- Cada pessoa vê o próprio perfil; admin vê todos
drop policy if exists "ver perfil" on public.perfis;
create policy "ver perfil" on public.perfis
    for select to authenticated
    using (user_id = auth.uid() or public.eh_admin());

-- Só admin muda papel, permissões e grupo
drop policy if exists "admin edita perfis" on public.perfis;
create policy "admin edita perfis" on public.perfis
    for update to authenticated
    using (public.eh_admin())
    with check (public.eh_admin());

-- A própria pessoa só pode trocar o nome (por esta função)
create or replace function public.atualizar_meu_nome(novo_nome text)
returns void language sql security definer set search_path = public as $$
    update public.perfis set nome = left(trim(novo_nome), 80) where user_id = auth.uid();
$$;

-- Depois de trocar a senha inicial, a própria pessoa tira o aviso
create or replace function public.senha_trocada()
returns void language sql security definer set search_path = public as $$
    update public.perfis set trocar_senha = false where user_id = auth.uid();
$$;

-- Nunca deixar o site sem nenhuma admin
create or replace function public.proteger_ultima_admin()
returns trigger language plpgsql security definer set search_path = public as $$
begin
    if old.papel = 'admin' and new.papel <> 'admin'
       and (select count(*) from public.perfis where papel = 'admin' and user_id <> old.user_id) = 0 then
        raise exception 'Não é possível remover a última administradora.';
    end if;
    return new;
end $$;

drop trigger if exists perfis_ultima_admin on public.perfis;
create trigger perfis_ultima_admin before update on public.perfis
    for each row execute function public.proteger_ultima_admin();

-- Toda conta nova vira "aluna" automaticamente.
-- Se o e-mail estiver na lista de pré-cadastro (importada da planilha de
-- inscrição), a conta já nasce com o papel, o grupo e o semestre de lá.
create or replace function public.criar_perfil()
returns trigger language plpgsql security definer set search_path = public as $$
declare
    pre public.pre_cadastros%rowtype;
begin
    select * into pre from public.pre_cadastros where email = lower(new.email);

    insert into public.perfis (user_id, email, nome, papel, grupo, ra, semestre,
                               nascimento, email_responsavel, consentimento_em)
    values (
        new.id,
        new.email,
        coalesce(nullif(left(trim(new.raw_user_meta_data ->> 'nome'), 80), ''), pre.nome, ''),
        coalesce(pre.papel, 'aluna'),
        pre.grupo,
        pre.ra,
        pre.semestre,
        nullif(new.raw_user_meta_data ->> 'nascimento', '')::date,
        nullif(lower(trim(new.raw_user_meta_data ->> 'email_responsavel')), ''),
        case when (new.raw_user_meta_data ->> 'consentimento') = 'true' then now() end
    )
    on conflict (user_id) do nothing;

    if pre.email is not null then
        update public.pre_cadastros set conta_criada_em = now() where email = pre.email;
    end if;

    return new;
end $$;

drop trigger if exists ao_criar_usuario on auth.users;
create trigger ao_criar_usuario after insert on auth.users
    for each row execute function public.criar_perfil();

-- Contas que já existiam antes deste script
insert into public.perfis (user_id, email)
select id, email from auth.users
on conflict (user_id) do nothing;

-- Versão anterior usava a tabela "admins": migra e remove
do $$
begin
    if to_regclass('public.admins') is not null then
        update public.perfis p set papel = 'admin', nome = coalesce(nullif(p.nome, ''), a.nome, '')
        from public.admins a where a.user_id = p.user_id;
        drop table public.admins cascade;
    end if;
end $$;

-- Só admin vê e mexe no pré-cadastro
drop policy if exists "admin cuida do pre-cadastro" on public.pre_cadastros;
create policy "admin cuida do pre-cadastro" on public.pre_cadastros
    for all to authenticated
    using (public.eh_admin())
    with check (public.eh_admin());

-- Depois de importar: quem JÁ tinha conta recebe o papel e o grupo da planilha.
-- Nunca rebaixa ninguém (uma team líder não volta a ser integrante).
create or replace function public.aplicar_pre_cadastros()
returns int language plpgsql security definer set search_path = public as $$
declare
    quantos int;
begin
    if not public.eh_admin() then
        raise exception 'Só admin pode aplicar o pré-cadastro.';
    end if;

    update public.perfis p
       set papel    = case when public.nivel_do_papel(pc.papel) > public.nivel_do_papel(p.papel)
                           then pc.papel else p.papel end,
           grupo    = coalesce(pc.grupo, p.grupo),
           semestre = coalesce(pc.semestre, p.semestre),
           ra       = coalesce(pc.ra, p.ra),
           nome     = case when p.nome = '' then pc.nome else p.nome end
      from public.pre_cadastros pc
     where lower(p.email) = pc.email;

    get diagnostics quantos = row_count;

    update public.pre_cadastros pc set conta_criada_em = coalesce(pc.conta_criada_em, now())
     where exists (select 1 from public.perfis p where lower(p.email) = pc.email);

    return quantos;
end $$;

-- 2) Projetos & Eventos ------------------------------------------
create table if not exists public.projetos (
    id         uuid primary key default gen_random_uuid(),
    created_at timestamptz not null default now(),
    titulo     text not null check (char_length(titulo) between 3 and 150),
    semestre   text not null check (semestre ~ '^[0-9]{4}/[12]$'),
    tipo       text not null,
    descricao  text not null check (char_length(descricao) <= 2000),
    tags       text[] not null default '{}',
    link       text,
    foto_url   text,
    icone      text,
    publicado  boolean not null default true,
    autor      uuid default auth.uid() references auth.users (id) on delete set null
);

alter table public.projetos enable row level security;

drop policy if exists "todos leem projetos publicados" on public.projetos;
create policy "todos leem projetos publicados" on public.projetos
    for select to anon, authenticated
    using (publicado or public.tem_permissao('publicar_projetos'));

drop policy if exists "admins criam projetos" on public.projetos;
drop policy if exists "publicadoras criam projetos" on public.projetos;
create policy "publicadoras criam projetos" on public.projetos
    for insert to authenticated
    with check (public.tem_permissao('publicar_projetos'));

drop policy if exists "admins editam projetos" on public.projetos;
drop policy if exists "publicadoras editam projetos" on public.projetos;
create policy "publicadoras editam projetos" on public.projetos
    for update to authenticated
    using (public.tem_permissao('publicar_projetos'))
    with check (public.tem_permissao('publicar_projetos'));

drop policy if exists "admins apagam projetos" on public.projetos;
drop policy if exists "publicadoras apagam projetos" on public.projetos;
create policy "publicadoras apagam projetos" on public.projetos
    for delete to authenticated
    using (public.tem_permissao('publicar_projetos'));

-- 3) Fotos dos projetos (Storage) --------------------------------
insert into storage.buckets (id, name, public)
values ('projetos', 'projetos', true)
on conflict (id) do nothing;

drop policy if exists "fotos de projetos são públicas" on storage.objects;
create policy "fotos de projetos são públicas" on storage.objects
    for select to anon, authenticated
    using (bucket_id = 'projetos');

drop policy if exists "admins enviam fotos" on storage.objects;
create policy "admins enviam fotos" on storage.objects
    for insert to authenticated
    with check (bucket_id = 'projetos' and public.tem_permissao('publicar_projetos'));

drop policy if exists "admins trocam fotos" on storage.objects;
create policy "admins trocam fotos" on storage.objects
    for update to authenticated
    using (bucket_id = 'projetos' and public.tem_permissao('publicar_projetos'));

drop policy if exists "admins apagam fotos" on storage.objects;
create policy "admins apagam fotos" on storage.objects
    for delete to authenticated
    using (bucket_id = 'projetos' and public.tem_permissao('publicar_projetos'));

-- 2b) Cursos: trilhas e aulas -------------------------------------
-- A coordenação (ou quem tem a permissão "Postar aulas") cria trilhas
-- e posta aulas. Aula em rascunho só aparece para quem posta.
create table if not exists public.trilhas (
    id          uuid primary key default gen_random_uuid(),
    nome        text not null unique check (length(trim(nome)) between 3 and 80),
    descricao   text not null default '' check (length(descricao) <= 600),
    criada_em   timestamptz not null default now()
);

create table if not exists public.aulas (
    id          uuid primary key default gen_random_uuid(),
    trilha_id   uuid not null references public.trilhas(id) on delete cascade,
    nivel       text not null check (nivel in ('iniciante', 'intermediario', 'avancado')),
    titulo      text not null check (length(trim(titulo)) between 3 and 120),
    video_url   text check (video_url is null or video_url ~ '^https://(www\.)?(youtube\.com|youtu\.be)/'),
    descricao   text not null default '' check (length(descricao) <= 2000),
    material_url text check (material_url is null or material_url ~ '^https://'),
    publicada   boolean not null default false,
    criada_em   timestamptz not null default now()
);

alter table public.trilhas enable row level security;
alter table public.aulas   enable row level security;

-- Qualquer pessoa vê a lista de trilhas
drop policy if exists "todos veem as trilhas" on public.trilhas;
create policy "todos veem as trilhas" on public.trilhas
    for select to anon, authenticated using (true);

drop policy if exists "quem posta aulas cuida das trilhas" on public.trilhas;
create policy "quem posta aulas cuida das trilhas" on public.trilhas
    for all to authenticated
    using (public.tem_permissao('postar_aulas'))
    with check (public.tem_permissao('postar_aulas'));

-- Aulas publicadas: quem tem conta vê. Rascunhos: só quem posta.
drop policy if exists "contas veem aulas publicadas" on public.aulas;
create policy "contas veem aulas publicadas" on public.aulas
    for select to authenticated
    using (publicada or public.tem_permissao('postar_aulas'));

drop policy if exists "quem posta aulas cuida das aulas" on public.aulas;
create policy "quem posta aulas cuida das aulas" on public.aulas
    for all to authenticated
    using (public.tem_permissao('postar_aulas'))
    with check (public.tem_permissao('postar_aulas'));

-- 3b) Acesso da API às tabelas ----------------------------------
-- Projetos novos do Supabase podem vir sem acesso automático às tabelas.
-- Estas linhas liberam o acesso; quem decide O QUE cada pessoa vê
-- continuam sendo as regras (RLS) acima.
grant usage on schema public to anon, authenticated;
grant select, update on public.perfis to authenticated;
grant select, insert, update, delete on public.pre_cadastros to authenticated;
grant select on public.projetos to anon, authenticated;
grant insert, update, delete on public.projetos to authenticated;
grant select on public.trilhas to anon, authenticated;
grant insert, update, delete on public.trilhas to authenticated;
grant select, insert, update, delete on public.aulas to authenticated;
grant execute on function public.nivel_do_papel(text) to anon, authenticated;
grant execute on function public.meu_nivel() to anon, authenticated;
grant execute on function public.eh_admin() to anon, authenticated;
grant execute on function public.tem_permissao(text) to anon, authenticated;
grant execute on function public.atualizar_meu_nome(text) to authenticated;
grant execute on function public.senha_trocada() to authenticated;
grant execute on function public.aplicar_pre_cadastros() to authenticated;

-- =============================================================
-- 4) PRIMEIRA ADMINISTRADORA (rode uma vez só)
--    a) Crie sua conta pelo site (Entrar → Criar conta) ou em
--       Authentication → Users → Add user.
--    b) Rode a linha abaixo com o seu e-mail.
--    Depois disso, as próximas admins são definidas pela página
--    "Usuários" do próprio site.
--
-- update public.perfis set papel = 'admin' where email = 'seu@email.com';
-- =============================================================
