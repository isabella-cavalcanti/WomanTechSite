// =============================================================
// WomanTech — função "admin-contas" (roda DENTRO do Supabase)
//
// Por que existe: criar uma conta com senha definida e voltar a senha
// de alguém para a inicial precisam da chave secreta "service_role".
// Essa chave NUNCA pode ficar no site. Aqui ela fica guardada no
// próprio Supabase, e a função só obedece a quem é admin.
//
// Ações:
//   { acao: "criar",   pessoas: [{ email, nome, ra }], site }
//       Cria as contas que ainda não existem, com a senha inicial, e manda o
//       e-mail de boas-vindas (convite do Supabase). Se o e-mail do Supabase
//       não estiver configurado, cria a conta sem mandar e-mail.
//       Quem já tem conta é pulada (não cadastra de novo).
//   { acao: "resetar", user_id }
//       Volta a senha da pessoa para a inicial.
//   { acao: "editar", user_id, email, nome, ra }
//       Corrige e-mail, nome e RA (ex.: e-mail digitado errado no formulário).
//   { acao: "excluir", user_id }
//       Apaga a conta (não deixa a admin apagar a própria conta).
//
// Senha inicial: "Mack@" + os 4 últimos números do RA (ex.: Mack@1234).
// Nos dois casos a pessoa precisa trocar a senha no próximo login.
//
// Como instalar: veja o README (seção "Função admin-contas").
// =============================================================
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const CORS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function resposta(corpo: unknown, status = 200) {
    return new Response(JSON.stringify(corpo), {
        status,
        headers: { ...CORS, "Content-Type": "application/json" },
    });
}

// "RA 32412345" -> "Mack@2345"
function senhaInicial(ra: string | null): string | null {
    const numeros = String(ra || "").replace(/\D/g, "");
    if (numeros.length < 4) return null;
    return "Mack@" + numeros.slice(-4);
}

Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

    const url = Deno.env.get("SUPABASE_URL")!;

    // Chave secreta: o próprio Supabase entrega para a função.
    // Projetos novos usam SUPABASE_SECRET_KEYS; os antigos, SUPABASE_SERVICE_ROLE_KEY.
    let servico = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    try {
        const novas = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
        if (novas.default) servico = novas.default;
    } catch (_erro) {
        // sem chaves novas: fica a antiga
    }

    if (!servico) {
        return resposta({ erro: "A função não encontrou a chave secreta do Supabase. Publique a função de novo pelo painel (Edge Functions)." }, 500);
    }

    const admin = createClient(url, servico, { auth: { persistSession: false } });

    // 1) Quem está chamando? Precisa ser admin.
    const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    const { data: { user } } = await admin.auth.getUser(token);
    if (!user) return resposta({ erro: "Faça login de novo." }, 401);
    const { data: perfil } = await admin.from("perfis").select("papel").eq("user_id", user.id).maybeSingle();
    if (!perfil || perfil.papel !== "admin") return resposta({ erro: "Só admins podem fazer isso." }, 403);

    const corpo = await req.json().catch(() => ({}));

    // 2) Criar contas
    if (corpo.acao === "criar") {
        const pessoas = Array.isArray(corpo.pessoas) ? corpo.pessoas.slice(0, 300) : [];
        const resultado = { criadas: 0, ja_tinham: 0, sem_ra: [] as string[], erros: [] as string[],
            com_email: [] as string[], sem_email: [] as string[] };

        // E-mails que já têm conta
        const { data: existentes } = await admin.from("perfis").select("email");
        const jaExiste = new Set((existentes || []).map((p) => String(p.email).toLowerCase()));

        for (const p of pessoas) {
            const email = String(p.email || "").trim().toLowerCase();
            if (!email) continue;

            if (jaExiste.has(email)) {
                resultado.ja_tinham++;
                continue;
            }

            const senha = senhaInicial(p.ra);
            if (!senha) {
                resultado.sem_ra.push(email);
                continue;
            }

            // 1º tenta pelo CONVITE: o Supabase cria a conta e manda o e-mail de
            // boas-vindas sozinho (modelo "Invite user", enviado pelo Gmail do WomanTech).
            let usuario = null;
            let mandouEmail = false;
            const convite = await admin.auth.admin.inviteUserByEmail(email, {
                data: { nome: p.nome || "" },
                redirectTo: corpo.site || undefined,
            });

            if (!convite.error && convite.data.user) {
                usuario = convite.data.user;
                mandouEmail = true;
            } else {
                // Sem e-mail configurado (ou falhou): cria a conta sem mandar e-mail.
                const { data, error } = await admin.auth.admin.createUser({
                    email,
                    password: senha,
                    email_confirm: true,
                    user_metadata: { nome: p.nome || "" },
                });
                if (!error && data.user) usuario = data.user;
            }

            if (!usuario) {
                resultado.erros.push(email);
                continue;
            }

            // Senha inicial + conta confirmada: dá para entrar com Mack@ mesmo sem clicar no e-mail.
            await admin.auth.admin.updateUserById(usuario.id, { password: senha, email_confirm: true });
            await admin.from("perfis").update({ trocar_senha: true }).eq("user_id", usuario.id);
            resultado.criadas++;
            if (mandouEmail) resultado.com_email.push(email);
            else resultado.sem_email.push(email);
        }

        return resposta(resultado);
    }

    // 3) Voltar a senha para a inicial
    if (corpo.acao === "resetar") {
        const { data: alvo } = await admin.from("perfis").select("user_id, ra").eq("user_id", corpo.user_id).maybeSingle();
        if (!alvo) return resposta({ erro: "Pessoa não encontrada." }, 404);

        const senha = senhaInicial(alvo.ra);
        if (!senha) return resposta({ erro: "Essa pessoa não tem RA cadastrado. Use \"Enviar link de nova senha\"." }, 400);

        const { error } = await admin.auth.admin.updateUserById(alvo.user_id, { password: senha });
        if (error) return resposta({ erro: "Não foi possível redefinir a senha." }, 500);

        await admin.from("perfis").update({ trocar_senha: true }).eq("user_id", alvo.user_id);
        return resposta({ ok: true });
    }

    // 4) Corrigir os dados da conta (e-mail, nome e RA) — ex.: e-mail digitado errado no formulário
    if (corpo.acao === "editar") {
        const { data: alvo } = await admin.from("perfis").select("user_id, email").eq("user_id", corpo.user_id).maybeSingle();
        if (!alvo) return resposta({ erro: "Pessoa não encontrada." }, 404);

        const novoEmail = String(corpo.email || "").trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(novoEmail)) return resposta({ erro: "E-mail inválido." }, 400);

        if (novoEmail !== alvo.email) {
            const { data: outro } = await admin.from("perfis").select("user_id").eq("email", novoEmail).maybeSingle();
            if (outro) return resposta({ erro: "Já existe outra conta com esse e-mail." }, 400);

            const { error } = await admin.auth.admin.updateUserById(alvo.user_id, { email: novoEmail, email_confirm: true });
            if (error) return resposta({ erro: "Não foi possível trocar o e-mail: " + error.message }, 500);
            await admin.from("pre_cadastros").update({ email: novoEmail }).eq("email", alvo.email);
        }

        const ra = String(corpo.ra || "").replace(/\D/g, "") || null;
        await admin.from("perfis").update({
            email: novoEmail,
            nome: String(corpo.nome || "").trim().slice(0, 80),
            ra,
        }).eq("user_id", alvo.user_id);
        return resposta({ ok: true });
    }

    // 5) Excluir a conta (apaga também o progresso, entregas e horas da pessoa)
    if (corpo.acao === "excluir") {
        if (corpo.user_id === user.id) return resposta({ erro: "Você não pode excluir a sua própria conta." }, 400);

        const { data: alvo } = await admin.from("perfis").select("user_id, email, papel").eq("user_id", corpo.user_id).maybeSingle();
        if (!alvo) return resposta({ erro: "Pessoa não encontrada." }, 404);

        const { error } = await admin.auth.admin.deleteUser(alvo.user_id);
        if (error) return resposta({ erro: "Não foi possível excluir: " + error.message }, 500);

        // Tira também do pré-cadastro, para a pessoa poder ser importada de novo do zero
        await admin.from("pre_cadastros").delete().eq("email", alvo.email);
        return resposta({ ok: true });
    }

    return resposta({ erro: "Ação desconhecida." }, 400);
});
