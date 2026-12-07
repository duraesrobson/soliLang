<p align="center">
  <img src="plataforma/public/logo-solilang.png" alt="soliLang" width="460">
</p>

<p align="center">
  <strong>Linguagem e processador para controle de doações</strong><br>
  Registrar entradas, consultar estoque, distribuir itens e emitir relatórios.<br>
  <sub>Tema Integrador VIII · Projeto de Linguagens · UNIG</sub>
</p>

<p align="center">
  <strong>Integrantes:</strong> Matheus Britto · Mikaella Teixeira · Robson Durães<br>
  <strong>Orientadora:</strong> Prof.ª Denise Moraes<br>
  <sub>Ciência da Computação · 8º período</sub>
</p>

<p align="center">
  <a href="https://solilang-studio.vercel.app/">Studio</a> ·
  <a href="https://solilang-plataforma.vercel.app/">Plataforma</a> ·
  <a href="https://github.com/soliLang/solilang-oficial">GitHub</a> ·
  <a href="#capturas">Capturas</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Python-3.10%2B-3776AB?style=flat-square&logo=python&logoColor=white" alt="Python">
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=0b0e0a" alt="React">
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Supabase-Postgres-3ECF8E?style=flat-square&logo=supabase&logoColor=0b0e0a" alt="Supabase">
  <img src="https://img.shields.io/badge/Vercel-deploy-000000?style=flat-square&logo=vercel&logoColor=white" alt="Vercel">
  <img src="https://img.shields.io/badge/Pyodide-WebAssembly-F9D72C?style=flat-square&logo=python&logoColor=0b0e0a" alt="Pyodide">
</p>

## Tecnologias

| Camada | Tecnologias |
|---|---|
| Linguagem | Python 3.10+, lexer, parser recursivo, AST, análise semântica e `unittest` |
| Banco e autenticação | PostgreSQL 17 (Supabase), PL/pgSQL, RLS e Supabase Auth |
| Plataforma web | React 19, TypeScript, Vite, React Router e PapaParse |
| Studio no navegador | HTML, CSS, JavaScript e Pyodide 0.29.5 (Python em WebAssembly) |
| Testes | 54 testes Python + 7 testes Vitest |
| Deploy | Vercel Hobby e Supabase Free |
| Ferramentas | Git, GitHub, Graphviz e OpenCode |
| Design | Syne, Inter e JetBrains Mono · verde `#2a9f77` e laranja `#fc7a19` |

## Demonstração

<p align="center">
  <img src="docs/assets/terminal.gif" width="49%" alt="CLI executando um programa soliLang">
  <img src="docs/assets/repl.gif" width="49%" alt="REPL interativo da soliLang">
</p>

<p align="center">
  <sub>CLI e REPL. As telas da plataforma estão em <a href="#capturas">Capturas</a>.</sub>
</p>

## Problema

Instituições comunitárias e ONGs que recebem e redistribuem doações
frequentemente controlam o estoque em cadernos ou planilhas manuais. Isso
gera perda de itens, distribuição desigual e falta de transparência.

A soliLang permite registrar as movimentações em uma linguagem simples, com
mensagens de erro claras e estoque sempre consistente.

## Relação com os ODS

- **ODS 10 — Redução das Desigualdades.** A instituição atende pessoas em
  situação de vulnerabilidade e distribui bens doados. Sem controle de
  estoque, itens se perdem, a distribuição fica desigual e não há registro
  do que entrou e do que saiu.
  - **Meta 10.2** (inclusão social de pessoas em vulnerabilidade): o
    registro confiável amplia o alcance real das doações.
  - **Meta 10.3** (igualdade de oportunidades e remoção de barreiras): a
    linguagem substitui o controle manual, que depende de memória e papel,
    por um registro verificável.

## Etapas do processamento

```
arquivo .soli -> Lexer -> Parser -> Análise semântica -> Interpretador
```

O projeto **não gera código de máquina**: é um processador de linguagem com
um interpretador.

## Front-end e back-end

O processador está dividido em duas fases:

| Fase | Módulo | Entrada | Saída | Erro |
|---|---|---|---|---|
| Léxica | `solilang/lexer.py` | texto | tokens | `ErroLexico` |
| Sintática | `solilang/parser.py` | tokens | AST | `ErroSintatico` |
| Semântica | `solilang/semantic.py` | AST | AST validada | `ErroSemantico` |
| Síntese | `solilang/interpreter.py` | AST | saída | — |

**Front-end** = análise (léxica + sintática + semântica). É a parte do
processador que **entende** o programa e é independente do alvo: poderia
alimentar tanto um interpretador quanto um gerador de código.

**Back-end** = síntese. Neste projeto é um **interpretador de árvore**: ele
percorre a AST já validada e executa as instruções, sem produzir artefato.

O `main.py` é o driver do front-end e serve como testador das fases:

```bash
python3 main.py --tokens examples/exemplo.soli   # revela a fase léxica
python3 main.py --ast examples/exemplo.soli      # revela a fase sintática
```

A geração de código não faz parte do escopo; é apontada como trabalho futuro
e entraria exatamente na saída do front-end (a AST), no lugar do
interpretador.

## Como executar

Requisito: Python 3.10 ou superior. Nenhuma dependência externa.

```bash
python3 main.py examples/exemplo.soli
```

Saída (com o estoque vazio, na primeira execução):

```
Consulta ARROZ: 50 unidades
Consulta ARROZ: 40 unidades

------------ Estoque atual ------------
ARROZ: 40 unidades
```

> A partir da segunda execução o estoque acumula: a mesma `DOACAO ARROZ, 50;`
> soma ao saldo anterior. Para repetir a saída acima, apague o arquivo:
> `rm -f estoque/estoque_atual.json`.

Outros modos (úteis para inspecionar as etapas):

```bash
python3 main.py --tokens examples/exemplo.soli   # lista de tokens
python3 main.py --ast examples/exemplo.soli      # árvore sintática
```

Sem argumentos, o programa abre o **modo interativo** (veja a seção abaixo).
O texto de uso aparece quando a chamada é inválida:

```bash
python3 main.py --tokens        # sem o arquivo: mostra o uso
```

### Persistência do estoque

No modo arquivo, o programa usa `estoque/estoque_atual.json` automaticamente. Ele lê o
arquivo antes de executar e grava o resultado depois:

```bash
python3 main.py examples/exemplo.soli
```

O arquivo fixo é `estoque/estoque_atual.json`, criado automaticamente na
pasta `estoque/`. Não existe opção para escolher outro arquivo.

O arquivo é JSON puro e legível:

```json
{
  "ARROZ": 40
}
```

Comportamento:

- **Arquivo inexistente** = estoque vazio (a primeira execução não é erro).
- **Só grava se o programa for válido.** Havendo erro léxico, sintático ou
  semântico, o arquivo não é tocado.
- **Gravação atômica**: escreve em `estoque/estoque_atual.json.tmp` e renomeia no final, então
  uma interrupção no meio não corrompe o estoque.
- **Acumula entre execuções**: uma `DOACAO` de 50 num estoque de 40 resulta em
  90 na execução seguinte.
- **Fora do Git**: `estoque/` está no `.gitignore` — é dado da
  instituição, não código.

Não há SGBD. A persistência em arquivo cobre o caso de uso da instituição sem
trazer a complexidade de banco de dados para dentro do escopo da linguagem.

### Modo interativo (REPL)

Para digitar os comandos diretamente no terminal, execute sem arquivo:

```bash
python3 main.py
```

Também é possível iniciar como módulo Python:

```bash
python3 -m solilang
```

Exemplo de sessão:

```text
soliLang> DOACAO ARROZ, 50;
soliLang> CONSULTA ARROZ;
Consulta ARROZ: 50 unidades
soliLang> DISTRIBUIR ARROZ, 10;
soliLang> RELATORIO;

------------ Estoque atual ------------
ARROZ: 40 unidades
soliLang> :sair
```

Cada linha é envolvida internamente por `INICIO` e `FIM`, então a gramática
original continua a mesma. O estado fica vivo entre as linhas; um erro mostra
a mensagem e não encerra a sessão.

No modo interativo, **`estoque/estoque_atual.json` é usado automaticamente**:
o arquivo é lido ao iniciar a sessão e atualizado depois de cada comando
válido. Use `:ajuda` para listar os comandos especiais e `:sair` para encerrar.

## Interface web (soliLang Studio)

Publicada em **https://solilang-studio.vercel.app/**.

Além do CLI e do REPL, o projeto tem uma IDE no navegador: editor, terminal
de saída, visualizador de tokens e de AST e painel do estoque da sessão.

O ponto central: **a interface não reimplementa a linguagem**. O pacote
`solilang/` e a fachada `web/api.py` são carregados dentro do
[Pyodide](https://pyodide.org/) — Python 3 compilado para WebAssembly — e
executam o mesmo pipeline do terminal. As mensagens de erro são as mesmas.

- **Executar** roda o programa e mostra a saída idêntica à do CLI.
- **Tokens** e **AST** reaproveitam os modos `--tokens` e `--ast`.
- O estoque começa vazio e vive só na aba; nada é gravado no computador.
- Programa inválido não altera o estoque: a mesma validação prévia do CLI.

Rodar localmente, sem dependências além do Python:

```bash
bash tools/serve_web.sh        # http://localhost:8000
```

O script monta `dist/` com a interface, o pacote `solilang/` e os exemplos.
A publicação é feita na Vercel a partir de `vercel.json`.

## Plataforma web (soliLang Plataforma)

Publicada em **https://solilang-plataforma.vercel.app/**.

Enquanto o Studio é o laboratório da linguagem, a Plataforma é o sistema de
estoque para várias organizações: cada conta cria as suas e administra os
dados separadamente.

- Login por e-mail e senha. Uma conta pode ter **várias organizações**.
- Cada organização tem itens, movimentos, histórico e relatórios isolados.
- Quem cria a organização vira **admin** e pode adicionar outras contas por
  e-mail, com três papéis: **admin** (tudo), **operador** (movimenta e faz
  inventário) e **leitor** (só consulta e relatórios).
- A pessoa precisa ter uma conta criada antes de ser adicionada à equipe.
- Itens com código/SKU, categoria, unidade, localização, descrição, estoque
  mínimo e valor unitário; busca, edição, ficha com histórico, exportação e
  **importação CSV** para cadastro em lote.
- Movimentações de doação, distribuição e **ajuste** (entrada/saída), com
  doador/origem, beneficiário/destino, documento e valor.
- **Inventário**: contagem por item, diferença contra o saldo do sistema e
  geração atômica de ajustes.
- Painel com valor do estoque, tendência de 30 dias, itens abaixo do mínimo,
  sugestão de reposição para 7 dias, **cobertura em dias** e itens sem saída
  nos últimos 30 dias.
- Histórico com busca, filtros, paginação, detalhe da movimentação e CSV.
- Relatórios por período, valor por item e categoria, impressão e CSV.
- Exportação completa dos dados da organização em JSON.
- Recuperação de senha pelo e-mail do Supabase Auth (rota `/redefinir`).
- Doações, distribuições e ajustes passam por funções transacionais no
  Postgres, que travam o item da organização e recusam saldo negativo.

### Como funciona

```text
React + Vite (Vercel)
        │  Supabase JS (chave pública)
        ▼
Supabase: Auth + Postgres + RLS
  perfis · organizacoes · itens · movimentos
  registrar_movimento() atômica por organização
```

A chave usada no navegador é a pública (`publishable`/`anon`). A proteção está
nas políticas de RLS e na função transacional; nenhuma chave secreta vai para
o front-end.

### Capturas

Imagens geradas com uma organização de demonstração:

<p align="center">
  <img src="plataforma/docs/capturas/painel.png" width="49%" alt="Painel com valor, tendência, reposição e cobertura">
  <img src="plataforma/docs/capturas/itens.png" width="49%" alt="Catálogo de itens com código, categoria, valor e situação">
</p>
<p align="center">
  <img src="plataforma/docs/capturas/inventario.png" width="49%" alt="Inventário com contagem e diferença">
  <img src="plataforma/docs/capturas/relatorios.png" width="49%" alt="Relatório por item e categoria">
</p>
<p align="center">
  <img src="plataforma/docs/capturas/mobile-painel.png" width="32%" alt="Painel no celular">
  <img src="plataforma/docs/capturas/mobile-menu.png" width="32%" alt="Menu lateral no celular">
  <img src="plataforma/docs/capturas/movimentar.png" width="32%" alt="Tela de movimentação">
</p>

### Rodar localmente

```bash
cd plataforma
cp .env.example .env.local   # preencha URL e chave pública
npm install
npm run dev                  # http://localhost:5173
```

### Banco de dados

O schema está em `plataforma/supabase/migrations/`. Rode no **SQL Editor** do
Supabase, nesta ordem:

1. `001_schema.sql` — tabelas, perfis, organizações, RLS e a movimentação
   transacional;
2. `002_melhorias.sql` — metadados de itens, ajustes, valores, inventário e as
   funções `registrar_movimento` e `registrar_inventario` atualizadas;
3. `003_membros.sql` — membros, papéis, convite por e-mail, políticas de RLS e
   as funções de equipe.

Em um banco que já tem o `001` e o `002`, rode apenas o `003`.

> A recuperação de senha usa o e-mail do Supabase Auth. A URL
> `https://solilang-plataforma.vercel.app/redefinir` precisa estar em
> **Authentication → URL Configuration → Redirect URLs**.
>
> O assunto e o corpo do e-mail só podem ser personalizados com **SMTP
> próprio**; o remetente padrão do Supabase é fixo. O template da soliLang
> está em `plataforma/supabase/email-templates/`.

### Publicação

```bash
cd plataforma
vercel deploy --prod
```

As variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` precisam existir
no projeto da Vercel (Production e Preview).

> O plano gratuito do Supabase pausa projetos sem uso por alguns dias; basta
> reativar no painel. Para uso contínuo da instituição, considere o plano pago.

## A linguagem

| Comando | Forma | Efeito |
|---|---|---|
| `INICIO` | `INICIO` | abre o programa |
| `FIM` | `FIM` | fecha o programa |
| `DOACAO` | `DOACAO ITEM, QTD;` | soma unidades (cria o item se não existir) |
| `CONSULTA` | `CONSULTA ITEM;` | mostra o saldo (erro se o item não existir) |
| `DISTRIBUIR` | `DISTRIBUIR ITEM, QTD;` | subtrai unidades (erro se faltar saldo) |
| `RELATORIO` | `RELATORIO;` | mostra o estoque completo |

### Gramática (BNF)

```bnf
<programa>      ::= INICIO <instrucoes> FIM
<instrucoes>    ::= <instrucao> <instrucoes> | ε
<instrucao>     ::= <doacao> | <consulta> | <distribuicao> | <relatorio>
<doacao>        ::= DOACAO ID , NUM ;
<consulta>      ::= CONSULTA ID ;
<distribuicao>  ::= DISTRIBUIR ID , NUM ;
<relatorio>     ::= RELATORIO ;
ID              ::= [A-Z][A-Z0-9_]*
NUM             ::= [0-9]+
```

### Tokens e expressões regulares

| Token | Expressão | Exemplos |
|---|---|---|
| `ID` | `[A-Z][A-Z0-9_]*` | `ARROZ`, `FEIJAO_2`, `ITEM7` |
| `NUM` | `[0-9]+` | `1`, `50`, `2026` |
| `VIRGULA` | `,` | `,` |
| `PONTO_VIRGULA` | `;` | `;` |
| espaços | `[ \t\r\n]+` | ignorados |

### Autômato finito do identificador

```
        [A-Z]              [A-Z] / [0-9] / _
(q0) -----------> ((q1)) ---------------------> ((q1))
inicial           aceitação                     laço
```

O estado inicial só avança ao receber uma letra maiúscula; a partir daí o
autômato permanece em um estado de aceitação enquanto recebe letras
maiúsculas, dígitos ou sublinhado. Qualquer outro símbolo encerra o
reconhecimento — se for um caractere inválido fora desse padrão, o lexer
reporta erro léxico com a linha.

### Expressão EBNF equivalente

```ebnf
programa    = "INICIO" , { instrucao } , "FIM" ;
instrucao   = doacao | consulta | distribuicao | relatorio ;
doacao      = "DOACAO" , identificador , "," , numero , ";" ;
consulta    = "CONSULTA" , identificador , ";" ;
distribuicao= "DISTRIBUIR" , identificador , "," , numero , ";" ;
relatorio   = "RELATORIO" , ";" ;
identificador = letra_maiuscula , { letra_maiuscula | digito | "_" } ;
numero      = digito , { digito } ;
```

## Regras semânticas

1. Quantidades devem ser maiores que zero.
2. `DOACAO` cria o item automaticamente.
3. `CONSULTA` e `DISTRIBUIR` exigem item existente.
4. Não é permitido distribuir mais do que o saldo.
5. O programa inteiro é validado antes da execução: se houver erro, nada é
   aplicado ao estoque.

A validação roda sobre uma cópia do estoque. Assim, ou o programa inteiro é
válido e executa, ou nada executa — não existe estado parcial.

## Decisões de projeto

| # | Decisão | Escolha |
|---|---|---|
| 1 | Extensão dos fontes | `.soli` |
| 2 | Identificador | `[A-Z][A-Z0-9_]*` — só maiúsculas |
| 3 | Quantidade | inteiro positivo, validado `> 0` na semântica |
| 4 | `DOACAO` de item novo | cria o item automaticamente |
| 5 | `CONSULTA` de item inexistente | erro semântico com a linha |
| 6 | Programa vazio (`INICIO FIM`) | aceito (produção ε) |
| 7 | Erro no meio do programa | erro semântico; nada é executado |
| 8 | Saída | `DOACAO`/`DISTRIBUIR` silenciosos; `CONSULTA` e `RELATORIO` imprimem |
| 9 | Estoque | dicionário em memória; persistência fixa em `estoque/estoque_atual.json` |
| 10 | Comentários na linguagem | não existem (escopo mínimo) |

## Estrutura do projeto

```
main.py                 driver do front-end, modos de inspeção e persistência
solilang/tokens.py      [front-end] tipos de token e palavras reservadas
solilang/errors.py      [front-end] erros com número de linha
solilang/lexer.py       [front-end] texto -> tokens
solilang/ast_nodes.py   [front-end] nós da árvore sintática
solilang/parser.py      [front-end] tokens -> AST (descendente recursivo)
solilang/semantic.py    [front-end] regras de negócio
solilang/interpreter.py [back-end]  execução e saída
solilang/repl.py        interface interativa do terminal
solilang/__main__.py    entrada para `python3 -m solilang`
examples/               programas de exemplo (válidos e inválidos)
tests/test_lexer.py     tokens, linhas e erros léxicos
tests/test_parser.py    gramática, AST e erros sintáticos
tests/test_semantic.py  regras de estoque e erros semânticos
tests/test_interpreter.py  saída do interpretador
tests/test_estoque.py   persistência em JSON
tests/test_repl.py      modo interativo
tests/test_web.py       fachada da interface web (soliLang Studio)
web/api.py              fachada JSON usada no navegador e nos testes
web/index.html          editor, terminal e painel de estoque
web/app.js              carrega o Pyodide e conversa com a fachada
tools/build_web.sh      monta dist/ para a Vercel
vercel.json             build e publicação do Studio
plataforma/             React + Vite + Supabase (login e estoque persistente)
plataforma/supabase/migrations/001_schema.sql  tabelas, RLS e RPC
plataforma/src/         telas de login, painel, movimentações e relatórios
```

## Testes

```bash
python3 -m unittest discover -v
```

São 54 testes: 7 de lexer, 9 de parser, 9 de semântica, 4 de integração,
7 de persistência em arquivo, 5 do modo interativo e 13 da interface web.

## Exemplos de erro

| Arquivo | Erro |
|---|---|
| `examples/erro_lexico.soli` | `Erro léxico na linha 2: identificador inválido começando com 'a'; use letra maiúscula (ex.: ARROZ)` |
| `examples/erro_sintatico.soli` | `Erro sintático na linha 2: esperado ',' após o identificador, mas encontrado '50' (NUM)` |
| `examples/erro_semantico.soli` | `Erro semântico na linha 3: estoque insuficiente para ARROZ: solicitado 10, disponível 4` |

Rode qualquer um deles para ver a mensagem completa:

```bash
python3 main.py examples/erro_semantico.soli
```

## Limitações

- Sem SGBD no núcleo da linguagem: o CLI usa um arquivo JSON fixo
  (`estoque/estoque_atual.json`). A plataforma web usa Postgres (Supabase)
  para o estoque compartilhado entre usuários.
- Sem funções, laços, variáveis ou comentários na linguagem.
- O CLI e o Studio não têm autenticação; a Plataforma tem login e perfis.
- A interface web (Studio) precisa de internet no primeiro carregamento para
  baixar o runtime do Pyodide; depois o navegador mantém o runtime em cache.
- A Plataforma depende da Supabase e de internet.
- Sem geração de código: o back-end é um interpretador de árvore.
- A linguagem é de domínio específico para gestão de doações; não é uma
  linguagem de Comunicação Alternativa e Aumentativa (CAA).

## Uso de IA generativa

O apoio de IA foi usado na organização do material, na revisão de mensagens
de erro e na explicação dos conceitos de análise léxica, sintática e
semântica. Os integrantes leram, executaram e explicaram cada módulo, e a
suíte de testes é executada localmente antes de cada commit.

A pesquisa de campo é realizada diretamente com a instituição parceira e não
é gerada por IA.

O registro completo — ferramenta, plano, modelo, prompts e evidências — está
em [`USO_DE_IA.md`](/docs/ia/USO_DE_IA.md).
