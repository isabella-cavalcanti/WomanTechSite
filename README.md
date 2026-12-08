# WomanTech — Impulsionando Mulheres na Tecnologia

Site do **WomanTech**, projeto de extensão da Faculdade de Computação e Informática (FCI) do Mackenzie, parceiro do
Programa Meninas Digitais (SBC).

Site publicado: https://isabella-cavalcanti.github.io/WomanTechSite/

> A versão anterior (28/10/2026) está guardada na branch `backup-versao-28-10`.

## Páginas

| Página | Arquivo | O que tem |
| --- | --- | --- |
| Início | `index.html` | Apresentação do projeto, números, frentes de atuação e parceiros |
| Sobre | `sobre.html` | História, missão, visão e público |
| Equipe | `equipe.html` | Coordenação, professoras, bolsistas e ex-integrantes, com filtros |
| Projetos & Eventos | `projetos.html` | O que já foi feito, por semestre e tipo (inclui o que foi publicado pelo site) |
| Publicações | `publicacoes.html` | Notícias (entrega de certificados, eventos, avisos), lidas de `publicacoes/publicacoes.json` |
| Materiais | `materiais.html` | E-books feitos pelas alunas |
| Cursos | `cursos.html` | Trilhas com aulas publicadas (vazia até a primeira aula ser publicada) |
| Curso | `curso.html?t=…` | Assistir às aulas, marcar como vista, progresso e acesso à prova |
| Carreira | `carreira.html` | Vagas aprovadas e dentro do prazo, lidas do banco, com filtros |
| Contato | `contato.html` | Formulário "Leve o WomanTech até você" |
| Verificar certificado | `certificado.html` | Qualquer pessoa confere um certificado pelo código |
| Entrar | `entrar.html` | Login único, esqueci minha senha, troca de senha |
| Cadastre-se | `cadastro.html` | Cadastro de **alunas** (menores de 18 com e-mail do responsável) |
| Minha área | `area.html` | Mostra só o que o papel e as permissões da pessoa liberam |
| Painel da coordenação | `admin.html` | **Estatísticas**, **Postar aula**, **Montar prova**, **Vagas**, **Usuários** e **Importar integrantes** (cada aba aparece só para quem tem permissão) |
| Portal das integrantes | `portal.html` | **Avisos**, **Tarefas e entregas**, **Horas** (meta de 10h), **Acervo** e **Meu grupo** (líder) |
| Publicar projetos | `publicar-projetos.html` | Publicar em Projetos & Eventos, com foto de capa |
| Meus certificados | `certificados.html` | Certificados da aluna, para salvar em PDF |
| Prova final | `prova.html?t=…` | Questões sorteadas e corrigidas **no banco** (a aluna nunca recebe o gabarito), cronômetro e tela cheia |

Todas as páginas têm o botão de acessibilidade (modo escuro, contraste alto, tamanho do texto) e o VLibras.

## Logins, papéis e permissões

**Um login só para todo mundo.** A pessoa entra com o e-mail e a senha, e o site mostra o que é dela. Cada papel
inclui tudo do anterior, então integrantes e líderes fazem os cursos com a mesma conta (não precisa de outro e-mail):

| | Aluna | Integrante | Team líder | Admin |
|---|:-:|:-:|:-:|:-:|
| Cursos, Carreira e certificados | ✅ | ✅ | ✅ | ✅ |
| Portal das integrantes | | ✅ | ✅ | ✅ |
| Meu grupo (criar tarefas, avaliar entregas, registrar horas) | | | ✅ | ✅ |
| Painel, Usuários e Importar integrantes | | | | ✅ |

Além do papel, a admin pode dar **permissões extras** a qualquer pessoa (sem torná-la admin):
`Publicar projetos e eventos`, `Aprovar vagas` e `Postar aulas`.

| Permissão | O que libera |
| --- | --- |
| Postar aulas | Abas **Postar aula** e **Montar prova** do painel |
| Aprovar vagas | Aba **Vagas** do painel (cadastrar, aprovar, descartar) |
| Publicar projetos e eventos | Página `publicar-projetos.html` |

**Grupo:** a admin define o grupo de cada pessoa na aba Usuários (ou pela planilha). A team líder vê e cuida só
do próprio grupo; a admin escolhe o grupo que quer ver no Portal.

### Quem cria a conta

- **Alunas dos cursos:** fazem o próprio cadastro pelo site (`cadastro.html`). Toda conta criada pelo site começa como aluna.
- **Integrantes:** a admin importa a planilha do formulário de inscrição em **Painel › Importar integrantes**
  (Excel ou CSV). O site acha sozinho as colunas de e-mail, nome, RA e grupo.
  - Quem **já tem conta** (por exemplo, uma aluna de cursos) não é cadastrada de novo: só ganha o papel e o grupo.
  - Com "Criar as contas agora" marcado, as contas novas já são criadas com **login = e-mail** e
    **senha inicial = `Mack@` + 4 últimos números do RA** (ex.: RA 32412345 → `Mack@2345`).
  - No primeiro login, a pessoa é obrigada a criar uma senha própria (quem sabe o RA de alguém não fica com acesso).
- **Team líderes e admins:** promovidas na aba **Usuários** do painel. Ninguém é rebaixado por uma importação.

### Esqueceu a senha

- A própria pessoa: **Entrar › Esqueci minha senha** (recebe um link no e-mail).
- A admin, na aba **Usuários**: **Enviar link de nova senha** ou **Voltar à senha inicial** (`Mack@` + RA; a pessoa
  troca de novo no próximo login).

### Segurança

Esconder botões é só a parte visual. Quem bloqueia de verdade é o **banco de dados** (regras em `supabase/setup.sql`):
uma aluna não consegue se promover, dar permissões a si mesma, ver dados de outras pessoas nem importar ninguém —
nem mexendo no código pelo navegador. O site também nunca fica sem pelo menos uma admin.

Outros exemplos do que o banco garante:
- a prova é sorteada e corrigida no banco; a resposta certa nunca chega ao navegador da aluna;
- o certificado só é criado quando a aluna passa na prova (ninguém consegue "inventar" um certificado);
- a integrante não consegue aprovar a própria entrega nem registrar as próprias horas;
- a team líder só vê e mexe no próprio grupo;
- vagas pendentes, descartadas ou vencidas não aparecem para o público.

A chave secreta `service_role` **nunca** vai para o site. Ela só é usada dentro da função `admin-contas`, que roda no
próprio Supabase e só obedece a admins.

## Atualizar o banco (quando o `setup.sql` mudar)

Abra o **SQL Editor** do Supabase, cole o conteúdo **inteiro** de `supabase/setup.sql` e clique em **Run**. Pode rodar
quantas vezes quiser: ele não apaga contas nem dados, só cria o que falta e atualiza as regras.

## Configurar o Supabase (uma vez só)

1. Crie uma conta e um projeto gratuito no [Supabase](https://supabase.com).
2. Em **SQL Editor › New query**, cole o conteúdo de `supabase/setup.sql` e clique em **Run**
   (pode rodar de novo depois de atualizar o arquivo, sem perder dados).
3. Em **Authentication › Sign In / Providers › Email**, deixe **Enable email** e **Confirm email** ligados.
4. Em **Authentication › URL Configuration**:
   - **Site URL:** `https://isabella-cavalcanti.github.io/WomanTechSite/entrar.html`
   - **Redirect URLs:** adicione `https://isabella-cavalcanti.github.io/WomanTechSite/**`
5. Em **Project Settings › API**, copie a **Project URL** e a **anon public key** para `js/config.js`
   (nunca a `service_role`).
6. Crie sua conta pelo site (**Cadastre-se**) e confirme o e-mail.
7. No SQL Editor, rode (com o seu e-mail): `update public.perfis set papel = 'admin' where email = 'seu@email.com';`

### Função admin-contas (criar contas com senha inicial e voltar à senha inicial)

1. No Supabase, abra **Edge Functions › Deploy a new function › Via Editor**.
2. Dê o nome **`admin-contas`** (exatamente assim).
3. Apague **todo** o código de exemplo do `index.ts`, cole o conteúdo de `supabase/functions/admin-contas/index.ts` e
   clique em **Deploy**.
4. Nos detalhes da função, desligue **Verify JWT** (ou "Enforce JWT verification"). A própria função confere se quem
   chamou é admin.

Pronto: não precisa configurar chave nenhuma, o Supabase já entrega a `service_role` para a função.
Sem essa função, o resto do site funciona; só os botões "Criar as contas agora" e "Voltar à senha inicial" avisam
que ela falta.

### E-mail automático de boas-vindas (Gmail do WomanTech)

Quando a planilha é importada, a função `admin-contas` manda sozinha um e-mail para cada conta nova, com o login e a
regra da senha inicial (a senha não vai escrita no e-mail). Para isso o Supabase precisa mandar e-mails pelo Gmail
`womantech.fci@gmail.com` (o e-mail padrão do Supabase só manda 2 por hora e só para a equipe do projeto):

1. Na Conta Google do WomanTech, ative a **Verificação em duas etapas** e crie uma **Senha de app**
   (myaccount.google.com › Segurança › Senhas de app). Guarde as 16 letras: é a senha do passo 2.
2. No Supabase, **Authentication › Emails › SMTP Settings**, ligue **Enable custom SMTP** e preencha:
   Sender email `womantech.fci@gmail.com` · Sender name `WomanTech` · Host `smtp.gmail.com` · Port `465` ·
   Username `womantech.fci@gmail.com` · Password = a senha de app. Clique em **Save**.
3. Em **Authentication › Emails › Templates**, abra **Invite user**: assunto `Seu acesso ao site do WomanTech` e cole o
   conteúdo de `supabase/emails/convite.html`. Em **Reset password**, cole `supabase/emails/nova-senha.html`
   (assunto `Criar nova senha no WomanTech`).
4. Em **Authentication › Rate Limits**, aumente **emails por hora** (ex.: 100). O Gmail manda até ~500 por dia.
5. Publique de novo a função `admin-contas` (código novo em `supabase/functions/admin-contas/index.ts`).

Se o e-mail não estiver configurado, a conta é criada do mesmo jeito e o painel mostra a mensagem pronta para enviar à
mão.

### Para o projeto não pausar (plano grátis)

O Supabase pausa projetos gratuitos depois de 7 dias sem uso (os dados ficam guardados e dá para reativar em até 90
dias). Nas férias, lembre de entrar no site ou no painel do Supabase pelo menos uma vez por semana, ou configure uma
tarefa agendada no GitHub Actions que faça uma consulta a cada poucos dias.

## Publicações (sem banco de dados)

A página **Publicações** lê o arquivo `publicacoes/publicacoes.json` (começa vazio para não exibir conteúdo de exemplo).
Esse arquivo é gerado pelo **Publicador** (`publicador-womantech.html`), que fica **só no computador da coordenação**
e não vai para este repositório. Para publicar: gere o JSON e a foto no Publicador e envie os dois para a pasta
`publicacoes/` (Add file › Upload files).

## Formulário de contato

Envia pelo [FormSubmit](https://formsubmit.co), sem servidor, para `womantech.fci@gmail.com`. Na primeira mensagem, o
FormSubmit manda um e-mail de ativação: é só clicar em "Activate Form". Depois de ativar, o FormSubmit também manda um
código aleatório; troque o e-mail no `action` do formulário em `contato.html` por esse código para o endereço não
aparecer no código do site.

## Pendências

- E-books: as capas e os PDFs ainda são lidos do site antigo (womantech-iota.vercel.app). Ao copiar
  `assets/image` e `assets/arqs` para cá, troque os links em `materiais.html`.
- Robô de vagas com IA (Carreira parte 2): depois da migração para a conta do WomanTech. Ele vai colocar as vagas
  como "esperando aprovação" na aba **Vagas** do painel; nada vai para o site sem aprovação.
- O logo novo (perfil de mulher com circuitos) ainda aguarda aprovação; para voltar ao antigo, troque as imagens
  `assets/icones/logo-womantech*.png`.

## Rodar no computador

O menu, o rodapé e as publicações são carregados com `fetch`, então abra com um servidor local (Live Server do VS Code
ou o comando abaixo), não clicando direto no arquivo:

```bash
python -m http.server 8000
# depois acesse http://localhost:8000
```

## Tecnologias

HTML · CSS · JavaScript · Supabase (login e banco) · SheetJS (leitura de planilhas) · FormSubmit · GitHub Pages
