// =========================================================
// PROVA FINAL (prova.html?t=<id da trilha>)
// - o BANCO sorteia as questões e manda SEM a resposta certa
// - aqui só embaralhamos as alternativas e marcamos o tempo
// - o BANCO corrige e, se passou, já emite o certificado
// - pede tela cheia e registra saídas (máximo de 3)
// =========================================================

const SAIDAS_PERMITIDAS = 3;

// Embaralha uma lista (algoritmo de Fisher-Yates).
function embaralhar(lista) {
    const copia = [...lista];
    for (let i = copia.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copia[i], copia[j]] = [copia[j], copia[i]];
    }
    return copia;
}

function notaBR(numero) {
    return Number(numero).toFixed(1).replace(".", ",");
}

document.addEventListener("DOMContentLoaded", async () => {
    const telaInicio = document.getElementById("tela-inicio");
    const telaProva = document.getElementById("tela-prova");
    const telaResultado = document.getElementById("tela-resultado");
    const cronometro = document.getElementById("cronometro");
    const aviso = document.getElementById("aviso-saidas");
    const bloqueio = document.getElementById("prova-bloqueio");

    let tentativaId = null;
    let questoes = [];        // [{ id, enunciado, opcoes: [{ texto, original }] }]
    let respostas = [];       // posição escolhida na tela em cada questão (ou null)
    let atual = 0;
    let segundos = 0;
    let saidas = 0;
    let intervalo = null;
    let emAndamento = false;

    const eu = await Auth.exigir();
    if (!eu) return;

    const sb = Auth.sb;
    const trilhaId = new URLSearchParams(location.search).get("t");
    document.getElementById("prova-carregando").hidden = true;

    function bloquear(texto) {
        bloqueio.textContent = texto;
        bloqueio.hidden = false;
    }

    // ---------- Regras da prova ----------
    if (!trilhaId) return bloquear("Abra a prova pela página do curso.");

    const { data: trilha } = await sb.from("trilhas").select("nome").eq("id", trilhaId).maybeSingle();
    const { data: regras } = await sb.from("provas").select("*").eq("trilha_id", trilhaId).maybeSingle();
    const { data: feitas } = await sb.from("tentativas").select("id").eq("user_id", eu.user_id).eq("trilha_id", trilhaId);
    const { data: cert } = await sb.from("certificados").select("codigo").eq("user_id", eu.user_id).eq("trilha_id", trilhaId).maybeSingle();

    if (!trilha) return bloquear("Curso não encontrado.");
    document.getElementById("prova-titulo").textContent = "Prova final · " + trilha.nome;
    document.getElementById("btn-voltar-inicio").href = "curso.html?t=" + trilhaId;
    document.getElementById("link-voltar").href = "curso.html?t=" + trilhaId;

    if (cert) return bloquear(`Você já foi aprovada nesta trilha. Seu certificado: ${cert.codigo}.`);
    if (!regras || !regras.aberta) return bloquear("A prova desta trilha ainda não está aberta.");

    const usadas = (feitas || []).length;
    if (usadas >= regras.tentativas) {
        return bloquear(`Você já usou as ${regras.tentativas} tentativas desta prova. Fale com a coordenação se precisar de ajuda.`);
    }

    document.getElementById("r-questoes").textContent = regras.num_questoes;
    document.getElementById("r-tempo").textContent = regras.tempo_min;
    document.getElementById("r-nota").textContent = notaBR(regras.nota_minima);
    document.getElementById("r-tentativa").textContent = `${usadas + 1} de ${regras.tentativas}`;
    document.getElementById("info-nota").textContent = "Nota mínima: " + notaBR(regras.nota_minima);
    document.getElementById("info-tentativa").textContent = `Tentativa ${usadas + 1} de ${regras.tentativas}`;
    document.getElementById("regras").hidden = false;
    document.getElementById("btn-comecar").hidden = false;
    segundos = regras.tempo_min * 60;

    // ---------- Monta a prova ----------
    function montarProva(dados) {
        tentativaId = dados.tentativa;

        // Embaralha as alternativas, guardando a posição original (é ela que o banco corrige)
        questoes = embaralhar(dados.questoes).map(q => ({
            id: q.id,
            enunciado: q.enunciado,
            opcoes: embaralhar(q.alternativas.map((texto, original) => ({ texto, original })))
        }));
        respostas = questoes.map(() => null);

        const mapa = document.getElementById("mapa-questoes");
        mapa.innerHTML = "";
        questoes.forEach((q, i) => {
            const botao = document.createElement("button");
            botao.type = "button";
            botao.textContent = i + 1;
            botao.setAttribute("aria-label", `Ir para a questão ${i + 1}`);
            botao.addEventListener("click", () => mostrarQuestao(i));
            mapa.appendChild(botao);
        });

        mostrarQuestao(0);
    }

    function mostrarQuestao(indice) {
        atual = indice;
        const q = questoes[indice];

        document.getElementById("contador-questao").textContent =
            `Questão ${indice + 1} de ${questoes.length} · as questões são sorteadas de um banco maior`;
        document.getElementById("enunciado").textContent = q.enunciado;

        const area = document.getElementById("alternativas");
        area.innerHTML = "";
        const letras = ["A", "B", "C", "D"];

        q.opcoes.forEach((opcao, i) => {
            const botao = document.createElement("button");
            botao.type = "button";
            botao.className = "exam-option";
            botao.setAttribute("role", "radio");
            botao.setAttribute("aria-checked", String(respostas[indice] === i));

            const letra = document.createElement("b");
            letra.textContent = letras[i];
            const texto = document.createElement("span");
            texto.textContent = opcao.texto;
            botao.append(letra, texto);

            botao.addEventListener("click", () => {
                respostas[indice] = i;
                mostrarQuestao(indice);
            });

            area.appendChild(botao);
        });

        document.querySelectorAll("#mapa-questoes button").forEach((botao, i) => {
            botao.classList.toggle("is-answered", respostas[i] !== null);
            botao.setAttribute("aria-current", String(i === indice));
        });

        document.getElementById("btn-anterior").disabled = indice === 0;
        document.getElementById("btn-proxima").disabled = indice === questoes.length - 1;
    }

    document.getElementById("btn-anterior").addEventListener("click", () => mostrarQuestao(atual - 1));
    document.getElementById("btn-proxima").addEventListener("click", () => mostrarQuestao(atual + 1));

    // ---------- Cronômetro ----------
    function atualizarCronometro() {
        const min = String(Math.floor(segundos / 60)).padStart(2, "0");
        const seg = String(segundos % 60).padStart(2, "0");
        cronometro.textContent = `${min}:${seg}`;
        cronometro.classList.toggle("is-low", segundos <= 60);
    }

    function iniciarCronometro() {
        atualizarCronometro();
        intervalo = setInterval(() => {
            segundos--;
            atualizarCronometro();
            if (segundos <= 0) finalizar("O tempo acabou.");
        }, 1000);
    }

    // ---------- Tela cheia ----------
    function pedirTelaCheia() {
        if (document.documentElement.requestFullscreen) {
            document.documentElement.requestFullscreen().catch(() => {
                console.warn("O navegador não permitiu a tela cheia.");
            });
        }
    }

    document.getElementById("btn-tela-cheia").addEventListener("click", pedirTelaCheia);

    function registrarSaida() {
        if (!emAndamento) return;

        saidas++;
        aviso.textContent =
            `Saída registrada (${saidas} de ${SAIDAS_PERMITIDAS} permitidas). ` +
            "Volte para a tela cheia: o cronômetro continua rodando.";

        if (saidas >= SAIDAS_PERMITIDAS) {
            finalizar("A prova foi encerrada porque você saiu da tela 3 vezes.");
        }
    }

    document.addEventListener("visibilitychange", () => {
        if (document.hidden) registrarSaida();
    });

    document.addEventListener("fullscreenchange", () => {
        if (!document.fullscreenElement) registrarSaida();
    });

    ["copy", "paste", "cut", "contextmenu"].forEach(tipo => {
        document.addEventListener(tipo, evento => {
            if (emAndamento) evento.preventDefault();
        });
    });

    // ---------- Começar ----------
    document.getElementById("btn-comecar").addEventListener("click", async () => {
        const botao = document.getElementById("btn-comecar");
        botao.disabled = true;

        const { data, error } = await sb.rpc("sortear_prova", { p_trilha: trilhaId });
        if (error) {
            botao.hidden = true;
            return bloquear(error.message);
        }

        pedirTelaCheia();
        telaInicio.hidden = true;
        telaProva.hidden = false;
        emAndamento = true;
        montarProva(data);
        iniciarCronometro();
    });

    // ---------- Finalizar: o banco corrige ----------
    async function finalizar(motivo) {
        if (!emAndamento) return;
        emAndamento = false;
        clearInterval(intervalo);

        if (document.fullscreenElement) document.exitFullscreen();

        // { "id da questão": posição original escolhida }
        const enviadas = {};
        questoes.forEach((q, i) => {
            if (respostas[i] !== null) enviadas[q.id] = q.opcoes[respostas[i]].original;
        });

        telaProva.hidden = true;
        telaResultado.hidden = false;
        document.getElementById("resultado-titulo").textContent = "Corrigindo...";

        const { data, error } = await sb.rpc("entregar_prova", {
            p_tentativa: tentativaId,
            p_respostas: enviadas,
            p_saidas: saidas
        });

        if (error) {
            document.getElementById("resultado-titulo").textContent = "Não consegui entregar a prova";
            document.getElementById("resultado-texto").textContent =
                "Verifique sua internet e fale com a coordenação (womantech.fci@gmail.com). " + error.message;
            telaResultado.focus();
            return;
        }

        const restantes = regras.tentativas - usadas - 1;
        document.getElementById("resultado-titulo").textContent =
            data.aprovada ? "Parabéns, você foi aprovada!" : "Ainda não foi dessa vez";

        document.getElementById("resultado-texto").textContent =
            (motivo ? motivo + " " : "") +
            `Você acertou ${data.acertos} de ${data.total} questões. Nota: ${notaBR(data.nota)} (mínima: ${notaBR(data.nota_minima)}). ` +
            (data.aprovada
                ? `Seu certificado já está pronto. Código de verificação: ${data.codigo}.`
                : restantes > 0
                    ? `Você ainda tem ${restantes} tentativa(s). Revise as aulas antes de tentar de novo.`
                    : "Você usou todas as tentativas. Fale com a coordenação se precisar de ajuda.");

        document.getElementById("link-certificado").hidden = !data.aprovada;
        telaResultado.focus();
    }

    document.getElementById("btn-finalizar").addEventListener("click", () => {
        const emBranco = respostas.filter(r => r === null).length;
        const botao = document.getElementById("btn-finalizar");

        if (emBranco > 0 && !botao.dataset.confirmar) {
            aviso.textContent =
                `Você deixou ${emBranco} questão(ões) em branco. ` +
                "Clique em Finalizar de novo para entregar mesmo assim.";
            botao.dataset.confirmar = "1";
            return;
        }

        finalizar("");
    });
});
