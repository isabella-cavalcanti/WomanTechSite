// =============================================================
// MEUS CERTIFICADOS
// Lista os certificados da pessoa logada. "Ver e salvar em PDF" preenche
// o modelo escondido da página e abre a janela de impressão do navegador.
// =============================================================

document.addEventListener("DOMContentLoaded", async () => {
    const eu = await Auth.exigir();
    if (!eu) return;

    const lista = document.getElementById("lista-certificados");
    const { data, error } = await Auth.sb.from("certificados")
        .select("*")
        .eq("user_id", eu.user_id)
        .order("emitido_em", { ascending: false });

    if (error) {
        lista.innerHTML = "<p>Não consegui carregar seus certificados agora.</p>";
        return;
    }

    if (!data.length) {
        lista.innerHTML = `<p class="portal-vazio">Você ainda não tem certificados. Conclua uma trilha e passe na
            prova final para ganhar o seu! <a href="cursos.html">Ver cursos</a></p>`;
        return;
    }

    // Endereço da página de verificação (funciona no GitHub Pages e no Vercel)
    const paginaVerificar = new URL("certificado.html", location.href).href;

    lista.innerHTML = "";
    data.forEach(c => {
        const dataBr = new Date(c.emitido_em + "T00:00:00").toLocaleDateString("pt-BR");
        const card = document.createElement("article");
        card.className = "wt-card portal-item cert-item";
        card.innerHTML = `
            <span class="cert-item__selo" aria-hidden="true">✓</span>
            <div>
                <h2>${escapar(c.trilha_nome)}</h2>
                <p class="admin-small">${c.horas} horas · emitido em ${dataBr}</p>
                <p class="admin-small">Código: <b>${escapar(c.codigo)}</b></p>
            </div>`;

        const botao = document.createElement("button");
        botao.type = "button";
        botao.className = "button button--primary button--small";
        botao.textContent = "Ver e salvar em PDF";
        botao.addEventListener("click", () => {
            document.getElementById("imp-nome").textContent = c.nome;
            document.getElementById("imp-trilha").textContent = c.trilha_nome;
            document.getElementById("imp-horas").textContent = c.horas;
            document.getElementById("imp-data").textContent = dataBr;
            document.getElementById("imp-codigo").textContent = c.codigo;
            document.getElementById("imp-link").textContent = paginaVerificar + "?codigo=" + c.codigo;
            window.print();
        });

        card.appendChild(botao);
        lista.appendChild(card);
    });
});
