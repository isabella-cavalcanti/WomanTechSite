// =========================================================
// PAINEL DA COORDENAÇÃO — aba "Aulas e trilhas"
// Cria trilhas (cursos) e aulas (vídeo do YouTube + material no Drive).
// Quem pode: admin ou quem tem a permissão "Postar aulas".
// =========================================================

document.addEventListener("admin-pronto", () => {
    const sb = Auth.sb;
    const NOMES_NIVEL = { iniciante: "Iniciante", intermediario: "Intermediário", avancado: "Avançado" };

    const selTrilha = document.getElementById("aula-trilha");
    const boxNovaTrilha = document.getElementById("box-nova-trilha");
    const lista = document.getElementById("lista-aulas");
    const status = document.getElementById("aula-status");
    const form = document.getElementById("form-aula");

    let trilhas = [];
    let editandoId = null;

    function mostrarStatus(texto, ok) {
        status.textContent = texto;
        status.classList.toggle("is-error", !ok);
        status.hidden = false;
    }

    // ---------- Carrega trilhas nos dois <select> (Aulas e Montar prova) ----------
    async function carregarTrilhas(selecionar) {
        const { data } = await sb.from("trilhas").select("*").order("criada_em");
        trilhas = data || [];

        const provaTrilha = document.getElementById("prova-trilha");
        [selTrilha, provaTrilha].forEach(sel => {
            if (!sel) return;
            const antes = selecionar || sel.value;
            sel.innerHTML = trilhas.length
                ? trilhas.map(t => `<option value="${t.id}">${escapar(t.nome)}</option>`).join("")
                : `<option value="">Crie uma trilha primeiro →</option>`;
            if (antes && trilhas.some(t => t.id === antes)) sel.value = antes;
        });

        carregarAulas();
    }

    // ---------- Criar trilha ----------
    document.getElementById("btn-nova-trilha").addEventListener("click", () => {
        boxNovaTrilha.hidden = !boxNovaTrilha.hidden;
        if (!boxNovaTrilha.hidden) document.getElementById("trilha-nome").focus();
    });

    document.getElementById("btn-salvar-trilha").addEventListener("click", async () => {
        const nome = document.getElementById("trilha-nome");
        const desc = document.getElementById("trilha-desc");
        if (nome.value.trim().length < 2) {
            mostrarErro(nome, "Digite o nome da trilha.");
            return;
        }
        mostrarErro(nome, "");

        const { data, error } = await sb.from("trilhas").insert({
            nome: nome.value.trim(),
            descricao: desc.value.trim()
        }).select().single();

        if (error) {
            mostrarErro(nome, "Não consegui criar a trilha.");
            return;
        }

        nome.value = "";
        desc.value = "";
        boxNovaTrilha.hidden = true;
        await carregarTrilhas(data.id);
        document.dispatchEvent(new CustomEvent("trilhas-mudaram"));
    });

    // ---------- Lista de aulas da trilha ----------
    async function carregarAulas() {
        const trilhaId = selTrilha.value;
        document.getElementById("titulo-aulas-trilha").textContent =
            trilhas.find(t => t.id === trilhaId)?.nome || "Aulas da trilha";

        if (!trilhaId) {
            lista.innerHTML = "<li>Crie uma trilha clicando em “+ Nova trilha”.</li>";
            return;
        }

        const { data, error } = await sb.from("aulas").select("*")
            .eq("trilha_id", trilhaId).order("criada_em");

        if (error) {
            lista.innerHTML = "<li>Não consegui carregar as aulas.</li>";
            return;
        }
        if (!data.length) {
            lista.innerHTML = "<li>Nenhuma aula nesta trilha ainda.</li>";
            return;
        }

        lista.innerHTML = "";
        data.forEach(a => {
            const li = document.createElement("li");
            li.innerHTML = `<span><strong>${escapar(a.titulo)}</strong>
                <small>${NOMES_NIVEL[a.nivel]} · ${a.publicada ? "Publicada" : "Rascunho"}</small></span>`;

            const acoes = document.createElement("div");
            acoes.className = "lesson-acoes";

            const editar = document.createElement("button");
            editar.type = "button";
            editar.className = "link-mini";
            editar.textContent = "Editar";
            editar.addEventListener("click", () => preencherEdicao(a));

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
                await sb.from("aulas").delete().eq("id", a.id);
                carregarAulas();
            });

            acoes.append(editar, apagar);
            li.appendChild(acoes);
            lista.appendChild(li);
        });
    }

    function preencherEdicao(a) {
        editandoId = a.id;
        document.getElementById("aula-titulo").value = a.titulo;
        document.getElementById("aula-nivel").value = a.nivel;
        document.getElementById("aula-video").value = a.video_url || "";
        document.getElementById("aula-material").value = a.material_url || "";
        document.getElementById("aula-descricao").value = a.descricao || "";
        document.getElementById("aula-publicada").checked = a.publicada;
        document.getElementById("aula-salvar").textContent = "Salvar alterações";
        document.getElementById("aula-cancelar").hidden = false;
        form.scrollIntoView({ behavior: "smooth" });
    }

    function limparFormulario() {
        editandoId = null;
        form.reset();
        document.getElementById("aula-publicada").checked = true;
        document.getElementById("aula-salvar").textContent = "Salvar aula";
        document.getElementById("aula-cancelar").hidden = true;
    }

    document.getElementById("aula-cancelar").addEventListener("click", limparFormulario);
    selTrilha.addEventListener("change", () => {
        limparFormulario();
        carregarAulas();
    });

    // ---------- Salvar aula ----------
    form.addEventListener("submit", async e => {
        e.preventDefault();
        status.hidden = true;

        const titulo = document.getElementById("aula-titulo");
        const video = document.getElementById("aula-video");
        const material = document.getElementById("aula-material");
        const btnSalvar = document.getElementById("aula-salvar");

        const linkOk = v => v === "" || /^https:\/\/\S+$/.test(v);
        const erros = validarCampos([
            { campo: selTrilha, regra: v => v !== "", mensagem: "Crie ou escolha uma trilha." },
            { campo: titulo, regra: v => v.length >= 3, mensagem: "Escreva o título da aula." },
            { campo: video, regra: linkOk, mensagem: "O link do vídeo precisa começar com https://" },
            { campo: material, regra: linkOk, mensagem: "O link do material precisa começar com https://" }
        ]);
        if (erros > 0) return;

        btnSalvar.disabled = true;

        try {
            const dados = {
                trilha_id: selTrilha.value,
                titulo: titulo.value.trim(),
                nivel: document.getElementById("aula-nivel").value,
                video_url: video.value.trim() || null,
                material_url: material.value.trim() || null,
                descricao: document.getElementById("aula-descricao").value.trim(),
                publicada: document.getElementById("aula-publicada").checked
            };

            const { error } = editandoId
                ? await sb.from("aulas").update(dados).eq("id", editandoId)
                : await sb.from("aulas").insert(dados);

            if (error) {
                mostrarStatus("Não consegui salvar a aula: " + error.message, false);
                return;
            }

            mostrarStatus(editandoId ? "Aula atualizada!" : "Aula salva!", true);
            limparFormulario();
            carregarAulas();
        } finally {
            btnSalvar.disabled = false;
        }
    });

    carregarTrilhas();
});