// =========================================================
// ENTRAR — login com o Supabase
// Usa: Auth (auth.js), validarCampos() e emailValido() (script.js)
// =========================================================

document.addEventListener("DOMContentLoaded", async () => {
    const formEntrar = document.getElementById("form-entrar");
    const formNovaSenha = document.getElementById("form-nova-senha");

    function status(id, texto, ok) {
        const caixa = document.getElementById(id);
        caixa.textContent = texto;
        caixa.classList.toggle("is-error", !ok);
        caixa.hidden = false;
    }

    if (!Auth.configurado) {
        status("entrar-status",
            "O login ainda não está conectado. Falta preencher o js/config.js com os dados do Supabase (veja o README).",
            false);
        formEntrar.querySelector("#btn-entrar").disabled = true;
        return;
    }

    const sb = Auth.sb;

    // Depois de entrar, volta para a página que a pessoa queria abrir
    // (só aceita páginas do próprio site).
    const pedido = new URLSearchParams(location.search).get("volta") || "";
    const volta = /^[a-z0-9-]+\.html(\?[\w=&-]*)?$/i.test(pedido) ? pedido : "area.html";

    let recuperando = false;   // true = está na tela de nova senha

    function mostrarNovaSenha(primeiroAcesso) {
        recuperando = true;
        formEntrar.hidden = true;
        formNovaSenha.hidden = false;
        if (primeiroAcesso) {
            document.getElementById("nova-kicker").textContent = "Primeiro acesso";
            document.getElementById("nova-explica").textContent =
                "Você entrou com a senha inicial (Mack@ + RA). Para proteger sua conta, crie uma senha só sua.";
        }
        document.getElementById("nova-senha").focus();
    }

    // Link de "Esqueci minha senha": o Supabase avisa com este evento.
    sb.auth.onAuthStateChange(evento => {
        if (evento === "PASSWORD_RECOVERY") mostrarNovaSenha(false);
    });

    // Já está logada? Vai direto (ou troca a senha, se for o caso).
    setTimeout(async () => {
        if (recuperando) return;
        const p = await Auth.perfil();
        if (!p) return;
        const querTrocar = new URLSearchParams(location.search).get("trocar") === "1";
        if (p.trocar_senha || querTrocar) mostrarNovaSenha(p.trocar_senha);
        else location.replace(volta);
    }, 300);

    // ---------- Entrar ----------
    formEntrar.addEventListener("submit", async evento => {
        evento.preventDefault();

        const email = document.getElementById("login-email");
        const senha = document.getElementById("login-password");

        const erros = validarCampos([
            { campo: email, regra: valor => emailValido(valor), mensagem: "Digite um e-mail válido, como nome@exemplo.com." },
            { campo: senha, regra: valor => valor.length > 0, mensagem: "Digite sua senha." }
        ], document.getElementById("entrar-erros"));

        if (erros > 0) return;

        status("entrar-status", "Entrando...", true);

        const { error } = await sb.auth.signInWithPassword({
            email: email.value.trim(),
            password: senha.value
        });

        if (error) {
            const naoConfirmado = /confirm/i.test(error.message || "");
            status("entrar-status",
                naoConfirmado
                    ? "Confirme seu e-mail pelo link que enviamos antes de entrar."
                    : "E-mail ou senha incorretos. Confira e tente de novo.",
                false);
            return;
        }

        // Senha inicial? Pede para criar uma nova antes de seguir.
        const p = await Auth.perfil(true);
        if (p && p.trocar_senha) {
            mostrarNovaSenha(true);
            return;
        }

        location.replace(volta);
    });

    // ---------- Esqueci minha senha ----------
    document.getElementById("btn-esqueci").addEventListener("click", async () => {
        const email = document.getElementById("login-email");

        if (!emailValido(email.value.trim())) {
            mostrarErro(email, "Digite seu e-mail aqui e clique de novo em \"Esqueci minha senha\".");
            email.focus();
            return;
        }

        mostrarErro(email, "");

        const { error } = await sb.auth.resetPasswordForEmail(email.value.trim(), {
            redirectTo: location.href.split(/[?#]/)[0]
        });

        status("entrar-status",
            error
                ? "Não foi possível enviar o e-mail agora. Tente de novo em alguns minutos."
                : "Se este e-mail tiver conta, você vai receber um link para criar uma nova senha.",
            !error);
    });

    // ---------- Nova senha ----------
    formNovaSenha.addEventListener("submit", async evento => {
        evento.preventDefault();

        const campo = document.getElementById("nova-senha");
        const repetir = document.getElementById("nova-senha2");
        const erros = validarCampos([
            { campo: campo, regra: valor => valor.length >= 8 && /[0-9]/.test(valor) && !/^Mack@\d{4}$/.test(valor), mensagem: "A senha precisa ter pelo menos 8 caracteres e um número, e não pode ser a senha inicial." },
            { campo: repetir, regra: valor => valor === campo.value, mensagem: "As senhas não são iguais." }
        ]);

        if (erros > 0) return;

        const { error } = await sb.auth.updateUser({ password: campo.value });

        if (error) {
            status("nova-status", "Não foi possível salvar a senha. Tente de novo.", false);
            return;
        }

        // Tira o aviso de "trocar senha" do perfil.
        await sb.rpc("senha_trocada");
        await Auth.perfil(true);
        location.replace(volta);
    });
});
