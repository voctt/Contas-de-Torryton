import {
  DEFAULT_CATEGORIES,
  formatBRL,
  formatMonthHuman,
  addMonths,
  resolveExpenseForMonth,
  getMonthIncomeData,
  buildChartData
} from "./rules.js";

let pieChartInstance = null;

const CHART_COLORS = [
  "#2563EB",
  "#059669",
  "#7C3AED",
  "#D97706",
  "#0891B2",
  "#DB2777",
  "#4F46E5",
  "#64748B"
];

export function escapeHTML(str) {
  return String(str || "").replace(/[&<>"']/g, (m) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[m]);
}

export function setSyncState(isSyncing, label) {
  const pill = document.getElementById("sync-status");
  if (!pill) return;
  if (isSyncing) {
    pill.className = "sync-pill syncing";
    pill.textContent = `↻ ${label || "Sincronizando..."}`;
  } else {
    pill.className = "sync-pill";
    pill.textContent = `● ${label || "Sincronizado"}`;
  }
}

let toastTimer = null;
export function showToast(msg, actionLabel = null, actionFn = null) {
  const toast = document.getElementById("toast");
  const btn = document.getElementById("toast-btn");
  document.getElementById("toast-text").textContent = msg;

  if (actionLabel && actionFn) {
    btn.style.display = "inline-block";
    btn.textContent = actionLabel;
    btn.onclick = () => {
      actionFn();
      toast.classList.remove("show");
    };
  } else {
    btn.style.display = "none";
  }

  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 5000);
}

export function populateCategorySelects(customCategories = []) {
  const allCats = [...new Set([...DEFAULT_CATEGORIES, ...customCategories])];
  const filterSel = document.getElementById("filter-category");
  const expSel = document.getElementById("exp-category");
  const projSel = document.getElementById("proj-category");

  const currentFilter = filterSel.value;
  const currentExp = expSel.value;

  filterSel.innerHTML =
    `<option value="ALL">Todas as Categorias</option>` +
    allCats.map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join("");
  if (currentFilter) filterSel.value = currentFilter;

  expSel.innerHTML = allCats.map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join("");
  if (currentExp && allCats.includes(currentExp)) expSel.value = currentExp;

  projSel.innerHTML = allCats.map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join("");
}

export function renderKPIs(state) {
  const ym = state.selectedMonth;
  const prevYM = addMonths(ym, -1);
  const ownerFilter = document.getElementById("filter-owner")?.value || "ALL";

  const incData = getMonthIncomeData(state.incomes, ym);
  let totalIncome = Number(incData.willian || 0) + Number(incData.ingred || 0) + Number(incData.extra || 0);
  const totalReserves = Number(incData.ferias || 0) + Number(incData.decimo || 0);

  const incomeTitleEl = document.getElementById("kpi-income-title");
  const incomeSubEl = document.getElementById("kpi-income-sub");

  if (ownerFilter === "Willian") {
    totalIncome = Number(incData.willian || 0) + Number(incData.extra || 0);
    incomeTitleEl.textContent = "Entrada Individual (Willian)";
    incomeSubEl.textContent = "Filtro ativo: apenas contas Willian";
  } else if (ownerFilter === "Ingred") {
    totalIncome = Number(incData.ingred || 0);
    incomeTitleEl.textContent = "Entrada Individual (Ingred)";
    incomeSubEl.textContent = "Filtro ativo: apenas contas Ingred";
  } else if (ownerFilter === "Casa") {
    incomeTitleEl.textContent = "Renda Conjunta da Casa";
    incomeSubEl.textContent = "Filtro ativo: contas conjuntas da Casa";
  } else {
    incomeTitleEl.textContent = "Renda Conjunta do Mês";
    incomeSubEl.textContent = "Entradas somadas da casa";
  }

  let currentItems = state.expenses.map((e) => resolveExpenseForMonth(e, ym)).filter(Boolean);
  let prevItems = state.expenses.map((e) => resolveExpenseForMonth(e, prevYM)).filter(Boolean);

  if (ownerFilter !== "ALL") {
    currentItems = currentItems.filter((i) => i.owner === ownerFilter);
    prevItems = prevItems.filter((i) => i.owner === ownerFilter);
  }

  const totalExpenses = currentItems.reduce((acc, item) => acc + item.effectiveAmount, 0);
  const prevExpenses = prevItems.reduce((acc, item) => acc + item.effectiveAmount, 0);

  const paidTotal = currentItems.reduce((acc, i) => acc + i.paidAmount, 0);
  const pendingTotal = currentItems.reduce((acc, i) => acc + i.pendingAmount, 0);
  const pendingCount = currentItems.filter((i) => !i.isPaid).length;

  const reservesApplied = ownerFilter === "ALL" || ownerFilter === "Casa" ? totalReserves : 0;
  const freeBalance = totalIncome - totalExpenses - reservesApplied;

  document.getElementById("kpi-income").textContent = formatBRL(totalIncome);
  document.getElementById("kpi-expenses").textContent = formatBRL(totalExpenses);

  const commitPct = totalIncome > 0 ? ((totalExpenses / totalIncome) * 100).toFixed(1) : "0.0";
  document.getElementById("kpi-commit-pct").textContent = `${commitPct}% da renda comprometida`;

  const reflexoEl = document.getElementById("kpi-reflexo");
  if (prevExpenses > 0) {
    const diffPct = (((totalExpenses - prevExpenses) / prevExpenses) * 100).toFixed(1);
    const sign = diffPct > 0 ? "+" : "";
    reflexoEl.textContent = `${sign}${diffPct}% vs anterior`;
    reflexoEl.className = `badge ${diffPct > 0 ? "badge-danger" : "badge-success"}`;
  } else {
    reflexoEl.textContent = "Base inicial";
    reflexoEl.className = "badge badge-neutral";
  }

  document.getElementById("kpi-pending").textContent = formatBRL(pendingTotal);
  document.getElementById("kpi-paid-badge").textContent = `Pago/Abatido: ${formatBRL(paidTotal)}`;
  document.getElementById("kpi-pending-count").textContent = `${pendingCount} ${pendingCount === 1 ? "pendência no mês" : "pendências no mês"}`;

  const freeEl = document.getElementById("kpi-free");
  freeEl.textContent = formatBRL(freeBalance);
  freeEl.style.color = freeBalance >= 0 ? "var(--success)" : "var(--danger)";
  document.getElementById("kpi-reserves-badge").textContent = `Reservas: ${formatBRL(reservesApplied)}`;
}

export function renderMonthlyTable(state) {
  const tbody = document.getElementById("expenses-tbody");
  const ym = state.selectedMonth;
  const ownerFilter = document.getElementById("filter-owner").value;
  const catFilter = document.getElementById("filter-category").value;
  const accFilter = document.getElementById("filter-account").value;
  const stFilter = document.getElementById("filter-status").value;

  let items = state.expenses.map((e) => resolveExpenseForMonth(e, ym)).filter(Boolean);

  if (ownerFilter !== "ALL") items = items.filter((i) => i.owner === ownerFilter);
  if (catFilter !== "ALL") items = items.filter((i) => i.category === catFilter);
  if (accFilter !== "ALL") items = items.filter((i) => i.account === accFilter);
  if (stFilter === "paid") items = items.filter((i) => i.isPaid);
  if (stFilter === "pending") items = items.filter((i) => !i.isPaid);

  // Atualiza gráfico com os itens filtrados do mês
  renderPieChart(items);

  items.sort((a, b) => {
    if (a.isPaid !== b.isPaid) return a.isPaid ? 1 : -1;
    return b.effectiveAmount - a.effectiveAmount;
  });

  if (items.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty-state"><p>Nenhuma conta encontrada para <strong>${formatMonthHuman(ym)}</strong> com os filtros atuais.</p></td></tr>`;
    return;
  }

  tbody.innerHTML = items
    .map((item) => {
      const ownerClass =
        item.owner === "Willian" ? "owner-willian" : item.owner === "Ingred" ? "owner-ingred" : "owner-casa";

      let statusCellHTML = "";
      if (item.type === "budget") {
        const pct = item.budgetCap > 0 ? Math.min(100, Math.round((item.deductedTotal / item.budgetCap) * 100)) : 0;
        const isOver = item.deductedTotal > item.budgetCap;
        statusCellHTML = `
          <div class="budget-progress-cell">
            <div class="budget-bar-bg">
              <div class="budget-bar-fill ${isOver ? "over" : ""}" style="width:${pct}%"></div>
            </div>
            <div class="budget-bar-text">
              <span>Gasto: <strong>${formatBRL(item.deductedTotal)}</strong></span>
              <span>Resta: <strong>${formatBRL(item.remainingBudget)}</strong></span>
            </div>
          </div>
        `;
      } else {
        statusCellHTML = `
          <button type="button" class="status-toggle ${item.isPaid ? "paid" : "pending"}" data-action="toggle-paid" data-id="${item.id}" data-next="${!item.isPaid}">
            ${item.isPaid ? "✓ Pago" : "● Pendente"}
          </button>
        `;
      }

      const deductBtnHTML =
        item.type === "budget"
          ? `<button type="button" class="btn-abater" data-action="open-deduct" data-id="${item.id}" title="Registrar gasto e abater da projeção">+ Abater</button>`
          : "";

      return `
        <tr class="${item.isPaid ? "row-paid" : ""}">
          <td>${statusCellHTML}</td>
          <td>
            <span class="item-title" style="font-weight:600;">${escapeHTML(item.title)}</span>
            <span class="owner-pill ${ownerClass}">${escapeHTML(item.owner)}</span>
          </td>
          <td><span class="badge badge-neutral">${escapeHTML(item.category)}</span></td>
          <td style="font-size:12.5px; color:var(--text-secondary);">
            ${item.type === "budget" ? `<span class="badge badge-purple">${escapeHTML(item.labelType)}</span>` : escapeHTML(item.labelType)}
          </td>
          <td style="font-size:12.5px; font-weight:500;">${escapeHTML(item.account)}</td>
          <td class="amount-cell">
            ${formatBRL(item.effectiveAmount)}
            ${item.type === "budget" && item.deductedTotal > item.budgetCap ? `<div style="font-size:10.5px; color:var(--danger);">Teto: ${formatBRL(item.budgetCap)}</div>` : ""}
          </td>
          <td>
            <div class="actions-cell">
              ${deductBtnHTML}
              <button type="button" class="icon-action" title="Editar" data-action="edit-expense" data-id="${item.id}">✏️</button>
              <button type="button" class="icon-action delete" title="Excluir" data-action="delete-expense" data-id="${item.id}">🗑️</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");
}

export function renderPieChart(items) {
  const canvas = document.getElementById("expenses-pie-chart");
  const legendContainer = document.getElementById("chart-legend-list");
  if (!canvas || !legendContainer) return;

  const mode = document.getElementById("chart-mode")?.value || "category";
  const { labels, values } = buildChartData(items, mode);
  const total = values.reduce((a, b) => a + b, 0);

  if (pieChartInstance) {
    pieChartInstance.destroy();
    pieChartInstance = null;
  }

  if (values.length === 0 || total === 0) {
    legendContainer.innerHTML = `<div class="empty-state" style="padding:20px;">Sem dados para exibir no gráfico.</div>`;
    return;
  }

  const colors = labels.map((_, i) => CHART_COLORS[i % CHART_COLORS.length]);

  pieChartInstance = new Chart(canvas, {
    type: "doughnut",
    data: {
      labels,
      datasets: [
        {
          data: values,
          backgroundColor: colors,
          borderWidth: 2,
          borderColor: "#FFFFFF"
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "62%",
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              const val = Number(ctx.raw || 0);
              const pct = ((val / total) * 100).toFixed(1);
              return ` ${formatBRL(val)} (${pct}%)`;
            }
          }
        }
      }
    }
  });

  legendContainer.innerHTML = labels
    .map((lbl, idx) => {
      const val = values[idx];
      const pct = ((val / total) * 100).toFixed(1);
      return `
        <div class="legend-item">
          <div class="legend-left">
            <span class="legend-dot" style="background:${colors[idx]}"></span>
            <span>${escapeHTML(lbl)}</span>
          </div>
          <div class="legend-right">${formatBRL(val)} <span style="color:var(--text-muted); font-weight:400;">(${pct}%)</span></div>
        </div>
      `;
    })
    .join("");
}

export function renderDeductionModalContent(exp, ym) {
  const resolved = resolveExpenseForMonth(exp, ym);
  if (!resolved) return;

  document.getElementById("ded-modal-title").textContent = `Projeção: ${exp.title} (${formatMonthHuman(ym)})`;
  document.getElementById("ded-exp-id").value = exp.id;

  const pct = resolved.budgetCap > 0 ? Math.min(100, Math.round((resolved.deductedTotal / resolved.budgetCap) * 100)) : 0;
  const isOver = resolved.deductedTotal > resolved.budgetCap;

  document.getElementById("ded-summary-box").innerHTML = `
    <div style="display:flex; justify-content:space-between; margin-bottom:6px; font-size:13px;">
      <span>Teto Projetado: <strong>${formatBRL(resolved.budgetCap)}</strong></span>
      <span>Saldo Restante: <strong style="color:${isOver ? "var(--danger)" : "var(--success)"}">${formatBRL(resolved.remainingBudget)}</strong></span>
    </div>
    <div class="budget-bar-bg" style="height:9px; background:#DDD6FE;">
      <div class="budget-bar-fill ${isOver ? "over" : ""}" style="width:${pct}%"></div>
    </div>
    <div style="font-size:12px; color:var(--text-secondary); margin-top:4px;">
      Total já abatido: <strong>${formatBRL(resolved.deductedTotal)}</strong> (${pct}%)
    </div>
  `;

  const historyList = document.getElementById("ded-history-list");
  const list = resolved.deductionList || [];

  if (list.length === 0) {
    historyList.innerHTML = `<div class="empty-state" style="padding:18px;">Nenhum abatimento registrado ainda neste mês.</div>`;
    return;
  }

  historyList.innerHTML = list
    .map(
      (d, index) => `
      <div class="ded-history-item">
        <div>
          <strong>${formatBRL(d.amount)}</strong>
          <span style="color:var(--text-secondary); margin-left:6px;">${escapeHTML(d.note || "Gasto abatido")}</span>
          <div style="font-size:11px; color:var(--text-muted);">${escapeHTML(d.date || "")}</div>
        </div>
        <button type="button" class="icon-action delete" data-action="remove-deduction" data-id="${exp.id}" data-index="${index}" title="Estornar abatimento">🗑️</button>
      </div>
    `
    )
    .join("");
}

export function renderAnnualMatrix(state) {
  const year = state.selectedMonth.split("-")[0];
  document.getElementById("annual-year-label").textContent = year;
  const tbody = document.getElementById("annual-tbody");
  const ownerFilter = document.getElementById("filter-owner")?.value || "ALL";

  const months = Array.from({ length: 12 }, (_, idx) => `${year}-${String(idx + 1).padStart(2, "0")}`);
  const monthlyTotals = Array(12).fill(0);
  const rowsMap = new Map();

  state.expenses.forEach((exp) => {
    months.forEach((ym, idx) => {
      const resolved = resolveExpenseForMonth(exp, ym);
      if (resolved) {
        if (ownerFilter !== "ALL" && resolved.owner !== ownerFilter) return;
        const key = `${exp.title}__${exp.account}`;
        if (!rowsMap.has(key)) {
          rowsMap.set(key, { title: exp.title, account: exp.account, values: Array(12).fill(0) });
        }
        rowsMap.get(key).values[idx] += resolved.effectiveAmount;
        monthlyTotals[idx] += resolved.effectiveAmount;
      }
    });
  });

  if (rowsMap.size === 0) {
    tbody.innerHTML = `<tr><td colspan="14" class="empty-state">Sem lançamentos cadastrados para ${year}.</td></tr>`;
    return;
  }

  let html = "";
  rowsMap.forEach((row) => {
    const rowSum = row.values.reduce((a, b) => a + b, 0);
    html += `
      <tr>
        <td>${escapeHTML(row.title)} <span style="font-weight:400; color:var(--text-muted); font-size:11px;">(${escapeHTML(row.account)})</span></td>
        ${row.values.map((v) => `<td>${v > 0 ? formatBRL(v) : "—"}</td>`).join("")}
        <td style="font-weight:700;">${formatBRL(rowSum)}</td>
      </tr>
    `;
  });

  const grandTotal = monthlyTotals.reduce((a, b) => a + b, 0);
  html += `
    <tr class="annual-total-row">
      <td>TOTAL COMPROMETIDO</td>
      ${monthlyTotals.map((v) => `<td>${formatBRL(v)}</td>`).join("")}
      <td>${formatBRL(grandTotal)}</td>
    </tr>
  `;
  tbody.innerHTML = html;
}

export function renderProjects(projects = []) {
  const container = document.getElementById("projects-container");
  if (projects.length === 0) {
    container.innerHTML = `<div class="empty-state" style="grid-column: 1 / -1;"><p>Nenhum projeto futuro cadastrado (ex: Jogo de Pneus DS5).</p></div>`;
    return;
  }

  container.innerHTML = projects
    .map((p) => {
      const parcelVal = Number(p.amount) / Number(p.installments || 1);
      return `
        <div class="project-card">
          <div>
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
              <span class="badge badge-primary">${escapeHTML(p.category)}</span>
              <span style="font-size:12px; color:var(--text-secondary);">Alvo: <strong>${formatMonthHuman(p.targetMonth)}</strong></span>
            </div>
            <h3>${escapeHTML(p.title)}</h3>
            <div class="project-price">${formatBRL(p.amount)}</div>
            <div class="project-meta">Simulação: <strong>${p.installments}x de ${formatBRL(parcelVal)}</strong></div>
          </div>
          <div style="display:flex; gap:8px; justify-content:space-between; border-top:1px solid var(--border-color); padding-top:12px;">
            <button type="button" class="btn btn-primary btn-sm" data-action="convert-project" data-id="${p.id}">✓ Efetivar nas Contas</button>
            <button type="button" class="icon-action delete" data-action="delete-project" data-id="${p.id}">🗑️</button>
          </div>
        </div>
      `;
    })
    .join("");
}
