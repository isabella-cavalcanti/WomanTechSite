// =========================================================
// PORTAL — aba "Avisos"
// Admin: avisa todas as integrantes ou um grupo.
// Team líder: avisa o próprio grupo.
// Integrante: só lê.
// =========================================================

document.addEventListener("portal-pronto", () => {
    const sb = Auth.sb;
    const form = document.getElementById("form-aviso");
    const para = document.getElementById("aviso-para");
    const lista = document.getElementById("lista-avisos");

    // ---------- Quem pode escrever ----------
    if (Portal.ehAdmin) {
        para.innerHTML = '<option value="">Todas as integrantes</option>';
        (Portal.grupos || []).forEach(g => {
            const op = document.createElement("option");
            op.value = g;
            op.textContent = "Só o grupo " + g;
            para.appendChild(op);
        });
        form.hidden = false;
    } else if (Portal.ehLider && Portal.grupo) {
        para.innerHTML = "";
        const op = document.createElement("option");
        op.value = Portal.grupo;
        op.textContent = "Meu grupo (" + Portal.grupo + ")";
        para.appendChild(op);
        form.hidden = false;
    }

    form.addEventListener("submit", async e => {
        e.preventDefault();
        const titulo = document.getElementById("aviso-titulo");
        const texto = document.getElementById("aviso-texto");

        const erros = validarCampos([
            { campo: titulo, regra: v => v.length >= 3, mensagem: "Escreva um título (pelo menos 3 letras)." },
            { campo: texto, regra: v => v.length >= 3, mensagem: "Escreva a mensagem." }
        ]);
        if (erros > 0) return;

        const { error } = await sb.from("avisos").insert({
            titulo: titulo.value.trim(),
            texto: texto.value.trim(),
            grupo: para.value || null
        });

        if (error) {
            mostrarErro(texto, "Não consegui publicar agora. Tente de novo.");
            return;
        }

        form.reset();
        carregar();
    });

    // ---------- Lista ----------
    async function carregar() {
        lista.innerHTML = "<p>Carregando...</p>";

        const { data, error } = await sb.from("avisos").select("*").order("criado_em", { ascending: false });

        if (error) {
            lista.innerHTML = "<p>Não consegui carregar os avisos.</p>";
            return;
        }
        if (!data.length) {
            lista.innerHTML = '<p class="portal-vazio">Nenhum aviso por enquanto.</p>';
            return;
        }

        lista.innerHTML = "";
        data.forEach(aviso => {
            const card = document.createElement("article");
            card.className = "wt-card portal-item";
            card.innerHTML = `
                <div class="portal-item__topo">
                    <span class="portal-selo">${aviso.grupo ? "Grupo " + escapar(aviso.grupo) : "Para todas"}</span>
                    <small>${escapar(aviso.autor_nome || "Coordenação")} · ${dataBR(aviso.criado_em)}</small>
                </div>
                <h3>${escapar(aviso.titulo)}</h3>
                <p class="portal-texto">${escapar(aviso.texto)}</p>`;

            if (aviso.autor === Portal.eu.user_id || Portal.ehAdmin) {
                const apagar = document.createElement("button");
                apagar.type = "button";
                apagar.className = "link-mini link-mini--perigo";
                apagar.textContent = "Apagar aviso";
                apagar.addEventListener("click", async () => {
                    if (!apagar.dataset.confirmar) {
                        apagar.dataset.confirmar = "1";
                        apagar.textContent = "Clique de novo para apagar";
                        return;
                    }
                    await sb.from("avisos").delete().eq("id", aviso.id);
                    carregar();
                });
                card.appendChild(apagar);
            }

            lista.appendChild(card);
        });
    }

    carregar();
});
