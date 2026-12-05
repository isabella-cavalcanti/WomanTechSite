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

-- =============================================================
-- 5) FASE 2: vagas, portal das integrantes, comunidade, cursos
-- =============================================================

-- Ajudantes: grupo de quem está logada e "sou líder deste grupo?"
create or replace function public.meu_grupo()
returns text language sql stable security definer set search_path = public as $$
    select grupo from public.perfis where user_id = auth.uid();
$$;

create or replace function public.lidero(g text)
returns boolean language sql stable security definer set search_path = public as $$
    select public.eh_admin()
        or (public.meu_nivel() >= 3 and g is not null and g = public.meu_grupo());
$$;

create or replace function public.meu_nome()
returns text language sql stable security definer set search_path = public as $$
    select coalesce(nullif(nome, ''), split_part(email, '@', 1)) from public.perfis where user_id = auth.uid();
$$;

-- 5a) Vagas (Carreira) ---------------------------------------------
create table if not exists public.vagas (
    id          uuid primary key default gen_random_uuid(),
    titulo      text not null check (length(trim(titulo)) between 3 and 120),
    empresa     text not null check (length(trim(empresa)) between 2 and 80),
    nivel       text not null check (nivel in ('aprendiz', 'estagio', 'junior', 'pleno', 'senior')),
    area        text not null check (area in ('dev', 'dados', 'infra', 'seguranca', 'ux', 'produto', 'suporte')),
    modalidade  text not null check (modalidade in ('remoto', 'hibrido', 'presencial')),
    local       text not null default '' check (length(local) <= 80),
    descricao   text not null default '' check (length(descricao) <= 1500),
    link        text not null check (link ~ '^https://'),
    prazo       date not null,
    afirmativa  boolean not null default false,
    status      text not null default 'pendente' check (status in ('pendente', 'aprovada', 'descartada')),
    origem      text not null default 'manual',
    criada_em   timestamptz not null default now(),
    criada_por  uuid default auth.uid()
);

alter table public.vagas enable row level security;

drop policy if exists "todos veem vagas aprovadas" on public.vagas;
create policy "todos veem vagas aprovadas" on public.vagas
    for select to anon, authenticated
    using ((status = 'aprovada' and prazo >= current_date) or public.tem_permissao('aprovar_vagas'));

drop policy if exists "quem aprova vagas cuida delas" on public.vagas;
create policy "quem aprova vagas cuida delas" on public.vagas
    for all to authenticated
    using (public.tem_permissao('aprovar_vagas'))
    with check (public.tem_permissao('aprovar_vagas'));

-- 5b) Avisos -------------------------------------------------------
-- grupo vazio = aviso para todas as integrantes
create table if not exists public.avisos (
    id          uuid primary key default gen_random_uuid(),
    titulo      text not null check (length(trim(titulo)) between 3 and 120),
    texto       text not null check (length(texto) between 3 and 3000),
    grupo       text,
    autor       uuid not null default auth.uid(),
    autor_nome  text not null default '',
    criado_em   timestamptz not null default now()
);

alter table public.avisos enable row level security;

drop policy if exists "integrantes veem avisos" on public.avisos;
create policy "integrantes veem avisos" on public.avisos
    for select to authenticated
    using (public.meu_nivel() >= 2 and (grupo is null or grupo = public.meu_grupo() or public.eh_admin()));

drop policy if exists "lideres e admins postam avisos" on public.avisos;
create policy "lideres e admins postam avisos" on public.avisos
    for insert to authenticated
    with check (autor = auth.uid() and (public.eh_admin() or (grupo is not null and public.lidero(grupo))));

drop policy if exists "autora ou admin apaga aviso" on public.avisos;
create policy "autora ou admin apaga aviso" on public.avisos
    for delete to authenticated
    using (autor = auth.uid() or public.eh_admin());

-- 5c) Tarefas e entregas -------------------------------------------
create table if not exists public.tarefas (
    id          uuid primary key default gen_random_uuid(),
    grupo       text not null,
    titulo      text not null check (length(trim(titulo)) between 3 and 120),
    descricao   text not null default '' check (length(descricao) <= 2000),
    prazo       date not null,
    criada_por  uuid not null default auth.uid(),
    criada_em   timestamptz not null default now()
);

create table if not exists public.entregas (
    id          uuid primary key default gen_random_uuid(),
    tarefa_id   uuid not null references public.tarefas(id) on delete cascade,
    user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
    nome        text not null default '',
    link        text check (link is null or link ~ '^https://'),
    comentario  text not null default '' check (length(comentario) <= 1000),
    entregue_em timestamptz not null default now(),
    avaliacao   text check (avaliacao is null or avaliacao in ('aprovada', 'ajustar')),
    feedback    text not null default '' check (length(feedback) <= 1000),
    unique (tarefa_id, user_id)
);

alter table public.tarefas  enable row level security;
alter table public.entregas enable row level security;

drop policy if exists "grupo ve as tarefas" on public.tarefas;
create policy "grupo ve as tarefas" on public.tarefas
    for select to authenticated
    using (public.eh_admin() or (public.meu_nivel() >= 2 and grupo = public.meu_grupo()));

drop policy if exists "lider cuida das tarefas" on public.tarefas;
create policy "lider cuida das tarefas" on public.tarefas
    for all to authenticated
    using (public.lidero(grupo))
    with check (public.lidero(grupo));

drop policy if exists "ver entregas" on public.entregas;
create policy "ver entregas" on public.entregas
    for select to authenticated
    using (user_id = auth.uid()
        or exists (select 1 from public.tarefas t where t.id = tarefa_id and public.lidero(t.grupo)));

drop policy if exists "integrante entrega" on public.entregas;
create policy "integrante entrega" on public.entregas
    for insert to authenticated
    with check (user_id = auth.uid() and avaliacao is null
        and exists (select 1 from public.tarefas t where t.id = tarefa_id and t.grupo = public.meu_grupo()));

drop policy if exists "integrante corrige a propria entrega" on public.entregas;
create policy "integrante corrige a propria entrega" on public.entregas
    for update to authenticated
    using (user_id = auth.uid()
        or exists (select 1 from public.tarefas t where t.id = tarefa_id and public.lidero(t.grupo)));

-- A integrante não pode se dar "aprovada" (só volta para "entregue" ao reenviar);
-- a líder não pode mudar o link de outra pessoa.
create or replace function public.proteger_entrega()
returns trigger language plpgsql security definer set search_path = public as $$
declare
    g text;
begin
    select grupo into g from public.tarefas where id = new.tarefa_id;
    if new.user_id = auth.uid() and not public.lidero(g) then
        if new.avaliacao is not null then
            new.avaliacao := old.avaliacao;
        end if;
        new.feedback  := old.feedback;
    elsif new.user_id <> auth.uid() then
        new.link       := old.link;
        new.comentario := old.comentario;
    end if;
    new.user_id   := old.user_id;
    new.tarefa_id := old.tarefa_id;
    return new;
end $$;

drop trigger if exists ao_atualizar_entrega on public.entregas;
create trigger ao_atualizar_entrega
    before update on public.entregas
    for each row execute function public.proteger_entrega();

-- 5d) Horas de extensão --------------------------------------------
create table if not exists public.horas (
    id            uuid primary key default gen_random_uuid(),
    user_id       uuid not null references auth.users(id) on delete cascade,
    data          date not null,
    atividade     text not null check (length(trim(atividade)) between 3 and 160),
    horas         numeric(4,1) not null check (horas > 0 and horas <= 24),
    semestre      text not null check (semestre ~ '^[0-9]{4}/[12]$'),
    registrada_por uuid not null default auth.uid(),
    criada_em     timestamptz not null default now()
);

alter table public.horas enable row level security;

drop policy if exists "ver horas" on public.horas;
create policy "ver horas" on public.horas
    for select to authenticated
    using (user_id = auth.uid() or public.eh_admin()
        or public.lidero((select grupo from public.perfis p where p.user_id = horas.user_id)));

drop policy if exists "lider e admin registram horas" on public.horas;
create policy "lider e admin registram horas" on public.horas
    for all to authenticated
    using (public.eh_admin() or public.lidero((select grupo from public.perfis p where p.user_id = horas.user_id)))
    with check (public.eh_admin() or public.lidero((select grupo from public.perfis p where p.user_id = horas.user_id)));

-- Líder precisa ver as pessoas do próprio grupo (para registrar horas e ver entregas)
drop policy if exists "lider ve o proprio grupo" on public.perfis;
create policy "lider ve o proprio grupo" on public.perfis
    for select to authenticated
    using (public.meu_nivel() >= 3 and grupo is not null and grupo = public.meu_grupo());

-- 5e) Acervo -------------------------------------------------------
create table if not exists public.acervo (
    id          uuid primary key default gen_random_uuid(),
    titulo      text not null check (length(trim(titulo)) between 3 and 140),
    tipo        text not null check (tipo in ('slides', 'ebook', 'video', 'documento', 'imagem', 'outro')),
    link        text not null check (link ~ '^https://'),
    grupo       text,
    semestre    text check (semestre is null or semestre ~ '^[0-9]{4}/[12]$'),
    descricao   text not null default '' check (length(descricao) <= 600),
    criado_por  uuid not null default auth.uid(),
    criado_em   timestamptz not null default now()
);

alter table public.acervo enable row level security;

drop policy if exists "integrantes veem o acervo" on public.acervo;
create policy "integrantes veem o acervo" on public.acervo
    for select to authenticated using (public.meu_nivel() >= 2);

drop policy if exists "integrantes adicionam ao acervo" on public.acervo;
create policy "integrantes adicionam ao acervo" on public.acervo
    for insert to authenticated
    with check (criado_por = auth.uid() and public.meu_nivel() >= 2);

drop policy if exists "autora ou admin apaga do acervo" on public.acervo;
create policy "autora ou admin apaga do acervo" on public.acervo
    for delete to authenticated using (criado_por = auth.uid() or public.eh_admin());

-- 5f) Comunidade de carreira -----------------------------------------
create table if not exists public.comunidade_posts (
    id          uuid primary key default gen_random_uuid(),
    tipo        text not null check (tipo in ('dica', 'aviso', 'pergunta')),
    titulo      text not null check (length(trim(titulo)) between 3 and 140),
    texto       text not null check (length(texto) between 3 and 3000),
    autor       uuid not null default auth.uid(),
    autor_nome  text not null default '',
    criado_em   timestamptz not null default now()
);

create table if not exists public.comunidade_respostas (
    id          uuid primary key default gen_random_uuid(),
    post_id     uuid not null references public.comunidade_posts(id) on delete cascade,
    texto       text not null check (length(texto) between 2 and 2000),
    autor       uuid not null default auth.uid(),
    autor_nome  text not null default '',
    mentora     boolean not null default false,
    criado_em   timestamptz not null default now()
);

alter table public.comunidade_posts     enable row level security;
alter table public.comunidade_respostas enable row level security;

drop policy if exists "contas leem a comunidade" on public.comunidade_posts;
create policy "contas leem a comunidade" on public.comunidade_posts
    for select to authenticated using (true);

-- Qualquer conta pergunta; dica e aviso só mentoras e admins
drop policy if exists "postar na comunidade" on public.comunidade_posts;
create policy "postar na comunidade" on public.comunidade_posts
    for insert to authenticated
    with check (autor = auth.uid() and (tipo = 'pergunta' or public.tem_permissao('mentora_carreira')));

drop policy if exists "apagar post da comunidade" on public.comunidade_posts;
create policy "apagar post da comunidade" on public.comunidade_posts
    for delete to authenticated
    using (autor = auth.uid() or public.tem_permissao('mentora_carreira'));

drop policy if exists "contas leem respostas" on public.comunidade_respostas;
create policy "contas leem respostas" on public.comunidade_respostas
    for select to authenticated using (true);

drop policy if exists "responder na comunidade" on public.comunidade_respostas;
create policy "responder na comunidade" on public.comunidade_respostas
    for insert to authenticated
    with check (autor = auth.uid() and (mentora = false or public.tem_permissao('mentora_carreira')));

drop policy if exists "apagar resposta" on public.comunidade_respostas;
create policy "apagar resposta" on public.comunidade_respostas
    for delete to authenticated
    using (autor = auth.uid() or public.tem_permissao('mentora_carreira'));

-- Preenche o nome de quem escreveu (ninguém escreve no nome de outra pessoa)
create or replace function public.preencher_autor_nome()
returns trigger language plpgsql security definer set search_path = public as $$
begin
    new.autor_nome := coalesce(public.meu_nome(), '');
    return new;
end $$;

drop trigger if exists nome_aviso on public.avisos;
create trigger nome_aviso before insert on public.avisos
    for each row execute function public.preencher_autor_nome();
drop trigger if exists nome_post on public.comunidade_posts;
create trigger nome_post before insert on public.comunidade_posts
    for each row execute function public.preencher_autor_nome();
drop trigger if exists nome_resposta on public.comunidade_respostas;
create trigger nome_resposta before insert on public.comunidade_respostas
    for each row execute function public.preencher_autor_nome();

create or replace function public.preencher_nome_entrega()
returns trigger language plpgsql security definer set search_path = public as $$
begin
    new.nome := coalesce(public.meu_nome(), '');
    return new;
end $$;

drop trigger if exists nome_entrega on public.entregas;
create trigger nome_entrega before insert on public.entregas
    for each row execute function public.preencher_nome_entrega();

-- 5g) Cursos: progresso, provas e certificados -----------------------
create table if not exists public.progresso (
    user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
    aula_id     uuid not null references public.aulas(id) on delete cascade,
    concluida_em timestamptz not null default now(),
    primary key (user_id, aula_id)
);

alter table public.progresso enable row level security;

drop policy if exists "cada uma cuida do proprio progresso" on public.progresso;
create policy "cada uma cuida do proprio progresso" on public.progresso
    for all to authenticated
    using (user_id = auth.uid())
    with check (user_id = auth.uid());

-- Regras da prova de cada trilha (uma prova final por trilha)
create table if not exists public.provas (
    trilha_id     uuid primary key references public.trilhas(id) on delete cascade,
    num_questoes  int not null default 10 check (num_questoes between 1 and 50),
    tempo_min     int not null default 30 check (tempo_min between 5 and 180),
    tentativas    int not null default 2 check (tentativas between 1 and 10),
    nota_minima   numeric(3,1) not null default 7 check (nota_minima between 0 and 10),
    carga_horaria int not null default 10 check (carga_horaria between 1 and 200),
    aberta        boolean not null default false
);

create table if not exists public.questoes (
    id            uuid primary key default gen_random_uuid(),
    trilha_id     uuid not null references public.trilhas(id) on delete cascade,
    enunciado     text not null check (length(trim(enunciado)) between 5 and 600),
    alternativas  text[] not null check (array_length(alternativas, 1) = 4),
    correta       int not null check (correta between 0 and 3),
    criada_em     timestamptz not null default now()
);

create table if not exists public.tentativas (
    id          uuid primary key default gen_random_uuid(),
    user_id     uuid not null references auth.users(id) on delete cascade,
    trilha_id   uuid not null references public.trilhas(id) on delete cascade,
    questoes    uuid[] not null,
    iniciada_em timestamptz not null default now(),
    nota        numeric(3,1),
    aprovada    boolean,
    finalizada_em timestamptz,
    saidas      int not null default 0
);

create table if not exists public.certificados (
    codigo      text primary key,
    user_id     uuid not null references auth.users(id) on delete cascade,
    trilha_id   uuid not null references public.trilhas(id) on delete cascade,
    nome        text not null,
    trilha_nome text not null,
    horas       int not null,
    emitido_em  date not null default current_date,
    unique (user_id, trilha_id)
);

alter table public.provas       enable row level security;
alter table public.questoes     enable row level security;
alter table public.tentativas   enable row level security;
alter table public.certificados enable row level security;

-- Regras da prova: todo mundo com conta vê; quem posta aulas edita
drop policy if exists "contas veem regras da prova" on public.provas;
create policy "contas veem regras da prova" on public.provas
    for select to authenticated using (true);
drop policy if exists "quem posta aulas cuida da prova" on public.provas;
create policy "quem posta aulas cuida da prova" on public.provas
    for all to authenticated
    using (public.tem_permissao('postar_aulas'))
    with check (public.tem_permissao('postar_aulas'));

-- Questões (com a resposta certa): SÓ quem posta aulas. A aluna recebe as
-- questões pela função sortear_prova, que não manda a resposta.
drop policy if exists "quem posta aulas cuida das questoes" on public.questoes;
create policy "quem posta aulas cuida das questoes" on public.questoes
    for all to authenticated
    using (public.tem_permissao('postar_aulas'))
    with check (public.tem_permissao('postar_aulas'));

drop policy if exists "ver as proprias tentativas" on public.tentativas;
create policy "ver as proprias tentativas" on public.tentativas
    for select to authenticated using (user_id = auth.uid() or public.eh_admin());

drop policy if exists "ver os proprios certificados" on public.certificados;
create policy "ver os proprios certificados" on public.certificados
    for select to authenticated using (user_id = auth.uid() or public.eh_admin());

-- Catálogo público: trilhas com pelo menos uma aula publicada
create or replace function public.catalogo_cursos()
returns table (id uuid, nome text, descricao text, aulas int, niveis text[])
language sql stable security definer set search_path = public as $$
    select t.id, t.nome, t.descricao, count(a.id)::int,
           array_agg(distinct a.nivel)
      from public.trilhas t
      join public.aulas a on a.trilha_id = t.id and a.publicada
     group by t.id
     order by t.nome;
$$;

-- Começa uma prova: confere tentativas, sorteia as questões e devolve SEM a resposta certa
create or replace function public.sortear_prova(p_trilha uuid)
returns json language plpgsql security definer set search_path = public as $$
declare
    regras public.provas%rowtype;
    usadas int;
    ids uuid[];
    nova uuid;
begin
    if auth.uid() is null then raise exception 'Faça login.'; end if;

    select * into regras from public.provas where trilha_id = p_trilha;
    if regras.trilha_id is null or not regras.aberta then
        raise exception 'A prova desta trilha ainda não está aberta.';
    end if;

    if exists (select 1 from public.certificados where user_id = auth.uid() and trilha_id = p_trilha) then
        raise exception 'Você já foi aprovada nesta trilha.';
    end if;

    select count(*) into usadas from public.tentativas where user_id = auth.uid() and trilha_id = p_trilha;
    if usadas >= regras.tentativas then
        raise exception 'Você já usou todas as tentativas desta prova.';
    end if;

    select array_agg(id) into ids from (
        select id from public.questoes where trilha_id = p_trilha order by random() limit regras.num_questoes
    ) s;

    if ids is null then raise exception 'Esta prova ainda não tem questões.'; end if;

    insert into public.tentativas (user_id, trilha_id, questoes)
    values (auth.uid(), p_trilha, ids) returning id into nova;

    return json_build_object(
        'tentativa', nova,
        'tempo_min', regras.tempo_min,
        'nota_minima', regras.nota_minima,
        'tentativa_numero', usadas + 1,
        'tentativas', regras.tentativas,
        'questoes', (select json_agg(json_build_object('id', q.id, 'enunciado', q.enunciado, 'alternativas', q.alternativas))
                       from unnest(ids) as u(qid) join public.questoes q on q.id = u.qid)
    );
end $$;

-- Corrige a prova NO BANCO (a aluna nunca vê o gabarito) e emite o certificado
create or replace function public.entregar_prova(p_tentativa uuid, p_respostas json, p_saidas int default 0)
returns json language plpgsql security definer set search_path = public as $$
declare
    t public.tentativas%rowtype;
    regras public.provas%rowtype;
    acertos int := 0;
    total int;
    v_nota numeric(3,1);
    passou boolean;
    v_codigo text;
    q record;
begin
    select * into t from public.tentativas where id = p_tentativa and user_id = auth.uid();
    if t.id is null then raise exception 'Tentativa não encontrada.'; end if;
    if t.finalizada_em is not null then raise exception 'Esta prova já foi entregue.'; end if;

    select * into regras from public.provas where trilha_id = t.trilha_id;
    total := array_length(t.questoes, 1);

    for q in select id, correta from public.questoes where id = any (t.questoes) loop
        if (p_respostas ->> q.id::text) is not null and (p_respostas ->> q.id::text)::int = q.correta then
            acertos := acertos + 1;
        end if;
    end loop;

    -- Passou do tempo (com 2 minutos de folga)? A nota vale zero.
    if now() > t.iniciada_em + make_interval(mins => regras.tempo_min + 2) then
        acertos := 0;
    end if;

    v_nota := round(acertos::numeric * 10 / total, 1);
    passou := v_nota >= regras.nota_minima;

    update public.tentativas
       set nota = v_nota, aprovada = passou, finalizada_em = now(), saidas = coalesce(p_saidas, 0)
     where id = t.id;

    if passou then
        v_codigo := 'WT-' || to_char(now(), 'YYYY') || '-' || upper(substr(md5(random()::text || t.id::text), 1, 4))
                    || '-' || upper(substr(md5(clock_timestamp()::text), 1, 4));
        insert into public.certificados (codigo, user_id, trilha_id, nome, trilha_nome, horas)
        select v_codigo, auth.uid(), t.trilha_id, public.meu_nome(), tr.nome, regras.carga_horaria
          from public.trilhas tr where tr.id = t.trilha_id
        on conflict (user_id, trilha_id) do nothing;
        select codigo into v_codigo from public.certificados where user_id = auth.uid() and trilha_id = t.trilha_id;
    end if;

    return json_build_object('acertos', acertos, 'total', total, 'nota', v_nota,
                             'aprovada', passou, 'nota_minima', regras.nota_minima, 'codigo', v_codigo);
end $$;

-- Verificação pública de certificado (qualquer pessoa, sem login)
create or replace function public.verificar_certificado(p_codigo text)
returns table (nome text, trilha text, horas int, emitido_em date)
language sql stable security definer set search_path = public as $$
    select nome, trilha_nome, horas, emitido_em
      from public.certificados
     where codigo = upper(trim(p_codigo));
$$;

-- Estatísticas para o painel (só admin)
create or replace function public.estatisticas_cursos()
returns table (trilha text, inscritas int, concluiram int)
language plpgsql stable security definer set search_path = public as $$
begin
    if not public.eh_admin() then raise exception 'Só admin.'; end if;
    return query
        select t.nome,
               (select count(distinct p.user_id)::int from public.progresso p
                  join public.aulas a on a.id = p.aula_id where a.trilha_id = t.id),
               (select count(*)::int from public.certificados c where c.trilha_id = t.id)
          from public.trilhas t
         order by t.nome;
end $$;

-- Acesso da API às tabelas e funções novas
grant select on public.vagas to anon, authenticated;
grant insert, update, delete on public.vagas to authenticated;
grant select, insert, delete on public.avisos to authenticated;
grant select, insert, update, delete on public.tarefas to authenticated;
grant select, insert, update on public.entregas to authenticated;
grant select, insert, update, delete on public.horas to authenticated;
grant select, insert, delete on public.acervo to authenticated;
grant select, insert, delete on public.comunidade_posts to authenticated;
grant select, insert, delete on public.comunidade_respostas to authenticated;
grant select, insert, delete on public.progresso to authenticated;
grant select, insert, update, delete on public.provas to authenticated;
grant select, insert, update, delete on public.questoes to authenticated;
grant select on public.tentativas to authenticated;
grant select on public.certificados to authenticated;
grant execute on function public.meu_grupo() to authenticated;
grant execute on function public.lidero(text) to authenticated;
grant execute on function public.meu_nome() to authenticated;
grant execute on function public.catalogo_cursos() to anon, authenticated;
grant execute on function public.sortear_prova(uuid) to authenticated;
grant execute on function public.entregar_prova(uuid, json, int) to authenticated;
grant execute on function public.verificar_certificado(text) to anon, authenticated;
grant execute on function public.estatisticas_cursos() to authenticated;
