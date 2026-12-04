// =========================================================
// VERIFICAR CERTIFICADO (protótipo)
// Na versão final, a busca será feita no banco de dados.
// =========================================================

// Certificados de exemplo (dados fictícios).
const certificados = [
    {
        codigo: "WT-2026-CS1-A4F7",
        nome: "Juliana Souza",
        trilha: "Criando sites (com e sem IA) · Iniciante",
        horas: 12,
        data: "15/08/2026"
    },
    {
        codigo: "WT-2026-PP1-B2C9",
        nome: "Mariana Lima",
        trilha: "Primeiros passos em programação · Iniciante",
        horas: 10,
        data: "02/09/2026"
    }
];

document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("cert-form");
    const campo = document.getElementById("cert-codigo");
    const valido = document.getElementById("cert-valido");
    const invalido = document.getElementById("cert-invalido");

    if (!form) return;

    form.addEventListener("submit", evento => {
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

        // Procura o código na lista.
        const encontrado = certificados.find(cert => cert.codigo === codigo);

        if (encontrado) {
            document.getElementById("cert-nome").textContent = encontrado.nome;
            document.getElementById("cert-trilha").textContent = encontrado.trilha;
            document.getElementById("cert-horas").textContent = encontrado.horas + " horas";
            document.getElementById("cert-data").textContent = encontrado.data;
            valido.hidden = false;
            valido.focus();
        } else {
            invalido.hidden = false;
            invalido.focus();
        }
    });
});
