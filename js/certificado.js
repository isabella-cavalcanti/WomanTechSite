// =========================================================
// VERIFICAR CERTIFICADO
// Qualquer pessoa (sem login) digita o código e o banco confirma
// se o certificado existe (função verificar_certificado).
// =========================================================

document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("cert-form");
    const campo = document.getElementById("cert-codigo");
    const valido = document.getElementById("cert-valido");
    const invalido = document.getElementById("cert-invalido");

    if (!form) return;

    // Abre já verificado quando o link vem com ?codigo=... (link impresso no certificado)
    const doLink = new URLSearchParams(location.search).get("codigo");
    if (doLink) campo.value = doLink;

    form.addEventListener("submit", async evento => {
        evento.preventDefault();

        valido.hidden = true;
        invalido.hidden = true;

        // Deixa em maiúsculas e tira espaços.
        const codigo = campo.value.trim().toUpperCase().replace(/\s/g, "");

        if (codigo === "") {
            mostrarErro(campo, "Digite o código de verificação.");
            campo.focus();
            return;
        }

        mostrarErro(campo, "");

        let encontrado = null;
        if (supabaseConfigurado()) {
            const { data } = await Auth.sb.rpc("verificar_certificado", { p_codigo: codigo });
            encontrado = data && data[0];
        }

        if (encontrado) {
            document.getElementById("cert-nome").textContent = encontrado.nome;
            document.getElementById("cert-trilha").textContent = encontrado.trilha;
            document.getElementById("cert-horas").textContent = encontrado.horas + " horas";
            document.getElementById("cert-data").textContent =
                new Date(encontrado.emitido_em + "T00:00:00").toLocaleDateString("pt-BR");
            valido.hidden = false;
            valido.focus();
        } else {
            invalido.hidden = false;
            invalido.focus();
        }
    });

    if (doLink) form.requestSubmit();
});
