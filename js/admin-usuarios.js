// =========================================================
// PAINEL — abas "Usuários" e "Importar integrantes"
// Só funciona com o Supabase conectado (js/config.js).
// Usa: Auth (auth.js), mostrarErro() (script.js) e a biblioteca XLSX.
// =========================================================

// Explica em português por que a função admin-contas não funcionou.
// Assim dá para saber o que arrumar no Supabase.
async function explicarErroFuncao(error, data) {
    if (data && data.erro) return data.erro;
    if (!error) return "";

    const status = error.context && error.context.status;
    let corpo = "";
    try {
        corpo = JSON.stringify(await error.context.json());
    } catch (e) { /* resposta sem texto */ }

    if (error.name === "FunctionsFetchError") {
        return "O site não conseguiu falar com a função admin-contas. Quase sempre é a opção \"Verify JWT\" ligada: abra Edge Functions › admin-contas › Details, desligue \"Verify JWT with legacy secret\" e clique em Save. Se a função não aparecer na lista, publique (Deploy) com o nome admin-contas.";
    }
    if (status === 404) {
        return "A função admin-contas não foi encontrada. Confira o nome dela em Edge Functions (tem que ser admin-contas).";
    }
    if (status === 401 && /jwt/i.test(corpo)) {
        return "O Supabase bloqueou o pedido antes de chegar na função. Abra Edge Functions › admin-contas › Details e desligue \"Verify JWT with legacy secret\" (Enforce JWT verification). Depois clique em Save.";
    }
    if (corpo.includes("erro")) {
        try { return JSON.parse(corpo).erro; } catch (e) { /* segue */ }
    }
    return `A função admin-contas respondeu com erro ${status || ""}. Veja os detalhes em Edge Functions › admin-contas › Logs.`;
}

document.addEventListener("admin-pronto", evento => {
    const eu = evento.detail;

    // Sem Supabase (ou sem ser admin), as duas abas mostram um aviso.
    if (!Auth.configurado || !Auth.pode(eu, { nivel: "admin" })) {
        const aviso = Auth.configurado
            ? "Só admins veem esta aba."
            : "Esta aba precisa do Supabase conectado (preencha o js/config.js, veja o README).";
        document.getElementById("lista-usuarios").textContent = aviso;
        document.getElementById("btn-importar").disabled = true;
        const st = document.getElementById("imp-status");
        st.textContent = aviso;
        st.classList.add("is-error");
        st.hidden = false;
        return;
    }

    const sb = Auth.sb;

    // =====================================================
    // USUÁRIOS
    // =====================================================
    let usuarios = [];
    const lista = document.getElementById("lista-usuarios");

    async function carregarUsuarios() {
        lista.textContent = "Carregando...";
        const { data, error } = await sb.from("perfis").select("*").order("criado_em", { ascending: false });

        if (error) {
            lista.textContent = "Não foi possível carregar os usuários.";
            return;
        }

        usuarios = data;
        desenharUsuarios();
    }

    function contar(mostrando) {
        const nomes = { aluna: "alunas", integrante: "integrantes", lider: "team líderes", admin: "admins" };
        const partes = Object.keys(NIVEIS).map(k => `${usuarios.filter(u => u.papel === k).length} ${nomes[k]}`);
        document.getElementById("usuarios-contagem").textContent =
            `${mostrando} de ${usuarios.length} contas · ${partes.join(" · ")}`;
    }

    // Monta uma linha de usuária (com textContent, para nada virar HTML).
    function linhaUsuario(u) {
        const linha = document.createElement("div");
        linha.className = "user-row";
        linha.dataset.user = u.user_id;

        const nome = u.nome || u.email.split("@")[0];

        // Nome e e-mail
        const topo = document.createElement("div");
        topo.className = "user-top";
        const info = document.createElement("div");
        info.className = "user-info";
        const nomeEl = document.createElement("strong");
        nomeEl.textContent = nome + (u.user_id === eu.user_id ? " (você)" : "");
        const detalhe = document.createElement("small");
        detalhe.textContent = `${u.email}` + (u.ra ? ` · RA ${u.ra}` : "") +
            ` · desde ${new Date(u.criado_em).toLocaleDateString("pt-BR")}`;
        info.append(nomeEl, detalhe);

        // Papel e grupo
        const campos = document.createElement("div");
        campos.className = "user-campos";
        const papel = document.createElement("select");
        papel.className = "wt-input";
        papel.dataset.campo = "papel";
        papel.setAttribute("aria-label", "Papel de " + nome);
        Object.keys(NIVEIS).forEach(k => {
            const op = document.createElement("option");
            op.value = k;
            op.textContent = NOMES_PAPEL[k];
            op.selected = u.papel === k;
            papel.appendChild(op);
        });
        const grupo = document.createElement("input");
        grupo.className = "wt-input";
        grupo.dataset.campo = "grupo";
        grupo.maxLength = 60;
        grupo.placeholder = "Grupo (opcional)";
        grupo.value = u.grupo || "";
        grupo.setAttribute("aria-label", "Grupo de " + nome);
        campos.append(papel, grupo);
        topo.append(info, campos);

        // Permissões extras + salvar
        const perms = document.createElement("div");
        perms.className = "user-perms";
        Object.entries(PERMISSOES).forEach(([chave, texto]) => {
            const label = document.createElement("label");
            const caixa = document.createElement("input");
            caixa.type = "checkbox";
            caixa.dataset.perm = chave;
            caixa.checked = (u.permissoes || []).includes(chave);
            label.append(caixa, texto);
            perms.appendChild(label);
        });

        const salvar = document.createElement("div");
        salvar.className = "user-salvar";
        const status = document.createElement("span");
        status.dataset.status = "";
        status.className = "admin-small";
        const botao = document.createElement("button");
        botao.type = "button";
        botao.className = "button button--primary button--small";
        botao.textContent = "Salvar";
        botao.hidden = true;
        botao.dataset.salvar = "";
        // Senha: link por e-mail (não precisa de nada extra) ou voltar à senha inicial (função admin-contas)
        const btnLink = document.createElement("button");
        btnLink.type = "button";
        btnLink.className = "button button--outline button--small";
        btnLink.textContent = "Enviar link de nova senha";
        btnLink.dataset.linkSenha = u.email;

        const btnInicial = document.createElement("button");
        btnInicial.type = "button";
        btnInicial.className = "button button--outline button--small";
        btnInicial.textContent = "Voltar à senha inicial";
        btnInicial.dataset.senhaInicial = "";
        btnInicial.disabled = !u.ra;
        if (!u.ra) btnInicial.title = "Sem RA cadastrado";

        // Corrigir dados (e-mail errado no formulário, nome, RA) e excluir conta
        const btnEditar = document.createElement("button");
        btnEditar.type = "button";
        btnEditar.className = "button button--outline button--small";
        btnEditar.textContent = "Editar dados";
        btnEditar.dataset.editar = "";

        const btnExcluir = document.createElement("button");
        btnExcluir.type = "button";
        btnExcluir.className = "button button--outline button--small botao-perigo";
        btnExcluir.textContent = "Excluir conta";
        btnExcluir.dataset.excluir = "";
        btnExcluir.hidden = u.user_id === eu.user_id; // ninguém exclui a própria conta

        salvar.append(status, btnLink, btnInicial, btnEditar, btnExcluir, botao);
        perms.appendChild(salvar);

        // Formulário de edição (escondido até clicar em "Editar dados")
        const edicao = document.createElement("form");
        edicao.className = "user-edicao";
        edicao.hidden = true;
        edicao.noValidate = true;
        const idBase = "ed-" + u.user_id;
        edicao.innerHTML = `
            <div><label for="${idBase}-nome">Nome</label>
                <input class="wt-input" id="${idBase}-nome" maxlength="80"></div>
            <div><label for="${idBase}-email">E-mail</label>
                <input class="wt-input" id="${idBase}-email" type="email" aria-describedby="${idBase}-email-erro">
                <p class="field-error" id="${idBase}-email-erro" hidden></p></div>
            <div><label for="${idBase}-ra">RA</label>
                <input class="wt-input" id="${idBase}-ra" inputmode="numeric" maxlength="12"></div>
            <div class="user-edicao__botoes">
                <button class="button button--primary button--small" type="submit">Salvar dados</button>
                <button class="button button--outline button--small" type="button" data-cancelar>Cancelar</button>
            </div>`;
        edicao.querySelector(`#${idBase}-nome`).value = u.nome || "";
        edicao.querySelector(`#${idBase}-email`).value = u.email;
        edicao.querySelector(`#${idBase}-ra`).value = u.ra || "";

        edicao.querySelector("[data-cancelar]").addEventListener("click", () => { edicao.hidden = true; });
        edicao.addEventListener("submit", async ev => {
            ev.preventDefault();
            const campoEmail = edicao.querySelector(`#${idBase}-email`);
            const erros = validarCampos([
                { campo: campoEmail, regra: v => emailValido(v), mensagem: "Digite um e-mail válido." }
            ]);
            if (erros > 0) return;

            const { data, error } = await sb.functions.invoke("admin-contas", {
                body: {
                    acao: "editar",
                    user_id: u.user_id,
                    email: campoEmail.value.trim(),
                    nome: edicao.querySelector(`#${idBase}-nome`).value.trim(),
                    ra: edicao.querySelector(`#${idBase}-ra`).value.trim()
                }
            });
            if (error || !data || !data.ok) {
                mostrarErro(campoEmail, await explicarErroFuncao(error, data) || "Não foi possível salvar.");
                return;
            }
            carregarUsuarios();
        });

        linha.append(topo, perms, edicao);
        ajustarPermissoes(linha);
        return linha;
    }

    // Admin já tem todas as permissões: as caixas ficam desligadas.
    function ajustarPermissoes(linha) {
        const ehAdmin = linha.querySelector('[data-campo="papel"]').value === "admin";
        linha.querySelectorAll("[data-perm]").forEach(caixa => caixa.disabled = ehAdmin);
    }

    function lerLinha(linha) {
        return {
            papel: linha.querySelector('[data-campo="papel"]').value,
            grupo: linha.querySelector('[data-campo="grupo"]').value.trim() || null,
            permissoes: [...linha.querySelectorAll("[data-perm]:checked")].map(c => c.dataset.perm)
        };
    }

    function mudou(u, dados) {
        return u.papel !== dados.papel ||
            (u.grupo || null) !== dados.grupo ||
            [...(u.permissoes || [])].sort().join() !== [...dados.permissoes].sort().join();
    }

    function desenharUsuarios() {
        const busca = document.getElementById("busca-usuarios").value.trim().toLowerCase();
        const filtro = document.getElementById("filtro-papel").value;

        const filtrados = usuarios.filter(u =>
            (!filtro || u.papel === filtro) &&
            (!busca || (u.nome || "").toLowerCase().includes(busca) || u.email.toLowerCase().includes(busca)));

        lista.innerHTML = "";
        filtrados.forEach(u => lista.appendChild(linhaUsuario(u)));
        if (filtrados.length === 0) lista.textContent = "Ninguém encontrado.";
        contar(filtrados.length);
    }

    // Mostra o botão Salvar só quando algo mudou.
    lista.addEventListener("input", evento => {
        const linha = evento.target.closest("[data-user]");
        if (!linha) return;
        const u = usuarios.find(x => x.user_id === linha.dataset.user);
        ajustarPermissoes(linha);
        linha.querySelector("[data-salvar]").hidden = !mudou(u, lerLinha(linha));
        linha.querySelector("[data-status]").textContent = "";
    });

    lista.addEventListener("click", async evento => {
        const linhaClicada = evento.target.closest("[data-user]");
        if (!linhaClicada) return;
        const statusLinha = linhaClicada.querySelector("[data-status]");

        // Enviar link de nova senha para o e-mail da pessoa
        const btnLink = evento.target.closest("[data-link-senha]");
        if (btnLink) {
            btnLink.disabled = true;
            const { error } = await sb.auth.resetPasswordForEmail(btnLink.dataset.linkSenha, {
                redirectTo: location.href.replace(/admin\.html.*$/, "entrar.html")
            });
            btnLink.disabled = false;
            statusLinha.className = error ? "admin-small imp-erro" : "admin-small imp-ok";
            statusLinha.textContent = error ? "Não foi possível enviar o link." : "✓ Link enviado para o e-mail";
            return;
        }

        // Voltar à senha inicial (Mack@ + RA) — pede um segundo clique
        const btnInicial = evento.target.closest("[data-senha-inicial]");
        if (btnInicial) {
            if (!btnInicial.dataset.confirmar) {
                btnInicial.dataset.confirmar = "1";
                btnInicial.textContent = "Clique de novo para confirmar";
                return;
            }
            btnInicial.disabled = true;
            const { data, error } = await sb.functions.invoke("admin-contas", {
                body: { acao: "resetar", user_id: linhaClicada.dataset.user }
            });
            btnInicial.disabled = false;
            delete btnInicial.dataset.confirmar;
            btnInicial.textContent = "Voltar à senha inicial";
            const ok = !error && data && data.ok;
            statusLinha.className = ok ? "admin-small imp-ok" : "admin-small imp-erro";
            statusLinha.textContent = ok
                ? "✓ Senha voltou para Mack@ + RA. Ela troca no próximo login."
                : (await explicarErroFuncao(error, data) || "Não foi possível agora. Tente de novo.");
            return;
        }

        // Editar dados: abre/fecha o formulário da linha
        if (evento.target.closest("[data-editar]")) {
            const form = linhaClicada.querySelector(".user-edicao");
            form.hidden = !form.hidden;
            if (!form.hidden) form.querySelector("input").focus();
            return;
        }

        // Excluir conta: pede confirmação com um segundo clique
        const btnExcluir = evento.target.closest("[data-excluir]");
        if (btnExcluir) {
            const statusLinha = linhaClicada.querySelector("[data-status]");
            if (!btnExcluir.dataset.confirmar) {
                btnExcluir.dataset.confirmar = "1";
                btnExcluir.textContent = "Clique de novo para excluir";
                statusLinha.className = "admin-small imp-erro";
                statusLinha.textContent = "Atenção: apaga a conta, o progresso nos cursos, as entregas e as horas dela.";
                return;
            }
            btnExcluir.disabled = true;
            const { data, error } = await sb.functions.invoke("admin-contas", {
                body: { acao: "excluir", user_id: linhaClicada.dataset.user }
            });
            if (error || !data || !data.ok) {
                btnExcluir.disabled = false;
                statusLinha.textContent = await explicarErroFuncao(error, data) || "Não foi possível excluir.";
                return;
            }
            carregarUsuarios();
            return;
        }

        const botao = evento.target.closest("[data-salvar]");
        if (!botao) return;

        const linha = botao.closest("[data-user]");
        const status = linha.querySelector("[data-status]");
        const dados = lerLinha(linha);

        botao.disabled = true;
        const { error } = await sb.from("perfis").update(dados).eq("user_id", linha.dataset.user);
        botao.disabled = false;

        if (error) {
            status.className = "admin-small imp-erro";
            status.textContent = /última administradora/.test(error.message || "")
                ? "Não dá para remover a última admin."
                : "Não foi possível salvar.";
            return;
        }

        Object.assign(usuarios.find(x => x.user_id === linha.dataset.user), dados);
        contar(lista.querySelectorAll("[data-user]").length);
        botao.hidden = true;
        status.className = "admin-small imp-ok";
        status.textContent = "✓ Salvo";

        // Tirou o próprio admin? Sai do painel.
        if (linha.dataset.user === eu.user_id && dados.papel !== "admin") location.replace("area.html");
    });

    document.getElementById("busca-usuarios").addEventListener("input", desenharUsuarios);
    document.getElementById("filtro-papel").addEventListener("change", desenharUsuarios);
    carregarUsuarios();

    // =====================================================
    // IMPORTAR INTEGRANTES
    // =====================================================
    let linhasPlanilha = [];   // [{ email, nome, ra, grupo, ok, motivo }]

    // Acha a coluna pelo começo do nome (sem acento e sem maiúscula).
    function semAcento(texto) {
        return String(texto).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
    }

    function acharColuna(cabecalhos, palavras) {
        return cabecalhos.find(c => palavras.some(p => semAcento(c).includes(p)));
    }

    document.getElementById("arquivo-planilha").addEventListener("change", evento => {
        const arquivo = evento.target.files[0];
        const campo = evento.target;
        if (!arquivo) return;

        const leitor = new FileReader();
        leitor.onload = () => {
            try {
                // A biblioteca XLSX lê tanto Excel quanto CSV.
                const planilha = XLSX.read(leitor.result, { type: "array" });
                const aba = planilha.Sheets[planilha.SheetNames[0]];
                const dados = XLSX.utils.sheet_to_json(aba, { defval: "" });

                if (dados.length === 0) throw new Error("vazia");

                const cabecalhos = Object.keys(dados[0]);
                const colEmail = acharColuna(cabecalhos, ["e-mail", "email"]);
                const colNome = acharColuna(cabecalhos, ["nome"]);
                const colRa = cabecalhos.find(c => /^ra\b|\bra$|registro academico|matricula/.test(semAcento(c)));
                const colGrupo = acharColuna(cabecalhos, ["grupo", "frente", "equipe"]);

                if (!colEmail) {
                    mostrarErro(campo, "Não achei a coluna de e-mail. Confira se a planilha tem uma coluna com \"e-mail\" no nome.");
                    return;
                }
                mostrarErro(campo, "");

                document.getElementById("imp-colunas").textContent =
                    `Colunas encontradas: e-mail = "${colEmail}"` +
                    (colNome ? `, nome = "${colNome}"` : "") +
                    (colRa ? `, RA = "${colRa}"` : "") +
                    (colGrupo ? `, grupo = "${colGrupo}"` : ", grupo = (vai usar o campo Grupo)");

                // Monta a lista, sem e-mails repetidos.
                const vistos = new Set();
                linhasPlanilha = dados.map(linha => {
                    const email = String(linha[colEmail]).trim().toLowerCase();
                    const item = {
                        email: email,
                        nome: colNome ? String(linha[colNome]).trim() : "",
                        ra: colRa ? String(linha[colRa]).trim() : "",
                        grupo: colGrupo ? String(linha[colGrupo]).trim() : "",
                        ok: true,
                        motivo: "Pronto para importar"
                    };
                    if (!emailValido(email)) {
                        item.ok = false;
                        item.motivo = "E-mail inválido";
                    } else if (vistos.has(email)) {
                        item.ok = false;
                        item.motivo = "Repetido na planilha";
                    }
                    vistos.add(email);
                    return item;
                });

                mostrarPrevia();
            } catch (erro) {
                mostrarErro(campo, "Não consegui ler esse arquivo. Use .xlsx ou .csv baixado do Google Planilhas.");
            }
        };
        leitor.readAsArrayBuffer(arquivo);
    });

    function mostrarPrevia() {
        const corpo = document.getElementById("imp-previa-corpo");
        corpo.innerHTML = "";
        const grupoPadrao = document.getElementById("imp-grupo").value.trim();

        linhasPlanilha.forEach(item => {
            const tr = document.createElement("tr");
            [item.email, item.nome, item.ra, item.grupo || grupoPadrao || "—", item.motivo].forEach((texto, i) => {
                const td = document.createElement("td");
                td.textContent = texto;
                if (i === 4) td.className = item.ok ? "imp-ok" : "imp-erro";
                tr.appendChild(td);
            });
            corpo.appendChild(tr);
        });

        const validas = linhasPlanilha.filter(l => l.ok).length;
        document.getElementById("imp-previa-titulo").textContent =
            `Prévia: ${validas} de ${linhasPlanilha.length} linhas prontas para importar`;
        document.getElementById("imp-previa").hidden = false;
        document.getElementById("btn-importar").disabled = validas === 0;
    }

    document.getElementById("imp-grupo").addEventListener("input", () => {
        if (linhasPlanilha.length > 0) mostrarPrevia();
    });

    document.getElementById("form-importar").addEventListener("submit", async evento => {
        evento.preventDefault();

        const semestre = document.getElementById("imp-semestre");
        if (semestre.value.trim() !== "" && !/^[0-9]{4}\/[12]$/.test(semestre.value.trim())) {
            mostrarErro(semestre, "Use o formato ano/semestre, como 2027/1.");
            semestre.focus();
            return;
        }
        mostrarErro(semestre, "");

        const papel = document.getElementById("imp-papel").value;
        const grupoPadrao = document.getElementById("imp-grupo").value.trim();
        const status = document.getElementById("imp-status");
        const botao = document.getElementById("btn-importar");

        const registros = linhasPlanilha.filter(l => l.ok).map(l => ({
            email: l.email,
            nome: l.nome,
            ra: l.ra || null,
            grupo: l.grupo || grupoPadrao || null,
            semestre: semestre.value.trim() || null,
            papel: papel
        }));

        botao.disabled = true;
        botao.textContent = "Importando...";

        // 1) Guarda na lista de pré-cadastro (se o e-mail já existir, atualiza).
        const { error } = await sb.from("pre_cadastros").upsert(registros, { onConflict: "email" });

        // 2) Quem já tem conta recebe o papel e o grupo agora.
        let atualizadas = 0;
        if (!error) {
            const resposta = await sb.rpc("aplicar_pre_cadastros");
            atualizadas = resposta.data || 0;
        }

        // 3) Criar as contas que faltam, com a senha inicial (função admin-contas).
        let criacao = null;
        let jaTinhamConta = new Set();
        if (!error && document.getElementById("imp-criar-contas").checked) {
            // Quem já tinha conta antes (para não mandar senha inicial errada para essa pessoa)
            const antes = await sb.from("perfis").select("email");
            jaTinhamConta = new Set((antes.data || []).map(p => String(p.email).toLowerCase()));

            const resposta = await sb.functions.invoke("admin-contas", {
                body: { acao: "criar", site: new URL("entrar.html", location.href).href, pessoas: registros.map(r => ({ email: r.email, nome: r.nome, ra: r.ra })) }
            });
            criacao = resposta.error || (resposta.data && resposta.data.erro)
                ? { falhou: true, motivo: await explicarErroFuncao(resposta.error, resposta.data) }
                : resposta.data;
        }

        botao.disabled = false;
        botao.textContent = "Importar";

        if (error) {
            status.textContent = "Não foi possível importar. Confira se o setup.sql novo foi rodado no Supabase.";
            status.classList.add("is-error");
            status.hidden = false;
            return;
        }

        let texto = `✓ ${registros.length} ${registros.length === 1 ? "pessoa importada" : "pessoas importadas"}. ` +
            `Contas que já existiam e foram atualizadas agora: ${atualizadas}.`;

        if (criacao && criacao.falhou) {
            texto += " As pessoas ficaram pré-cadastradas, mas as contas ainda não foram criadas. Motivo: " + criacao.motivo +
                " Depois de arrumar, é só importar a planilha de novo (quem já tem conta não é cadastrada duas vezes).";
        } else if (criacao) {
            texto += ` Contas novas criadas com a senha inicial: ${criacao.criadas}.`;
            if (criacao.com_email && criacao.com_email.length) {
                texto += ` E-mail de boas-vindas enviado automaticamente para ${criacao.com_email.length}.`;
            }
            if (criacao.sem_ra.length) texto += ` Sem RA (não criadas): ${criacao.sem_ra.join(", ")}.`;
            if (criacao.erros.length) texto += ` Com erro: ${criacao.erros.join(", ")}.`;
        } else {
            texto += " As outras entram com o papel certo quando criarem a conta com o mesmo e-mail.";
        }

        status.classList.toggle("is-error", !!(criacao && criacao.falhou));
        status.textContent = texto;
        status.hidden = false;

        // O site não manda e-mail sozinho: mostra a mensagem pronta para a coordenação enviar.
        if (criacao && !criacao.falhou) {
            // Só aparece quem ficou SEM o e-mail automático (ex.: e-mail do Supabase não configurado)
            const comEmail = criacao.com_email || [];
            const novas = registros.filter(r =>
                !jaTinhamConta.has(r.email.toLowerCase()) &&
                String(r.ra || "").replace(/\D/g, "").length >= 4 &&
                !criacao.erros.includes(r.email) &&
                !comEmail.includes(r.email.toLowerCase()));
            mostrarMensagens(novas);
        }
        carregarUsuarios();
    });
});

// Monta a mensagem de boas-vindas com login e senha inicial de cada pessoa nova.
function mensagemBoasVindas(pessoa) {
    const senha = "Mack@" + String(pessoa.ra).replace(/\D/g, "").slice(-4);
    const site = new URL("entrar.html", location.href).href;
    const assunto = "Seu acesso ao site do WomanTech";
    const corpo =
        `Olá, ${pessoa.nome || ""}!\n\n` +
        `Sua conta no site do WomanTech foi criada.\n\n` +
        `Site: ${site}\n` +
        `Login: ${pessoa.email}\n` +
        `Senha inicial: ${senha}\n\n` +
        `No primeiro acesso o site vai pedir para você criar uma senha só sua.\n\n` +
        `Qualquer dúvida, é só falar com a coordenação.\nEquipe WomanTech`;
    return { assunto, corpo };
}

function mostrarMensagens(pessoas) {
    const area = document.getElementById("imp-mensagens");
    area.innerHTML = "";
    if (!pessoas.length) {
        area.hidden = true;
        return;
    }

    const titulo = document.createElement("h3");
    titulo.className = "admin-card-title";
    titulo.textContent = "Avise as pessoas novas";
    const explica = document.createElement("p");
    explica.className = "admin-small";
    explica.textContent = "Estas pessoas ficaram sem o e-mail automático (confira o e-mail do Supabase no README). Clique em \"Abrir e-mail\" para abrir a mensagem pronta no seu e-mail, ou copie e mande pelo WhatsApp.";
    area.append(titulo, explica);

    const todas = [];
    pessoas.forEach(p => {
        const msg = mensagemBoasVindas(p);
        todas.push(msg.corpo);

        const linha = document.createElement("div");
        linha.className = "imp-msg";
        const nome = document.createElement("span");
        nome.textContent = `${p.nome || p.email} — ${p.email}`;

        const abrir = document.createElement("a");
        abrir.className = "link-mini";
        abrir.href = `mailto:${p.email}?subject=${encodeURIComponent(msg.assunto)}&body=${encodeURIComponent(msg.corpo)}`;
        abrir.textContent = "Abrir e-mail";

        const copiar = document.createElement("button");
        copiar.type = "button";
        copiar.className = "link-mini";
        copiar.textContent = "Copiar mensagem";
        copiar.addEventListener("click", async () => {
            try { await navigator.clipboard.writeText(msg.corpo); copiar.textContent = "Copiada!"; }
            catch (e) { copiar.textContent = "Não deu para copiar"; }
        });

        linha.append(nome, abrir, copiar);
        area.appendChild(linha);
    });

    area.hidden = false;
}
