// =========================================================
// PAINEL DA COORDENAÇÃO (protótipo — dados de exemplo)
// Na versão final, estes dados virão do banco de dados.
// =========================================================

const trilhas = [
    { nome: "Primeiros passos em programação", inscritas: 96, concluiram: 48 },
    { nome: "Criando sites (com e sem IA)", inscritas: 82, concluiram: 41 },
    { nome: "GitHub", inscritas: 41, concluiram: 17 },
    { nome: "Dados", inscritas: 58, concluiram: 24 },
    { nome: "Segurança digital", inscritas: 34, concluiram: 19 },
    { nome: "IA no dia a dia", inscritas: 47, concluiram: 22 },
    { nome: "Empreendedorismo digital", inscritas: 33, concluiram: 12 },
    { nome: "Pensamento computacional", inscritas: 21, concluiram: 4 }
];

const aulas = [
    { titulo: "Introdução à web", status: "publicada" },
    { titulo: "Estrutura com HTML", status: "publicada" },
    { titulo: "Estilo com CSS", status: "publicada" },
    { titulo: "Criando um site com IA", status: "rascunho" },
    { titulo: "O que a IA fez por trás", status: "rascunho" }
];

const bancoQuestoes = [
    "Para que serve uma media query no CSS?",
    "Qual tag HTML cria um link?",
    "O que o comando git commit faz?"
];

document.addEventListener("DOMContentLoaded", async () => {

    // ---------- Quem pode abrir o painel ----------
    // Admin vê tudo. Quem tem a permissão "Postar aulas" vê só Postar aula e Montar prova.
    let eu = null;

    if (Auth.configurado) {
        eu = await Auth.perfil();

        if (!eu) {
            location.replace("entrar.html?volta=admin.html");
            return;
        }

        const ehAdmin = Auth.pode(eu, { nivel: "admin" });
        const postaAulas = Auth.pode(eu, { permissao: "postar_aulas" });

        if (!ehAdmin && !postaAulas) {
            document.querySelector(".admin-sidebar").hidden = true;
            document.querySelector(".admin-layout").classList.add("admin-layout--bloqueado");
            Auth.telaAviso("!", "Você não tem acesso a esta área",
                "O painel é da coordenação. Se precisar de acesso, fale com a coordenação do WomanTech.",
                { href: "area.html", texto: "Voltar para Minha área" });
            return;
        }

        const nome = eu.nome || eu.email.split("@")[0];
        document.getElementById("admin-nome").textContent = nome;
        document.getElementById("admin-iniciais").textContent = iniciaisDe(nome) || nome[0].toUpperCase();
        document.getElementById("admin-papel").textContent = NOMES_PAPEL[eu.papel] || eu.papel;

        if (!ehAdmin) {
            document.querySelectorAll("[data-so-admin], [data-view='estatisticas']").forEach(b => b.hidden = true);
        }
    }

    // ---------- Troca de telas pelo menu lateral ----------
    const botoesMenu = document.querySelectorAll("[data-view]");

    function abrirTela(nome) {
        const botao = document.querySelector(`[data-view="${nome}"]`);
        if (!botao || botao.hidden) return;

        botoesMenu.forEach(item => {
            item.classList.remove("is-active");
            item.removeAttribute("aria-current");
        });
        botao.classList.add("is-active");
        botao.setAttribute("aria-current", "page");

        document.querySelectorAll(".admin-view").forEach(tela => {
            tela.hidden = tela.id !== "view-" + nome;
        });
    }

    botoesMenu.forEach(botao => {
        botao.addEventListener("click", () => {
            abrirTela(botao.dataset.view);
            history.replaceState(null, "", "#" + botao.dataset.view);
        });
    });

    // Abre a tela do endereço (ex.: admin.html#usuarios). Sem isso, abre a primeira visível.
    const primeira = [...botoesMenu].find(b => !b.hidden);
    abrirTela(location.hash.slice(1) || primeira.dataset.view);
    if (document.querySelector(".admin-view:not([hidden])") === null) abrirTela(primeira.dataset.view);

    // Avisa o arquivo admin-usuarios.js que o painel está liberado.
    document.dispatchEvent(new CustomEvent("admin-pronto", { detail: eu }));

    // ---------- Estatísticas ----------
    let totalInscritas = 0;
    let totalConcluiram = 0;
    const corpoTabela = document.getElementById("stats-body");

    trilhas.forEach(trilha => {
        totalInscritas += trilha.inscritas;
        totalConcluiram += trilha.concluiram;

        const taxa = Math.round((trilha.concluiram / trilha.inscritas) * 100);

        const linha = document.createElement("tr");
        linha.innerHTML = `
            <td>${trilha.nome}</td>
            <td>${trilha.inscritas}</td>
            <td>${trilha.concluiram}</td>
            <td>
                <div class="progress">
                    <div class="progress__bar"><div class="progress__fill" style="width: ${taxa}%"></div></div>
                    <strong>${taxa}%</strong>
                </div>
            </td>
        `;
        corpoTabela.appendChild(linha);
    });

    document.getElementById("total-inscritas").textContent = totalInscritas;
    document.getElementById("total-concluiram").textContent = totalConcluiram;
    document.getElementById("taxa-geral").textContent =
        Math.round((totalConcluiram / totalInscritas) * 100) + "%";

    // Preenche os selects de trilha.
    ["aula-trilha", "prova-trilha"].forEach(id => {
        const select = document.getElementById(id);
        trilhas.forEach(trilha => {
            const opcao = document.createElement("option");
            opcao.textContent = trilha.nome;
            select.appendChild(opcao);
        });
        select.selectedIndex = 1; // "Criando sites"
    });

    // ---------- Postar aula ----------
    const listaAulas = document.getElementById("lista-aulas");

    function mostrarAulas() {
        listaAulas.innerHTML = "";

        aulas.forEach(aula => {
            const item = document.createElement("li");
            const texto = aula.status === "publicada" ? "Publicada" : "Rascunho";
            item.innerHTML = `<span></span><span class="status status--${aula.status}">${texto}</span>`;
            item.querySelector("span").textContent = aula.titulo; // textContent evita HTML digitado
            listaAulas.appendChild(item);
        });

        const trilha = document.getElementById("aula-trilha").value;
        const nivel = document.getElementById("aula-nivel").value;
        document.getElementById("aulas-resumo").textContent =
            `${trilha} · ${nivel} · ${aulas.length} aulas`;
    }

    document.getElementById("aula-trilha").addEventListener("change", mostrarAulas);
    document.getElementById("aula-nivel").addEventListener("change", mostrarAulas);
    mostrarAulas();

    // Confere se o link é do YouTube.
    function linkYoutube(texto) {
        return texto.startsWith("https://youtu.be/") ||
            texto.startsWith("https://www.youtube.com/") ||
            texto.startsWith("https://youtube.com/");
    }

    function salvarAula(status) {
        const erros = validarCampos([
            {
                campo: document.getElementById("aula-titulo"),
                regra: valor => valor.length >= 3,
                mensagem: "Dê um título para a aula (mínimo de 3 letras)."
            },
            {
                campo: document.getElementById("aula-video"),
                regra: valor => status === "rascunho" ? (valor === "" || linkYoutube(valor)) : linkYoutube(valor),
                mensagem: "Cole um link do YouTube, como https://youtu.be/abc123."
            }
        ]);

        if (erros > 0) return;

        const titulo = document.getElementById("aula-titulo");
        aulas.push({ titulo: titulo.value.trim(), status: status });
        mostrarAulas();

        document.getElementById("aula-feedback").textContent = status === "publicada"
            ? `Aula "${titulo.value.trim()}" publicada (simulação).`
            : `Rascunho "${titulo.value.trim()}" salvo (simulação).`;

        // Limpa só os campos da aula (trilha e nível continuam escolhidos).
        ["aula-titulo", "aula-video", "aula-descricao", "aula-material"].forEach(id => {
            document.getElementById(id).value = "";
        });
    }

    document.getElementById("form-aula").addEventListener("submit", evento => {
        evento.preventDefault();
        salvarAula("publicada");
    });

    document.getElementById("aula-rascunho").addEventListener("click", () => salvarAula("rascunho"));

    // ---------- Montar prova ----------
    const listaBanco = document.getElementById("banco-questoes");

    function mostrarBanco() {
        listaBanco.innerHTML = "";

        bancoQuestoes.forEach(enunciado => {
            const item = document.createElement("li");
            const span = document.createElement("span");
            span.textContent = enunciado;
            item.appendChild(span);
            listaBanco.appendChild(item);
        });

        const qtdProva = Number(document.getElementById("prova-questoes").value);
        document.getElementById("banco-resumo").textContent =
            `${bancoQuestoes.length} questões cadastradas. A prova sorteia ${qtdProva} delas ` +
            "(o banco precisa ter pelo menos esse número).";
    }

    mostrarBanco();
    document.getElementById("prova-questoes").addEventListener("input", mostrarBanco);

    document.getElementById("form-regras").addEventListener("submit", evento => {
        evento.preventDefault();

        const nota = Number(document.getElementById("prova-nota").value);
        const feedback = document.getElementById("regras-feedback");

        if (nota < 0 || nota > 10) {
            feedback.style.color = "var(--error)";
            feedback.textContent = "A nota mínima precisa ficar entre 0 e 10.";
            return;
        }

        feedback.style.color = "";
        feedback.textContent = "Regras salvas (simulação).";
    });

    document.getElementById("form-questao").addEventListener("submit", evento => {
        evento.preventDefault();

        const enunciado = document.getElementById("q-enunciado");
        const alternativas = [...document.querySelectorAll("[data-alt]")];
        const erroAlt = document.getElementById("q-alt-erro");

        const erros = validarCampos([
            {
                campo: enunciado,
                regra: valor => valor.length >= 5,
                mensagem: "Escreva o enunciado da questão."
            }
        ]);

        const vazias = alternativas.filter(alt => alt.value.trim() === "").length;

        if (vazias > 0) {
            erroAlt.textContent = "Preencha as 4 alternativas.";
            erroAlt.hidden = false;
        } else {
            erroAlt.hidden = true;
        }

        if (erros > 0 || vazias > 0) return;

        bancoQuestoes.push(enunciado.value.trim());
        mostrarBanco();
        evento.target.reset();
    });
});
