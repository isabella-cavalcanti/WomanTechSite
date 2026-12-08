// =========================================================
// PAINEL — aba "Postar aula"
// Escolher uma trilha que já existe OU criar uma nova, e postar aulas.
// Quem pode: admin ou quem tem a permissão "Postar aulas".
// Usa: Auth (auth.js), validarCampos() e mostrarErro() (script.js)
// =========================================================

const NOVA_TRILHA = "__nova__";
const NOMES_NIVEL = { iniciante: "Iniciante", intermediario: "Intermediário", avancado: "Avançado" };

document.addEventListener("admin-pronto", evento => {
    const eu = evento.detail;
    const status = document.getElementById("aula-status");
    const selTrilha = document.getElementById("aula-trilha");
    const selNivel = document.getElementById("aula-nivel");
    const lista = document.getElementById("lista-aulas");
    const resumo = document.getElementById("aulas-resumo");

    function mostrarStatus(texto, ok) {
        status.textContent = texto;
        status.classList.toggle("is-error", !ok);
        status.hidden = false;
    }

    if (!Auth.configurado || !Auth.pode(eu, { permissao: "postar_aulas" })) {
        selTrilha.innerHTML = '<option value="">—</option>';
        document.getElementById("aula-publicar").disabled = true;
        document.getElementById("aula-rascunho").disabled = true;
        mostrarStatus(Auth.configurado
            ? "Você não tem a permissão Postar aulas."
            : "Esta aba precisa do Supabase conectado (js/config.js).", false);
        return;
    }

    const sb = Auth.sb;
    let trilhas = [];

    // ---------- Trilhas ----------
    async function carregarTrilhas(escolher) {
        const { data, error } = await sb.from("trilhas").select("*").order("nome");
        if (error) {
            selTrilha.innerHTML = '<option value="">Erro ao carregar</option>';
            mostrarStatus("Não consegui carregar as trilhas. Confira se o setup.sql novo foi rodado no Supabase.", false);
            return;
        }

        trilhas = data;
        selTrilha.innerHTML = "";

        const vazio = document.createElement("option");
        vazio.value = "";
        vazio.textContent = trilhas.length ? "Escolha uma trilha" : "Nenhuma trilha ainda";
        selTrilha.appendChild(vazio);

        trilhas.forEach(t => {
            const op = document.createElement("option");
            op.value = t.id;
            op.textContent = t.nome;
            selTrilha.appendChild(op);
        });

        const nova = document.createElement("option");
        nova.value = NOVA_TRILHA;
        nova.textContent = "+ Criar nova trilha";
        selTrilha.appendChild(nova);

        // Sem nenhuma trilha, já abre o "criar nova".
        selTrilha.value = escolher || (trilhas.length ? "" : NOVA_TRILHA);
        trocouTrilha();
    }

    function trocouTrilha() {
        document.getElementById("nova-trilha").hidden = selTrilha.value !== NOVA_TRILHA;
        carregarAulas();
    }

    selTrilha.addEventListener("change", trocouTrilha);
    selNivel.addEventListener("change", carregarAulas);

    // ---------- Lista de aulas da trilha e do nível ----------
    async function carregarAulas() {
        lista.innerHTML = "";
        const trilha = trilhas.find(t => t.id === selTrilha.value);

        if (!trilha) {
            resumo.textContent = selTrilha.value === NOVA_TRILHA
                ? "A trilha nova é criada junto com a primeira aula."
                : "Escolha uma trilha para ver as aulas.";
            return;
        }

        const { data, error } = await sb.from("aulas")
            .select("*")
            .eq("trilha_id", trilha.id)
            .eq("nivel", selNivel.value)
            .order("criada_em");

        if (error) {
            resumo.textContent = "Não consegui carregar as aulas.";
            return;
        }

        resumo.textContent = `${trilha.nome} · ${NOMES_NIVEL[selNivel.value]} · ${data.length} ${data.length === 1 ? "aula" : "aulas"}`;

        data.forEach(aula => {
            const item = document.createElement("li");

            const texto = document.createElement("span");
            texto.textContent = aula.titulo;
            const estado = document.createElement("small");
            estado.textContent = aula.publicada ? "Publicada" : "Rascunho";
            texto.appendChild(estado);

            const acoes = document.createElement("span");
            acoes.className = "lesson-acoes";

            const alternar = document.createElement("button");
            alternar.type = "button";
            alternar.className = "link-mini";
            alternar.textContent = aula.publicada ? "Voltar a rascunho" : "Publicar";
            alternar.addEventListener("click", async () => {
                await sb.from("aulas").update({ publicada: !aula.publicada }).eq("id", aula.id);
                carregarAulas();
            });

            // Excluir pede um segundo clique.
            const excluir = document.createElement("button");
            excluir.type = "button";
            excluir.className = "link-mini link-mini--perigo";
            excluir.textContent = "Excluir";
            excluir.addEventListener("click", async () => {
                if (!excluir.dataset.confirmar) {
                    excluir.dataset.confirmar = "1";
                    excluir.textContent = "Confirmar exclusão";
                    return;
                }
                await sb.from("aulas").delete().eq("id", aula.id);
                carregarAulas();
            });

            acoes.append(alternar, excluir);
            item.append(texto, acoes);
            lista.appendChild(item);
        });
    }

    // ---------- Salvar aula (e criar trilha, se for nova) ----------
    function linkYoutube(texto) {
        return /^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//.test(texto);
    }

    async function salvar(publicar) {
        status.hidden = true;
        const ehNova = selTrilha.value === NOVA_TRILHA;
        const nomeNova = document.getElementById("nova-trilha-nome");

        const regras = [
            {
                campo: selTrilha,
                regra: valor => valor !== "",
                mensagem: "Escolha uma trilha ou crie uma nova."
            },
            {
                campo: document.getElementById("aula-titulo"),
                regra: valor => valor.length >= 3,
                mensagem: "Dê um título para a aula (mínimo de 3 letras)."
            },
            {
                campo: document.getElementById("aula-video"),
                regra: valor => (!publicar && valor === "") || linkYoutube(valor),
                mensagem: "Cole um link do YouTube, como https://youtu.be/abc123."
            },
            {
                campo: document.getElementById("aula-material"),
                regra: valor => valor === "" || valor.startsWith("https://"),
                mensagem: "O link do material precisa começar com https://"
            }
        ];

        if (ehNova) {
            regras.splice(1, 0, {
                campo: nomeNova,
                regra: valor => valor.length >= 3 &&
                    !trilhas.some(t => t.nome.toLowerCase() === valor.toLowerCase()),
                mensagem: "Dê um nome à trilha (mínimo de 3 letras) que ainda não exista."
            });
        }

        if (validarCampos(regras) > 0) return;

        // 1) Cria a trilha nova, se for o caso.
        let trilhaId = selTrilha.value;
        if (ehNova) {
            const { data, error } = await sb.from("trilhas")
                .insert({ nome: nomeNova.value.trim(), descricao: document.getElementById("nova-trilha-desc").value.trim() })
                .select()
                .single();

            if (error) {
                mostrarStatus("Não foi possível criar a trilha. Tente de novo.", false);
                return;
            }
            trilhaId = data.id;
        }

        // 2) Salva a aula.
        const video = document.getElementById("aula-video").value.trim();
        const material = document.getElementById("aula-material").value.trim();
        const titulo = document.getElementById("aula-titulo").value.trim();

        const { error } = await sb.from("aulas").insert({
            trilha_id: trilhaId,
            nivel: selNivel.value,
            titulo: titulo,
            video_url: video || null,
            descricao: document.getElementById("aula-descricao").value.trim(),
            material_url: material || null,
            publicada: publicar
        });

        if (error) {
            mostrarStatus("Não foi possível salvar a aula. Tente de novo.", false);
            return;
        }

        mostrarStatus(publicar ? `✓ Aula "${titulo}" publicada.` : `✓ Rascunho "${titulo}" salvo.`, true);

        // Limpa só os campos da aula (trilha e nível continuam escolhidos).
        ["aula-titulo", "aula-video", "aula-descricao", "aula-material", "nova-trilha-nome", "nova-trilha-desc"]
            .forEach(id => document.getElementById(id).value = "");

        await carregarTrilhas(trilhaId);
    }

    document.getElementById("form-aula").addEventListener("submit", evento => {
        evento.preventDefault();
        salvar(true);
    });

    document.getElementById("aula-rascunho").addEventListener("click", () => salvar(false));

    carregarTrilhas();
});
