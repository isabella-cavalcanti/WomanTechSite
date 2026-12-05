// =========================================================
// PAINEL DA COORDENAÇÃO — controle de acesso e troca de telas
// As abas Usuários e Importar integrantes ficam em admin-usuarios.js.
// Estatísticas, Postar aula e Montar prova chegam com as tabelas dos cursos.
// =========================================================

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
});
