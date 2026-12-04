// =========================================================
// PROVA FINAL (protótipo)
// - sorteia 15 questões de um banco maior
// - embaralha as alternativas
// - cronômetro de 30 minutos
// - pede tela cheia e registra saídas (máximo de 3)
// =========================================================

// Banco de questões de exemplo. "certa" é o índice da alternativa correta.
const banco = [
    { pergunta: "Para que serve uma media query no CSS?", opcoes: ["Aplicar estilos diferentes conforme o tamanho da tela", "Deixar o site mais rápido no servidor", "Guardar dados da usuária no navegador", "Criar animações automáticas"], certa: 0 },
    { pergunta: "Qual tag HTML cria um link?", opcoes: ["<a>", "<link>", "<p>", "<div>"], certa: 0 },
    { pergunta: "Qual tag é usada para o título principal da página?", opcoes: ["<h1>", "<title>", "<head>", "<strong>"], certa: 0 },
    { pergunta: "Qual propriedade CSS muda a cor do texto?", opcoes: ["color", "background", "font-size", "border"], certa: 0 },
    { pergunta: "O que significa HTML?", opcoes: ["Linguagem de marcação de hipertexto", "Linguagem de programação de servidores", "Um tipo de banco de dados", "Um editor de imagens"], certa: 0 },
    { pergunta: "Onde colocamos o CSS externo no HTML?", opcoes: ["Em um <link> dentro do <head>", "Dentro de um <p>", "No final do <footer>", "Dentro de um <img>"], certa: 0 },
    { pergunta: "O atributo alt em uma imagem serve para:", opcoes: ["Descrever a imagem para leitores de tela", "Mudar o tamanho da imagem", "Deixar a imagem redonda", "Esconder a imagem"], certa: 0 },
    { pergunta: "Qual unidade acompanha o tamanho de fonte da página?", opcoes: ["rem", "px", "cm", "pt"], certa: 0 },
    { pergunta: "O que o display: flex faz?", opcoes: ["Organiza os filhos em linha ou coluna", "Esconde o elemento", "Deixa o texto em negrito", "Cria uma tabela"], certa: 0 },
    { pergunta: "Qual tag cria uma lista com marcadores?", opcoes: ["<ul>", "<ol>", "<li>", "<list>"], certa: 0 },
    { pergunta: "Para publicar um site estático grátis, podemos usar:", opcoes: ["GitHub Pages", "Microsoft Word", "Excel", "Paint"], certa: 0 },
    { pergunta: "Ao gerar um site com IA, é importante:", opcoes: ["Revisar e entender o código gerado", "Publicar sem olhar", "Apagar o CSS", "Nunca testar no celular"], certa: 0 },
    { pergunta: "Qual atributo leva o link para outro endereço?", opcoes: ["href", "src", "alt", "class"], certa: 0 },
    { pergunta: "Qual seletor CSS pega elementos pela classe?", opcoes: [".nome", "#nome", "nome", "*nome"], certa: 0 },
    { pergunta: "O que é um site responsivo?", opcoes: ["Um site que se adapta a telas diferentes", "Um site que responde e-mails", "Um site sem imagens", "Um site só para computador"], certa: 0 },
    { pergunta: "Qual tag usamos para um campo de texto em formulário?", opcoes: ["<input>", "<form>", "<label>", "<button>"], certa: 0 },
    { pergunta: "Para que serve o <label> em um formulário?", opcoes: ["Dar nome ao campo (ajuda na acessibilidade)", "Enviar o formulário", "Deixar o campo vermelho", "Criar uma senha"], certa: 0 },
    { pergunta: "O que o JavaScript adiciona a uma página?", opcoes: ["Comportamento e interatividade", "Só cores", "Só imagens", "Apenas o título da aba"], certa: 0 }
];

const QTD_QUESTOES = 15;
const TEMPO_MINUTOS = 30;
const SAIDAS_PERMITIDAS = 3;
const NOTA_MINIMA = 7;

// Embaralha uma lista (algoritmo de Fisher-Yates).
function embaralhar(lista) {
    const copia = [...lista];
    for (let i = copia.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copia[i], copia[j]] = [copia[j], copia[i]];
    }
    return copia;
}

document.addEventListener("DOMContentLoaded", () => {
    const telaInicio = document.getElementById("tela-inicio");
    const telaProva = document.getElementById("tela-prova");
    const telaResultado = document.getElementById("tela-resultado");
    const cronometro = document.getElementById("cronometro");
    const aviso = document.getElementById("aviso-saidas");

    let questoes = [];        // questões sorteadas
    let respostas = [];       // índice escolhido em cada questão (ou null)
    let atual = 0;            // questão que está na tela
    let segundos = TEMPO_MINUTOS * 60;
    let saidas = 0;
    let intervalo = null;
    let emAndamento = false;

    // ---------- Monta a prova ----------
    function montarProva() {
        // Sorteia as questões e embaralha as alternativas de cada uma.
        questoes = embaralhar(banco).slice(0, QTD_QUESTOES).map(q => {
            const opcoes = q.opcoes.map((texto, indice) => ({ texto, correta: indice === q.certa }));
            return { pergunta: q.pergunta, opcoes: embaralhar(opcoes) };
        });

        respostas = questoes.map(() => null);

        // Botões numerados do mapa de questões.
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
        document.getElementById("enunciado").textContent = q.pergunta;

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

        // Atualiza o mapa (respondidas e atual).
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
            if (segundos <= 0) {
                finalizar("O tempo acabou.");
            }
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

    // Registra uma saída (trocou de aba ou saiu da tela cheia).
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

    // Bloqueia copiar, colar e clique direito durante a prova.
    ["copy", "paste", "cut", "contextmenu"].forEach(tipo => {
        document.addEventListener(tipo, evento => {
            if (emAndamento) evento.preventDefault();
        });
    });

    // ---------- Começar e finalizar ----------
    document.getElementById("btn-comecar").addEventListener("click", () => {
        pedirTelaCheia();
        telaInicio.hidden = true;
        telaProva.hidden = false;
        emAndamento = true;
        montarProva();
        iniciarCronometro();
    });

    function finalizar(motivo) {
        if (!emAndamento) return;
        emAndamento = false;
        clearInterval(intervalo);

        if (document.fullscreenElement) {
            document.exitFullscreen();
        }

        // Calcula a nota de 0 a 10.
        let acertos = 0;
        questoes.forEach((q, i) => {
            if (respostas[i] !== null && q.opcoes[respostas[i]].correta) {
                acertos++;
            }
        });
        const nota = (acertos / questoes.length) * 10;
        const notaTexto = nota.toFixed(1).replace(".", ",");
        const aprovada = nota >= NOTA_MINIMA;

        telaProva.hidden = true;
        telaResultado.hidden = false;

        document.getElementById("resultado-titulo").textContent =
            aprovada ? "Parabéns, você foi aprovada!" : "Ainda não foi dessa vez";

        document.getElementById("resultado-texto").textContent =
            (motivo ? motivo + " " : "") +
            `Você acertou ${acertos} de ${questoes.length} questões. Nota: ${notaTexto} (mínima: 7,0). ` +
            (aprovada
                ? "Seu certificado será gerado em PDF com um código de verificação."
                : "Você ainda tem 1 tentativa. Revise as aulas antes de tentar de novo.");

        document.getElementById("link-certificado").hidden = !aprovada;
        telaResultado.focus();
    }

    document.getElementById("btn-finalizar").addEventListener("click", () => {
        const emBranco = respostas.filter(r => r === null).length;

        if (emBranco > 0) {
            aviso.textContent =
                `Você deixou ${emBranco} questão(ões) em branco. ` +
                "Clique em Finalizar de novo para entregar mesmo assim.";

            // Segundo clique entrega de verdade.
            if (!document.getElementById("btn-finalizar").dataset.confirmar) {
                document.getElementById("btn-finalizar").dataset.confirmar = "1";
                return;
            }
        }

        finalizar("");
    });
});
