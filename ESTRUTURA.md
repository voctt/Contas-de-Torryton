# Arquitetura do Sistema — Contas de Torryton

## 1. Visão Geral & Contexto do Projeto
* **Proprietários:** Projeto financeiro pessoal e compartilhado de **Willian** e **Ingred**.
* **Contexto de Transição:** Até **Janeiro/2027**, cada um reside em sua casa atual e mantém despesas individuais separadas (incluindo o Vale-Alimentação/VA da Ingred e a projeção individual de mercado do Willian). A partir de **Fevereiro/2027**, ocorre a mudança para o apartamento próprio e a unificação das despesas da **Casa (Conjunto)**.
* **Stack & Hospedagem:** Aplicação web estática modular (HTML5, CSS3, Vanilla JS ES Modules, Chart.js 4.4) hospedada no **GitHub Pages**, com autenticação e banco de dados em tempo real via **Firebase Auth** e **Cloud Firestore**.
* **Regras de Trabalho:**
  * Todos os arquivos ficam diretamente na **raiz do repositório** (`/`).
  * Sempre que um arquivo precisar de alteração, ele deve ser entregue **por completo** (nunca em trechos parciais).
  * Nenhuma alteração deve quebrar retrocompatibilidade com os documentos já gravados nas coleções do Firestore.

---

## 2. Mapa de Arquivos na Raiz (`/`)

```text
Contas-de-Torryton/
├── ESTRUTURA.md      # Documentação técnica e mapa de dependências (este arquivo)
├── Foto Condo.jpeg   # Imagem da fachada do condomínio (fundo fog no login e avatar circular no topo)
├── index.html        # Estrutura DOM, abas, cards KPI, modais e botão flutuante LOGS
├── styles.css        # Design system light-mode, largura fluida (até 1720px), fog login e responsividade mobile
├── firebase.js       # Configuração Firebase, Auth, listeners em tempo real e CRUD das coleções
├── rules.js          # Regras de negócio puras, categorias/ícones, projeções, VA, diff De->Para e simulador à vista
├── ui.js             # Renderização de KPIs, tabela/cards mobile, gráfico interativo, matriz anual, simulador e logs
└── app.js            # Orquestrador de estado, eventos de UI, controle de ciclo (mês/ano) e disparo de auditoria
```

---

## 3. Responsabilidade e Dependências de Cada Arquivo

### `index.html`
* **O que faz:** Define toda a marcação semântica da interface, meta tags PWA mobile, tela de login (`#login-screen`), cabeçalho (`#app-shell`), 4 cards de KPI, navegação em 3 abas (`Controle Mensal`, `Matriz Anual`, `Projetos & Metas`), botão flutuante `LOGS` e os 5 modais (`modal-expense`, `modal-deduction`, `modal-income`, `modal-project`, `modal-logs`).
* **Depende de:** `./styles.css`, `./Foto%20Condo.jpeg`, CDN `Chart.js 4.4.4`, e carrega `./app.js` via `<script type="module">`.
* **Quando editar:** Ao adicionar novos campos em formulários/modais, novos filtros, novas abas ou novos elementos visuais estruturais.

### `styles.css`
* **O que faz:** Controla toda a identidade visual clara (`#F4F6F9`), largura fluida responsiva (`width: 100%`, `max-width: 1720px`), efeito *fog* na tela de login (`backdrop-filter: blur(7px)`), avatar redondo no cabeçalho, estilização do gráfico interativo, tabela anual compacta, simulador à vista, timeline de logs e breakpoints mobile (`@media (max-width: 768px)` que convertem KPIs em grade 2x2 e a tabela de 7 colunas em cards empilhados).
* **Depende de:** Classes e IDs definidos em `index.html` e gerados dinamicamente por `ui.js`.
* **Quando editar:** Para ajustes de cores, espaçamentos, proporções em notebook/monitor/celular ou estilos de componentes.

### `firebase.js`
* **O que faz:** Inicializa o Firebase App (`contas-de-torryton`), gerencia login/logout (`watchAuth`), identifica automaticamente o ator logado (`getCurrentActorName` → `"Willian"` ou `"Ingred"`), escuta coleções em tempo real (`listenCollection`), força sincronização do servidor (`fetchAllFromServer`), executa CRUD e grava/lê a auditoria (`logActivity`, `listenLogs` limitado aos últimos 50 registros).
* **Coleções no Firestore:**
  * `lancamentos`: Contas fixas, parceladas, projeções (orçamentos com abatimento) e avulsas.
  * `receitas`: Documentos indexados por `YYYY-MM` com entradas (`willian`, `ingred`, `vaIngred`, `extra`) e reservas (`ferias`, `decimo`).
  * `projetos`: Compras/metas futuras fora do caixa atual para simulação e efetivação.
  * `logs`: Histórico cronológico de auditoria (`actor`, `action`, `target`, `detail`, `timestampLabel`, `createdAt`).
* **Quando editar:** Apenas se precisar criar uma nova coleção no banco, alterar regras de consulta/ordenação ou atualizar chaves do Firebase.

### `rules.js`
* **O que faz:** Camada pura de cálculo e regras de negócio (sem acesso direto ao DOM ou Firebase):
  * `DEFAULT_CATEGORIES` e `CATEGORY_ICONS`: Lista oficial de categorias (incluindo `Casamento & Celebração` 💍) e mapeamento visual de ícones sem alterar os textos gravados no Firestore.
  * `suggestCategory()`: Autocategorização por histórico ou palavras-chave ao digitar o nome da conta.
  * `getMonthIncomeInfo()` / `getMonthIncomeData()`: Resolve a renda do mês com herança automática (*carry-forward*) do último mês preenchido e identifica se o mês tem registro próprio (`isOwn`) ou herdado (`inheritedFrom`).
  * `resolveExpenseForMonth()`: Calcula recorrência de contas fixas, parcelas atuais (`X/Y`), avulsas e projeções (`budget`), descontando abatimentos e aplicando cobertura opcional pelo Vale-Alimentação (`useVA`) apenas no excedente em dinheiro.
  * `buildChartData()` e `matchesChartFilter()`: Agrupa valores por categoria, tipo ou titularidade e aplica cross-filtering.
  * `buildDiffSummary()`: Compara estado anterior e novo de uma conta e gera texto humano **De → Para** para os logs.
  * `simulateCashTransition()`: Calcula mês a mês em quantos ciclos uma despesa recorrente sai do cartão de crédito para o pagamento à vista conforme o esforço mensal extra.
* **Quando editar:** Ao criar ou modificar fórmulas financeiras, regras de recorrência, novas categorias padrão, palavras-chave de autocategorização ou lógica de simulação.

### `ui.js`
* **O que faz:** Camada de renderização DOM e gráficos:
  * `renderKPIs()`: Atualiza os 4 cards superiores (Renda Conjunta + selo VA, Total Comprometido + variação vs. mês anterior, Falta Pagar/Abater e Saldo Livre após reservas).
  * `renderMonthlyTable()` e `renderPieChart()`: Renderiza as linhas/cards da aba mensal e o gráfico de rosca interativo (com destaque na fatia selecionada e botão `✕ Limpar filtro`).
  * `renderDeductionModalContent()`: Exibe barra de progresso, cobertura VA e histórico de abatimentos de projeções.
  * `renderAnnualMatrix()`: Monta a tabela consolidada de Jan a Dez + Total Ano para o ano selecionado.
  * `renderProjects()`, `populateSimulatorSelect()` e `renderCashTransitionSimulator()`: Renderiza os cards de projetos futuros e o cronograma do simulador de transição para o à vista.
  * `renderLogsModal()`: Exibe a timeline de auditoria filtrável por usuário (`Willian` / `Ingred`).
* **Depende de:** `rules.js` e `Chart.js`.
* **Quando editar:** Ao mudar a forma como dados, tabelas, badges, gráficos ou modais são exibidos na tela.

### `app.js`
* **O que faz:** Controlador central da aplicação:
  * Mantém o objeto `state` (`activeTab`, `selectedMonth`, `expenses`, `incomes`, `projects`, `logs`, `chartFilter`).
  * Gerencia o seletor único de tempo no topo (`◀ ▶` navega **mês a mês** na aba `Controle Mensal` e **ano a ano** na aba `Matriz Anual`).
  * Conecta todos os formulários, botões, delegação de eventos da tabela, abas e filtros.
  * Dispara `logActivity()` automaticamente em toda inserção, edição (com diff *De → Para*), baixa de pagamento, abatimento/estorno, exclusão e alteração de entradas/reservas.
* **Depende de:** `firebase.js`, `rules.js` e `ui.js`.
* **Quando editar:** Ao conectar novos eventos de usuário, fluxos de salvamento, navegação ou integrações entre telas.

---

## 4. Guia Rápido: Qual Arquivo Pedir por Tipo de Demanda

| Tipo de Solicitação | Arquivos Envolvidos |
| :--- | :--- |
| **Ajuste visual, cores, mobile, espaçamento ou foto** | `styles.css` (e `index.html` se houver novo elemento) |
| **Novo campo em formulário ou novo modal** | `index.html` → `ui.js` → `app.js` |
| **Regra de cálculo, fórmula, categoria ou simulação** | `rules.js` → `ui.js` (e `app.js` se houver novo input) |
| **Gráfico, tabela mensal ou matriz anual** | `ui.js` (e `rules.js` se mudar o agrupamento) |
| **Auditoria (Logs), permissões ou estrutura no Firestore** | `firebase.js` → `app.js` → `ui.js` |
