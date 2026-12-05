/* soliLang Studio — editor no navegador com o processador Python real. */

(() => {
  "use strict";

  const PYODIDE_URL = "https://cdn.jsdelivr.net/pyodide/v0.29.5/full/";
  const MODULOS = [
    "__init__.py",
    "tokens.py",
    "errors.py",
    "lexer.py",
    "ast_nodes.py",
    "parser.py",
    "semantic.py",
    "interpreter.py",
    "repl.py",
  ];

  const MODELO = [
    "INICIO",
    "    DOACAO ARROZ, 10;",
    "    DOACAO CAFE, 2;",
    "    CONSULTA ARROZ;",
    "    DISTRIBUIR ARROZ, 3;",
    "    CONSULTA ARROZ;",
    "    RELATORIO;",
    "FIM",
  ].join("\n");

  const $ = (id) => document.getElementById(id);
  const tela = {
    status: $("status"),
    statusTexto: $("status-texto"),
    barra: $("barra-carga"),
    codigo: $("codigo"),
    gutter: $("gutter"),
    arquivo: $("arquivo-atual"),
    exemplos: $("exemplos"),
    novo: $("novo"),
    executar: $("executar"),
    tokens: $("ver-tokens"),
    ast: $("ver-ast"),
    limpar: $("limpar"),
    saida: $("saida"),
    painelSaida: $("painel-saida"),
    painelTokens: $("painel-tokens"),
    painelAst: $("painel-ast"),
    tokensBox: $("tokens"),
    astBox: $("ast"),
    tempo: $("tempo"),
    contagem: $("contagem"),
    estoque: $("estoque"),
    exportar: $("exportar"),
    zerar: $("zerar"),
    abas: {
      saida: $("aba-saida"),
      tokens: $("aba-tokens"),
      ast: $("aba-ast"),
    },
  };

  const estado = {
    pyodide: null,
    pronto: false,
    ocupado: false,
    estoque: {},
    delta: {},
    aba: "saida",
    arquivo: "exemplo.soli",
    tokens: null,
    ast: null,
  };

  /* ---------- utilidades ---------- */

  function definirStatus(texto, classe) {
    tela.statusTexto.textContent = texto;
    tela.status.classList.remove("pronto", "erro");
    if (classe) tela.status.classList.add(classe);
  }

  function atualizarGutter() {
    const total = tela.codigo.value.split("\n").length;
    const numeros = [];
    for (let i = 1; i <= total; i += 1) numeros.push(i);
    tela.gutter.textContent = numeros.join("\n");
    tela.gutter.scrollTop = tela.codigo.scrollTop;
  }

  function definirOcupado(ocupado) {
    estado.ocupado = ocupado;
    const bloqueio = ocupado || !estado.pronto;
    tela.executar.disabled = bloqueio;
    tela.tokens.disabled = bloqueio;
    tela.ast.disabled = bloqueio;
    tela.executar.classList.toggle("executando", ocupado);
    tela.executar.querySelector(".botao-icone").textContent = ocupado ? "•" : "▸";
    tela.executar.lastChild.textContent = ocupado ? " Executando" : " Executar";
  }

  function formatarTempo(ms) {
    if (ms < 1) return "<1 ms";
    if (ms < 1000) return `${Math.round(ms)} ms`;
    return `${(ms / 1000).toFixed(2)} s`;
  }

  /* ---------- abas ---------- */

  function selecionarAba(nome) {
    estado.aba = nome;
    const paineis = {
      saida: tela.painelSaida,
      tokens: tela.painelTokens,
      ast: tela.painelAst,
    };
    for (const [chave, botao] of Object.entries(tela.abas)) {
      const ativa = chave === nome;
      botao.classList.toggle("ativa", ativa);
      botao.setAttribute("aria-selected", String(ativa));
      paineis[chave].classList.toggle("oculto", !ativa);
    }
  }

  function ligarAbas() {
    for (const [chave, botao] of Object.entries(tela.abas)) {
      botao.addEventListener("click", () => {
        selecionarAba(chave);
        if (chave === "tokens" && estado.tokens === null && estado.pronto) {
          analisar("tokens");
        }
        if (chave === "ast" && estado.ast === null && estado.pronto) {
          analisar("ast");
        }
      });
    }
  }

  /* ---------- saída ---------- */

  function limparPainelSaida() {
    tela.saida.textContent = "";
    const aviso = document.createElement("span");
    aviso.className = "terminal-vazio";
    aviso.textContent = "O resultado da execução aparece aqui.";
    tela.saida.appendChild(aviso);
    tela.tempo.textContent = "";
    tela.contagem.textContent = "";
  }

  function linhaSaida(texto, classe) {
    const linha = document.createElement("span");
    linha.className = `linha${classe ? ` ${classe}` : ""}`;
    linha.textContent = texto || "\u00a0";
    tela.saida.appendChild(linha);
  }

  function blocoErro(erro, destino) {
    const caixa = document.createElement("div");
    caixa.className = "linha-erro";

    const titulo = document.createElement("strong");
    titulo.textContent = `${erro.tipo} · linha ${erro.linha}`;

    const mensagem = document.createElement("p");
    mensagem.textContent = erro.mensagem;

    caixa.append(titulo, mensagem);

    if (erro.linha > 0) {
      const ir = document.createElement("button");
      ir.type = "button";
      ir.className = "ir";
      ir.textContent = `ir para a linha ${erro.linha} ↗`;
      ir.addEventListener("click", () => irParaLinha(erro.linha));
      caixa.appendChild(ir);
    }

    destino.appendChild(caixa);
  }

  function irParaLinha(numero) {
    const linhas = tela.codigo.value.split("\n");
    if (numero < 1 || numero > linhas.length) return;

    let inicio = 0;
    for (let i = 0; i < numero - 1; i += 1) inicio += linhas[i].length + 1;
    const fim = inicio + linhas[numero - 1].length;

    tela.codigo.focus();
    tela.codigo.setSelectionRange(inicio, fim);

    const alturaLinha =
      parseFloat(getComputedStyle(tela.codigo).lineHeight) || 21.5;
    tela.codigo.scrollTop = Math.max(0, (numero - 3) * alturaLinha);
    atualizarGutter();
  }

  function renderizarSaida(resultado, ms) {
    tela.saida.textContent = "";

    if (!resultado.ok) {
      blocoErro(resultado.erro, tela.saida);
      tela.tempo.textContent = `${formatarTempo(ms)} · nada foi alterado`;
      tela.contagem.textContent = "";
      return;
    }

    if (resultado.saida.length === 0) {
      linhaSaida(
        `Programa válido com ${resultado.instrucoes} instrução(ões). Nenhum comando imprimiu saída.`,
        "saida-info"
      );
    } else {
      for (const texto of resultado.saida) {
        let classe = "";
        if (texto.startsWith("Consulta ")) classe = "saida-info";
        if (texto.startsWith("---")) classe = "eco";
        linhaSaida(texto, classe);
      }
    }

    tela.tempo.textContent = `${formatarTempo(ms)} · processador Python`;
    tela.contagem.textContent = `${resultado.instrucoes} instrução(ões) executada(s)`;
  }

  /* ---------- tokens e AST ---------- */

  function tabela(cabecalhos, linhas) {
    const tabelaEl = document.createElement("table");
    const thead = document.createElement("thead");
    const trCabecalho = document.createElement("tr");

    for (const texto of cabecalhos) {
      const th = document.createElement("th");
      th.textContent = texto;
      trCabecalho.appendChild(th);
    }
    thead.appendChild(trCabecalho);

    const tbody = document.createElement("tbody");
    for (const celulas of linhas) {
      const tr = document.createElement("tr");
      for (const [indice, valor] of celulas.entries()) {
        const td = document.createElement("td");
        td.textContent = valor;
        if (indice === 0) td.className = "tipo";
        if (typeof valor === "number") td.className = "num";
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }

    tabelaEl.append(thead, tbody);
    return tabelaEl;
  }

  function mensagemVazia(texto) {
    const p = document.createElement("p");
    p.className = "vazio-tabela";
    p.textContent = texto;
    return p;
  }

  function renderizarTokens(resultado) {
    tela.tokensBox.textContent = "";
    if (!resultado.ok) {
      blocoErro(resultado.erro, tela.tokensBox);
      return;
    }
    if (resultado.tokens.length === 0) {
      tela.tokensBox.appendChild(mensagemVazia("Nenhum token encontrado."));
      return;
    }
    tela.tokensBox.appendChild(
      tabela(
        ["Tipo", "Valor", "Linha", "Coluna"],
        resultado.tokens.map((t) => [t.tipo, t.valor, t.linha, t.coluna])
      )
    );
  }

  function renderizarAst(resultado) {
    tela.astBox.textContent = "";
    if (!resultado.ok) {
      blocoErro(resultado.erro, tela.astBox);
      return;
    }
    if (resultado.instrucoes.length === 0) {
      tela.astBox.appendChild(mensagemVazia("O programa não tem instruções."));
      return;
    }
    tela.astBox.appendChild(
      tabela(
        ["Linha", "Instrução"],
        resultado.instrucoes.map((i) => [i.linha, i.texto])
      )
    );
  }

  /* ---------- estoque ---------- */

  function renderizarEstoque() {
    tela.estoque.textContent = "";
    const itens = Object.keys(estado.estoque).sort();

    if (itens.length === 0) {
      const vazio = document.createElement("p");
      vazio.className = "vazio";
      vazio.textContent = "Estoque vazio. Registre uma doação para começar.";
      tela.estoque.appendChild(vazio);
      return;
    }

    const maior = Math.max(...itens.map((item) => estado.estoque[item]), 1);

    for (const item of itens) {
      const quantidade = estado.estoque[item];
      const variacao = estado.delta[item] || 0;

      const linha = document.createElement("div");
      linha.className = "item-estoque";

      const nome = document.createElement("div");
      nome.className = "item-nome";
      nome.append(document.createTextNode(item));
      nome.title = item;

      if (variacao !== 0) {
        const selo = document.createElement("span");
        selo.className = `delta ${variacao > 0 ? "sobe" : "desce"}`;
        selo.textContent = `${variacao > 0 ? "+" : ""}${variacao}`;
        nome.appendChild(selo);
      }

      const valor = document.createElement("div");
      valor.className = "item-qtd";
      valor.append(document.createTextNode(String(quantidade)));
      const unidade = document.createElement("small");
      unidade.textContent = "un.";
      valor.appendChild(unidade);

      const barra = document.createElement("div");
      barra.className = "barra";
      const preenchimento = document.createElement("span");
      preenchimento.style.width = `${Math.max(2, (quantidade / maior) * 100)}%`;
      barra.appendChild(preenchimento);

      linha.append(nome, valor, barra);
      tela.estoque.appendChild(linha);
    }
  }

  function exportarEstoque() {
    const conteudo = `${JSON.stringify(estado.estoque, null, 2)}\n`;
    const blob = new Blob([conteudo], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "estoque-solilang.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function zerarEstoque() {
    const vazio = Object.keys(estado.estoque).length === 0;
    if (!vazio && !window.confirm("Zerar todo o estoque desta sessão?")) return;
    estado.estoque = {};
    estado.delta = {};
    renderizarEstoque();
  }

  /* ---------- chamadas ao processador ---------- */

  async function chamarApi(nome, extras) {
    const py = estado.pyodide;
    py.globals.set("__codigo", tela.codigo.value);
    py.globals.set("__estoque", JSON.stringify(estado.estoque));

    let chamada = "api.executar(__codigo, __estoque)";
    if (nome === "analisar") {
      py.globals.set("__modo", extras.modo);
      chamada = "api.analisar(__codigo, __modo, __estoque)";
    }

    const bruto = py.runPython(
      `import json as _json\n_json.dumps(${chamada})`
    );
    return JSON.parse(bruto);
  }

  async function executar() {
    if (!estado.pronto || estado.ocupado) return;

    definirOcupado(true);
    const inicio = performance.now();

    try {
      const resultado = await chamarApi("executar");
      const ms = performance.now() - inicio;

      renderizarSaida(resultado, ms);
      selecionarAba("saida");

      if (resultado.ok) {
        estado.estoque = resultado.estoque;
        estado.delta = resultado.delta;
        renderizarEstoque();
      } else {
        estado.delta = {};
        renderizarEstoque();
      }
    } catch (erro) {
      tela.saida.textContent = "";
      blocoErro(
        {
          tipo: "Falha na interface",
          linha: 0,
          mensagem: String(erro && erro.message ? erro.message : erro),
        },
        tela.saida
      );
    } finally {
      definirOcupado(false);
    }
  }

  async function analisar(modo) {
    if (!estado.pronto || estado.ocupado) return;

    definirOcupado(true);
    try {
      const resultado = await chamarApi("analisar", { modo });
      if (modo === "tokens") {
        estado.tokens = resultado;
        renderizarTokens(resultado);
      } else {
        estado.ast = resultado;
        renderizarAst(resultado);
      }
      selecionarAba(modo);
    } catch (erro) {
      blocoErro(
        {
          tipo: "Falha na interface",
          linha: 0,
          mensagem: String(erro && erro.message ? erro.message : erro),
        },
        modo === "tokens" ? tela.tokensBox : tela.astBox
      );
      selecionarAba(modo);
    } finally {
      definirOcupado(false);
    }
  }

  /* ---------- exemplos ---------- */

  async function carregarExemplos() {
    try {
      const resposta = await fetch("examples/index.json", { cache: "no-cache" });
      if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
      const exemplos = await resposta.json();

      tela.exemplos.textContent = "";
      for (const exemplo of exemplos) {
        const opcao = document.createElement("option");
        opcao.value = exemplo.arquivo;
        opcao.textContent = exemplo.titulo;
        opcao.title = exemplo.descricao || exemplo.arquivo;
        tela.exemplos.appendChild(opcao);
      }

      const inicial = exemplos.find((e) => e.arquivo === "exemplo.soli") || exemplos[0];
      if (inicial) {
        tela.exemplos.value = inicial.arquivo;
        await carregarExemplo(inicial.arquivo);
      }
    } catch (erro) {
      tela.exemplos.textContent = "";
      const opcao = document.createElement("option");
      opcao.textContent = "exemplos indisponíveis";
      tela.exemplos.appendChild(opcao);
      tela.exemplos.disabled = true;
      usarModelo();
    }

    atualizarGutter();
  }

  async function carregarExemplo(arquivo) {
    try {
      const resposta = await fetch(`examples/${arquivo}`, { cache: "no-cache" });
      if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
      tela.codigo.value = await resposta.text();
    } catch (erro) {
      tela.codigo.value = MODELO;
    }
    estado.arquivo = arquivo;
    tela.arquivo.textContent = arquivo;
    estado.tokens = null;
    estado.ast = null;
    estado.estoque = {};
    estado.delta = {};
    renderizarEstoque();
    limparPainelSaida();
    selecionarAba("saida");
    atualizarGutter();
  }

  function usarModelo() {
    tela.codigo.value = MODELO;
    tela.arquivo.textContent = "programa.soli";
    estado.arquivo = "programa.soli";
    estado.tokens = null;
    estado.ast = null;
    atualizarGutter();
  }

  /* ---------- Pyodide ---------- */

  async function baixarTexto(py, caminho) {
    const resposta = await fetch(caminho);
    if (!resposta.ok) throw new Error(`não foi possível carregar ${caminho}`);
    py.FS.writeFile(caminho.replace(/^py\//, "/py/"), await resposta.text());
  }

  async function iniciarProcessador() {
    if (typeof loadPyodide !== "function") {
      throw new Error(
        "o runtime do Pyodide não carregou. Verifique a conexão e recarregue a página."
      );
    }

    definirStatus("baixando runtime (~10 MB)", "carregando");
    tela.barra.classList.add("ativa");

    const py = await loadPyodide({ indexURL: PYODIDE_URL });
    definirStatus("lendo o pacote soliLang", "carregando");

    py.FS.mkdirTree("/py/solilang");
    await Promise.all([
      ...MODULOS.map((nome) => baixarTexto(py, `py/solilang/${nome}`)),
      baixarTexto(py, "py/api.py"),
    ]);

    py.runPython('import sys\nsys.path.insert(0, "/py")\nimport api');
    estado.pyodide = py;
    estado.pronto = true;

    definirStatus("processador pronto", "pronto");
    tela.barra.classList.remove("ativa");
    definirOcupado(false);
  }

  /* ---------- eventos ---------- */

  function ligarEventos() {
    tela.codigo.addEventListener("input", () => {
      estado.tokens = null;
      estado.ast = null;
      atualizarGutter();
    });

    tela.codigo.addEventListener("scroll", () => {
      tela.gutter.scrollTop = tela.codigo.scrollTop;
    });

    tela.codigo.addEventListener("keydown", (evento) => {
      if (evento.key === "Tab") {
        evento.preventDefault();
        const inicio = tela.codigo.selectionStart;
        const fim = tela.codigo.selectionEnd;
        const espacos = "    ";
        if (document.execCommand) {
          document.execCommand("insertText", false, espacos);
        } else {
          tela.codigo.setRangeText(espacos, inicio, fim, "end");
        }
      }

      if (evento.key === "Enter" && (evento.ctrlKey || evento.metaKey)) {
        evento.preventDefault();
        executar();
      }
    });

    tela.executar.addEventListener("click", executar);
    tela.tokens.addEventListener("click", () => analisar("tokens"));
    tela.ast.addEventListener("click", () => analisar("ast"));
    tela.novo.addEventListener("click", () => {
      usarModelo();
      selecionarAba("saida");
      limparPainelSaida();
      tela.codigo.focus();
    });

    tela.exemplos.addEventListener("change", () => {
      if (tela.exemplos.value) carregarExemplo(tela.exemplos.value);
    });

    tela.limpar.addEventListener("click", () => {
      limparPainelSaida();
      tela.tokensBox.textContent = "";
      tela.astBox.textContent = "";
      estado.tokens = null;
      estado.ast = null;
      selecionarAba("saida");
    });

    tela.exportar.addEventListener("click", exportarEstoque);
    tela.zerar.addEventListener("click", zerarEstoque);

    window.addEventListener("beforeunload", (evento) => {
      if (Object.keys(estado.estoque).length > 0) {
        evento.preventDefault();
        evento.returnValue = "";
      }
    });
  }

  /* ---------- inicialização ---------- */

  function iniciar() {
    ligarEventos();
    ligarAbas();
    atualizarGutter();
    renderizarEstoque();
    definirOcupado(false);

    carregarExemplos();
    iniciarProcessador().catch((erro) => {
      tela.barra.classList.remove("ativa");
      definirStatus("falha ao carregar", "erro");
      tela.saida.textContent = "";
      const caixa = document.createElement("div");
      caixa.className = "linha-erro";
      const titulo = document.createElement("strong");
      titulo.textContent = "Falha ao iniciar o processador";
      const mensagem = document.createElement("p");
      mensagem.textContent = `${erro.message} O editor continua disponível, mas não é possível executar até recarregar.`;
      caixa.append(titulo, mensagem);
      tela.saida.appendChild(caixa);
    });
  }

  iniciar();
})();
