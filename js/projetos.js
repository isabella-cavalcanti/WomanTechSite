// =============================================================
// PROJETOS & EVENTOS
// 1) Busca no banco os projetos publicados pelo site (página publicar-projetos.html)
// 2) Junta com os cards que já estão no HTML (histórico do projeto)
// 3) Filtra por semestre e por tipo
// =============================================================

const NOMES_TIPO_PROJETO = { oficina: "Oficina", evento: "Evento", visita: "Visita técnica", material: "Material educativo" };
const ICONES_TIPO_PROJETO = {
    oficina: "monitor",
    evento: "calendar-days",
    visita: "building-2",
    material: "book-open"
};
let semestreEscolhido = "all";

function cardProjeto(p) {
    const card = document.createElement("article");
    card.className = "project-card";
    card.dataset.projectSemester = p.semestre;
    card.dataset.projectType = p.tipo;

    const visual = p.foto_url
        ? `<div class="project-visual project-visual--foto"><img src="${escapar(p.foto_url)}" alt="Foto: ${escapar(p.titulo)}" loading="lazy"></div>`
        : `<div class="project-visual project-visual--plum" role="img" aria-label="${escapar(p.titulo)}">
               <span class="project-visual-icon" aria-hidden="true"><i data-lucide="${ICONES_TIPO_PROJETO[p.tipo] || "sparkles"}" width="28" height="28"></i></span></div>`;

    card.innerHTML = `${visual}
        <div class="project-card-body"><span class="semester-badge">${escapar(p.semestre)}</span>
            <h2>${escapar(p.titulo)}</h2>
            <p>${escapar(p.descricao)}</p>
            <span class="event-meta">${NOMES_TIPO_PROJETO[p.tipo] || escapar(p.tipo)}</span>
            ${p.link ? `<a class="project-link" href="${escapar(p.link)}" target="_blank" rel="noopener noreferrer">Ver mais</a>` : ""}
        </div>`;
    return card;
}

// Garante que existe um botão de semestre para cada semestre dos projetos novos
function criarBotaoSemestre(semestre) {
    const lista = document.querySelector(".semester-list");
    if (lista.querySelector(`[data-project-semester="${semestre}"]`)) return;

    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "semester-filter";
    botao.dataset.projectSemester = semestre;
    botao.setAttribute("aria-pressed", "false");
    botao.textContent = semestre;

    // Coloca na ordem (mais novo primeiro), depois de "Todos os semestres"
    const depois = [...lista.querySelectorAll("[data-project-semester]")]
        .find(b => b.dataset.projectSemester !== "all" && b.dataset.projectSemester < semestre);
    lista.insertBefore(botao, depois || null);
}

function filtrarProjetos() {
    const tipos = [...document.querySelectorAll("[data-project-type]")].filter(c => c.checked).map(c => c.value);
    const cards = [...document.querySelectorAll("#project-grid .project-card")];

    cards.forEach(card => {
        const semestreOk = semestreEscolhido === "all" || card.dataset.projectSemester === semestreEscolhido;
        card.hidden = !(semestreOk && tipos.includes(card.dataset.projectType));
    });

    const total = cards.filter(c => !c.hidden).length;
    document.getElementById("project-count").textContent = `${total} ${total === 1 ? "registro" : "registros"}`;
}

document.addEventListener("DOMContentLoaded", async () => {
    // Clique nos semestres (funciona também para botões criados depois)
    document.querySelector(".semester-list").addEventListener("click", e => {
        const botao = e.target.closest("[data-project-semester]");
        if (!botao) return;

        semestreEscolhido = botao.dataset.projectSemester;
        document.querySelectorAll("[data-project-semester]").forEach(b => {
            b.classList.toggle("is-active", b === botao);
            b.setAttribute("aria-pressed", String(b === botao));
        });
        filtrarProjetos();
    });

    document.querySelectorAll("[data-project-type]").forEach(c => c.addEventListener("change", filtrarProjetos));
    filtrarProjetos();

    if (!supabaseConfigurado()) return;

    const { data, error } = await Auth.sb.from("projetos")
        .select("*")
        .eq("publicado", true)
        .order("semestre", { ascending: false });

    if (error || !data || !data.length) return;

    // Os do banco entram antes dos antigos (são os mais recentes)
    const grade = document.getElementById("project-grid");
    [...data].reverse().forEach(p => {
        criarBotaoSemestre(p.semestre);
        grade.prepend(cardProjeto(p));
    });
    filtrarProjetos();
});
