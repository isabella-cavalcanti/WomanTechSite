// =============================================================
// CURSOS — lista as trilhas que têm aulas publicadas
// A lista é pública (qualquer pessoa vê); para assistir, precisa de conta.
// =============================================================

const NOMES_NIVEL_CURSO = { iniciante: "Iniciante", intermediario: "Intermediário", avancado: "Avançado" };

document.addEventListener("DOMContentLoaded", async () => {
    if (!supabaseConfigurado()) return;

    const { data, error } = await Auth.sb.rpc("catalogo_cursos");
    if (error || !data || !data.length) return; // continua a mensagem "sendo preparados"

    const grade = document.getElementById("lista-cursos");
    const logada = !!(await Auth.perfil());

    if (logada) {
        document.querySelectorAll('.courses-banner__actions a[href="cadastro.html"]').forEach(link => {
            link.href = "area.html";
            link.textContent = "Minha área";
        });
    }

    data.forEach(trilha => {
        const ordem = ["iniciante", "intermediario", "avancado"];
        const niveis = ordem.filter(n => (trilha.niveis || []).includes(n));
        const link = "curso.html?t=" + trilha.id;

        const card = document.createElement("article");
        card.className = "course-card";
        card.innerHTML = `
            <div class="course-card__top">
                <span class="course-icon" aria-hidden="true">${escapar(trilha.nome[0].toUpperCase())}</span>
                <span class="lesson-count">${trilha.aulas} ${trilha.aulas === 1 ? "aula" : "aulas"}</span>
            </div>
            <h2>${escapar(trilha.nome)}</h2>
            <p>${escapar(trilha.descricao || "Trilha do WomanTech com aulas em vídeo, prova final e certificado.")}</p>
            <div class="level-list">${niveis.map(n => `<span>${NOMES_NIVEL_CURSO[n]}</span>`).join("")}</div>
            <div class="course-card__bottom">
                <span>Grátis · com certificado</span>
                <a href="${logada ? link : "entrar.html?volta=" + encodeURIComponent(link)}">${logada ? "Assistir" : "Entrar para assistir"} <i data-lucide="arrow-right" width="16" height="16" aria-hidden="true"></i></a>
            </div>`;
        grade.appendChild(card);
    });

    grade.hidden = false;
    document.getElementById("cursos-vazio").hidden = true;
});
