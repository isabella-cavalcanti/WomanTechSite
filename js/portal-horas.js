// =========================================================
// PORTAL — aba "Horas" e aba "Meu grupo"
// Integrante: vê as próprias horas do semestre e quanto falta para a meta.
// Team líder (e admin): registra horas das integrantes do grupo e vê o resumo.
// =========================================================

const META_HORAS = 10; // meta de horas de extensão por semestre (mude aqui se a regra mudar)

document.addEventListener("portal-pronto", () => {
    const sb = Auth.sb;
    const form = document.getElementById("form-horas");
    const selPessoa = document.getElementById("horas-pessoa");
    const status = document.getElementById("horas-status");

    function soma(lista) {
        return lista.reduce((total, h) => total + Number(h.horas), 0);
    }

    function barra(total) {
        const pct = Math.min(100, Math.round(total * 100 / META_HORAS));
        return `<div class="horas-barra" role="img" aria-label="${total} de ${META_HORAS} horas">
                    <span style="width:${pct}%"></span></div>`;
    }

    // ---------- Formulário (líder e admin) ----------
    function montarPessoas() {
        selPessoa.innerHTML = '<option value="">Escolha a integrante</option>';
        Portal.membros.forEach(m => {
            const op = document.createElement("option");
            op.value = m.user_id;
            op.textContent = nomeDe(m);
            selPessoa.appendChild(op);
        });
    }

    if (Portal.ehLider && Portal.grupo) {
        form.hidden = false;
        montarPessoas();
        document.getElementById("horas-data").value = hojeISO();
    }

    form.addEventListener("submit", async e => {
        e.preventDefault();
        const data = document.getElementById("horas-data");
        const qtd = document.getElementById("horas-qtd");
        const atividade = document.getElementById("horas-atividade");

        const erros = validarCampos([
            { campo: selPessoa, regra: v => v !== "", mensagem: "Escolha a integrante." },
            { campo: data, regra: v => v !== "" && v <= hojeISO(), mensagem: "Escolha a data (não pode ser no futuro)." },
            { campo: qtd, regra: v => Number(v) > 0 && Number(v) <= 24, mensagem: "Digite as horas (de 0,5 a 24)." },
            { campo: atividade, regra: v => v.length >= 3, mensagem: "Escreva a atividade." }
        ]);
        if (erros > 0) return;

        const { error } = await sb.from("horas").insert({
            user_id: selPessoa.value,
            data: data.value,
            horas: Number(qtd.value),
            atividade: atividade.value.trim(),
            semestre: semestreAtual()
        });

        status.hidden = false;
        status.classList.toggle("is-error", !!error);
        status.textContent = error ? "Não consegui registrar agora." : "Horas registradas!";
        if (!error) {
            qtd.value = "";
            atividade.value = "";
            carregar();
        }
    });

    // ---------- Lista e resumo ----------
    async function carregar() {
        const resumo = document.getElementById("horas-resumo");
        const cabeca = document.getElementById("horas-cabeca");
        const corpo = document.getElementById("horas-corpo");

        let consulta = sb.from("horas").select("*").eq("semestre", semestreAtual()).order("data", { ascending: false });

        if (Portal.ehLider) {
            const ids = Portal.membros.map(m => m.user_id);
            if (!ids.length) {
                resumo.innerHTML = "<p>Ninguém no grupo ainda.</p>";
                corpo.innerHTML = "";
                return;
            }
            consulta = consulta.in("user_id", ids);
        } else {
            consulta = consulta.eq("user_id", Portal.eu.user_id);
        }

        const { data, error } = await consulta;
        if (error) {
            resumo.innerHTML = "<p>Não consegui carregar as horas.</p>";
            return;
        }
        Portal.horas = data;

        if (Portal.ehLider) {
            resumo.innerHTML = `<h3>Horas do grupo ${escapar(Portal.grupo)} em ${semestreAtual()}</h3>
                <p class="admin-small">Total do grupo: <b>${soma(data)}h</b>. Meta de cada integrante: ${META_HORAS}h.</p>`;
            cabeca.innerHTML = "<tr><th>Data</th><th>Integrante</th><th>Atividade</th><th>Horas</th><th></th></tr>";
        } else {
            const total = soma(data);
            const falta = Math.max(0, META_HORAS - total);
            resumo.innerHTML = `<h3>Suas horas em ${semestreAtual()}</h3>
                <p class="horas-numero"><b>${total}h</b> de ${META_HORAS}h</p>
                ${barra(total)}
                <p class="admin-small">${falta ? `Faltam ${falta}h para a meta do semestre.` : "Meta do semestre cumprida!"} Quem registra as horas é a sua team líder.</p>`;
            cabeca.innerHTML = "<tr><th>Data</th><th>Atividade</th><th>Horas</th></tr>";
        }

        corpo.innerHTML = "";
        if (!data.length) {
            corpo.innerHTML = `<tr><td colspan="5">Nenhuma hora registrada neste semestre.</td></tr>`;
        }

        data.forEach(h => {
            const tr = document.createElement("tr");
            const pessoa = Portal.membros.find(m => m.user_id === h.user_id);
            tr.innerHTML = Portal.ehLider
                ? `<td>${dataBR(h.data)}</td><td>${escapar(pessoa ? nomeDe(pessoa) : "—")}</td><td>${escapar(h.atividade)}</td><td>${Number(h.horas)}h</td><td></td>`
                : `<td>${dataBR(h.data)}</td><td>${escapar(h.atividade)}</td><td>${Number(h.horas)}h</td>`;

            if (Portal.ehLider) {
                const apagar = document.createElement("button");
                apagar.type = "button";
                apagar.className = "link-mini link-mini--perigo";
                apagar.textContent = "Apagar";
                apagar.setAttribute("aria-label", "Apagar registro de " + h.atividade);
                apagar.addEventListener("click", async () => {
                    await sb.from("horas").delete().eq("id", h.id);
                    carregar();
                });
                tr.lastElementChild.appendChild(apagar);
            }
            corpo.appendChild(tr);
        });

        document.dispatchEvent(new CustomEvent("horas-carregadas"));
    }

    // ---------- Aba "Meu grupo" (líder) ----------
    async function carregarGrupo() {
        if (!Portal.ehLider || !Portal.grupo) return;
        document.getElementById("grupo-titulo").textContent = "Grupo " + Portal.grupo;

        const { data: tarefas } = await sb.from("tarefas").select("id").eq("grupo", Portal.grupo);
        const ids = (tarefas || []).map(t => t.id);
        const { data: entregas } = ids.length
            ? await sb.from("entregas").select("user_id, avaliacao").in("tarefa_id", ids)
            : { data: [] };

        const corpo = document.getElementById("grupo-corpo");
        corpo.innerHTML = "";
        const linhas = [];

        Portal.membros.filter(m => m.papel === "integrante").forEach(m => {
            const minhas = (entregas || []).filter(en => en.user_id === m.user_id);
            const horas = soma((Portal.horas || []).filter(h => h.user_id === m.user_id));
            const pendentes = ids.length - minhas.length;
            const situacao = pendentes > 0 ? `${pendentes} entrega(s) pendente(s)` : "Em dia";

            linhas.push(`- ${nomeDe(m)}: ${minhas.length}/${ids.length} entregas, ${horas}h — ${situacao}`);

            const tr = document.createElement("tr");
            tr.innerHTML = `<td>${escapar(nomeDe(m))}</td><td>${minhas.length} de ${ids.length}</td>
                <td>${horas}h de ${META_HORAS}h</td><td>${situacao}</td>`;
            corpo.appendChild(tr);
        });

        if (!linhas.length) corpo.innerHTML = "<tr><td colspan='4'>Ninguém no grupo ainda.</td></tr>";
        Portal.relatorio = `Relatório semanal — Grupo ${Portal.grupo} (${dataBR(hojeISO())})\n` + linhas.join("\n");
    }

    document.getElementById("btn-copiar-relatorio").addEventListener("click", async () => {
        const aviso = document.getElementById("grupo-status");
        aviso.hidden = false;
        try {
            await navigator.clipboard.writeText(Portal.relatorio || "");
            aviso.textContent = "Relatório copiado! Cole no e-mail ou no grupo da coordenação.";
        } catch (erro) {
            aviso.textContent = Portal.relatorio || "";
        }
    });

    document.addEventListener("horas-carregadas", carregarGrupo);
    document.addEventListener("grupo-mudou", () => {
        montarPessoas();
        carregar();
    });
    carregar();
});
