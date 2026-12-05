// =========================================================
// PORTAL — aba "Tarefas e entregas"
// Team líder (e admin): cria tarefas para o grupo e avalia as entregas.
// Integrante: vê as tarefas do grupo e entrega o link do que fez.
// =========================================================

document.addEventListener("portal-pronto", () => {
    const sb = Auth.sb;
    const form = document.getElementById("form-tarefa");
    const lista = document.getElementById("lista-tarefas");
    const NOMES_AVALIACAO = { aprovada: "Aprovada", ajustar: "Pedir ajuste" };

    if (Portal.ehLider && Portal.grupo) form.hidden = false;

    // ---------- Criar tarefa (líder) ----------
    form.addEventListener("submit", async e => {
        e.preventDefault();
        const titulo = document.getElementById("tarefa-titulo");
        const prazo = document.getElementById("tarefa-prazo");

        const erros = validarCampos([
            { campo: titulo, regra: v => v.length >= 3, mensagem: "Escreva o título da tarefa." },
            { campo: prazo, regra: v => v !== "" && v >= hojeISO(), mensagem: "Escolha um prazo de hoje em diante." }
        ]);
        if (erros > 0) return;

        const { error } = await sb.from("tarefas").insert({
            grupo: Portal.grupo,
            titulo: titulo.value.trim(),
            descricao: document.getElementById("tarefa-descricao").value.trim(),
            prazo: prazo.value
        });

        if (error) {
            mostrarErro(titulo, "Não consegui criar a tarefa agora.");
            return;
        }
        form.reset();
        carregar();
    });

    // ---------- Situação de uma entrega ----------
    function situacao(tarefa, entrega) {
        if (entrega && entrega.avaliacao === "aprovada") return { texto: "Aprovada", classe: "ok" };
        if (entrega && entrega.avaliacao === "ajustar") return { texto: "Ajustar", classe: "alerta" };
        if (entrega) return { texto: "Entregue", classe: "info" };
        if (tarefa.prazo < hojeISO()) return { texto: "Atrasada", classe: "erro" };
        return { texto: "Pendente", classe: "" };
    }

    function selo(s) {
        return `<span class="portal-status portal-status--${s.classe}">${s.texto}</span>`;
    }

    // ---------- Visão da integrante ----------
    function cartaoIntegrante(tarefa, entrega) {
        const card = document.createElement("article");
        card.className = "wt-card portal-item";
        const s = situacao(tarefa, entrega);

        card.innerHTML = `
            <div class="portal-item__topo">${selo(s)}<small>Prazo: ${dataBR(tarefa.prazo)}</small></div>
            <h3>${escapar(tarefa.titulo)}</h3>
            ${tarefa.descricao ? `<p class="portal-texto">${escapar(tarefa.descricao)}</p>` : ""}
            ${entrega && entrega.feedback ? `<p class="portal-feedback"><b>Retorno da líder:</b> ${escapar(entrega.feedback)}</p>` : ""}`;

        // Formulário de entrega (some depois de aprovada)
        if (!entrega || entrega.avaliacao !== "aprovada") {
            const id = "entrega-" + tarefa.id;
            const f = document.createElement("form");
            f.className = "portal-entrega";
            f.noValidate = true;
            f.innerHTML = `
                <label for="${id}-link">Link do que você fez (GitHub, Drive, Figma...)</label>
                <input class="wt-input" id="${id}-link" type="url" placeholder="https://..." aria-describedby="${id}-link-erro">
                <p class="field-error" id="${id}-link-erro" hidden></p>
                <label for="${id}-coment">Comentário (opcional)</label>
                <input class="wt-input" id="${id}-coment" maxlength="1000">
                <button class="button button--primary button--small" type="submit">${entrega ? "Atualizar entrega" : "Entregar"}</button>`;

            const campoLink = f.querySelector("#" + id + "-link");
            const campoComent = f.querySelector("#" + id + "-coment");
            if (entrega) {
                campoLink.value = entrega.link || "";
                campoComent.value = entrega.comentario || "";
            }

            f.addEventListener("submit", async ev => {
                ev.preventDefault();
                const erros = validarCampos([
                    { campo: campoLink, regra: v => /^https:\/\/\S+$/.test(v), mensagem: "Cole um link começando com https://" }
                ]);
                if (erros > 0) return;

                const dados = { link: campoLink.value.trim(), comentario: campoComent.value.trim() };
                const { error } = entrega
                    ? await sb.from("entregas").update(Object.assign(dados, { avaliacao: null })).eq("id", entrega.id)
                    : await sb.from("entregas").insert(Object.assign(dados, { tarefa_id: tarefa.id }));

                if (error) mostrarErro(campoLink, "Não consegui salvar agora. Tente de novo.");
                else carregar();
            });
            card.appendChild(f);
        } else {
            const p = document.createElement("p");
            p.className = "portal-texto";
            p.innerHTML = `Sua entrega: <a href="${escapar(entrega.link)}" target="_blank" rel="noopener noreferrer">abrir link</a>`;
            card.appendChild(p);
        }
        return card;
    }

    // ---------- Visão da líder ----------
    function cartaoLider(tarefa, entregas) {
        const card = document.createElement("article");
        card.className = "wt-card portal-item";
        const doGrupo = Portal.membros.filter(m => m.papel === "integrante");
        const total = doGrupo.length;
        const feitas = entregas.length;

        card.innerHTML = `
            <div class="portal-item__topo">
                <span class="portal-selo">${feitas} de ${total} entregaram</span>
                <small>Prazo: ${dataBR(tarefa.prazo)}</small>
            </div>
            <h3>${escapar(tarefa.titulo)}</h3>
            ${tarefa.descricao ? `<p class="portal-texto">${escapar(tarefa.descricao)}</p>` : ""}`;

        const detalhes = document.createElement("details");
        detalhes.innerHTML = `<summary>Ver entregas</summary>`;
        const ul = document.createElement("ul");
        ul.className = "portal-entregas";

        doGrupo.forEach(pessoa => {
            const entrega = entregas.find(en => en.user_id === pessoa.user_id);
            const li = document.createElement("li");
            li.innerHTML = `<div><strong>${escapar(nomeDe(pessoa))}</strong> ${selo(situacao(tarefa, entrega))}
                ${entrega ? `<a href="${escapar(entrega.link || "#")}" target="_blank" rel="noopener noreferrer">abrir entrega</a>` : ""}
                ${entrega && entrega.comentario ? `<small>“${escapar(entrega.comentario)}”</small>` : ""}</div>`;

            if (entrega) {
                const feedback = document.createElement("input");
                feedback.className = "wt-input";
                feedback.placeholder = "Retorno para a integrante (opcional)";
                feedback.setAttribute("aria-label", "Retorno para " + nomeDe(pessoa));
                feedback.value = entrega.feedback || "";

                const acoes = document.createElement("div");
                acoes.className = "portal-acoes";
                ["aprovada", "ajustar"].forEach(av => {
                    const b = document.createElement("button");
                    b.type = "button";
                    b.className = "button button--small " + (av === "aprovada" ? "button--primary" : "button--outline");
                    b.textContent = NOMES_AVALIACAO[av];
                    b.addEventListener("click", async () => {
                        await sb.from("entregas").update({ avaliacao: av, feedback: feedback.value.trim() }).eq("id", entrega.id);
                        carregar();
                    });
                    acoes.appendChild(b);
                });
                li.append(feedback, acoes);
            }
            ul.appendChild(li);
        });

        if (!total) ul.innerHTML = "<li>Ninguém no grupo ainda.</li>";
        detalhes.appendChild(ul);
        card.appendChild(detalhes);

        const apagar = document.createElement("button");
        apagar.type = "button";
        apagar.className = "link-mini link-mini--perigo";
        apagar.textContent = "Apagar tarefa";
        apagar.addEventListener("click", async () => {
            if (!apagar.dataset.confirmar) {
                apagar.dataset.confirmar = "1";
                apagar.textContent = "Clique de novo (apaga as entregas também)";
                return;
            }
            await sb.from("tarefas").delete().eq("id", tarefa.id);
            carregar();
        });
        card.appendChild(apagar);
        return card;
    }

    // ---------- Carregar ----------
    async function carregar() {
        if (!Portal.grupo) {
            lista.innerHTML = '<p class="portal-vazio">Você ainda não está em um grupo. As tarefas aparecem quando a coordenação definir o seu grupo.</p>';
            return;
        }

        lista.innerHTML = "<p>Carregando...</p>";
        const { data: tarefas, error } = await sb.from("tarefas").select("*").eq("grupo", Portal.grupo).order("prazo");

        if (error) {
            lista.innerHTML = "<p>Não consegui carregar as tarefas.</p>";
            return;
        }
        if (!tarefas.length) {
            lista.innerHTML = '<p class="portal-vazio">Nenhuma tarefa por enquanto.</p>';
            return;
        }

        const ids = tarefas.map(t => t.id);
        const { data: entregas } = await sb.from("entregas").select("*").in("tarefa_id", ids);

        lista.innerHTML = "";
        tarefas.forEach(t => {
            const daTarefa = (entregas || []).filter(en => en.tarefa_id === t.id);
            lista.appendChild(Portal.ehLider
                ? cartaoLider(t, daTarefa)
                : cartaoIntegrante(t, daTarefa.find(en => en.user_id === Portal.eu.user_id)));
        });
    }

    document.addEventListener("grupo-mudou", carregar);
    carregar();
});
