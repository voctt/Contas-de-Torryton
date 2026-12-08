import {
  loginUser,
  logoutUser,
  watchAuth,
  listenCollection,
  listenLogs,
  logActivity,
  fetchAllFromServer,
  createExpense,
  updateExpense,
  removeExpense,
  saveMonthIncome,
  deleteMonthIncome,
  createProject,
  removeProject,
  createWeddingCriterion,
  updateWeddingCriterion,
  removeWeddingCriterion,
  createWeddingVenue,
  updateWeddingVenue,
  removeWeddingVenue
} from "./firebase.js";

import {
  DEFAULT_CATEGORIES,
  getNextClosingMonth,
  formatBRL,
  formatMonthHuman,
  addMonths,
  suggestCategory,
  getMonthIncomeInfo,
  getMonthIncomeData,
  resolveExpenseForMonth,
  buildDiffSummary
} from "./rules.js";

import {
  setSyncState,
  showToast,
  populateCategorySelects,
  renderKPIs,
  renderMonthlyTable,
  renderDeductionModalContent,
  renderAnnualMatrix,
  renderProjects,
  populateSimulatorSelect,
  renderCashTransitionSimulator,
  renderWeddingDashboard,
  renderWeddingCriteriaList,
  renderWeddingVenueItemsForm,
  renderLogsModal
} from "./ui.js";

const DEFAULT_CYCLE = getNextClosingMonth();

const state = {
  activeTab: "mensal",
  selectedMonth: DEFAULT_CYCLE,
  expenses: [],
  incomes: {},
  projects: [],
  weddingCriteria: [],
  weddingVenues: [],
  weddingView: "cards",
  logs: [],
  customCategories: [],
  categoryManuallyChosen: false,
  chartFilter: null
};

let unsubExpenses = null;
let unsubIncomes = null;
let unsubProjects = null;
let unsubWedCriteria = null;
let unsubWedVenues = null;
let unsubLogs = null;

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
  renderWeddingDashboard(state);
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
    document.getElementById("sim-start-month").value = state.selectedMonth;
    renderCashTransitionSimulator();
    initListeners();
  } else {
    loginScreen.style.display = "flex";
    appShell.style.display = "none";
    if (unsubExpenses) unsubExpenses();
    if (unsubIncomes) unsubIncomes();
    if (unsubProjects) unsubProjects();
    if (unsubWedCriteria) unsubWedCriteria();
    if (unsubWedVenues) unsubWedVenues();
    if (unsubLogs) unsubLogs();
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
    populateSimulatorSelect(state.expenses);

    const seedContainer = document.getElementById("seed-container");
    if (seedContainer) {
      seedContainer.style.display = items.length === 0 && state.activeTab !== "casamento" ? "block" : "none";
    }
    setSyncState(false, "Sincronizado");
    renderAll();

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

  unsubWedCriteria = listenCollection("casamento_criterios", (items) => {
    state.weddingCriteria = items;
    renderWeddingDashboard(state);
    if (document.getElementById("modal-wed-matrix").classList.contains("open")) {
      renderWeddingCriteriaList(state.weddingCriteria);
    }
  });

  unsubWedVenues = listenCollection("casamento_locais", (items) => {
    state.weddingVenues = items;
    renderWeddingDashboard(state);
  });

  unsubLogs = listenLogs((items) => {
    state.logs = items;
    if (document.getElementById("modal-logs").classList.contains("open")) {
      renderLogsModal(state.logs, document.getElementById("filter-logs-user").value);
    }
  }, 50);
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
    state.weddingCriteria = fresh.weddingCriteria || [];
    state.weddingVenues = fresh.weddingVenues || [];
    populateSimulatorSelect(state.expenses);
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

// Navegação de Mês / Ano no Seletor Único Superior
const monthInput = document.getElementById("current-month");
const cycleStepBadge = document.getElementById("cycle-step-badge");
monthInput.value = state.selectedMonth;
document.getElementById("btn-current-cycle").textContent = `Hoje (${formatMonthHuman(DEFAULT_CYCLE)})`;

function updateCycleBadgeUI() {
  if (!cycleStepBadge) return;
  cycleStepBadge.textContent = state.activeTab === "anual" ? "Ano (◀ ▶)" : "Fechamento";
}

function setSelectedMonth(ym) {
  state.selectedMonth = ym;
  monthInput.value = ym;
  renderAll();
}

monthInput.addEventListener("change", (e) => {
  if (e.target.value) setSelectedMonth(e.target.value);
});

document.getElementById("prev-month").addEventListener("click", () => {
  const step = state.activeTab === "anual" ? -12 : -1;
  setSelectedMonth(addMonths(state.selectedMonth, step));
});

document.getElementById("next-month").addEventListener("click", () => {
  const step = state.activeTab === "anual" ? 12 : 1;
  setSelectedMonth(addMonths(state.selectedMonth, step));
});

document.getElementById("btn-current-cycle").addEventListener("click", () => setSelectedMonth(DEFAULT_CYCLE));

// Abas (Módulo Financeiro vs. Módulo Independente Casamento)
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const target = btn.dataset.tab;
    state.activeTab = target;
    updateCycleBadgeUI();

    const isWedding = target === "casamento";
    document.getElementById("financial-cycle-box").style.display = isWedding ? "none" : "flex";
    document.getElementById("financial-kpi-grid").style.display = isWedding ? "none" : "grid";

    const seedContainer = document.getElementById("seed-container");
    if (seedContainer) {
      seedContainer.style.display = !isWedding && state.expenses.length === 0 ? "block" : "none";
    }

    document.getElementById("tab-mensal").style.display = target === "mensal" ? "block" : "none";
    document.getElementById("tab-anual").style.display = target === "anual" ? "block" : "none";
    document.getElementById("tab-projetos").style.display = target === "projetos" ? "block" : "none";
    document.getElementById("tab-casamento").style.display = isWedding ? "block" : "none";

    if (isWedding) {
      renderWeddingDashboard(state);
    }
  });
});

// Botão & Modal de Logs (Auditoria)
document.getElementById("btn-open-logs").addEventListener("click", () => {
  renderLogsModal(state.logs, document.getElementById("filter-logs-user").value);
  openModal("modal-logs");
});

document.getElementById("filter-logs-user").addEventListener("change", (e) => {
  renderLogsModal(state.logs, e.target.value);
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
    const nextPaid = btn.dataset.next === "true";
    const ym = state.selectedMonth;
    const incData = getMonthIncomeData(state.incomes, ym);
    const resolved = resolveExpenseForMonth(exp, ym, Number(incData.vaIngred || 0));

    setSyncState(true, "Salvando...");
    const paidMonths = { ...(exp.paidMonths || {}), [ym]: nextPaid };
    await updateExpense(id, { paidMonths });

    let detailMsg = `Status alterado de ${nextPaid ? "Pendente" : "Pago"} para ${nextPaid ? "Pago" : "Pendente"} (${formatBRL(resolved?.effectiveAmount ?? exp.amount)})`;
    if (exp.type === "budget" && resolved) {
      if (nextPaid) {
        const saved = Math.max(0, resolved.budgetCap - resolved.deductedTotal);
        detailMsg =
          saved > 0
            ? `Fatura fechada em ${formatBRL(resolved.deductedTotal)} (Teto: ${formatBRL(resolved.budgetCap)} • Economia liberada: ${formatBRL(saved)})`
            : `Fatura fechada em ${formatBRL(resolved.deductedTotal)} (Teto: ${formatBRL(resolved.budgetCap)})`;
      } else {
        detailMsg = `Fatura reaberta para Pendente (Teto: ${formatBRL(resolved.budgetCap)} • Abatido: ${formatBRL(resolved.deductedTotal)})`;
      }
    }

    logActivity({
      action: "Baixa",
      target: `${exp.title} (${formatMonthHuman(ym)})`,
      detail: detailMsg
    });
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
    const exp = state.expenses.find((x) => x.id === id);
    if (!exp) return;
    if (!confirm(`Deseja excluir "${exp.title}" de todos os meses?`)) return;
    setSyncState(true, "Excluindo...");
    await removeExpense(id);

    logActivity({
      action: "Exclusão",
      target: exp.title,
      detail: `Conta removida (${formatBRL(exp.amount)} • ${exp.category} • ${exp.account})`
    });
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
  const prevTotal = currentList.reduce((acc, d) => acc + Number(d.amount || 0), 0);
  currentList.push({ amount: val, note, date: todayStr });
  const newTotal = prevTotal + val;

  setSyncState(true, "Abatendo...");
  await updateExpense(id, {
    deductions: { ...(exp.deductions || {}), [ym]: currentList }
  });

  logActivity({
    action: "Abatimento",
    target: `${exp.title} (${formatMonthHuman(ym)})`,
    detail: `Abatido +${formatBRL(val)} (${note}) • Total gasto de ${formatBRL(prevTotal)} para ${formatBRL(newTotal)}`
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
  const removed = currentList[idx];
  currentList.splice(idx, 1);

  setSyncState(true, "Estornando...");
  await updateExpense(id, {
    deductions: { ...(exp.deductions || {}), [ym]: currentList }
  });

  if (removed) {
    logActivity({
      action: "Abatimento",
      target: `${exp.title} (${formatMonthHuman(ym)})`,
      detail: `Estorno de abatimento: -${formatBRL(removed.amount)} (${removed.note || "Gasto"})`
    });
  }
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
      : ` Correndo independente do VA.`;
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
    const oldExp = state.expenses.find((x) => x.id === id);
    await updateExpense(id, payload);
    if (oldExp) {
      logActivity({
        action: "Edição",
        target: payload.title,
        detail: buildDiffSummary(oldExp, payload)
      });
    }
  } else {
    await createExpense(payload);
    logActivity({
      action: "Inserção",
      target: payload.title,
      detail: `Nova conta de ${formatBRL(payload.amount)} • ${payload.category} • Titular: ${payload.owner} • Início: ${formatMonthHuman(startMonth)}`
    });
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
  const info = getMonthIncomeInfo(state.incomes, ym);
  const data = info.data;

  const banner = document.getElementById("inc-source-banner");
  if (info.isOwn) {
    banner.className = "income-source-banner own";
    banner.innerHTML = `
      <span>✓ Valores próprios salvos para <strong>${formatMonthHuman(ym)}</strong></span>
      <button type="button" class="btn btn-ghost btn-sm" id="btn-reset-month-income" style="padding:2px 8px; font-size:11px;">Resetar p/ herdar anterior</button>
    `;
    document.getElementById("btn-reset-month-income").onclick = async () => {
      if (!confirm(`Remover renda própria de ${formatMonthHuman(ym)} e voltar a herdar do mês anterior?`)) return;
      await deleteMonthIncome(ym);
      logActivity({
        action: "Entradas",
        target: `Entradas (${formatMonthHuman(ym)})`,
        detail: `Resetado para herdar valores do mês anterior`
      });
      closeModal("modal-income");
      showToast("Mês resetado para herança automática.");
    };
  } else {
    banner.className = "income-source-banner";
    banner.innerHTML = info.inheritedFrom
      ? `<span>ℹ️ Herdando base de <strong>${formatMonthHuman(info.inheritedFrom)}</strong>. Ao salvar, grava renda própria para ${formatMonthHuman(ym)}.</span>`
      : `<span>ℹ️ Nenhuma entrada base cadastrada ainda. Preencha para iniciar.</span>`;
  }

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
  const ym = state.selectedMonth;
  const prevData = getMonthIncomeData(state.incomes, ym);

  const nextData = {
    willian: parseFloat(document.getElementById("inc-willian").value) || 0,
    ingred: parseFloat(document.getElementById("inc-ingred").value) || 0,
    vaIngred: parseFloat(document.getElementById("inc-va").value) || 0,
    extra: parseFloat(document.getElementById("inc-extra").value) || 0,
    ferias: parseFloat(document.getElementById("res-ferias").value) || 0,
    decimo: parseFloat(document.getElementById("res-decimo").value) || 0
  };

  setSyncState(true, "Salvando entradas...");
  await saveMonthIncome(ym, nextData);

  const diffs = [];
  if (Number(prevData.willian || 0) !== nextData.willian) {
    diffs.push(`Willian de ${formatBRL(prevData.willian || 0)} para ${formatBRL(nextData.willian)}`);
  }
  if (Number(prevData.ingred || 0) !== nextData.ingred) {
    diffs.push(`Ingred de ${formatBRL(prevData.ingred || 0)} para ${formatBRL(nextData.ingred)}`);
  }
  if (Number(prevData.vaIngred || 0) !== nextData.vaIngred) {
    diffs.push(`VA de ${formatBRL(prevData.vaIngred || 0)} para ${formatBRL(nextData.vaIngred)}`);
  }
  if (Number(prevData.extra || 0) !== nextData.extra) {
    diffs.push(`Extras de ${formatBRL(prevData.extra || 0)} para ${formatBRL(nextData.extra)}`);
  }

  logActivity({
    action: "Entradas",
    target: `Entradas & Reservas (${formatMonthHuman(ym)})`,
    detail: diffs.length > 0 ? diffs.join(" • ") : "Entradas confirmadas para o mês"
  });

  closeModal("modal-income");
  setSyncState(false, "Sincronizado");
  showToast("Entradas e reservas atualizadas!");
});

// Simulador de Transição para o À Vista
document.getElementById("sim-expense-select").addEventListener("change", (e) => {
  if (e.target.value) {
    document.getElementById("sim-monthly-amount").value = e.target.value;
  }
  renderCashTransitionSimulator();
});

["sim-monthly-amount", "sim-effort-amount", "sim-start-month"].forEach((id) => {
  document.getElementById(id).addEventListener("input", renderCashTransitionSimulator);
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
  const title = document.getElementById("proj-title").value.trim();
  const amount = parseFloat(document.getElementById("proj-amount").value);
  const installments = parseInt(document.getElementById("proj-installments").value, 10);
  const targetMonth = document.getElementById("proj-target-month").value;
  const category = document.getElementById("proj-category").value;

  await createProject({ title, amount, installments, targetMonth, category });

  logActivity({
    action: "Inserção",
    target: `Projeto: ${title}`,
    detail: `Planejado ${formatBRL(amount)} (${installments}x) para ${formatMonthHuman(targetMonth)}`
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
    const proj = state.projects.find((p) => p.id === id);
    if (!confirm("Remover este projeto da lista?")) return;
    await removeProject(id);
    if (proj) {
      logActivity({
        action: "Exclusão",
        target: `Projeto: ${proj.title}`,
        detail: `Projeto removido da lista (${formatBRL(proj.amount)})`
      });
    }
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

    logActivity({
      action: "Inserção",
      target: proj.title,
      detail: `Projeto efetivado nas contas: ${inst}x de ${formatBRL(parcelAmount)} a partir de ${formatMonthHuman(proj.targetMonth)}`
    });

    showToast(
      `Projeto efetivado em ${formatMonthHuman(proj.targetMonth)}!`,
      `Ver ${formatMonthHuman(proj.targetMonth)}`,
      () => setSelectedMonth(proj.targetMonth)
    );
  }
});

// =========================================================
// EVENTOS: CASAMENTO DE TORRYTON (MÓDULO INDEPENDENTE)
// =========================================================

// Alternar Visão (Cards Ranking vs Matriz Raio-X)
document.querySelectorAll("[data-wed-view]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-wed-view]").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const view = btn.dataset.wedView;
    state.weddingView = view;
    document.getElementById("wed-cards-view").style.display = view === "cards" ? "grid" : "none";
    document.getElementById("wed-xray-view").style.display = view === "xray" ? "block" : "none";
  });
});

document.getElementById("wed-filter-status").addEventListener("change", () => {
  renderWeddingDashboard(state);
});

// Modal Matriz de Critérios & Pesos
function resetCriterionForm() {
  document.getElementById("wed-crit-id").value = "";
  document.getElementById("wed-crit-name").value = "";
  document.getElementById("wed-crit-weight").value = "3";
  document.getElementById("wed-crit-submit-btn").textContent = "+ Adicionar";
  document.getElementById("wed-crit-cancel-edit").style.display = "none";
}

document.getElementById("btn-open-wed-matrix").addEventListener("click", () => {
  resetCriterionForm();
  renderWeddingCriteriaList(state.weddingCriteria);
  openModal("modal-wed-matrix");
});

document.getElementById("wed-crit-cancel-edit").addEventListener("click", resetCriterionForm);

document.getElementById("wed-criterion-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = document.getElementById("wed-crit-id").value;
  const name = document.getElementById("wed-crit-name").value.trim();
  const weight = parseInt(document.getElementById("wed-crit-weight").value, 10) || 1;
  if (!name) return;

  setSyncState(true, "Salvando critério...");
  if (id) {
    const oldCrit = state.weddingCriteria.find((c) => c.id === id);
    await updateWeddingCriterion(id, { name, weight });
    logActivity({
      action: "Casamento",
      target: `Matriz: ${name}`,
      detail: oldCrit
        ? `Critério atualizado de "${oldCrit.name}" (Peso ${oldCrit.weight}) para "${name}" (Peso ${weight})`
        : `Critério "${name}" atualizado (Peso ${weight})`
    });
    showToast("Critério atualizado!");
  } else {
    await createWeddingCriterion({ name, weight });
    logActivity({
      action: "Casamento",
      target: `Matriz: ${name}`,
      detail: `Novo critério adicionado à matriz com Peso ${weight}`
    });
    showToast("Critério adicionado à matriz!");
  }

  resetCriterionForm();
  setSyncState(false, "Sincronizado");
});

document.getElementById("wed-criteria-list").addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-crit-action]");
  if (!btn) return;
  const action = btn.dataset.critAction;
  const id = btn.dataset.id;
  const crit = state.weddingCriteria.find((c) => c.id === id);
  if (!crit) return;

  if (action === "edit") {
    document.getElementById("wed-crit-id").value = crit.id;
    document.getElementById("wed-crit-name").value = crit.name;
    document.getElementById("wed-crit-weight").value = crit.weight;
    document.getElementById("wed-crit-submit-btn").textContent = "Salvar";
    document.getElementById("wed-crit-cancel-edit").style.display = "inline-flex";
    document.getElementById("wed-crit-name").focus();
  }

  if (action === "delete") {
    if (!confirm(`Remover o critério "${crit.name}" da matriz?`)) return;
    setSyncState(true, "Removendo...");
    await removeWeddingCriterion(id);
    logActivity({
      action: "Casamento",
      target: `Matriz: ${crit.name}`,
      detail: `Critério removido da matriz (era Peso ${crit.weight})`
    });
    setSyncState(false, "Sincronizado");
    showToast("Critério removido.");
  }
});

// Modal Cadastrar / Editar Local
function openWeddingVenueModal(venueId = null) {
  const form = document.getElementById("wed-venue-form");
  form.reset();

  if (venueId) {
    const v = state.weddingVenues.find((x) => x.id === venueId);
    if (!v) return;
    document.getElementById("wed-venue-modal-title").textContent = `Editar Local: ${v.name}`;
    document.getElementById("wed-venue-id").value = v.id;
    document.getElementById("wed-venue-name").value = v.name || "";
    document.getElementById("wed-venue-status").value = v.status || "Em cotação";
    document.getElementById("wed-venue-contact").value = v.contact || "";
    document.getElementById("wed-venue-phone").value = v.phone || "";
    document.getElementById("wed-venue-link").value = v.link || "";
    document.getElementById("wed-venue-visit-date").value = v.visitDate || "";
    document.getElementById("wed-venue-base-price").value = v.basePrice || "";
    document.getElementById("wed-venue-guests").value = v.guests || "";
    document.getElementById("wed-venue-notes").value = v.notes || "";
    renderWeddingVenueItemsForm(state.weddingCriteria, v.items || {});
  } else {
    document.getElementById("wed-venue-modal-title").textContent = "Novo Local Cotado";
    document.getElementById("wed-venue-id").value = "";
    document.getElementById("wed-venue-status").value = "Em cotação";
    renderWeddingVenueItemsForm(state.weddingCriteria, {});
  }

  openModal("modal-wed-venue");
}

document.getElementById("btn-open-wed-venue").addEventListener("click", () => {
  openWeddingVenueModal(null);
});

// Habilitar / desabilitar custo extra quando o enquadramento muda
document.getElementById("wed-venue-items-container").addEventListener("change", (e) => {
  if (!e.target.classList.contains("wed-item-inclusion")) return;
  const card = e.target.closest(".wed-venue-item-card");
  if (!card) return;
  const costInput = card.querySelector(".wed-item-cost");
  const isIncluded = e.target.value === "incluso";
  costInput.disabled = isIncluded;
  if (isIncluded) costInput.value = 0;
});

document.getElementById("wed-venue-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = document.getElementById("wed-venue-id").value;

  const items = {};
  document.querySelectorAll("#wed-venue-items-container .wed-venue-item-card").forEach((card) => {
    const critId = card.dataset.critId;
    const inclusion = card.querySelector(".wed-item-inclusion").value;
    const extraCost = inclusion === "incluso" ? 0 : parseFloat(card.querySelector(".wed-item-cost").value) || 0;
    const rawScore = card.querySelector(".wed-item-score").value;
    const score = rawScore !== "" ? Math.min(10, Math.max(1, parseFloat(rawScore))) : null;
    items[critId] = { inclusion, extraCost, score };
  });

  const payload = {
    name: document.getElementById("wed-venue-name").value.trim(),
    status: document.getElementById("wed-venue-status").value,
    contact: document.getElementById("wed-venue-contact").value.trim(),
    phone: document.getElementById("wed-venue-phone").value.trim(),
    link: document.getElementById("wed-venue-link").value.trim(),
    visitDate: document.getElementById("wed-venue-visit-date").value || "",
    basePrice: parseFloat(document.getElementById("wed-venue-base-price").value) || 0,
    guests: parseInt(document.getElementById("wed-venue-guests").value, 10) || 0,
    notes: document.getElementById("wed-venue-notes").value.trim(),
    items
  };

  setSyncState(true, "Salvando local...");
  if (id) {
    await updateWeddingVenue(id, payload);
    logActivity({
      action: "Casamento",
      target: `Local: ${payload.name}`,
      detail: `Dados e notas atualizados (${payload.status} • Base ${formatBRL(payload.basePrice)})`
    });
    showToast("Local atualizado!");
  } else {
    await createWeddingVenue(payload);
    logActivity({
      action: "Casamento",
      target: `Local: ${payload.name}`,
      detail: `Novo local cotado (${payload.status} • Base ${formatBRL(payload.basePrice)})`
    });
    showToast("Local cadastrado no ranking!");
  }

  closeModal("modal-wed-venue");
  setSyncState(false, "Sincronizado");
});

document.getElementById("wed-cards-view").addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-wed-action]");
  if (!btn) return;
  const action = btn.dataset.wedAction;
  const id = btn.dataset.id;

  if (action === "edit-venue") {
    openWeddingVenueModal(id);
  }

  if (action === "delete-venue") {
    const v = state.weddingVenues.find((x) => x.id === id);
    if (!v) return;
    if (!confirm(`Deseja excluir o local "${v.name}" da comparação?`)) return;
    setSyncState(true, "Excluindo...");
    await removeWeddingVenue(id);
    logActivity({
      action: "Casamento",
      target: `Local: ${v.name}`,
      detail: `Local removido da comparação do casamento`
    });
    setSyncState(false, "Sincronizado");
    showToast("Local excluído.");
  }
});
