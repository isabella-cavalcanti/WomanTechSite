// =========================================================
// MINHA ÁREA — mostra só o que o papel e as permissões liberam
// Usa: Auth (auth.js)
// =========================================================

document.addEventListener("DOMContentLoaded", async () => {
    const p = await Auth.exigir();
    if (!p) return;

    /*
     * Cada item aparece só para quem "pode" (mesma regra do Auth.pode).
     * link preenchido: página pronta · link vazio: aparece como "Em breve" (use para coisas novas).
     */
    const SECOES = [
        {
            titulo: "Para você",
            itens: [
                { nome: "Cursos", texto: "Trilhas do iniciante ao avançado, com prova e certificado.", regra: {}, link: "cursos.html" },
                { nome: "Carreira", texto: "Vagas de aprendiz, estágio e CLT, com link para a vaga original.", regra: {}, link: "carreira.html" },
                { nome: "Meus certificados", texto: "Certificados dos cursos concluídos.", regra: {}, link: "certificados.html" },
                { nome: "Comunidade de carreira", texto: "Tire dúvidas sobre carreira e veja dicas das mentoras.", regra: {}, link: "comunidade.html" },
                { nome: "Verificar certificado", texto: "Confira se um certificado é verdadeiro pelo código.", regra: {}, link: "certificado.html" }
            ]
        },
        {
            titulo: "Portal das integrantes",
            itens: [
                { nome: "Avisos", texto: "Recados da coordenação e do seu grupo.", regra: { nivel: "integrante" }, link: "portal.html#avisos" },
                { nome: "Tarefas e entregas", texto: "O que você precisa entregar e quando.", regra: { nivel: "integrante" }, link: "portal.html#tarefas" },
                { nome: "Minhas horas", texto: "Horas de extensão e meta do semestre.", regra: { nivel: "integrante" }, link: "portal.html#horas" },
                { nome: "Acervo", texto: "Tudo o que o projeto já produziu.", regra: { nivel: "integrante" }, link: "portal.html#acervo" }
            ]
        },
        {
            titulo: "Team líder",
            itens: [
                { nome: "Meu grupo", texto: "Acompanhar entregas e prazos, dar a 1ª avaliação e enviar o relatório semanal.", regra: { nivel: "lider" }, link: "portal.html#grupo" }
            ]
        },
        {
            titulo: "Funções especiais",
            itens: [
                { nome: "Postar aulas", texto: "Publicar aulas e montar provas nos cursos.", regra: { permissao: "postar_aulas" }, link: "admin.html#postar" },
                { nome: "Aprovar vagas", texto: "Cadastrar vagas e revisar as que vão para o mural.", regra: { permissao: "aprovar_vagas" }, link: "admin.html#vagas" },
                { nome: "Mentoria na comunidade", texto: "Postar dicas e avisos e responder perguntas como mentora.", regra: { permissao: "mentora_carreira" }, link: "comunidade.html" },
                { nome: "Publicar projetos e eventos", texto: "Postar em Projetos & Eventos, com fotos.", regra: { permissao: "publicar_projetos" }, link: "publicar-projetos.html" }
            ]
        },
        {
            titulo: "Coordenação",
            itens: [
                { nome: "Painel da coordenação", texto: "Estatísticas dos cursos, aulas e provas.", regra: { nivel: "admin" }, link: "admin.html" },
                { nome: "Usuários", texto: "Definir papel, grupo e permissões de cada pessoa.", regra: { nivel: "admin" }, link: "admin.html#usuarios" },
                { nome: "Importar integrantes", texto: "Cadastrar as integrantes a partir da planilha de inscrição.", regra: { nivel: "admin" }, link: "admin.html#importar" }
            ]
        }
    ];

    function card(item) {
        const pronto = item.link !== "";
        const el = document.createElement(pronto ? "a" : "div");
        el.className = "area-card";
        if (pronto) el.href = item.link;

        const nome = document.createElement("strong");
        nome.textContent = item.nome;
        const texto = document.createElement("p");
        texto.textContent = item.texto;
        const tag = document.createElement("span");
        tag.className = pronto ? "area-tag area-tag--pronto" : "area-tag";
        tag.textContent = pronto ? "Abrir →" : "Em breve";

        el.append(nome, texto, tag);
        return el;
    }

    function desenhar(perfil) {
        const nome = perfil.nome || perfil.email.split("@")[0];
        document.getElementById("ola-nome").textContent = nome;
        document.getElementById("avatar").textContent = iniciaisDe(nome) || nome[0].toUpperCase();

        // Selos: papel, grupo, semestre e permissões extras.
        const selos = document.getElementById("selos");
        selos.innerHTML = "";
        const lista = [{ texto: NOMES_PAPEL[perfil.papel] || perfil.papel, papel: true }];
        if (perfil.grupo) lista.push({ texto: "Grupo: " + perfil.grupo });
        if (perfil.semestre) lista.push({ texto: perfil.semestre });
        (perfil.permissoes || []).forEach(k => lista.push({ texto: PERMISSOES[k] || k }));

        lista.forEach(selo => {
            const span = document.createElement("span");
            span.className = selo.papel ? "area-selo area-selo--papel" : "area-selo";
            span.textContent = selo.texto;
            selos.appendChild(span);
        });

        // Seções que a pessoa pode ver.
        const area = document.getElementById("secoes");
        area.innerHTML = "";

        SECOES.forEach(secao => {
            const itens = secao.itens.filter(item => Auth.pode(perfil, item.regra));
            if (itens.length === 0) return;

            const bloco = document.createElement("section");
            bloco.className = "area-secao";
            const titulo = document.createElement("h2");
            titulo.textContent = secao.titulo;
            const grade = document.createElement("div");
            grade.className = "area-grid";
            itens.forEach(item => grade.appendChild(card(item)));

            bloco.append(titulo, grade);
            area.appendChild(bloco);
        });
    }

    desenhar(p);
    document.getElementById("area-carregando").hidden = true;

    document.getElementById("btn-sair").addEventListener("click", Auth.sair);

    // Editar o próprio nome.
    const formNome = document.getElementById("form-nome");
    const campoNome = document.getElementById("novo-nome");

    document.getElementById("btn-editar-nome").addEventListener("click", () => {
        formNome.hidden = !formNome.hidden;
        campoNome.value = p.nome || "";
        campoNome.focus();
    });

    formNome.addEventListener("submit", async evento => {
        evento.preventDefault();

        if (campoNome.value.trim().length < 2) {
            mostrarErro(campoNome, "Digite seu nome.");
            return;
        }
        mostrarErro(campoNome, "");

        const { error } = await Auth.sb.rpc("atualizar_meu_nome", { novo_nome: campoNome.value });
        if (error) {
            mostrarErro(campoNome, "Não foi possível salvar agora. Tente de novo.");
            return;
        }

        const novo = await Auth.perfil(true);
        formNome.hidden = true;
        desenhar(novo);
    });
});
