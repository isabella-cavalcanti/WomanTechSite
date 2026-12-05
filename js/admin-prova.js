// =========================================================
// PAINEL — aba "Montar prova"
// Regras da prova final de cada trilha + banco de questões.
// A resposta certa fica só no banco: a aluna nunca recebe o gabarito.
// Quem pode: admin ou quem tem a permissão "Postar aulas".
// =========================================================

document.addEventListener("admin-pronto", evento => {
    const eu = evento.detail;
    const selTrilha = document.getElementById("prova-trilha");
    const formRegras = document.getElementById("form-regras");
    const formQuestao = document.getElementById("form-questao");
    const status = document.getElementById("prova-status");
    const listaQ = document.getElementById("lista-questoes");
    const resumoQ = document.getElementById("q-resumo");
    const avisoQ = document.getElementById("prova-aviso-questoes");
    const LETRAS = ["A", "B", "C", "D"];

    function mostrarStatus(texto, ok) {
        status.textContent = texto;
        status.classList.toggle("is-error", !ok);
        status.hidden = false;
    }

    if (!Auth.configurado || !Auth.pode(eu, { permissao: "postar_aulas" })) {
        document.querySelectorAll("#view-prova button").forEach(b => b.disabled = true);
        return;
    }

    const sb = Auth.sb;
    let totalQuestoes = 0;

    function campo(id) { return document.getElementById(id); }

    // ---------- Trilhas ----------
    async function carregarTrilhas() {
        const { data, error } = await sb.from("trilhas").select("id, nome").order("nome");
        if (error) {
            selTrilha.innerHTML = '<option value="">Erro ao carregar</option>';
            return;
        }

        selTrilha.innerHTML = data.length
            ? '<option value="">Escolha uma trilha</option>'
            : '<option value="">Crie uma trilha na aba Postar aula</option>';

        data.forEach(t => {
            const op = document.createElement("option");
            op.value = t.id;
            op.textContent = t.nome;
            selTrilha.appendChild(op);
        });
    }

    // ---------- Regras ----------
    async function carregarRegras() {
        status.hidden = true;
        if (!selTrilha.value) return;

        const { data } = await sb.from("provas").select("*").eq("trilha_id", selTrilha.value).maybeSingle();
        const r = data || { num_questoes: 10, tempo_min: 30, tentativas: 2, nota_minima: 7, carga_horaria: 10, aberta: false };

        campo("prova-num").value = r.num_questoes;
        campo("prova-tempo").value = r.tempo_min;
        campo("prova-tentativas").value = r.tentativas;
        campo("prova-nota").value = r.nota_minima;
        campo("prova-horas").value = r.carga_horaria;
        campo("prova-aberta").checked = r.aberta;
    }

    formRegras.addEventListener("submit", async e => {
        e.preventDefault();
        if (!selTrilha.value) {
            mostrarStatus("Escolha uma trilha primeiro.", false);
            return;
        }

        const regras = {
            trilha_id: selTrilha.value,
            num_questoes: Number(campo("prova-num").value),
            tempo_min: Number(campo("prova-tempo").value),
            tentativas: Number(campo("prova-tentativas").value),
            nota_minima: Number(campo("prova-nota").value),
            carga_horaria: Number(campo("prova-horas").value),
            aberta: campo("prova-aberta").checked
        };

        if (regras.aberta && totalQuestoes < regras.num_questoes) {
            mostrarStatus(`Para abrir a prova, cadastre pelo menos ${regras.num_questoes} questões (tem ${totalQuestoes}).`, false);
            return;
        }

        const { error } = await sb.from("provas").upsert(regras);
        if (error) mostrarStatus("Não consegui salvar: confira se os números estão dentro dos limites.", false);
        else mostrarStatus(regras.aberta ? "Regras salvas. A prova está aberta para as alunas." : "Regras salvas. A prova continua fechada.", true);
    });

    // ---------- Questões ----------
    async function carregarQuestoes() {
        listaQ.innerHTML = "";
        totalQuestoes = 0;

        if (!selTrilha.value) {
            resumoQ.textContent = "Escolha uma trilha.";
            avisoQ.textContent = "";
            return;
        }

        const { data, error } = await sb.from("questoes").select("*").eq("trilha_id", selTrilha.value).order("criada_em");
        if (error) {
            resumoQ.textContent = "Não consegui carregar as questões.";
            return;
        }

        totalQuestoes = data.length;
        resumoQ.textContent = `${data.length} ${data.length === 1 ? "questão" : "questões"} no banco. A cada prova o site sorteia algumas.`;
        avisoQ.textContent = `O banco tem ${data.length} ${data.length === 1 ? "questão" : "questões"}. Tenha mais questões do que o número por prova para variar entre as alunas.`;

        data.forEach(q => {
            const li = document.createElement("li");
            const texto = document.createElement("span");
            texto.textContent = q.enunciado;
            const certa = document.createElement("small");
            certa.textContent = `Certa: ${LETRAS[q.correta]}) ${q.alternativas[q.correta]}`;
            texto.appendChild(certa);

            const apagar = document.createElement("button");
            apagar.type = "button";
            apagar.className = "link-mini link-mini--perigo";
            apagar.textContent = "Excluir";
            apagar.addEventListener("click", async () => {
                if (!apagar.dataset.confirmar) {
                    apagar.dataset.confirmar = "1";
                    apagar.textContent = "Clique de novo para excluir";
                    return;
                }
                await sb.from("questoes").delete().eq("id", q.id);
                carregarQuestoes();
            });

            const acoes = document.createElement("span");
            acoes.className = "lesson-acoes";
            acoes.appendChild(apagar);

            li.append(texto, acoes);
            listaQ.appendChild(li);
        });
    }

    formQuestao.addEventListener("submit", async e => {
        e.preventDefault();
        if (!selTrilha.value) {
            mostrarStatus("Escolha uma trilha primeiro.", false);
            return;
        }

        const enunciado = campo("q-enunciado");
        const alternativas = [0, 1, 2, 3].map(i => campo("q-alt-" + i));

        const erros = validarCampos([
            { campo: enunciado, regra: v => v.length >= 5, mensagem: "Escreva a pergunta (pelo menos 5 letras)." },
            { campo: alternativas[0], regra: () => alternativas.every(a => a.value.trim() !== ""), mensagem: "Preencha as 4 alternativas." }
        ]);
        if (erros > 0) return;

        const { error } = await sb.from("questoes").insert({
            trilha_id: selTrilha.value,
            enunciado: enunciado.value.trim(),
            alternativas: alternativas.map(a => a.value.trim()),
            correta: Number(formQuestao.querySelector("[name=q-certa]:checked").value)
        });

        if (error) {
            mostrarStatus("Não consegui salvar a questão.", false);
            return;
        }

        formQuestao.reset();
        enunciado.focus();
        carregarQuestoes();
    });

    selTrilha.addEventListener("change", () => {
        carregarRegras();
        carregarQuestoes();
    });

    // Quando uma trilha nova é criada na aba Postar aula, a lista daqui é atualizada ao abrir a aba.
    document.querySelector('[data-view="prova"]').addEventListener("click", () => {
        const escolhida = selTrilha.value;
        carregarTrilhas().then(() => { selTrilha.value = escolhida; });
    });

    carregarTrilhas();
});
