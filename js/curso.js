// =============================================================
// CURSO — assistir às aulas de uma trilha (curso.html?t=<id da trilha>)
// - vídeos do YouTube (não listados)
// - "Marcar como vista" guarda o progresso no banco
// - no fim, mostra a prova final (se estiver aberta) ou o certificado
// =============================================================

const ORDEM_NIVEIS = ["iniciante", "intermediario", "avancado"];
const NOMES_NIVEIS = { iniciante: "Iniciante", intermediario: "Intermediário", avancado: "Avançado" };

// Pega o código do vídeo de links como youtu.be/ABC, youtube.com/watch?v=ABC ou /shorts/ABC
function idDoYoutube(link) {
    const achou = (link || "").match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);
    return achou ? achou[1] : null;
}

document.addEventListener("DOMContentLoaded", async () => {
    const eu = await Auth.exigir();
    if (!eu) return;

    const sb = Auth.sb;
    const trilhaId = new URLSearchParams(location.search).get("t");
    const erro = document.getElementById("curso-erro");

    function falhar(texto) {
        document.getElementById("curso-titulo").textContent = "Curso não encontrado";
        erro.innerHTML = `<p class="portal-vazio">${texto} <a href="cursos.html">Voltar aos cursos</a></p>`;
        erro.hidden = false;
    }

    if (!trilhaId) return falhar("Escolha um curso na página de cursos.");

    const { data: trilha } = await sb.from("trilhas").select("*").eq("id", trilhaId).maybeSingle();
    if (!trilha) return falhar("Este curso não existe ou foi removido.");

    const { data: aulasBanco } = await sb.from("aulas").select("*")
        .eq("trilha_id", trilhaId).eq("publicada", true).order("criada_em");

    // Ordena: primeiro por nível, depois pela data em que foi postada
    const aulas = (aulasBanco || []).sort((a, b) =>
        ORDEM_NIVEIS.indexOf(a.nivel) - ORDEM_NIVEIS.indexOf(b.nivel));

    if (!aulas.length) return falhar("Este curso ainda não tem aulas publicadas.");

    document.title = trilha.nome + " | WomanTech";
    document.getElementById("curso-titulo").textContent = trilha.nome;
    document.getElementById("curso-trilha-bread").textContent = trilha.nome;
    document.getElementById("curso-descricao").textContent = trilha.descricao || "";
    document.getElementById("curso-conteudo").hidden = false;

    const { data: prog } = await sb.from("progresso").select("aula_id").eq("user_id", eu.user_id);
    const vistas = new Set((prog || []).map(p => p.aula_id));
    let atual = aulas.find(a => !vistas.has(a.id)) || aulas[0];

    // ---------- Aula aberta ----------
    function abrirAula(aula) {
        atual = aula;
        const id = idDoYoutube(aula.video_url);
        document.getElementById("curso-video").innerHTML = id
            ? `<iframe src="https://www.youtube-nocookie.com/embed/${id}" title="Vídeo: ${escapar(aula.titulo)}"
                 allow="accelerometer; encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="lazy"></iframe>`
            : `<p class="curso-sem-video">Esta aula não tem vídeo.</p>`;

        document.getElementById("aula-nivel").textContent = NOMES_NIVEIS[aula.nivel];
        document.getElementById("aula-titulo").textContent = aula.titulo;
        document.getElementById("aula-descricao").textContent = aula.descricao || "";

        const material = document.getElementById("aula-material");
        material.hidden = !aula.material_url;
        if (aula.material_url) material.href = aula.material_url;

        const botao = document.getElementById("btn-vista");
        botao.textContent = vistas.has(aula.id) ? "✓ Aula vista" : "Marcar como vista";
        botao.disabled = vistas.has(aula.id);

        desenharLista();
    }

    document.getElementById("btn-vista").addEventListener("click", async () => {
        const { error } = await sb.from("progresso").insert({ aula_id: atual.id });
        if (error && !String(error.message).includes("duplicate")) return;

        vistas.add(atual.id);
        const proxima = aulas.find(a => !vistas.has(a.id));
        abrirAula(proxima || atual);
        desenharProva();
    });

    // ---------- Lista lateral ----------
    function desenharLista() {
        const area = document.getElementById("lista-niveis");
        area.innerHTML = "";

        ORDEM_NIVEIS.forEach(nivel => {
            const doNivel = aulas.filter(a => a.nivel === nivel);
            if (!doNivel.length) return;

            const titulo = document.createElement("h3");
            titulo.className = "curso-nivel";
            titulo.textContent = NOMES_NIVEIS[nivel];
            const ol = document.createElement("ol");
            ol.className = "curso-aulas";

            doNivel.forEach(aula => {
                const li = document.createElement("li");
                const b = document.createElement("button");
                b.type = "button";
                b.className = (aula === atual ? "is-atual " : "") + (vistas.has(aula.id) ? "is-vista" : "");
                if (aula === atual) b.setAttribute("aria-current", "true");
                b.innerHTML = `<span aria-hidden="true">${vistas.has(aula.id) ? "✓" : "▶"}</span> ${escapar(aula.titulo)}
                    ${vistas.has(aula.id) ? '<span class="visually-hidden">(vista)</span>' : ""}`;
                b.addEventListener("click", () => abrirAula(aula));
                li.appendChild(b);
                ol.appendChild(li);
            });
            area.append(titulo, ol);
        });

        const total = aulas.length;
        const feitas = aulas.filter(a => vistas.has(a.id)).length;
        document.getElementById("progresso-num").textContent = feitas;
        document.getElementById("progresso-total").textContent = total;
        document.getElementById("progresso-fill").style.width = Math.round(feitas * 100 / total) + "%";
        document.getElementById("progresso-barra").setAttribute("aria-label", `${feitas} de ${total} aulas vistas`);
    }

    // ---------- Prova final / certificado ----------
    async function desenharProva() {
        const area = document.getElementById("curso-prova");
        const { data: cert } = await sb.from("certificados").select("codigo")
            .eq("user_id", eu.user_id).eq("trilha_id", trilhaId).maybeSingle();

        if (cert) {
            area.innerHTML = `<h2 class="curso-lateral__titulo">Certificado</h2>
                <p>Você foi aprovada nesta trilha! Código: <b>${escapar(cert.codigo)}</b></p>
                <a class="button button--primary button--small" href="certificados.html">Ver meu certificado</a>`;
            return;
        }

        const { data: regras } = await sb.from("provas").select("*").eq("trilha_id", trilhaId).maybeSingle();
        if (!regras || !regras.aberta) {
            area.innerHTML = `<h2 class="curso-lateral__titulo">Prova final</h2>
                <p class="admin-small">A prova desta trilha ainda não foi aberta. Enquanto isso, assista às aulas!</p>`;
            return;
        }

        const todasVistas = aulas.every(a => vistas.has(a.id));
        area.innerHTML = `<h2 class="curso-lateral__titulo">Prova final</h2>
            <p class="admin-small">${regras.num_questoes} questões · ${regras.tempo_min} minutos · nota mínima ${String(regras.nota_minima).replace(".", ",")} · ${regras.tentativas} tentativa(s)</p>
            ${todasVistas
                ? `<a class="button button--primary button--small" href="prova.html?t=${trilhaId}">Fazer a prova</a>`
                : `<p class="admin-small">Marque todas as aulas como vistas para liberar a prova.</p>`}`;
    }

    abrirAula(atual);
    desenharProva();
});
