// =========================================================
// CADASTRO — cria a conta no Supabase
// Usa: Auth (auth.js), validarCampos() e emailValido() (script.js)
// =========================================================

document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("cadastro-form");
    const nascimento = document.getElementById("cad-nascimento");
    const campoResponsavel = document.getElementById("campo-responsavel");

    if (!form) return;

    // Calcula a idade a partir da data de nascimento.
    function calcularIdade(dataTexto) {
        const nasc = new Date(dataTexto + "T00:00:00");
        const hoje = new Date();
        let idade = hoje.getFullYear() - nasc.getFullYear();

        // Ainda não fez aniversário este ano?
        const mesAtual = hoje.getMonth();
        const mesNasc = nasc.getMonth();
        if (mesAtual < mesNasc || (mesAtual === mesNasc && hoje.getDate() < nasc.getDate())) {
            idade--;
        }

        return idade;
    }

    function ehMenorDeIdade() {
        if (!nascimento.value) return false;
        return calcularIdade(nascimento.value) < 18;
    }

    // Mostra o campo do responsável só para menores de 18 anos.
    nascimento.addEventListener("change", () => {
        campoResponsavel.hidden = !ehMenorDeIdade();
    });

    form.addEventListener("submit", async evento => {
        evento.preventDefault();

        const senha = document.getElementById("cad-senha");

        const regras = [
            {
                campo: document.getElementById("cad-nome"),
                regra: valor => valor.split(" ").filter(Boolean).length >= 2,
                mensagem: "Digite seu nome completo (nome e sobrenome)."
            },
            {
                campo: document.getElementById("cad-email"),
                regra: valor => emailValido(valor),
                mensagem: "Digite um e-mail válido, como nome@exemplo.com."
            },
            {
                campo: nascimento,
                regra: valor => valor !== "" && calcularIdade(valor) >= 8 && calcularIdade(valor) <= 100,
                mensagem: "Informe uma data de nascimento válida, como 15/03/2008."
            },
            {
                campo: senha,
                regra: valor => valor.length >= 8 && /[0-9]/.test(valor),
                mensagem: "A senha precisa ter pelo menos 8 caracteres e um número."
            },
            {
                campo: document.getElementById("cad-confirmar"),
                regra: valor => valor !== "" && valor === senha.value,
                mensagem: "As senhas não são iguais. Digite a mesma senha nos dois campos."
            },
            {
                campo: document.getElementById("cad-termos"),
                regra: marcado => marcado === true,
                mensagem: "Marque que você aceita os termos e a política de privacidade."
            }
        ];

        // Menores de idade: o e-mail do responsável também é obrigatório.
        if (ehMenorDeIdade()) {
            campoResponsavel.hidden = false;
            regras.splice(3, 0, {
                campo: document.getElementById("cad-responsavel"),
                regra: valor => emailValido(valor),
                mensagem: "Informe o e-mail do responsável, como responsavel@exemplo.com."
            });
        }

        const erros = validarCampos(regras, document.getElementById("cadastro-erros"));

        if (erros > 0) return;

        const statusCaixa = document.getElementById("cadastro-status");
        function status(texto) {
            statusCaixa.textContent = texto;
            statusCaixa.classList.add("is-error");
            statusCaixa.hidden = false;
        }

        if (!Auth.configurado) {
            status("O cadastro ainda não está conectado. Falta preencher o js/config.js com os dados do Supabase.");
            return;
        }

        const botao = document.getElementById("btn-criar");
        botao.disabled = true;
        botao.textContent = "Criando sua conta...";

        // Cria a conta. Os dados extras vão junto e o banco salva no perfil.
        const email = document.getElementById("cad-email").value.trim();
        const { error } = await Auth.sb.auth.signUp({
            email: email,
            password: senha.value,
            options: {
                data: {
                    nome: document.getElementById("cad-nome").value.trim(),
                    nascimento: nascimento.value,
                    email_responsavel: ehMenorDeIdade() ? document.getElementById("cad-responsavel").value.trim() : "",
                    consentimento: "true"
                },
                emailRedirectTo: location.href.replace("cadastro.html", "entrar.html").split(/[?#]/)[0]
            }
        });

        botao.disabled = false;
        botao.textContent = "Criar conta";

        if (error) {
            const msg = error.message || "";
            status(/already|registered/i.test(msg)
                ? "Este e-mail já tem conta. Use a página Entrar (ou \"Esqueci minha senha\")."
                : "Não foi possível criar a conta agora. Tente de novo em alguns minutos.");
            return;
        }

        // Tudo certo: mostra a tela de sucesso.
        document.getElementById("sucesso-texto").textContent =
            `Enviamos um e-mail de confirmação para ${email}.`;

        if (ehMenorDeIdade()) {
            const passos = document.getElementById("sucesso-passos");
            const item = document.createElement("li");
            item.textContent = "A coordenação vai entrar em contato com seu responsável para autorizar o acesso.";
            passos.insertBefore(item, passos.children[1]);
        }

        form.hidden = true;
        const sucesso = document.getElementById("cadastro-sucesso");
        sucesso.hidden = false;
        sucesso.focus();
    });
});
