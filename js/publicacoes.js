// =========================================================
// PUBLICAÇÕES
// As publicações ficam no arquivo publicacoes/publicacoes.json.
// Esse arquivo é gerado pelo Publicador (ferramenta que fica só
// no computador da coordenação, fora do site).
// =========================================================

document.addEventListener("DOMContentLoaded", async () => {
    const lista = document.getElementById("pub-list");
    const vazio = document.getElementById("pub-vazio");
    const contador = document.getElementById("pub-count");

    if (!lista) return;

    let publicacoes = [];
    let categoriaEscolhida = "todas";

    // Mostra a data no formato brasileiro: 2026-12-10 -> 10/12/2026
    function formatarData(texto) {
        const partes = texto.split("-");
        return `${partes[2]}/${partes[1]}/${partes[0]}`;
    }

    // Monta o card de uma publicação.
    // Usamos textContent para o texto não virar HTML.
    function criarCard(pub) {
        const card = document.createElement("article");
        card.className = "pub-card";

        if (pub.foto) {
            const img = document.createElement("img");
            img.src = pub.foto;
            img.alt = pub.descricaoFoto || "";
            img.loading = "lazy";
            card.appendChild(img);
        } else {
            card.classList.add("pub-card--sem-foto");
        }

        const corpo = document.createElement("div");
        corpo.className = "pub-body";

        const meta = document.createElement("div");
        meta.className = "pub-meta";
        const tag = document.createElement("span");
        tag.className = "pub-tag";
        tag.textContent = pub.categoria;
        const data = document.createElement("time");
        data.className = "pub-date";
        data.dateTime = pub.data;
        data.textContent = formatarData(pub.data);
        meta.append(tag, data);

        const titulo = document.createElement("h2");
        titulo.textContent = pub.titulo;

        const texto = document.createElement("p");
        texto.textContent = pub.texto;

        corpo.append(meta, titulo, texto);

        if (pub.link) {
            const link = document.createElement("a");
            link.className = "text-link";
            link.href = pub.link;
            link.target = "_blank";
            link.rel = "noopener";
            link.append(document.createTextNode("Saiba mais "));
            const seta = document.createElement("i");
            seta.dataset.lucide = "arrow-right";
            seta.setAttribute("width", "16");
            seta.setAttribute("height", "16");
            seta.setAttribute("aria-hidden", "true");
            link.appendChild(seta);
            corpo.appendChild(link);
        }

        card.appendChild(corpo);
        return card;
    }

    function mostrar() {
        lista.innerHTML = "";

        const filtradas = publicacoes.filter(pub =>
            categoriaEscolhida === "todas" || pub.categoria === categoriaEscolhida
        );

        filtradas.forEach(pub => lista.appendChild(criarCard(pub)));

        vazio.hidden = filtradas.length > 0;
        contador.textContent =
            `${filtradas.length} ${filtradas.length === 1 ? "publicação" : "publicações"}`;
    }

    // Filtros por categoria.
    document.querySelectorAll("[data-categoria]").forEach(botao => {
        botao.addEventListener("click", () => {
            categoriaEscolhida = botao.dataset.categoria;

            document.querySelectorAll("[data-categoria]").forEach(item => {
                const ativo = item === botao;
                item.classList.toggle("is-active", ativo);
                item.setAttribute("aria-pressed", String(ativo));
            });

            mostrar();
        });
    });

    // Carrega o arquivo com as publicações.
    try {
        const resposta = await fetch("publicacoes/publicacoes.json", { cache: "no-store" });
        if (!resposta.ok) throw new Error("Arquivo não encontrado");
        publicacoes = await resposta.json();

        // Mais recentes primeiro.
        publicacoes.sort((a, b) => b.data.localeCompare(a.data));
        mostrar();
    } catch (erro) {
        console.error(erro);
        vazio.textContent =
            "Não foi possível carregar as publicações. Se estiver abrindo o site no computador, use o Live Server do VS Code.";
        vazio.hidden = false;
    }
});
