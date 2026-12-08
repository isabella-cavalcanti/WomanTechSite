/* =============================================================
 * WomanTech — login, papéis e permissões (usado em várias páginas)
 *
 * PAPÉIS (cada um inclui tudo do anterior):
 *   aluna → integrante → lider (team líder) → admin
 *
 * PERMISSÕES EXTRAS: dadas a pessoas específicas pela aba Usuários
 * do painel da coordenação.
 *
 * Importante: esconder botões aqui é só conforto visual. Quem de fato
 * bloqueia é o banco (regras em supabase/setup.sql).
 *
 * Precisa, antes deste arquivo:
 *   <script src="js/config.js"></script>
 *   <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js"></script>
 * ============================================================= */
const NIVEIS = { aluna: 1, integrante: 2, lider: 3, admin: 4 };

const NOMES_PAPEL = {
    aluna: "Aluna",
    integrante: "Integrante",
    lider: "Team líder",
    admin: "Admin"
};

const PERMISSOES = {
    publicar_projetos: "Publicar projetos e eventos",
    aprovar_vagas: "Aprovar vagas",
    postar_aulas: "Postar aulas"
};

// O config.js está preenchido?
function supabaseConfigurado() {
    return typeof SUPABASE_URL !== "undefined" && SUPABASE_URL !== "" && SUPABASE_ANON_KEY !== "";
}

// Evita que um texto vire HTML.
function escapar(texto) {
    const div = document.createElement("div");
    div.textContent = texto ?? "";
    return div.innerHTML;
}

// "Isabella Cavalcanti" -> "IC"
function iniciaisDe(nome) {
    return (nome || "")
        .trim()
        .split(/\s+/)
        .filter(parte => parte.length > 2)
        .slice(0, 2)
        .map(parte => parte[0].toUpperCase())
        .join("");
}

const Auth = (function () {
    const configurado = supabaseConfigurado() && window.supabase;
    const sb = configurado ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;
    let cache = null;

    // Perfil de quem está logada (ou null).
    async function perfil(forcar = false) {
        if (!sb) return null;
        if (cache && !forcar) return cache;

        const { data: { session } } = await sb.auth.getSession();
        if (!session) {
            cache = null;
            return null;
        }

        const { data } = await sb.from("perfis").select("*").eq("user_id", session.user.id).maybeSingle();
        cache = data || null;
        return cache;
    }

    // regra: { nivel: "integrante" } e/ou { permissao: "publicar_projetos" }
    function pode(p, regra = {}) {
        if (!p) return false;
        const meu = NIVEIS[p.papel] || 0;
        if (meu === NIVEIS.admin) return true;
        if (regra.nivel && meu < NIVEIS[regra.nivel]) return false;
        if (regra.permissao && !(p.permissoes || []).includes(regra.permissao)) return false;
        return true;
    }

    // Troca o conteúdo da página por um aviso (sem acesso, sem login etc.).
    function telaAviso(icone, titulo, texto, botao) {
        const alvo = document.querySelector("main") || document.body;
        alvo.innerHTML = `
            <section class="section">
                <div class="container">
                    <div class="wt-card aviso-card">
                        <span class="aviso-icone" aria-hidden="true">
                            <i data-lucide="${escapar(icone)}" width="28" height="28"></i>
                        </span>
                        <h1>${titulo}</h1>
                        <p>${texto}</p>
                        ${botao ? `<a class="button button--primary" href="${botao.href}">${botao.texto}</a>` : ""}
                    </div>
                </div>
            </section>`;
        if (window.lucide) lucide.createIcons();
    }

    // Use no topo de páginas restritas. Devolve o perfil ou null (e já mostra o aviso).
    async function exigir(regra = {}) {
        if (!sb) {
            telaAviso("settings", "Login ainda não conectado",
                "Preencha <code>js/config.js</code> com os dados do Supabase e rode <code>supabase/setup.sql</code>. O passo a passo está no README.");
            return null;
        }

        const p = await perfil();

        if (!p) {
            const volta = encodeURIComponent(location.pathname.split("/").pop() + location.search);
            location.replace(`entrar.html?volta=${volta}`);
            return null;
        }

        // Entrou com a senha inicial (Mack@ + RA)? Primeiro precisa criar uma senha própria.
        if (p.trocar_senha) {
            location.replace("entrar.html?trocar=1");
            return null;
        }

        if (!pode(p, regra)) {
            telaAviso("circle-alert", "Você não tem acesso a esta área",
                `Sua conta é de <b>${escapar(NOMES_PAPEL[p.papel] || p.papel)}</b>. Se precisar de acesso, fale com a coordenação do WomanTech.`,
                { href: "area.html", texto: "Voltar para Minha área" });
            return null;
        }

        return p;
    }

    async function sair() {
        if (sb) await sb.auth.signOut();
        cache = null;
        location.href = "index.html";
    }

    return { sb, configurado: !!sb, perfil, pode, exigir, sair, telaAviso };
})();
