import {
  loginUser,
  logoutUser,
  watchAuth,
  listenCollection,
  fetchAllFromServer,
  createExpense,
  updateExpense,
  removeExpense,
  saveMonthIncome,
  createProject,
  removeProject
} from "./firebase.js";

import {
  DEFAULT_CATEGORIES,
  getNextClosingMonth,
  formatBRL,
  formatMonthHuman,
  addMonths,
  suggestCategory,
  getMonthIncomeData
} from "./rules.js";

import {
  setSyncState,
  showToast,
  populateCategorySelects,
  renderKPIs,
  renderMonthlyTable,
  renderDeductionModalContent,
  renderAnnualMatrix,
  renderProjects
} from "./ui.js";

const DEFAULT_CYCLE = getNextClosingMonth();

const state = {
  selectedMonth: DEFAULT_CYCLE,
  expenses: [],
  incomes: {},
  projects: [],
  customCategories: [],
  categoryManuallyChosen: false,
  chartFilter: null // { mode: 'category' | 'type' | 'owner', value: string }
};

let unsubExpenses = null;
let unsubIncomes = null;
let unsubProjects = null;

// Modais
function openModal(id) {
  document.getElementById(id)?.classList.add("open");
}

function closeModal(id) {
  document.getElementById(id)?.classList.remove("open");
}

document.querySelectorAll("[data-close-modal]").forEach((btn) => {
  btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
});

// Handler de clique no Gráfico de Rosca / Legenda (Cross-Filtering)
function handleChartSliceClick(mode, label) {
  if (state.chartFilter && state.chartFilter.mode === mode && state.chartFilter.value === label) {
    state.chartFilter = null;
  } else {
    state.chartFilter = { mode, value: label };
  }
  renderMonthlyTable(state, handleChartSliceClick);
}

// Renderização Geral
function renderAll() {
  renderKPIs(state);
  renderMonthlyTable(state, handleChartSliceClick);
  renderAnnualMatrix(state);
}

// Autenticação
const loginScreen = document.getElementById("login-screen");
const appShell = document.getElementById("app-shell");
const loginError = document.getElementById("login-error");

document.getElementById("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  loginError.style.display = "none";
  const btn = document.getElementById("btn-login");
  btn.disabled = true;
  btn.textContent = "Entrando...";

  try {
    await loginUser(
      document.getElementById("login-email").value.trim(),
      document.getElementById("login-password").value
    );
  } catch (err) {
    loginError.textContent = "E-mail ou senha inválidos.";
    loginError.style.display = "block";
  } finally {
    btn.disabled = false;
    btn.textContent = "Entrar no Painel";
  }
});

document.getElementById("btn-logout").addEventListener("click", () => logoutUser());

watchAuth((user) => {
  if (user) {
    loginScreen.style.display = "none";
    appShell.style.display = "block";
    document.getElementById("user-display").textContent = `Nossa Casa • ${user.email}`;
    populateCategorySelects(state.customCategories);
    initListeners();
  } else {
    loginScreen.style.display = "flex";
    appShell.style.display = "none";
    if (unsubExpenses) unsubExpenses();
    if (unsubIncomes) unsubIncomes();
    if (unsubProjects) unsubProjects();
  }
});

function initListeners() {
  setSyncState(true, "Conectando...");

  unsubExpenses = listenCollection("lancamentos", (items) => {
    state.expenses = items;
    const extraCats = items
      .map((e) => e.category)
      .filter((c) => c && !DEFAULT_CATEGORIES.includes(c));
    state.customCategories = [...new Set([...state.customCategories, ...extraCats])];
    populateCategorySelects(state.customCategories);

    document.getElementById("seed-container").style.display = items.length === 0 ? "block" : "none";
    setSyncState(false, "Sincronizado");
    renderAll();

    // Atualiza modal de abatimentos se estiver aberto
    const dedModal = document.getElementById("modal-deduction");
    if (dedModal.classList.contains("open")) {
      const activeId = document.getElementById("ded-exp-id").value;
      const activeExp = state.expenses.find((e) => e.id === activeId);
      const incData = getMonthIncomeData(state.incomes, state.selectedMonth);
      if (activeExp) {
        renderDeductionModalContent(activeExp, state.selectedMonth, Number(incData.vaIngred || 0));
      }
    }
  });

  unsubIncomes = listenCollection("receitas", (items) => {
    const map = {};
    items.forEach((d) => {
      map[d.id] = d;
    });
    state.incomes = map;
    renderAll();
  });

  unsubProjects = listenCollection("projetos", (items) => {
    state.projects = items;
    renderProjects(state.projects);
  });
}

// Sincronização Manual Forçada
document.getElementById("btn-force-sync").addEventListener("click", async () => {
  const btn = document.getElementById("btn-force-sync");
  btn.disabled = true;
  setSyncState(true, "Buscando do banco...");
  try {
    const fresh = await fetchAllFromServer();
    state.expenses = fresh.expenses;
    state.incomes = fresh.incomes;
    state.projects = fresh.projects;
    renderAll();
    renderProjects(state.projects);
    setSyncState(false, "Sincronizado agora");
    showToast("Base de dados atualizada com sucesso!");
  } catch (err) {
    setSyncState(false, "Erro ao sincronizar");
    showToast("Não foi possível atualizar agora.");
  } finally {
    btn.disabled = false;
  }
});

// Navegação de Mês / Ciclo
const monthInput = document.getElementById("current-month");
monthInput.value = state.selectedMonth;
document.getElementById("btn-current-cycle").textContent = `Hoje (${formatMonthHuman(DEFAULT_CYCLE)})`;

function setSelectedMonth(ym) {
  state.selectedMonth = ym;
  monthInput.value = ym;
  renderAll();
}

monthInput.addEventListener("change", (e) => {
  if (e.target.value) setSelectedMonth(e.target.value);
});
document.getElementById("prev-month").addEventListener("click", () => setSelectedMonth(addMonths(state.selectedMonth, -1)));
document.getElementById("next-month").addEventListener("click", () => setSelectedMonth(addMonths(state.selectedMonth, 1)));
document.getElementById("btn-current-cycle").addEventListener("click", () => setSelectedMonth(DEFAULT_CYCLE));

// Abas
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const target = btn.dataset.tab;
    document.getElementById("tab-mensal").style.display = target === "mensal" ? "block" : "none";
    document.getElementById("tab-anual").style.display = target === "anual" ? "block" : "none";
    document.getElementById("tab-projetos").style.display = target === "projetos" ? "block" : "none";
  });
});

// Filtros & Gráfico
["filter-owner", "filter-category", "filter-account", "filter-status"].forEach((id) => {
  document.getElementById(id).addEventListener("change", () => {
    state.chartFilter = null;
    renderAll();
  });
});

document.getElementById("chart-mode").addEventListener("change", () => {
  state.chartFilter = null;
  renderMonthlyTable(state, handleChartSliceClick);
});

document.getElementById("btn-clear-chart-filter").addEventListener("click", () => {
  state.chartFilter = null;
  renderMonthlyTable(state, handleChartSliceClick);
});

document.getElementById("chart-legend-list").addEventListener("click", (e) => {
  const item = e.target.closest(".legend-item");
  if (!item) return;
  const mode = document.getElementById("chart-mode").value;
  handleChartSliceClick(mode, item.dataset.chartLabel);
});

// Delegação de Cliques na Tabela Mensal
document.getElementById("expenses-tbody").addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;
  const action = btn.dataset.action;
  const id = btn.dataset.id;

  if (action === "toggle-paid") {
    const exp = state.expenses.find((x) => x.id === id);
    if (!exp) return;
    setSyncState(true, "Salvando...");
    const paidMonths = { ...(exp.paidMonths || {}), [state.selectedMonth]: btn.dataset.next === "true" };
    await updateExpense(id, { paidMonths });
  }

  if (action === "open-deduct") {
    const exp = state.expenses.find((x) => x.id === id);
    if (!exp) return;
    const incData = getMonthIncomeData(state.incomes, state.selectedMonth);
    document.getElementById("deduction-form").reset();
    renderDeductionModalContent(exp, state.selectedMonth, Number(incData.vaIngred || 0));
    openModal("modal-deduction");
    setTimeout(() => document.getElementById("ded-amount").focus(), 100);
  }

  if (action === "edit-expense") {
    openEditExpenseModal(id);
  }

  if (action === "delete-expense") {
    if (!confirm("Deseja excluir esta conta de todos os meses?")) return;
    setSyncState(true, "Excluindo...");
    await removeExpense(id);
    showToast("Conta excluída.");
  }
});

// Registro e Estorno de Abatimentos (Projeção)
document.getElementById("deduction-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = document.getElementById("ded-exp-id").value;
  const exp = state.expenses.find((x) => x.id === id);
  if (!exp) return;

  const val = parseFloat(document.getElementById("ded-amount").value);
  if (!val || val <= 0) return;

  const note = document.getElementById("ded-note").value.trim() || "Gasto registrado";
  const todayStr = new Date().toLocaleDateString("pt-BR");

  const ym = state.selectedMonth;
  const currentList = Array.isArray(exp.deductions?.[ym]) ? [...exp.deductions[ym]] : [];
  currentList.push({ amount: val, note, date: todayStr });

  setSyncState(true, "Abatendo...");
  await updateExpense(id, {
    deductions: { ...(exp.deductions || {}), [ym]: currentList }
  });

  document.getElementById("deduction-form").reset();
  showToast(`Abatido ${formatBRL(val)} da projeção!`);
});

document.getElementById("ded-history-list").addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-action='remove-deduction']");
  if (!btn) return;
  const id = btn.dataset.id;
  const idx = parseInt(btn.dataset.index, 10);
  const exp = state.expenses.find((x) => x.id === id);
  if (!exp) return;

  const ym = state.selectedMonth;
  const currentList = Array.isArray(exp.deductions?.[ym]) ? [...exp.deductions[ym]] : [];
  currentList.splice(idx, 1);

  setSyncState(true, "Estornando...");
  await updateExpense(id, {
    deductions: { ...(exp.deductions || {}), [ym]: currentList }
  });
  showToast("Abatimento estornado.");
});

// Modal de Nova Conta / Edição
const segButtons = document.querySelectorAll(".seg-btn");
const expTypeInput = document.getElementById("exp-type");
const chkHasEnd = document.getElementById("chk-has-end");
const endMonthInput = document.getElementById("exp-end-month");
const chkUseVA = document.getElementById("chk-use-va");
const titleInput = document.getElementById("exp-title");
const catSelect = document.getElementById("exp-category");
const autoCatBadge = document.getElementById("auto-cat-badge");

function setExpenseTypeUI(type) {
  expTypeInput.value = type;
  segButtons.forEach((b) => b.classList.toggle("active", b.dataset.type === type));

  const lblAmount = document.getElementById("lbl-amount");
  const lblStart = document.getElementById("lbl-start-month");
  const grpEnd = document.getElementById("group-end-month");
  const grpInst = document.getElementById("group-installments");
  const grpVA = document.getElementById("group-use-va");

  if (type === "fixed") {
    lblAmount.textContent = "Valor Mensal (R$)";
    lblStart.textContent = "Começa a pagar em";
    grpEnd.style.display = "block";
    grpInst.style.display = "none";
    grpVA.style.display = "none";
  } else if (type === "installment") {
    lblAmount.textContent = "Valor de Cada Parcela (R$)";
    lblStart.textContent = "Mês do 1º Pagamento";
    grpEnd.style.display = "none";
    grpInst.style.display = "block";
    grpVA.style.display = "none";
  } else if (type === "budget") {
    lblAmount.textContent = "Teto Projetado p/ o Mês (R$)";
    lblStart.textContent = "Vigente a partir de";
    grpEnd.style.display = "block";
    grpInst.style.display = "none";
    grpVA.style.display = "block";
  } else {
    lblAmount.textContent = "Valor da Conta (R$)";
    lblStart.textContent = "Mês do Pagamento";
    grpEnd.style.display = "none";
    grpInst.style.display = "none";
    grpVA.style.display = "none";
  }
  updateRulePreview();
}

segButtons.forEach((btn) => {
  btn.addEventListener("click", () => setExpenseTypeUI(btn.dataset.type));
});

chkHasEnd.addEventListener("change", () => {
  endMonthInput.disabled = !chkHasEnd.checked;
  if (!chkHasEnd.checked) endMonthInput.value = "";
  else if (!endMonthInput.value) endMonthInput.value = document.getElementById("exp-start-month").value;
  updateRulePreview();
});

chkUseVA.addEventListener("change", updateRulePreview);

function updateRulePreview() {
  const type = expTypeInput.value;
  const start = document.getElementById("exp-start-month").value;
  const amount = parseFloat(document.getElementById("exp-amount").value) || 0;
  const preview = document.getElementById("rule-preview");
  if (!start) return;

  if (type === "fixed") {
    preview.innerHTML =
      chkHasEnd.checked && endMonthInput.value
        ? `Cobra <strong>${formatBRL(amount)}</strong> todo mês de <strong>${formatMonthHuman(start)}</strong> até <strong>${formatMonthHuman(endMonthInput.value)}</strong>.`
        : `Cobra <strong>${formatBRL(amount)}</strong> todo mês a partir de <strong>${formatMonthHuman(start)}</strong>.`;
  } else if (type === "installment") {
    const curr = parseInt(document.getElementById("exp-inst-current").value, 10) || 1;
    const tot = parseInt(document.getElementById("exp-inst-total").value, 10) || 2;
    const remaining = Math.max(1, tot - curr + 1);
    const endM = addMonths(start, remaining - 1);
    preview.innerHTML = `Cobra da parcela <strong>${curr}/${tot}</strong> até <strong>${tot}/${tot}</strong> (${formatMonthHuman(start)} a ${formatMonthHuman(endM)}) • Total restante: <strong>${formatBRL(amount * remaining)}</strong>.`;
  } else if (type === "budget") {
    const vaNote = chkUseVA.checked
      ? ` Coberta primeiro pelo <strong>VA Ingred</strong> (sai em dinheiro apenas o excedente).`
      : ` Correndo independente do VA (ideal até a mudança).`;
    preview.innerHTML = `Teto de <strong>${formatBRL(amount)}</strong>/mês a partir de <strong>${formatMonthHuman(start)}</strong>.${vaNote}`;
  } else {
    preview.innerHTML = `Lançamento único de <strong>${formatBRL(amount)}</strong> somente no fechamento de <strong>${formatMonthHuman(start)}</strong>.`;
  }
}

["exp-amount", "exp-start-month", "exp-end-month", "exp-inst-current", "exp-inst-total"].forEach((id) => {
  document.getElementById(id).addEventListener("input", updateRulePreview);
});

catSelect.addEventListener("change", () => {
  state.categoryManuallyChosen = true;
  autoCatBadge.style.display = "none";
});

titleInput.addEventListener("input", () => {
  if (state.categoryManuallyChosen) return;
  const suggested = suggestCategory(titleInput.value, state.expenses);
  if (suggested) {
    catSelect.value = suggested;
    autoCatBadge.style.display = "inline-block";
  } else {
    autoCatBadge.style.display = "none";
  }
});

document.getElementById("btn-add-category").addEventListener("click", () => {
  const name = prompt("Digite o nome da nova categoria:");
  if (!name || !name.trim()) return;
  const clean = name.trim();
  if (!state.customCategories.includes(clean)) {
    state.customCategories.push(clean);
  }
  populateCategorySelects(state.customCategories);
  catSelect.value = clean;
  state.categoryManuallyChosen = true;
  autoCatBadge.style.display = "none";
});

document.getElementById("btn-open-expense").addEventListener("click", () => {
  document.getElementById("expense-form").reset();
  document.getElementById("exp-id").value = "";
  state.categoryManuallyChosen = false;
  autoCatBadge.style.display = "none";
  chkHasEnd.checked = false;
  chkUseVA.checked = false;
  endMonthInput.disabled = true;
  endMonthInput.value = "";

  const currentOwnerFilter = document.getElementById("filter-owner").value;
  document.getElementById("exp-owner").value = currentOwnerFilter !== "ALL" ? currentOwnerFilter : "Casa";

  document.getElementById("expense-modal-title").textContent = "Nova Conta / Compra";
  document.getElementById("exp-start-month").value = state.selectedMonth;
  setExpenseTypeUI("fixed");
  openModal("modal-expense");
  setTimeout(() => titleInput.focus(), 100);
});

function openEditExpenseModal(id) {
  const exp = state.expenses.find((e) => e.id === id);
  if (!exp) return;
  state.categoryManuallyChosen = true;
  autoCatBadge.style.display = "none";

  document.getElementById("expense-modal-title").textContent = "Editar Conta";
  document.getElementById("exp-id").value = exp.id;
  titleInput.value = exp.title;
  document.getElementById("exp-amount").value = exp.amount;
  document.getElementById("exp-owner").value = exp.owner || "Casa";
  catSelect.value = exp.category;
  document.getElementById("exp-account").value = exp.account;
  document.getElementById("exp-start-month").value = exp.startMonth;
  chkUseVA.checked = Boolean(exp.useVA);

  if (exp.endMonth) {
    chkHasEnd.checked = true;
    endMonthInput.disabled = false;
    endMonthInput.value = exp.endMonth;
  } else {
    chkHasEnd.checked = false;
    endMonthInput.disabled = true;
    endMonthInput.value = "";
  }

  document.getElementById("exp-inst-current").value = exp.instCurrent || 1;
  document.getElementById("exp-inst-total").value = exp.instTotal || 3;
  setExpenseTypeUI(exp.type);
  openModal("modal-expense");
}

document.getElementById("expense-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  setSyncState(true, "Salvando...");
  const id = document.getElementById("exp-id").value;
  const type = expTypeInput.value;
  const startMonth = document.getElementById("exp-start-month").value;
  const hasEnd = (type === "fixed" || type === "budget") && chkHasEnd.checked && endMonthInput.value;

  const payload = {
    title: titleInput.value.trim(),
    amount: parseFloat(document.getElementById("exp-amount").value),
    owner: document.getElementById("exp-owner").value,
    category: catSelect.value,
    account: document.getElementById("exp-account").value,
    type,
    useVA: type === "budget" ? chkUseVA.checked : false,
    startMonth,
    endMonth: hasEnd ? endMonthInput.value : null,
    instCurrent: type === "installment" ? parseInt(document.getElementById("exp-inst-current").value, 10) : null,
    instTotal: type === "installment" ? parseInt(document.getElementById("exp-inst-total").value, 10) : null
  };

  if (id) {
    await updateExpense(id, payload);
  } else {
    await createExpense(payload);
  }

  closeModal("modal-expense");

  if (startMonth !== state.selectedMonth) {
    showToast(
      `Salvo! Começa em ${formatMonthHuman(startMonth)}.`,
      `Ver ${formatMonthHuman(startMonth)}`,
      () => setSelectedMonth(startMonth)
    );
  } else {
    showToast("Conta salva e sincronizada!");
  }
});

// Modal Entradas & Reservas
function openIncomeModal() {
  const ym = state.selectedMonth;
  document.getElementById("inc-month-label").textContent = formatMonthHuman(ym);
  const data = getMonthIncomeData(state.incomes, ym);
  document.getElementById("inc-willian").value = data.willian || "";
  document.getElementById("inc-ingred").value = data.ingred || "";
  document.getElementById("inc-va").value = data.vaIngred || "";
  document.getElementById("inc-extra").value = data.extra || "";
  document.getElementById("res-ferias").value = data.ferias || "";
  document.getElementById("res-decimo").value = data.decimo || "";
  updateSubtleRatio();
  openModal("modal-income");
}

document.getElementById("btn-open-income").addEventListener("click", openIncomeModal);
document.getElementById("btn-kpi-adjust").addEventListener("click", openIncomeModal);

["inc-willian", "inc-ingred"].forEach((id) => {
  document.getElementById(id).addEventListener("input", updateSubtleRatio);
});

function updateSubtleRatio() {
  const w = parseFloat(document.getElementById("inc-willian").value) || 0;
  const i = parseFloat(document.getElementById("inc-ingred").value) || 0;
  const sum = w + i;
  if (sum <= 0) {
    document.getElementById("ratio-text").textContent = "0% / 0%";
    document.getElementById("ratio-bar-w").style.width = "50%";
    document.getElementById("ratio-bar-i").style.width = "50%";
    return;
  }
  const pw = Math.round((w / sum) * 100);
  const pi = 100 - pw;
  document.getElementById("ratio-text").textContent = `${pw}% / ${pi}%`;
  document.getElementById("ratio-bar-w").style.width = `${pw}%`;
  document.getElementById("ratio-bar-i").style.width = `${pi}%`;
}

document.getElementById("income-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  setSyncState(true, "Salvando entradas...");
  await saveMonthIncome(state.selectedMonth, {
    willian: parseFloat(document.getElementById("inc-willian").value) || 0,
    ingred: parseFloat(document.getElementById("inc-ingred").value) || 0,
    vaIngred: parseFloat(document.getElementById("inc-va").value) || 0,
    extra: parseFloat(document.getElementById("inc-extra").value) || 0,
    ferias: parseFloat(document.getElementById("res-ferias").value) || 0,
    decimo: parseFloat(document.getElementById("res-decimo").value) || 0
  });
  closeModal("modal-income");
  setSyncState(false, "Sincronizado");
  showToast("Entradas e reservas atualizadas!");
});

// Modal Projetos
document.getElementById("btn-open-project").addEventListener("click", () => {
  document.getElementById("project-form").reset();
  document.getElementById("proj-target-month").value = state.selectedMonth;
  openModal("modal-project");
});

document.getElementById("project-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  setSyncState(true, "Salvando projeto...");
  await createProject({
    title: document.getElementById("proj-title").value.trim(),
    amount: parseFloat(document.getElementById("proj-amount").value),
    installments: parseInt(document.getElementById("proj-installments").value, 10),
    targetMonth: document.getElementById("proj-target-month").value,
    category: document.getElementById("proj-category").value
  });
  closeModal("modal-project");
  setSyncState(false, "Sincronizado");
  showToast("Projeto salvo!");
});

document.getElementById("projects-container").addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;
  const action = btn.dataset.action;
  const id = btn.dataset.id;

  if (action === "delete-project") {
    if (!confirm("Remover este projeto da lista?")) return;
    await removeProject(id);
    showToast("Projeto removido.");
  }

  if (action === "convert-project") {
    const proj = state.projects.find((p) => p.id === id);
    if (!proj) return;
    const inst = Number(proj.installments || 1);
    const parcelAmount = Number((Number(proj.amount) / inst).toFixed(2));

    await createExpense({
      title: proj.title,
      amount: parcelAmount,
      owner: "Casa",
      category: proj.category,
      account: "Cartão PF",
      type: inst > 1 ? "installment" : "single",
      useVA: false,
      startMonth: proj.targetMonth,
      endMonth: null,
      instCurrent: inst > 1 ? 1 : null,
      instTotal: inst > 1 ? inst : null
    });

    await removeProject(id);
    showToast(
      `Projeto efetivado em ${formatMonthHuman(proj.targetMonth)}!`,
      `Ver ${formatMonthHuman(proj.targetMonth)}`,
      () => setSelectedMonth(proj.targetMonth)
    );
  }
});
