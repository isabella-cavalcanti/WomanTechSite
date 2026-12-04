// =========================================================
// FORMULÁRIO DE CONTATO — envio pelo FormSubmit (formsubmit.co)
//
// O FormSubmit não precisa de cadastro: o e-mail de destino fica no
// endereço do action do <form>, em contato.html.
// Na PRIMEIRA mensagem, o FormSubmit manda um e-mail de ativação para
// esse endereço. Depois de clicar em "Activate Form", as mensagens chegam.
//
// O envio é feito por JavaScript e a resposta aparece na própria página.
// =========================================================

document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("contato-form");
    const status = document.getElementById("contato-status");
    const botao = document.getElementById("contato-enviar");

    if (!form) return;

    function mostrarStatus(texto, erro) {
        status.textContent = texto;
        status.classList.toggle("is-error", erro);
        status.hidden = false;
    }

    form.addEventListener("submit", async evento => {
        evento.preventDefault();
        status.hidden = true;

        const erros = validarCampos([
            {
                campo: document.getElementById("name"),
                regra: valor => valor.length >= 2,
                mensagem: "Digite seu nome."
            },
            {
                campo: document.getElementById("email"),
                regra: valor => emailValido(valor),
                mensagem: "Digite um e-mail válido, como nome@exemplo.com."
            },
            {
                campo: document.getElementById("publico"),
                regra: valor => valor !== "",
                mensagem: "Escolha qual é o público."
            },
            {
                campo: document.getElementById("cidade"),
                regra: valor => valor.length >= 3,
                mensagem: "Informe a cidade e o estado, como Barueri / SP."
            },
            {
                campo: document.getElementById("subject"),
                regra: valor => valor.length >= 3,
                mensagem: "Diga que tipo de atividade vocês gostariam de receber."
            },
            {
                campo: document.getElementById("message"),
                regra: valor => valor.length >= 10,
                mensagem: "Escreva sua mensagem (pelo menos 10 letras)."
            }
        ], document.getElementById("contato-erros"));

        if (erros > 0) return;

        // Assunto do e-mail: quem pediu e de onde.
        const quem = document.getElementById("instituicao").value.trim() || document.getElementById("name").value.trim();
        document.getElementById("assunto-email").value =
            `[Site WomanTech] Solicitação de ${quem} — ${document.getElementById("cidade").value.trim()}`;

        botao.disabled = true;
        botao.textContent = "Enviando...";

        try {
            const resposta = await fetch(form.action, {
                method: "POST",
                body: new FormData(form),
                headers: { Accept: "application/json" }
            });

            const dados = await resposta.json().catch(() => ({}));

            // O FormSubmit responde { success: "true" } quando deu certo.
            if (resposta.ok && String(dados.success) !== "false") {
                form.reset();
                mostrarStatus("✓ Solicitação enviada! Vamos montar uma proposta e responder no seu e-mail.", false);
            } else if (String(dados.message || "").toLowerCase().includes("activat")) {
                // Primeiro uso: o FormSubmit pede para ativar o formulário.
                mostrarStatus(
                    "Formulário ainda não ativado. Abra o e-mail de destino, clique em \"Activate Form\" " +
                    "e depois envie a mensagem de novo.",
                    true
                );
            } else {
                // O FormSubmit explica o problema no campo "message".
                const motivo = dados.message || ("Erro " + resposta.status + ".");
                console.error("O envio foi recusado:", resposta.status, dados);
                mostrarStatus(
                    "Não foi possível enviar agora (" + motivo + ") " +
                    "Escreva direto para womantech.fci@gmail.com.",
                    true
                );
            }
        } catch (erro) {
            console.error("Falha de conexão com o FormSubmit:", erro);
            mostrarStatus(
                "Sem conexão com o serviço de envio. Confira sua internet ou escreva para womantech.fci@gmail.com.",
                true
            );
        } finally {
            botao.disabled = false;
            botao.innerHTML = 'Enviar mensagem <span aria-hidden="true">→</span>';
        }
    });
});
