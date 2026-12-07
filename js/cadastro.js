// =========================================================
// CADASTRO — cria a conta no Supabase
// Usa: Auth (auth.js), validarCampos() e emailValido() (script.js)
// =========================================================

document.addEventListener("DOMContentLoaded", async () => {

    // Se já estiver logada, vai direto para Minha área
    if (Auth.configurado) {
        const perfilAtual = await Auth.perfil();
        if (perfilAtual) {
            location.replace("area.html");
            return;
        }
    }
    
    const form = document.getElementById("cadastro-form");
    const dia = document.getElementById("cad-dia");
    const mes = document.getElementById("cad-mes");
    const ano = document.getElementById("cad-ano");

    // Preenche os dias (1 a 31) e os anos (do ano atual - 8 até 1940).
    for (let d = 1; d <= 31; d++) {
        const opcao = document.createElement("option");
        opcao.value = String(d).padStart(2, "0");
        opcao.textContent = d;
        dia.appendChild(opcao);
    }

    const anoAtual = new Date().getFullYear();
    for (let a = anoAtual - 8; a >= 1940; a--) {
        const opcao = document.createElement("option");
        opcao.value = a;
        opcao.textContent = a;
        ano.appendChild(opcao);
    }

    // Junta as três listas numa data "AAAA-MM-DD" (ou "" se faltar algo ou a data não existir, como 31/02).
    function lerNascimento() {
        if (!dia.value || !mes.value || !ano.value) return "";
        const texto = `${ano.value}-${mes.value}-${dia.value}`;
        const data = new Date(texto + "T00:00:00");
        if (data.getMonth() + 1 !== Number(mes.value)) return "";
        return texto;
    }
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
        const data = lerNascimento();
        if (!data) return false;
        return calcularIdade(data) < 18;
    }

    // Mostra o campo do responsável só para menores de 18 anos.
    [dia, mes, ano].forEach(lista => {
        lista.addEventListener("change", () => {
            campoResponsavel.hidden = !ehMenorDeIdade();
        });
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
                campo: dia,
                regra: () => lerNascimento() !== "",
                mensagem: "Escolha o dia, o mês e o ano em que você nasceu (a data precisa existir)."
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
                    nascimento: lerNascimento(),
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
