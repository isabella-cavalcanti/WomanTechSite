// =========================================================
// ACESSIBILIDADE — modo escuro, alto contraste, tamanho do texto e Libras
// Este arquivo é carregado no <head> de todas as páginas (sem "defer")
// para aplicar o tema antes da página aparecer.
// =========================================================

// Lê uma preferência salva no navegador (com proteção caso o navegador bloqueie).
function lerPreferencia(chave, padrao) {
    try {
        return localStorage.getItem(chave) || padrao;
    } catch (erro) {
        return padrao;
    }
}

// Salva uma preferência no navegador.
function salvarPreferencia(chave, valor) {
    try {
        localStorage.setItem(chave, valor);
    } catch (erro) {
        console.warn("Não foi possível salvar a preferência.", erro);
    }
}

// Aplica as preferências no <html> usando atributos data-*.
// O CSS (acessibilidade.css) usa esses atributos para trocar as cores.
function aplicarPreferencias() {
    const html = document.documentElement;

    html.dataset.tema = lerPreferencia("wt-tema", "claro");          // claro | escuro
    html.dataset.contraste = lerPreferencia("wt-contraste", "normal"); // normal | alto
    html.dataset.fonte = lerPreferencia("wt-fonte", "0");             // 0, 1, 2 ou 3
}

aplicarPreferencias();

// Controla o carregamento do VLibras para garantir que ele só inicie
// depois que o script externo carregar E o <div vw> já estiver no <body>.
let vlibrasScriptPronto = false;
let vlibrasDomPronto = false;

function iniciarVlibras() {
    if (vlibrasScriptPronto && vlibrasDomPronto && window.VLibras) {
        new window.VLibras.Widget("https://vlibras.gov.br/app");
    }
}

const scriptVlibras = document.createElement("script");
scriptVlibras.src = "https://vlibras.gov.br/app/vlibras-plugin.js";
scriptVlibras.onload = () => {
    vlibrasScriptPronto = true;
    iniciarVlibras();
};
scriptVlibras.onerror = () => {
    console.warn("VLibras não carregou (sem internet ou bloqueado).");
};
document.head.appendChild(scriptVlibras);

document.addEventListener("DOMContentLoaded", () => {
    const html = document.documentElement;

    // ---------- Monta o botão e o painel de acessibilidade ----------
    const widget = document.createElement("div");
    widget.className = "a11y-widget";
    widget.innerHTML = `
        <button type="button" class="a11y-toggle" id="a11y-toggle"
            aria-expanded="false" aria-controls="a11y-panel" aria-label="Abrir opções de acessibilidade">
            <i data-lucide="moon" width="24" height="24" aria-hidden="true"></i>
        </button>

        <div class="a11y-panel" id="a11y-panel" role="dialog" aria-label="Opções de acessibilidade" hidden>
            <p class="a11y-panel__title">Acessibilidade</p>

            <button type="button" class="a11y-option" id="a11y-escuro" aria-pressed="false">
                <i data-lucide="moon" width="16" height="16" aria-hidden="true"></i> Modo escuro
            </button>

            <button type="button" class="a11y-option" id="a11y-contraste" aria-pressed="false">
                <i data-lucide="contrast" width="16" height="16" aria-hidden="true"></i> Contraste alto
            </button>

            <p class="a11y-panel__label" id="a11y-fonte-label">Tamanho do texto</p>
            <div class="a11y-font" role="group" aria-labelledby="a11y-fonte-label">
                <button type="button" id="a11y-menor" aria-label="Diminuir texto">
                    <i data-lucide="minus" width="16" height="16" aria-hidden="true"></i>
                </button>
                <span id="a11y-fonte-valor">100%</span>
                <button type="button" id="a11y-maior" aria-label="Aumentar texto">
                    <i data-lucide="plus" width="16" height="16" aria-hidden="true"></i>
                </button>
            </div>

            <button type="button" class="a11y-reset" id="a11y-reset">Restaurar padrão</button>

            <p class="a11y-panel__hint">A tradução em Libras fica no botão azul (VLibras).</p>
        </div>
    `;
    document.body.appendChild(widget);

    const botaoAbrir = document.getElementById("a11y-toggle");
    const painel = document.getElementById("a11y-panel");
    const botaoEscuro = document.getElementById("a11y-escuro");
    const botaoContraste = document.getElementById("a11y-contraste");
    const valorFonte = document.getElementById("a11y-fonte-valor");
    const tamanhos = ["100%", "112%", "125%", "137%"];

    // Atualiza o visual dos botões conforme o estado atual.
    function atualizarBotoes() {
        botaoEscuro.setAttribute("aria-pressed", String(html.dataset.tema === "escuro"));
        botaoContraste.setAttribute("aria-pressed", String(html.dataset.contraste === "alto"));
        valorFonte.textContent = tamanhos[Number(html.dataset.fonte)] || "100%";
    }

    // Abre e fecha o painel.
    botaoAbrir.addEventListener("click", () => {
        const abrir = painel.hidden;
        painel.hidden = !abrir;
        botaoAbrir.setAttribute("aria-expanded", String(abrir));
    });

    // Fecha o painel com Esc.
    document.addEventListener("keydown", evento => {
        if (evento.key === "Escape" && !painel.hidden) {
            painel.hidden = true;
            botaoAbrir.setAttribute("aria-expanded", "false");
            botaoAbrir.focus();
        }
    });

    // Modo escuro e contraste alto não ficam ligados ao mesmo tempo.
    botaoEscuro.addEventListener("click", () => {
        const ligar = html.dataset.tema !== "escuro";
        html.dataset.tema = ligar ? "escuro" : "claro";
        if (ligar) html.dataset.contraste = "normal";
        salvarPreferencia("wt-tema", html.dataset.tema);
        salvarPreferencia("wt-contraste", html.dataset.contraste);
        atualizarBotoes();
    });

    botaoContraste.addEventListener("click", () => {
        const ligar = html.dataset.contraste !== "alto";
        html.dataset.contraste = ligar ? "alto" : "normal";
        if (ligar) html.dataset.tema = "claro";
        salvarPreferencia("wt-tema", html.dataset.tema);
        salvarPreferencia("wt-contraste", html.dataset.contraste);
        atualizarBotoes();
    });

    // Tamanho do texto: de 0 (100%) até 3 (137%).
    function mudarFonte(passo) {
        let nivel = Number(html.dataset.fonte) + passo;
        if (nivel < 0) nivel = 0;
        if (nivel > 3) nivel = 3;
        html.dataset.fonte = String(nivel);
        salvarPreferencia("wt-fonte", html.dataset.fonte);
        atualizarBotoes();
    }

    document.getElementById("a11y-menor").addEventListener("click", () => mudarFonte(-1));
    document.getElementById("a11y-maior").addEventListener("click", () => mudarFonte(1));

    document.getElementById("a11y-reset").addEventListener("click", () => {
        html.dataset.tema = "claro";
        html.dataset.contraste = "normal";
        html.dataset.fonte = "0";
        salvarPreferencia("wt-tema", "claro");
        salvarPreferencia("wt-contraste", "normal");
        salvarPreferencia("wt-fonte", "0");
        atualizarBotoes();
    });

    atualizarBotoes();

    // ---------- VLibras (tradução para Libras do Governo Federal) ----------
    // O próprio VLibras cria o botão azul com a mãozinha.
    const vlibras = document.createElement("div");
    vlibras.setAttribute("vw", "");
    vlibras.className = "enabled";
    vlibras.innerHTML = `
        <div vw-access-button class="active"></div>
        <div vw-plugin-wrapper><div class="vw-plugin-top-wrapper"></div></div>
    `;
    document.body.appendChild(vlibras);

    vlibrasDomPronto = true;
    iniciarVlibras();

    // Botão nosso para FECHAR o VLibras. No celular, o "X" do próprio VLibras às vezes
    // fica escondido; este botão aparece embaixo, no meio da tela, sempre que ele abre.
    const fecharLibras = document.createElement("button");
    fecharLibras.type = "button";
    fecharLibras.className = "fechar-libras";
    fecharLibras.innerHTML = '<i data-lucide="x" width="18" height="18" aria-hidden="true"></i> Fechar Libras';
    fecharLibras.hidden = true;
    document.body.appendChild(fecharLibras);

    function librasAberto() {
        const janela = vlibras.querySelector("[vw-plugin-wrapper]");
        return !!(janela && janela.classList.contains("active"));
    }

    function fecharVlibras() {
        // Tenta o botão de fechar do próprio VLibras; se não achar, fecha "na mão".
        const xDoVlibras = vlibras.querySelector(".vpw-settings-btn-close, [vp-close-button], .vp-close-button");
        if (xDoVlibras) xDoVlibras.click();
        vlibras.querySelector("[vw-plugin-wrapper]").classList.remove("active");
        vlibras.querySelector("[vw-access-button]").classList.add("active");
        fecharLibras.hidden = true;
    }

    fecharLibras.addEventListener("click", fecharVlibras);
    document.addEventListener("keydown", e => {
        if (e.key === "Escape" && librasAberto()) fecharVlibras();
    });

    // Mostra o botão só quando o VLibras está aberto
    new MutationObserver(() => { fecharLibras.hidden = !librasAberto(); })
        .observe(vlibras, { attributes: true, subtree: true, attributeFilter: ["class"] });

    // Renderiza os ícones da Lucide inseridos no painel e no botão de fechar Libras
    if (window.lucide) {
        lucide.createIcons();
    }
});