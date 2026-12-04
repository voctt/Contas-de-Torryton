import {
  DEFAULT_CATEGORIES,
  formatBRL,
  formatMonthHuman,
  addMonths,
  resolveExpenseForMonth,
  getMonthIncomeData,
  buildChartData,
  matchesChartFilter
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
  const monthVA = Number(incData.vaIngred || 0);
  let totalIncome = Number(incData.willian || 0) + Number(incData.ingred || 0) + Number(incData.extra || 0);
  const totalReserves = Number(incData.ferias || 0) + Number(incData.decimo || 0);

  const incomeTitleEl = document.getElementById("kpi-income-title");
  const incomeSubEl = document.getElementById("kpi-income-sub");

  let subLabel = "Entradas líquidas da casa";
  if (ownerFilter === "Willian") {
    totalIncome = Number(incData.willian || 0) + Number(incData.extra || 0);
    incomeTitleEl.textContent = "Entrada Líquida (Willian)";
    subLabel = "Filtro ativo: apenas contas Willian";
  } else if (ownerFilter === "Ingred") {
    totalIncome = Number(incData.ingred || 0);
    incomeTitleEl.textContent = "Entrada Líquida (Ingred)";
    subLabel = "Filtro ativo: apenas contas Ingred";
  } else if (ownerFilter === "Casa") {
    incomeTitleEl.textContent = "Renda Conjunta da Casa";
    subLabel = "Filtro ativo: contas conjuntas";
  } else {
    incomeTitleEl.textContent = "Renda Conjunta do Mês";
  }

  const showVA = monthVA > 0 && ownerFilter !== "Willian";
  incomeSubEl.innerHTML = `
    <span>${subLabel}</span>
    ${showVA ? `<span class="badge badge-purple" title="Saldo carimbado de mercado (não soma no saldo livre em dinheiro)">VA: ${formatBRL(monthVA)}</span>` : ""}
  `;

  let currentItems = state.expenses.map((e) => resolveExpenseForMonth(e, ym, monthVA)).filter(Boolean);
  let prevItems = state.expenses.map((e) => resolveExpenseForMonth(e, prevYM, monthVA)).filter(Boolean);

  if (ownerFilter !== "ALL") {
    currentItems = currentItems.filter((i) => i.owner === ownerFilter);
    prevItems = prevItems.filter((i) => i.owner === ownerFilter);
  }

  const totalCashExpenses = currentItems.reduce((acc, item) => acc + item.cashImpact, 0);
  const prevCashExpenses = prevItems.reduce((acc, item) => acc + item.cashImpact, 0);

  const paidTotal = currentItems.reduce((acc, i) => acc + i.paidAmount, 0);
  const pendingTotal = currentItems.reduce((acc, i) => acc + i.pendingAmount, 0);
  const pendingCount = currentItems.filter((i) => !i.isPaid).length;

  const reservesApplied = ownerFilter === "ALL" || ownerFilter === "Casa" ? totalReserves : 0;
  const freeBalance = totalIncome - totalCashExpenses - reservesApplied;

  document.getElementById("kpi-income").textContent = formatBRL(totalIncome);
  document.getElementById("kpi-expenses").textContent = formatBRL(totalCashExpenses);

  const commitPct = totalIncome > 0 ? ((totalCashExpenses / totalIncome) * 100).toFixed(1) : "0.0";
  document.getElementById("kpi-commit-pct").textContent = `${commitPct}% da renda líquida`;

  const reflexoEl = document.getElementById("kpi-reflexo");
  if (prevCashExpenses > 0) {
    const diffPct = (((totalCashExpenses - prevCashExpenses) / prevCashExpenses) * 100).toFixed(1);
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

export function renderMonthlyTable(state, onChartSliceClick) {
  const tbody = document.getElementById("expenses-tbody");
  const ym = state.selectedMonth;
  const incData = getMonthIncomeData(state.incomes, ym);
  const monthVA = Number(incData.vaIngred || 0);

  const ownerFilter = document.getElementById("filter-owner").value;
  const catFilter = document.getElementById("filter-category").value;
  const accFilter = document.getElementById("filter-account").value;
  const stFilter = document.getElementById("filter-status").value;

  let baseItems = state.expenses.map((e) => resolveExpenseForMonth(e, ym, monthVA)).filter(Boolean);

  if (ownerFilter !== "ALL") baseItems = baseItems.filter((i) => i.owner === ownerFilter);
  if (catFilter !== "ALL") baseItems = baseItems.filter((i) => i.category === catFilter);
  if (accFilter !== "ALL") baseItems = baseItems.filter((i) => i.account === accFilter);
  if (stFilter === "paid") baseItems = baseItems.filter((i) => i.isPaid);
  if (stFilter === "pending") baseItems = baseItems.filter((i) => !i.isPaid);

  // Atualiza gráfico com baseItems antes de aplicar o clique da fatia, para permitir alternar fatias
  renderPieChart(baseItems, state.chartFilter, onChartSliceClick);

  const items = baseItems.filter((i) => matchesChartFilter(i, state.chartFilter));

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

      const vaTagHTML =
        item.type === "budget" && item.useVA && item.vaCovered > 0
          ? `<div style="font-size:10.5px; color:var(--purple); font-weight:600;">VA cobre ${formatBRL(item.vaCovered)}</div>`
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
            ${vaTagHTML}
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

export function renderPieChart(items, chartFilter, onSliceClick) {
  const canvas = document.getElementById("expenses-pie-chart");
  const legendContainer = document.getElementById("chart-legend-list");
  const clearBtn = document.getElementById("btn-clear-chart-filter");
  if (!canvas || !legendContainer) return;

  const mode = document.getElementById("chart-mode")?.value || "category";
  const activeValue = chartFilter?.mode === mode ? chartFilter.value : null;

  if (clearBtn) {
    clearBtn.style.display = activeValue ? "inline-block" : "none";
  }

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

  const bgColors = labels.map((lbl, i) => {
    const base = CHART_COLORS[i % CHART_COLORS.length];
    if (!activeValue || activeValue === lbl) return base;
    return `${base}44`;
  });

  const offsets = labels.map((lbl) => (activeValue === lbl ? 14 : 0));

  pieChartInstance = new Chart(canvas, {
    type: "doughnut",
    data: {
      labels,
      datasets: [
        {
          data: values,
          backgroundColor: bgColors,
          borderWidth: 2,
          borderColor: "#FFFFFF",
          offset: offsets
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "60%",
      onClick: (_event, elements) => {
        if (!elements || elements.length === 0) return;
        const idx = elements[0].index;
        const clickedLabel = labels[idx];
        if (onSliceClick) onSliceClick(mode, clickedLabel);
      },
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
      const isSelected = activeValue === lbl;
      const isDimmed = activeValue && !isSelected;
      return `
        <div class="legend-item ${isSelected ? "active" : ""} ${isDimmed ? "dimmed" : ""}" data-chart-label="${escapeHTML(lbl)}">
          <div class="legend-left">
            <span class="legend-dot" style="background:${CHART_COLORS[idx % CHART_COLORS.length]}"></span>
            <span>${escapeHTML(lbl)}</span>
          </div>
          <div class="legend-right">${formatBRL(val)} <span style="color:var(--text-muted); font-weight:400;">(${pct}%)</span></div>
        </div>
      `;
    })
    .join("");
}

export function renderDeductionModalContent(exp, ym, monthVA = 0) {
  const resolved = resolveExpenseForMonth(exp, ym, monthVA);
  if (!resolved) return;

  document.getElementById("ded-modal-title").textContent = `Projeção: ${exp.title} (${formatMonthHuman(ym)})`;
  document.getElementById("ded-exp-id").value = exp.id;

  const pct = resolved.budgetCap > 0 ? Math.min(100, Math.round((resolved.deductedTotal / resolved.budgetCap) * 100)) : 0;
  const isOver = resolved.deductedTotal > resolved.budgetCap;

  const vaBanner =
    resolved.useVA && monthVA > 0
      ? `<div style="font-size:12px; color:var(--purple); margin-top:6px; padding-top:6px; border-top:1px dashed #DDD6FE;">
           💳 Cobertura VA Ingred: <strong>${formatBRL(resolved.vaCovered)}</strong> • Saída em dinheiro: <strong>${formatBRL(resolved.cashImpact)}</strong>
         </div>`
      : "";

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
    ${vaBanner}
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
      const incData = getMonthIncomeData(state.incomes, ym);
      const monthVA = Number(incData.vaIngred || 0);
      const resolved = resolveExpenseForMonth(exp, ym, monthVA);
      if (resolved) {
        if (ownerFilter !== "ALL" && resolved.owner !== ownerFilter) return;
        const key = `${exp.title}__${exp.account}`;
        if (!rowsMap.has(key)) {
          rowsMap.set(key, { title: exp.title, account: exp.account, values: Array(12).fill(0) });
        }
        rowsMap.get(key).values[idx] += resolved.cashImpact;
        monthlyTotals[idx] += resolved.cashImpact;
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
