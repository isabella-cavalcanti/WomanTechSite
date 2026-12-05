// =========================================================
// COMUNIDADE DE CARREIRA
// Qualquer conta: lê, pergunta e responde.
// Mentoras (permissão "Mentora de carreira") e admins: postam dicas e
// avisos, respondem com o selo de mentora e podem apagar posts.
// =========================================================

document.addEventListener("DOMContentLoaded", async () => {
    const eu = await Auth.exigir();
    if (!eu) return;

    document.getElementById("com-conteudo").hidden = false;

    const sb = Auth.sb;
    const ehMentora = Auth.pode(eu, { permissao: "mentora_carreira" });
    const form = document.getElementById("form-post");
    const lista = document.getElementById("lista-posts");
    const filtro = document.getElementById("com-filtro");
    const NOMES_TIPO = { pergunta: "Pergunta", dica: "Dica", aviso: "Aviso" };
    let posts = [];
    let respostas = [];

    // Quem não é mentora só pode perguntar
    if (!ehMentora) {
        document.querySelectorAll("#post-tipo [data-mentora]").forEach(op => op.remove());
    } else {
        document.getElementById("btn-novo-post").textContent = "+ Nova publicação";
    }

    document.getElementById("btn-novo-post").addEventListener("click", () => {
        form.hidden = !form.hidden;
        if (!form.hidden) document.getElementById("post-titulo").focus();
    });

    form.addEventListener("submit", async e => {
        e.preventDefault();
        const titulo = document.getElementById("post-titulo");
        const texto = document.getElementById("post-texto");

        const erros = validarCampos([
            { campo: titulo, regra: v => v.length >= 3, mensagem: "Escreva um título (pelo menos 3 letras)." },
            { campo: texto, regra: v => v.length >= 3, mensagem: "Escreva o texto." }
        ]);
        if (erros > 0) return;

        const { error } = await sb.from("comunidade_posts").insert({
            tipo: document.getElementById("post-tipo").value,
            titulo: titulo.value.trim(),
            texto: texto.value.trim()
        });

        if (error) {
            mostrarErro(texto, "Não consegui publicar agora. Tente de novo.");
            return;
        }
        form.reset();
        form.hidden = true;
        carregar();
    });

    function podeApagar(item) {
        return item.autor === eu.user_id || ehMentora;
    }

    function botaoApagar(tabela, id, texto) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "link-mini link-mini--perigo";
        b.textContent = texto;
        b.addEventListener("click", async () => {
            if (!b.dataset.confirmar) {
                b.dataset.confirmar = "1";
                b.textContent = "Clique de novo para apagar";
                return;
            }
            await sb.from(tabela).delete().eq("id", id);
            carregar();
        });
        return b;
    }

    function desenhar() {
        const mostrar = posts.filter(p => !filtro.value || p.tipo === filtro.value);
        lista.innerHTML = "";

        if (!mostrar.length) {
            lista.innerHTML = `<p class="portal-vazio">${posts.length ? "Nada com esse filtro." : "Ninguém publicou ainda. Que tal fazer a primeira pergunta?"}</p>`;
            return;
        }

        mostrar.forEach(post => {
            const card = document.createElement("article");
            card.className = "wt-card portal-item";
            const doPost = respostas.filter(r => r.post_id === post.id);

            card.innerHTML = `
                <div class="portal-item__topo">
                    <span class="portal-status ${post.tipo === "dica" ? "portal-status--ok" : post.tipo === "aviso" ? "portal-status--alerta" : "portal-status--info"}">${NOMES_TIPO[post.tipo]}</span>
                    <small>${escapar(post.autor_nome || "Alguém")} · ${new Date(post.criado_em).toLocaleDateString("pt-BR")}</small>
                </div>
                <h3>${escapar(post.titulo)}</h3>
                <p class="portal-texto">${escapar(post.texto)}</p>`;

            if (podeApagar(post)) card.appendChild(botaoApagar("comunidade_posts", post.id, "Apagar publicação"));

            // Respostas
            const det = document.createElement("details");
            if (doPost.length) det.open = true;
            det.innerHTML = `<summary>${doPost.length} ${doPost.length === 1 ? "resposta" : "respostas"}</summary>`;
            const ul = document.createElement("ul");
            ul.className = "portal-entregas";

            doPost.forEach(r => {
                const li = document.createElement("li");
                li.innerHTML = `<div><strong>${escapar(r.autor_nome || "Alguém")}</strong>
                    ${r.mentora ? '<span class="portal-status portal-status--ok">Mentora</span>' : ""}
                    <small>${new Date(r.criado_em).toLocaleDateString("pt-BR")}</small></div>
                    <p class="portal-texto">${escapar(r.texto)}</p>`;
                if (podeApagar(r)) li.appendChild(botaoApagar("comunidade_respostas", r.id, "Apagar"));
                ul.appendChild(li);
            });

            // Formulário de resposta
            const f = document.createElement("form");
            f.className = "portal-entrega";
            f.noValidate = true;
            const idCampo = "resp-" + post.id;
            f.innerHTML = `
                <label for="${idCampo}">Responder</label>
                <textarea class="wt-input" id="${idCampo}" rows="2" maxlength="2000" aria-describedby="${idCampo}-erro"></textarea>
                <p class="field-error" id="${idCampo}-erro" hidden></p>
                <button class="button button--primary button--small" type="submit">Enviar resposta</button>`;

            f.addEventListener("submit", async ev => {
                ev.preventDefault();
                const campo = f.querySelector("textarea");
                const erros = validarCampos([{ campo, regra: v => v.length >= 2, mensagem: "Escreva a resposta." }]);
                if (erros > 0) return;

                const { error } = await sb.from("comunidade_respostas").insert({
                    post_id: post.id,
                    texto: campo.value.trim(),
                    mentora: ehMentora
                });
                if (error) mostrarErro(campo, "Não consegui enviar agora.");
                else carregar();
            });

            det.append(ul, f);
            card.appendChild(det);
            lista.appendChild(card);
        });
    }

    async function carregar() {
        const r1 = await sb.from("comunidade_posts").select("*").order("criado_em", { ascending: false });
        const r2 = await sb.from("comunidade_respostas").select("*").order("criado_em");

        if (r1.error) {
            lista.innerHTML = "<p>Não consegui carregar a comunidade.</p>";
            return;
        }
        posts = r1.data;
        respostas = r2.data || [];
        desenhar();
    }

    filtro.addEventListener("change", desenhar);
    carregar();
});
