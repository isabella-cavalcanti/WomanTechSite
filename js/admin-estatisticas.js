// =========================================================
// PAINEL — aba "Estatísticas" (só admin)
// Os números vêm direto do banco: ninguém precisa digitar nada.
// =========================================================

document.addEventListener("admin-pronto", async evento => {
    const eu = evento.detail;
    const vazio = document.getElementById("st-vazio");

    if (!Auth.configurado || !Auth.pode(eu, { nivel: "admin" })) {
        vazio.textContent = "Esta aba precisa do Supabase conectado.";
        return;
    }

    const sb = Auth.sb;

    // Contagens rápidas (head: true pede só o total, sem baixar as linhas)
    const contas = await sb.from("perfis").select("*", { count: "exact", head: true });
    const vagas = await sb.from("vagas").select("*", { count: "exact", head: true }).eq("status", "pendente");
    document.getElementById("st-contas").textContent = contas.count ?? "–";
    document.getElementById("st-vagas").textContent = vagas.count ?? "–";

    const resposta = await sb.rpc("estatisticas_cursos");
    const data = resposta.data || [];
    const error = resposta.error;
    if (error) {
        vazio.textContent = "Não consegui calcular. Confira se o setup.sql novo foi rodado.";
        return;
    }

    let inscritas = 0;
    let concluiram = 0;
    const corpo = document.getElementById("st-corpo");
    corpo.innerHTML = "";

    data.forEach(linha => {
        inscritas += linha.inscritas;
        concluiram += linha.concluiram;
        const taxa = linha.inscritas ? Math.round(linha.concluiram * 100 / linha.inscritas) : 0;

        const tr = document.createElement("tr");
        tr.innerHTML = `
            <td>${escapar(linha.trilha)}</td>
            <td>${linha.inscritas}</td>
            <td>${linha.concluiram}</td>
            <td><div class="progress"><span class="progress__bar" style="display:block"><span class="progress__fill" style="display:block;width:${taxa}%"></span></span><strong>${taxa}%</strong></div></td>`;
        corpo.appendChild(tr);
    });

    document.getElementById("st-inscritas").textContent = inscritas;
    document.getElementById("st-certificados").textContent = concluiram;
    document.getElementById("st-tabela").hidden = data.length === 0;
    vazio.textContent = data.length
        ? "Começaram = marcaram pelo menos uma aula como vista. Concluíram = passaram na prova final."
        : "Ainda não há trilhas. Os números aparecem quando os cursos forem publicados.";
});
