// =========================================================
// PORTAL DAS INTEGRANTES — controle de acesso, abas e grupo
// Cada aba tem o seu arquivo: portal-avisos.js, portal-tarefas.js,
// portal-horas.js e portal-acervo.js (a aba "Meu grupo" fica em portal-tarefas.js).
//
// Quem entra: integrante, team líder e admin.
// O arquivo avisa as abas com o evento "portal-pronto" e, quando o admin
// troca de grupo, com o evento "grupo-mudou".
// =========================================================

// Informações que todas as abas usam
const Portal = {
    eu: null,
    ehAdmin: false,
    ehLider: false,
    grupo: null,      // grupo que está sendo visto
    membros: []       // pessoas do grupo (para líder e admin)
};

// "2026/2" para datas de julho a dezembro, "2026/1" de janeiro a junho
function semestreAtual() {
    const hoje = new Date();
    return hoje.getFullYear() + "/" + (hoje.getMonth() < 6 ? "1" : "2");
}

function dataBR(texto) {
    return new Date(texto.length === 10 ? texto + "T00:00:00" : texto).toLocaleDateString("pt-BR");
}

function hojeISO() {
    return new Date().toLocaleDateString("sv"); // formato AAAA-MM-DD no horário daqui
}

function nomeDe(pessoa) {
    return pessoa.nome || pessoa.email.split("@")[0];
}

document.addEventListener("DOMContentLoaded", async () => {
    const eu = await Auth.exigir({ nivel: "integrante" });
    if (!eu) {
        document.getElementById("portal-carregando").hidden = true;
        return;
    }

    Portal.eu = eu;
    Portal.ehAdmin = Auth.pode(eu, { nivel: "admin" });
    Portal.ehLider = Auth.pode(eu, { nivel: "lider" });
    Portal.grupo = eu.grupo || null;

    const sb = Auth.sb;
    const escolha = document.getElementById("portal-grupo");

    // ---------- Admin escolhe o grupo que quer ver ----------
    if (Portal.ehAdmin) {
        const { data } = await sb.from("perfis").select("grupo").neq("papel", "aluna");
        const grupos = [...new Set((data || []).map(p => p.grupo).filter(Boolean))].sort();

        if (grupos.length) {
            grupos.forEach(g => {
                const op = document.createElement("option");
                op.value = g;
                op.textContent = g;
                escolha.appendChild(op);
            });
            if (!grupos.includes(Portal.grupo)) Portal.grupo = grupos[0];
            escolha.value = Portal.grupo;
            document.getElementById("portal-grupo-escolha").hidden = false;
        }
        Portal.grupos = grupos;
    }

    // ---------- Pessoas do grupo (líder e admin) ----------
    async function carregarMembros() {
        Portal.membros = [];
        if (!Portal.ehLider || !Portal.grupo) return;

        const { data } = await sb.from("perfis")
            .select("user_id, nome, email, papel, grupo")
            .eq("grupo", Portal.grupo)
            .order("nome");
        Portal.membros = (data || []).filter(p => p.papel !== "aluna");
    }

    await carregarMembros();

    escolha.addEventListener("change", async () => {
        Portal.grupo = escolha.value;
        await carregarMembros();
        document.dispatchEvent(new CustomEvent("grupo-mudou"));
    });

    // ---------- Texto do topo ----------
    document.getElementById("portal-sub").textContent = Portal.grupo
        ? `${NOMES_PAPEL[eu.papel]}${Portal.ehAdmin ? "" : " · Grupo " + Portal.grupo} · Semestre ${semestreAtual()}`
        : `${NOMES_PAPEL[eu.papel]} · você ainda não está em um grupo (a coordenação define o grupo).`;

    // ---------- Abas ----------
    if (Portal.ehLider) document.querySelector("[data-so-lider]").hidden = false;
    if (Portal.ehAdmin) document.querySelector("[data-so-lider]").textContent = "Grupos";

    const botoes = document.querySelectorAll("[data-aba]");

    function abrirAba(nome) {
        const botao = document.querySelector(`[data-aba="${nome}"]`);
        if (!botao || botao.hidden) return false;

        botoes.forEach(b => {
            b.classList.toggle("is-active", b === botao);
            if (b === botao) b.setAttribute("aria-current", "page");
            else b.removeAttribute("aria-current");
        });
        document.querySelectorAll(".portal-aba").forEach(aba => {
            aba.hidden = aba.id !== "aba-" + nome;
        });
        return true;
    }

    botoes.forEach(b => b.addEventListener("click", () => {
        abrirAba(b.dataset.aba);
        history.replaceState(null, "", "#" + b.dataset.aba);
    }));

    if (!abrirAba(location.hash.slice(1))) abrirAba("avisos");

    document.getElementById("portal-carregando").hidden = true;
    document.getElementById("portal").hidden = false;

    document.dispatchEvent(new CustomEvent("portal-pronto"));
});
