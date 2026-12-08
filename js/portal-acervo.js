// =========================================================
// PORTAL — aba "Acervo"
// Tudo o que o projeto já produziu: slides, e-books, vídeos, documentos.
// Os arquivos ficam no Drive; aqui guardamos só o link.
// Toda integrante pode adicionar; quem adicionou (ou admin) pode apagar.
// =========================================================

document.addEventListener("portal-pronto", () => {
    const sb = Auth.sb;
    const form = document.getElementById("form-acervo");
    const grade = document.getElementById("lista-acervo");
    const busca = document.getElementById("acervo-busca");
    const tipo = document.getElementById("acervo-tipo");
    const NOMES_TIPO = { slides: "Slides", ebook: "E-book", video: "Vídeo", documento: "Documento", imagem: "Imagem", outro: "Outro" };
    const ICONES_TIPO = {
        slides: "presentation",
        ebook: "book-open",
        video: "play-circle",
        documento: "file-text",
        imagem: "image",
        outro: "folder"
    };
    let itens = [];

    document.getElementById("acervo-semestre").value = semestreAtual();

    document.getElementById("btn-novo-acervo").addEventListener("click", () => {
        form.hidden = !form.hidden;
        if (!form.hidden) document.getElementById("acervo-titulo").focus();
    });

    form.addEventListener("submit", async e => {
        e.preventDefault();
        const titulo = document.getElementById("acervo-titulo");
        const link = document.getElementById("acervo-link");
        const semestre = document.getElementById("acervo-semestre");

        const erros = validarCampos([
            { campo: titulo, regra: v => v.length >= 3, mensagem: "Escreva o título." },
            { campo: semestre, regra: v => v === "" || /^\d{4}\/[12]$/.test(v), mensagem: "Use o formato 2026/2." },
            { campo: link, regra: v => /^https:\/\/\S+$/.test(v), mensagem: "Cole o link começando com https://" }
        ]);
        if (erros > 0) return;

        const { error } = await sb.from("acervo").insert({
            titulo: titulo.value.trim(),
            tipo: document.getElementById("acervo-novo-tipo").value,
            link: link.value.trim(),
            semestre: semestre.value.trim() || null,
            grupo: Portal.grupo,
            descricao: document.getElementById("acervo-descricao").value.trim()
        });

        if (error) {
            mostrarErro(link, "Não consegui salvar agora. Tente de novo.");
            return;
        }

        form.reset();
        document.getElementById("acervo-semestre").value = semestreAtual();
        form.hidden = true;
        carregar();
    });

    function desenhar() {
        const texto = busca.value.trim().toLowerCase();
        const lista = itens.filter(item =>
            (!tipo.value || item.tipo === tipo.value) &&
            `${item.titulo} ${item.descricao} ${item.grupo || ""}`.toLowerCase().includes(texto));

        grade.innerHTML = "";
        if (!lista.length) {
            grade.innerHTML = `<p class="portal-vazio">${itens.length ? "Nada encontrado com esse filtro." : "O acervo ainda está vazio. Adicione o primeiro material!"}</p>`;
            return;
        }

        lista.forEach(item => {
            const card = document.createElement("article");
            card.className = "wt-card acervo-item";
            card.innerHTML = `
                <span class="acervo-icone" aria-hidden="true"><i data-lucide="${ICONES_TIPO[item.tipo] || "folder"}" width="20" height="20"></i></span>
                <div>
                    <small>${NOMES_TIPO[item.tipo]}${item.semestre ? " · " + escapar(item.semestre) : ""}${item.grupo ? " · " + escapar(item.grupo) : ""}</small>
                    <h3><a href="${escapar(item.link)}" target="_blank" rel="noopener noreferrer">${escapar(item.titulo)}</a></h3>
                    ${item.descricao ? `<p>${escapar(item.descricao)}</p>` : ""}
                </div>`;

            if (item.criado_por === Portal.eu.user_id || Portal.ehAdmin) {
                const apagar = document.createElement("button");
                apagar.type = "button";
                apagar.className = "link-mini link-mini--perigo";
                apagar.textContent = "Apagar";
                apagar.addEventListener("click", async () => {
                    if (!apagar.dataset.confirmar) {
                        apagar.dataset.confirmar = "1";
                        apagar.textContent = "Clique de novo";
                        return;
                    }
                    await sb.from("acervo").delete().eq("id", item.id);
                    carregar();
                });
                card.appendChild(apagar);
            }
            grade.appendChild(card);
        });
    }

    async function carregar() {
        const { data, error } = await sb.from("acervo").select("*").order("criado_em", { ascending: false });
        if (error) {
            grade.innerHTML = "<p>Não consegui carregar o acervo.</p>";
            return;
        }
        itens = data;
        desenhar();
    }

    busca.addEventListener("input", desenhar);
    tipo.addEventListener("change", desenhar);
    carregar();
});
