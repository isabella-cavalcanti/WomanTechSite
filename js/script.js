// =========================================================
// VALIDAÇÃO DE FORMULÁRIOS (usada no login, cadastro e certificado)
// =========================================================

// Confere se o texto tem cara de e-mail: algo@algo.algo
function emailValido(texto) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(texto);
}

// Mostra ou esconde o erro de um campo.
// O parágrafo de erro tem o id "<id do campo>-erro".
function mostrarErro(campo, mensagem) {
    const erro = document.getElementById(campo.id + "-erro");

    if (mensagem) {
        campo.setAttribute("aria-invalid", "true");
        if (erro) {
            erro.textContent = mensagem;
            erro.hidden = false;
        }
    } else {
        campo.removeAttribute("aria-invalid");
        if (erro) {
            erro.textContent = "";
            erro.hidden = true;
        }
    }
}

// Recebe uma lista de { campo, regra, mensagem }.
// Marca os campos errados, monta o resumo no topo com links
// e leva o foco para o resumo. Devolve quantos erros achou.
function validarCampos(lista, resumo) {
    const erros = [];

    lista.forEach(item => {
        if (!item.campo) return;

        const valor = item.campo.type === "checkbox"
            ? item.campo.checked
            : item.campo.value.trim();

        if (item.regra(valor)) {
            mostrarErro(item.campo, "");
        } else {
            mostrarErro(item.campo, item.mensagem);
            erros.push(item);
        }
    });

    if (resumo) {
        const listaHtml = resumo.querySelector("ul");
        listaHtml.innerHTML = "";

        erros.forEach(item => {
            const li = document.createElement("li");
            const link = document.createElement("a");
            link.href = "#" + item.campo.id;
            link.textContent = item.mensagem;
            link.addEventListener("click", evento => {
                evento.preventDefault();
                item.campo.focus();
            });
            li.appendChild(link);
            listaHtml.appendChild(li);
        });

        resumo.hidden = erros.length === 0;

        if (erros.length > 0) {
            resumo.focus();
        }
    } else if (erros.length > 0) {
        erros[0].campo.focus();
    }

    return erros.length;
}

document.addEventListener("DOMContentLoaded", () => {
    // Carrega o cabeçalho e o rodapé compartilhados entre as páginas.
    async function loadPartial(id, path) {
        const target = document.getElementById(id);

        if (!target) return;

        try {
            const response = await fetch(path);

            if (!response.ok) {
                throw new Error(`Falha ao carregar ${path}`);
            }

            target.innerHTML = await response.text();
        } catch (error) {
            console.error(error);

            target.innerHTML = `
        <p class="load-error">
          Não foi possível carregar este componente.
          Abra o projeto usando o Live Server do VS Code.
        </p>
      `;
        }
    }

    // Carrega o cabeçalho e o rodapé.
    Promise.all([
        loadPartial("header", "partials/header.html"),
        loadPartial("footer", "partials/footer.html")
    ]).then(() => {
        // Marca a página atual no menu.
        const nav = document.querySelector(".site-nav");

        if (nav) {
            const currentPage =
                location.pathname.split("/").pop() || "index.html";

            nav.querySelectorAll("a").forEach(link => {
                if (link.getAttribute("href") === currentPage) {
                    link.setAttribute("aria-current", "page");
                }
            });
        }

        // Se a pessoa está logada, o botão "Entrar" vira "Minha área".
        // O Supabase guarda a sessão no navegador com uma chave "sb-...-auth-token".
        let logada = false;
        try {
            for (let i = 0; i < localStorage.length; i++) {
                const chave = localStorage.key(i);
                if (chave.startsWith("sb-") && chave.endsWith("-auth-token")) logada = true;
            }
        } catch (erro) {
            logada = false;
        }

        const botaoEntrar = document.querySelector(".nav-login");
        if (logada && botaoEntrar) {
            botaoEntrar.href = "area.html";
            botaoEntrar.innerHTML = '<span aria-hidden="true">♙</span> Minha área';
            if (location.pathname.endsWith("area.html")) botaoEntrar.setAttribute("aria-current", "page");
        }

        // Atualiza o ano do rodapé.
        const year = document.getElementById("current-year");

        if (year) {
            year.textContent = new Date().getFullYear();
        }
    });

    // Menu responsivo.
    // A delegação permite que o clique funcione mesmo depois
    // que o cabeçalho for carregado com fetch().
    document.addEventListener("click", event => {
        const target =
            event.target instanceof Element ? event.target : null;

        if (!target) return;

        const toggle = target.closest(".menu-toggle");

        if (toggle) {
            const controlledId = toggle.getAttribute("aria-controls");

            const nav =
                (controlledId && document.getElementById(controlledId)) ||
                toggle.parentElement?.querySelector(".site-nav") ||
                document.querySelector(".site-nav");

            if (!nav) {
                console.error(
                    "Menu WomanTech: navegação .site-nav não encontrada."
                );
                return;
            }

            const isOpen = !nav.classList.contains("is-open");

            nav.classList.toggle("is-open", isOpen);

            toggle.setAttribute("aria-expanded", String(isOpen));

            toggle.setAttribute(
                "aria-label",
                isOpen
                    ? "Fechar menu de navegação"
                    : "Abrir menu de navegação"
            );

            return;
        }

        // Fecha o menu quando uma opção é selecionada.
        const navLink = target.closest(".site-nav a");

        if (navLink) {
            const nav = navLink.closest(".site-nav");
            const toggleButton = document.querySelector(".menu-toggle");

            nav?.classList.remove("is-open");

            toggleButton?.setAttribute("aria-expanded", "false");
            toggleButton?.setAttribute(
                "aria-label",
                "Abrir menu de navegação"
            );
        }
    });

    // Fecha o menu com a tecla Esc.
    document.addEventListener("keydown", event => {
        if (event.key !== "Escape") return;

        const nav = document.querySelector(".site-nav");
        const toggle = document.querySelector(".menu-toggle");

        nav?.classList.remove("is-open");

        toggle?.setAttribute("aria-expanded", "false");
        toggle?.setAttribute(
            "aria-label",
            "Abrir menu de navegação"
        );
    });

    // =========================================================
    // FILTROS DA EQUIPE
    // =========================================================

    const teamCategoryButtons = document.querySelectorAll(
        "[data-team-category][type='button']"
    );

    const teamCards = document.querySelectorAll(
        ".coordinator-card[data-team-category], #people-grid .person-card"
    );

    const teamSemester = document.getElementById("team-semester");
    const SEMESTRE_ATUAL_EQUIPE = "2026-2"; // troque quando mudar o semestre

    let selectedTeamCategory = "all";

    function filterTeam() {
        const semester = teamSemester?.value || "all";

        teamCards.forEach(card => {
            const category = card.dataset.teamCategory;
            // Uma pessoa pode ter vários semestres: data-semester="2026-1 2026-2"
            const semestres = (card.dataset.semester || "all").split(" ");
            const ehPessoa = card.classList.contains("person-card") &&
                !card.classList.contains("person-card--new");
            // "Já passaram por aqui" = quem não está no semestre atual
            const jaPassou = ehPessoa && !semestres.includes(SEMESTRE_ATUAL_EQUIPE);

            const categoryOk =
                selectedTeamCategory === "all" ||
                category === selectedTeamCategory ||
                (selectedTeamCategory === "former" && jaPassou) ||
                (
                    selectedTeamCategory === "bolsistas" &&
                    category === "voluntarias"
                ) ||
                (
                    selectedTeamCategory === "professoras" &&
                    card.classList.contains("coordinator-card")
                );

            const semesterOk =
                semester === "all" ||
                semestres.includes(semester) ||
                (
                    card.classList.contains("coordinator-card") &&
                    semester === SEMESTRE_ATUAL_EQUIPE
                );

            card.hidden = !(categoryOk && semesterOk);
        });

        const visiblePeople = [
            ...document.querySelectorAll("#people-grid .person-card")
        ].filter(card => !card.hidden);

        const count = document.getElementById("team-count");

        if (count) {
            if (selectedTeamCategory === "professoras") {
                count.textContent = "6 professoras";
            } else if (selectedTeamCategory === "coordenacao") {
                count.textContent = "1 coordenação";
            } else {
                count.textContent =
                    `${visiblePeople.length} ` +
                    (
                        visiblePeople.length === 1
                            ? "integrante"
                            : "integrantes"
                    );
            }
        }
    }

    teamCategoryButtons.forEach(button => {
        button.addEventListener("click", () => {
            selectedTeamCategory = button.dataset.teamCategory;

            if (
                selectedTeamCategory === "former" &&
                teamSemester
            ) {
                teamSemester.value = "all";
            }

            teamCategoryButtons.forEach(item => {
                const active = item === button;

                item.classList.toggle("is-active", active);

                item.setAttribute("aria-pressed", String(active));
            });

            filterTeam();
        });
    });

    teamSemester?.addEventListener("change", filterTeam);

    if (teamCards.length) {
        filterTeam();
    }

    // Os filtros de Projetos & Eventos agora ficam em js/projetos.js
    // (a página também mostra os projetos publicados pelo site).

    // =========================================================
    // BUSCA E FILTROS DOS CURSOS
    // =========================================================

    const courseSearch = document.getElementById("course-search");

    const courseCards = [
        ...document.querySelectorAll("#course-grid .course-card")
    ];

    const courseLevelButtons = document.querySelectorAll(
        "[data-course-level]"
    );

    let selectedCourseLevel = "all";

    function filterCourses() {
        const query = (courseSearch?.value || "")
            .trim()
            .toLocaleLowerCase("pt-BR");

        courseCards.forEach(card => {
            const levels = (card.dataset.courseLevels || "")
                .split(" ");

            const text = (
                `${card.dataset.courseSearch || ""} ${card.innerText}`
            ).toLocaleLowerCase("pt-BR");

            const levelOk =
                selectedCourseLevel === "all" ||
                levels.includes(selectedCourseLevel);

            card.hidden = !(levelOk && text.includes(query));
        });

        const hasVisibleCourses = courseCards.some(
            card => !card.hidden
        );

        const empty = document.getElementById("course-empty");

        if (empty) {
            empty.hidden = hasVisibleCourses;
        }
    }

    courseSearch?.addEventListener("input", filterCourses);

    courseLevelButtons.forEach(button => {
        button.addEventListener("click", () => {
            selectedCourseLevel = button.dataset.courseLevel;

            courseLevelButtons.forEach(item => {
                const active = item === button;

                item.classList.toggle("is-active", active);
                item.setAttribute("aria-pressed", String(active));
            });

            filterCourses();
        });
    });

    if (courseCards.length) {
        filterCourses();
    }

    // O portal de carreira agora fica em js/carreira.js (lê as vagas do banco).


});