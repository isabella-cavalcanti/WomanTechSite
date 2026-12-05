// =========================================================
// PAINEL — aba "Vagas" (Portal de carreira, parte 1: sem IA)
// Cadastrar vaga, aprovar, descartar e apagar.
// Quem pode: admin ou quem tem a permissão "Aprovar vagas".
// Depois da migração, o robô de IA vai colocar vagas aqui como "pendente".
// =========================================================

document.addEventListener("admin-pronto", evento => {
    const eu = evento.detail;
    const form = document.getElementById("form-vaga");
    const status = document.getElementById("vaga-status");
    const lista = document.getElementById("lista-vagas");
    const filtro = document.getElementById("vaga-filtro");
    const resumo = document.getElementById("vagas-resumo");

    const NIVEL_VAGA = { aprendiz: "Aprendiz", estagio: "Estágio", junior: "Júnior", pleno: "Pleno", senior: "Sênior" };
    const MODALIDADE_VAGA = { remoto: "Remoto", hibrido: "Híbrido", presencial: "Presencial" };

    function mostrarStatus(texto, ok) {
        status.textContent = texto;
        status.classList.toggle("is-error", !ok);
        status.hidden = false;
    }

    if (!Auth.configurado || !Auth.pode(eu, { permissao: "aprovar_vagas" })) {
        form.querySelectorAll("button").forEach(b => b.disabled = true);
        mostrarStatus(Auth.configurado
            ? "Você não tem a permissão Aprovar vagas."
            : "Esta aba precisa do Supabase conectado (js/config.js).", false);
        return;
    }

    const sb = Auth.sb;

    // ---------- Cadastrar ----------
    async function salvar(situacao) {
        const titulo = document.getElementById("vaga-titulo");
        const empresa = document.getElementById("vaga-empresa");
        const link = document.getElementById("vaga-link");
        const prazo = document.getElementById("vaga-prazo");
        const hoje = new Date().toLocaleDateString("sv");

        const erros = validarCampos([
            { campo: titulo, regra: v => v.length >= 3, mensagem: "Escreva o cargo (pelo menos 3 letras)." },
            { campo: empresa, regra: v => v.length >= 2, mensagem: "Escreva o nome da empresa." },
            { campo: link, regra: v => /^https:\/\/\S+$/.test(v), mensagem: "Cole o link oficial, começando com https://" },
            { campo: prazo, regra: v => v !== "" && v >= hoje, mensagem: "Escolha uma data de hoje em diante." }
        ]);
        if (erros > 0) return;

        const { error } = await sb.from("vagas").insert({
            titulo: titulo.value.trim(),
            empresa: empresa.value.trim(),
            nivel: document.getElementById("vaga-nivel").value,
            area: document.getElementById("vaga-area").value,
            modalidade: document.getElementById("vaga-modalidade").value,
            local: document.getElementById("vaga-local").value.trim(),
            link: link.value.trim(),
            prazo: prazo.value,
            descricao: document.getElementById("vaga-descricao").value.trim(),
            afirmativa: document.getElementById("vaga-afirmativa").checked,
            status: situacao
        });

        if (error) {
            mostrarStatus("Não consegui salvar a vaga: " + error.message, false);
            return;
        }

        form.reset();
        document.getElementById("vaga-nivel").value = "estagio";
        mostrarStatus(situacao === "aprovada"
            ? "Vaga publicada! Ela já aparece no Portal de carreira."
            : "Vaga salva para revisar depois.", true);
        filtro.value = situacao;
        carregar();
    }

    form.addEventListener("submit", e => { e.preventDefault(); salvar("aprovada"); });
    document.getElementById("vaga-pendente").addEventListener("click", () => salvar("pendente"));

    // ---------- Lista ----------
    async function mudar(id, novoStatus) {
        const { error } = await sb.from("vagas").update({ status: novoStatus }).eq("id", id);
        if (error) alert("Não consegui mudar a vaga: " + error.message);
        carregar();
    }

    async function apagar(id) {
        const { error } = await sb.from("vagas").delete().eq("id", id);
        if (error) alert("Não consegui apagar: " + error.message);
        carregar();
    }

    function botao(texto, classe, acao) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = classe;
        b.textContent = texto;
        b.addEventListener("click", acao);
        return b;
    }

    async function carregar() {
        lista.innerHTML = "";
        resumo.textContent = "Carregando...";

        const { data, error } = await sb.from("vagas")
            .select("*")
            .eq("status", filtro.value)
            .order("prazo");

        if (error) {
            resumo.textContent = "Não consegui carregar as vagas. Confira se o setup.sql novo foi rodado.";
            return;
        }

        const hoje = new Date().toLocaleDateString("sv");
        resumo.textContent = data.length
            ? `${data.length} ${data.length === 1 ? "vaga" : "vagas"}`
            : "Nenhuma vaga aqui.";

        data.forEach(v => {
            const item = document.createElement("li");
            item.className = "vaga-admin";

            const vencida = v.prazo < hoje;
            item.innerHTML = `
                <div>
                    <strong>${escapar(v.titulo)}</strong>
                    <small>${escapar(v.empresa)} · ${NIVEL_VAGA[v.nivel]} · ${MODALIDADE_VAGA[v.modalidade]}${v.local ? " · " + escapar(v.local) : ""}</small>
                    <small class="${vencida ? "vaga-vencida" : ""}">Até ${new Date(v.prazo + "T00:00:00").toLocaleDateString("pt-BR")}${vencida ? " (vencida — não aparece no site)" : ""}
                        ${v.origem && v.origem !== "manual" ? " · encontrada pelo robô" : ""}</small>
                    <a href="${escapar(v.link)}" target="_blank" rel="noopener noreferrer">Conferir o link oficial</a>
                </div>`;

            const acoes = document.createElement("div");
            acoes.className = "lesson-acoes";

            if (v.status !== "aprovada") acoes.appendChild(botao("Aprovar", "link-mini", () => mudar(v.id, "aprovada")));
            if (v.status !== "descartada") acoes.appendChild(botao("Descartar", "link-mini", () => mudar(v.id, "descartada")));
            if (v.status === "aprovada") acoes.appendChild(botao("Voltar para revisão", "link-mini", () => mudar(v.id, "pendente")));

            // Apagar pede dois cliques para evitar acidente
            const apagarBtn = botao("Apagar", "link-mini link-mini--perigo", () => {
                if (apagarBtn.dataset.confirmar) apagar(v.id);
                else {
                    apagarBtn.dataset.confirmar = "1";
                    apagarBtn.textContent = "Clique de novo para apagar";
                }
            });
            acoes.appendChild(apagarBtn);

            item.appendChild(acoes);
            lista.appendChild(item);
        });
    }

    filtro.addEventListener("change", carregar);
    carregar();
});
