// =========================================================
// PUBLICAR PROJETOS E EVENTOS
// Quem pode: admin ou quem tem a permissão "Publicar projetos".
// A foto vai para o Storage do Supabase (pasta "projetos").
// =========================================================

document.addEventListener("DOMContentLoaded", async () => {
    const eu = await Auth.exigir({ permissao: "publicar_projetos" });
    if (!eu) return;

    document.getElementById("pub-conteudo").hidden = false;

    const sb = Auth.sb;
    const form = document.getElementById("form-projeto");
    const status = document.getElementById("proj-status");
    const lista = document.getElementById("lista-projetos");
    const TIPOS = { oficina: "Oficina", evento: "Evento", visita: "Visita técnica", material: "Material educativo" };
    const TAMANHO_MAX = 3 * 1024 * 1024; // 3 MB
    let editando = null; // projeto que está sendo editado (ou null para novo)

    const campo = id => document.getElementById(id);

    const hoje = new Date();
    campo("proj-semestre").value = hoje.getFullYear() + "/" + (hoje.getMonth() < 6 ? "1" : "2");

    function mostrarStatus(texto, ok) {
        status.textContent = texto;
        status.classList.toggle("is-error", !ok);
        status.hidden = false;
    }

    // Envia a foto e devolve o endereço público dela
    async function enviarFoto(arquivo) {
        const nomeLimpo = arquivo.name.toLowerCase().replace(/[^a-z0-9.]+/g, "-");
        const caminho = Date.now() + "-" + nomeLimpo;

        const { error } = await sb.storage.from("projetos").upload(caminho, arquivo);
        if (error) throw error;

        return sb.storage.from("projetos").getPublicUrl(caminho).data.publicUrl;
    }

    function limpar() {
        form.reset();
        editando = null;
        campo("proj-semestre").value = hoje.getFullYear() + "/" + (hoje.getMonth() < 6 ? "1" : "2");
        campo("form-projeto-titulo").textContent = "Novo registro";
        campo("proj-salvar").textContent = "Publicar";
        campo("proj-cancelar").hidden = true;
    }

    campo("proj-cancelar").addEventListener("click", limpar);

    form.addEventListener("submit", async e => {
        e.preventDefault();
        const foto = campo("proj-foto").files[0];

        const erros = validarCampos([
            { campo: campo("proj-titulo"), regra: v => v.length >= 3, mensagem: "Escreva o título (pelo menos 3 letras)." },
            { campo: campo("proj-semestre"), regra: v => /^\d{4}\/[12]$/.test(v), mensagem: "Use o formato 2026/2." },
            { campo: campo("proj-descricao"), regra: v => v.length >= 10, mensagem: "Conte um pouco do que aconteceu (pelo menos 10 letras)." },
            { campo: campo("proj-link"), regra: v => v === "" || /^https:\/\/\S+$/.test(v), mensagem: "O link precisa começar com https://" },
            { campo: campo("proj-foto"), regra: () => !foto || (foto.type.startsWith("image/") && foto.size <= TAMANHO_MAX), mensagem: "Escolha uma imagem de até 3 MB." }
        ]);
        if (erros > 0) return;

        campo("proj-salvar").disabled = true;
        mostrarStatus("Salvando...", true);

        try {
            const dados = {
                titulo: campo("proj-titulo").value.trim(),
                semestre: campo("proj-semestre").value.trim(),
                tipo: campo("proj-tipo").value,
                descricao: campo("proj-descricao").value.trim(),
                link: campo("proj-link").value.trim() || null
            };
            if (foto) dados.foto_url = await enviarFoto(foto);

            const { error } = editando
                ? await sb.from("projetos").update(dados).eq("id", editando.id)
                : await sb.from("projetos").insert(dados);
            if (error) throw error;

            mostrarStatus(editando ? "Alterações salvas!" : "Publicado! Já aparece em Projetos & Eventos.", true);
            limpar();
            carregar();
        } catch (erro) {
            mostrarStatus("Não consegui salvar: " + (erro.message || "tente de novo."), false);
        }
        campo("proj-salvar").disabled = false;
    });

    function editar(p) {
        editando = p;
        campo("proj-titulo").value = p.titulo;
        campo("proj-semestre").value = p.semestre;
        campo("proj-tipo").value = p.tipo;
        campo("proj-descricao").value = p.descricao;
        campo("proj-link").value = p.link || "";
        campo("form-projeto-titulo").textContent = "Editando: " + p.titulo;
        campo("proj-salvar").textContent = "Salvar alterações";
        campo("proj-cancelar").hidden = false;
        form.scrollIntoView({ behavior: "smooth" });
        campo("proj-titulo").focus();
    }

    function botao(texto, classe, acao) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = classe;
        b.textContent = texto;
        b.addEventListener("click", acao);
        return b;
    }

    async function carregar() {
        const { data, error } = await sb.from("projetos").select("*").order("created_at", { ascending: false });
        if (error) {
            lista.innerHTML = "<p>Não consegui carregar. Confira se o setup.sql foi rodado.</p>";
            return;
        }
        if (!data.length) {
            lista.innerHTML = '<p class="portal-vazio">Nada publicado pelo site ainda.</p>';
            return;
        }

        lista.innerHTML = "";
        data.forEach(p => {
            const card = document.createElement("article");
            card.className = "wt-card portal-item";
            card.innerHTML = `
                <div class="portal-item__topo">
                    <span class="portal-status ${p.publicado ? "portal-status--ok" : ""}">${p.publicado ? "No site" : "Escondido"}</span>
                    <small>${escapar(p.semestre)} · ${TIPOS[p.tipo] || escapar(p.tipo)}${p.foto_url ? " · com foto" : ""}</small>
                </div>
                <h3>${escapar(p.titulo)}</h3>
                <p class="portal-texto">${escapar(p.descricao)}</p>`;

            const acoes = document.createElement("div");
            acoes.className = "portal-acoes";
            acoes.appendChild(botao("Editar", "link-mini", () => editar(p)));
            acoes.appendChild(botao(p.publicado ? "Esconder do site" : "Mostrar no site", "link-mini", async () => {
                await sb.from("projetos").update({ publicado: !p.publicado }).eq("id", p.id);
                carregar();
            }));
            const apagar = botao("Apagar", "link-mini link-mini--perigo", async () => {
                if (!apagar.dataset.confirmar) {
                    apagar.dataset.confirmar = "1";
                    apagar.textContent = "Clique de novo para apagar";
                    return;
                }
                await sb.from("projetos").delete().eq("id", p.id);
                carregar();
            });
            acoes.appendChild(apagar);

            card.appendChild(acoes);
            lista.appendChild(card);
        });
    }

    carregar();
});
