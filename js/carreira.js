// =============================================================
// Portal de carreira: lê as vagas APROVADAS do banco e filtra na tela.
// Só aparecem vagas com prazo em dia (o banco já esconde as vencidas).
// =============================================================

const NOMES_NIVEL = { aprendiz: "Aprendiz", estagio: "Estágio", junior: "Júnior", pleno: "Pleno", senior: "Sênior" };
const NOMES_AREA = { dev: "Dev", dados: "Dados", infra: "Infra", seguranca: "Segurança", ux: "UX", produto: "Produto", suporte: "Suporte" };
const NOMES_MODALIDADE = { remoto: "Remoto", hibrido: "Híbrido", presencial: "Presencial" };
const ICONES_AREA = {
    dev: "code-2",
    dados: "bar-chart-3",
    infra: "server",
    seguranca: "shield-check",
    ux: "pen-tool",
    produto: "layers",
    suporte: "headphones"
};
const ORDEM_NIVEL = { aprendiz: 1, estagio: 2, junior: 3, pleno: 4, senior: 5 };

let vagas = [];

function dataBR(texto) {
    return new Date(texto + "T00:00:00").toLocaleDateString("pt-BR");
}

function marcados(seletor) {
    return [...document.querySelectorAll(seletor)].filter(c => c.checked).map(c => c.value);
}

function ehFavorita(id) {
    try { return localStorage.getItem("womantech-fav:" + id) === "1"; } catch (e) { return false; }
}

function cartaoVaga(v) {
    const fav = ehFavorita(v.id);
    const local = v.local ? ` <span>•</span> ${escapar(v.local)}` : "";
    const afirmativa = v.afirmativa ? `<span class="affirmative-badge">Vaga afirmativa</span>` : "";

    return `
        <article class="job-card">
            <div class="job-icon" aria-hidden="true"><i data-lucide="${ICONES_AREA[v.area] || "briefcase"}" width="20" height="20"></i></div>
            <div class="job-main">
                <h3>${escapar(v.titulo)}</h3>
                <p class="job-company">${escapar(v.empresa)} <span>•</span> ${NOMES_MODALIDADE[v.modalidade]}${local} <span>•</span> ${NOMES_AREA[v.area]}</p>
                ${v.descricao ? `<p class="job-desc">${escapar(v.descricao)}</p>` : ""}
                <div class="job-tags"><span class="job-level">${NOMES_NIVEL[v.nivel]}</span>${afirmativa}</div>
            </div>
            <div class="job-side">
                <span class="job-deadline">Até ${dataBR(v.prazo)}</span>
                <div class="job-actions">
                    <button class="save-job ${fav ? "is-saved" : ""}" type="button" data-id="${v.id}"
                        aria-label="${fav ? "Remover" : "Salvar"} ${escapar(v.titulo)} ${fav ? "dos" : "nos"} favoritos"
                        aria-pressed="${fav}"><i data-lucide="heart" width="18" height="18" aria-hidden="true"></i></button>
                    <a class="button button--small button--primary" href="${escapar(v.link)}" target="_blank" rel="noopener noreferrer">
                        Candidatar-se <span class="visually-hidden">(abre o site da empresa)</span></a>
                </div>
            </div>
        </article>`;
}

function filtrar() {
    const busca = document.getElementById("career-search").value.trim().toLowerCase();
    const cidade = document.getElementById("career-city").value.trim().toLowerCase();
    const niveis = marcados("[data-career-level]");
    const areas = marcados("[data-career-area]");
    const modalidades = marcados("[data-career-modality]");
    const soAfirmativas = document.getElementById("career-affirmative").checked;
    const ordem = document.getElementById("career-sort").value;

    let lista = vagas.filter(v => {
        const texto = `${v.titulo} ${v.empresa} ${v.descricao} ${v.local}`.toLowerCase();
        return texto.includes(busca)
            && v.local.toLowerCase().includes(cidade)
            && (!niveis.length || niveis.includes(v.nivel))
            && (!areas.length || areas.includes(v.area))
            && (!modalidades.length || modalidades.includes(v.modalidade))
            && (!soAfirmativas || v.afirmativa);
    });

    if (ordem === "title") lista.sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"));
    else if (ordem === "level") lista.sort((a, b) => ORDEM_NIVEL[a.nivel] - ORDEM_NIVEL[b.nivel]);
    else lista.sort((a, b) => a.prazo.localeCompare(b.prazo));

    document.getElementById("career-list").innerHTML = lista.map(cartaoVaga).join("");
    document.getElementById("career-result-count").textContent =
        lista.length === 1 ? "1 vaga aberta" : `${lista.length} vagas abertas`;

    const vazio = document.getElementById("career-empty");
    vazio.hidden = lista.length > 0;
    vazio.textContent = vagas.length
        ? "Nenhuma vaga corresponde aos filtros selecionados."
        : "Ainda não há vagas abertas. Volte em breve!";
}

async function carregarVagas() {
    const listaEl = document.getElementById("career-list");

    if (!supabaseConfigurado()) {
        listaEl.innerHTML = "";
        filtrar();
        return;
    }

    const { data, error } = await Auth.sb
        .from("vagas")
        .select("id, titulo, empresa, nivel, area, modalidade, local, descricao, link, prazo, afirmativa")
        .eq("status", "aprovada")
        .order("prazo");

    listaEl.removeAttribute("aria-busy");

    if (error) {
        listaEl.innerHTML = `<p class="career-loading">Não foi possível carregar as vagas agora. Tente de novo mais tarde.</p>`;
        return;
    }

    vagas = data;
    filtrar();
}

document.addEventListener("DOMContentLoaded", () => {
    const campos = document.querySelectorAll(
        "#career-search, #career-city, #career-affirmative, #career-sort, " +
        "[data-career-level], [data-career-area], [data-career-modality]"
    );
    campos.forEach(c => {
        c.addEventListener("input", filtrar);
        c.addEventListener("change", filtrar);
    });

    document.getElementById("career-reset").addEventListener("click", () => {
        document.getElementById("career-search").value = "";
        document.getElementById("career-city").value = "";
        document.getElementById("career-sort").value = "deadline";
        document.querySelectorAll(".career-filters input[type=checkbox]").forEach(c => c.checked = false);
        filtrar();
    });

    // Favoritos ficam guardados neste navegador
    document.getElementById("career-list").addEventListener("click", e => {
        const botao = e.target.closest(".save-job");
        if (!botao) return;

        const salvar = botao.getAttribute("aria-pressed") !== "true";
        try {
            if (salvar) localStorage.setItem("womantech-fav:" + botao.dataset.id, "1");
            else localStorage.removeItem("womantech-fav:" + botao.dataset.id);
        } catch (erro) { /* navegador sem armazenamento: só não salva */ }

        botao.setAttribute("aria-pressed", String(salvar));
        const titulo = botao.closest(".job-card").querySelector("h3").textContent;
        botao.setAttribute("aria-label", `${salvar ? "Remover" : "Salvar"} ${titulo} ${salvar ? "dos" : "nos"} favoritos`);
        botao.classList.toggle("is-saved", salvar);
        document.getElementById("career-feedback").textContent =
            salvar ? "Vaga salva nos favoritos deste navegador." : "Vaga removida dos favoritos.";
    });

    carregarVagas();
});
