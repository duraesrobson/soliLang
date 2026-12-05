# Prompt refinado — evolução profissional da soliLang Plataforma

Atue como engenheiro de produto e frontend sênior na soliLang Plataforma
(React 19 + Vite + TypeScript + Supabase), mantendo nome, logo, paleta verde
`#2a9f77` / laranja `#fc7a19` e o modelo multiempresa: uma conta, várias
organizações isoladas.

Objetivo: transformar o MVP em um sistema de controle de estoque profissional
para organizações comunitárias, sem custo. Use apenas Vercel Hobby, Supabase
Free e bibliotecas open source. Não introduza cobrança, serviços pagos, IA paga
ou dependências que exijam cartão.

Antes de alterar, preserve o estado atual em
`.snapshots/2026-12-05-plataforma/`.

Entregue, em ordem de valor:

1. Cadastro de itens profissional: código/SKU, categoria, unidade,
   localização, descrição, estoque mínimo e valor unitário; busca; edição de
   metadados; ficha do item com histórico; exportação CSV.
2. Movimentações rastreáveis: doação, distribuição e ajuste (entrada/saída),
   com doador/origem, beneficiário/destino, documento e valor; validação
   atômica no Postgres; histórico consistente.
3. Inventário: contagem por item, diferenças contra o saldo do sistema,
   geração atômica de ajustes e relatório da contagem.
4. Painel: valor do estoque, tendência de 30 dias, itens abaixo do mínimo com
   sugestão de reposição e atividade recente.
5. Histórico: busca textual, filtros por tipo/período, paginação, detalhe da
   movimentação e CSV completo.
6. Relatórios: valor por item/categoria, entradas/saídas/ajustes, período,
   impressão e CSV.
7. Organização: resumo, exportação completa dos dados (JSON) e exclusão segura.
8. UX: layout profissional, responsivo, acessível, estados de carregamento,
   erro e vazio, modais e confirmações, títulos de página.
9. Qualidade: funções puras testadas com Vitest, build TypeScript limpo,
   migração SQL não destrutiva e deploy na Vercel.

Regras: não quebrar login, onboarding, seletor de organização, RLS nem a
atomicidade do estoque; preservar dados existentes; manter tudo em português;
não usar IA paga; evitar "slop" visual.
