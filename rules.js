export const DEFAULT_CATEGORIES = [
  "Casamento & Celebração",
  "Contas da Casa (Utilidades)",
  "Habitação & Móveis",
  "Obrigações PJ & Impostos",
  "Veículo & Transporte",
  "Alimentação & Mercado",
  "Pessoais, Pets & Assinaturas",
  "Acordos & Empréstimos",
  "Ensino"
];

export const CATEGORY_ICONS = {
  "Casamento & Celebração": "💍",
  "Contas da Casa (Utilidades)": "🏠",
  "Habitação & Móveis": "🛋️",
  "Obrigações PJ & Impostos": "💼",
  "Veículo & Transporte": "🚗",
  "Alimentação & Mercado": "🛒",
  "Pessoais, Pets & Assinaturas": "🐾",
  "Acordos & Empréstimos": "💳",
  "Ensino": "🎓"
};

export function getCategoryIcon(category) {
  return CATEGORY_ICONS[category] || "📌";
}

export function formatCategoryWithIcon(category) {
  if (!category) return "";
  return `${getCategoryIcon(category)} ${category}`;
}

export const CATEGORY_KEYWORDS = [
  {
    category: "Casamento & Celebração",
    words: ["casamento", "buffet", "alianca", "vestido", "terno", "noiva", "noivo", "festa", "decoracao", "convite", "igreja", "cartorio", "cerimonial", "fotografo", "filmagem", "lua de mel"]
  },
  {
    category: "Contas da Casa (Utilidades)",
    words: ["agua", "luz", "energia", "copel", "sanepar", "internet", "fibra", "wi-fi", "wifi", "condominio", "gas", "iptu", "lixo"]
  },
  {
    category: "Habitação & Móveis",
    words: ["aluguel", "apartamento", "ape", "prestacao ap", "moveis", "sofa", "cama", "guarda-roupa", "geladeira", "fogao", "eletro", "mesa", "cadeira"]
  },
  {
    category: "Obrigações PJ & Impostos",
    words: ["imposto", "simples", "das", "inss", "contabilidade", "contador", "notebook", "locacao", "ir", "receita", "nota", "nf", "cnpj", "certificado"]
  },
  {
    category: "Veículo & Transporte",
    words: ["carro", "ds5", "combustivel", "gasolina", "etanol", "diesel", "posto", "revisao", "manutencao", "pneu", "ipva", "seguro", "oleo", "mecanico", "estacionamento", "pedagio"]
  },
  {
    category: "Alimentação & Mercado",
    words: ["mercado", "supermercado", "comida", "rancho", "acougue", "feira", "ifood", "padaria", "lanche", "restaurante", "pizza"]
  },
  {
    category: "Pessoais, Pets & Assinaturas",
    words: ["celular", "tim", "vivo", "claro", "spotify", "netflix", "amazon", "roupa", "camisa", "tenis", "barbearia", "cabelo", "pet", "racao", "coleira", "cachorro", "gato", "veterinario", "tare", "shoyo", "catarina", "teclado", "oculos"]
  },
  {
    category: "Acordos & Empréstimos",
    words: ["acordo", "parcelamento fatura", "emprestimo", "fatura anterior", "renegociacao", "parcelado cartao"]
  },
  {
    category: "Ensino",
    words: ["curso", "faculdade", "ingles", "open english", "livro", "mensalidade escolar", "pos", "ensino"]
  }
];

export function getNextClosingMonth() {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`;
}

export function normalizeText(str) {
  return String(str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function formatBRL(val) {
  return Number(val || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
  });
}

export function formatMonthHuman(ym) {
  if (!ym) return "";
  const [y, m] = ym.split("-").map(Number);
  const months = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
  return `${months[m - 1]}/${y}`;
}

export function monthDiff(startYM, targetYM) {
  const [sy, sm] = startYM.split("-").map(Number);
  const [ty, tm] = targetYM.split("-").map(Number);
  return (ty - sy) * 12 + (tm - sm);
}

export function addMonths(ym, delta) {
  const [y, m] = ym.split("-").map(Number);
  const date = new Date(y, m - 1 + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function suggestCategory(titleText, existingExpenses = []) {
  const norm = normalizeText(titleText).trim();
  if (norm.length < 2) return null;

  const historical = existingExpenses.find((e) => {
    const eNorm = normalizeText(e.title);
    return eNorm === norm || (norm.length >= 4 && eNorm.includes(norm));
  });
  if (historical && historical.category) {
    return historical.category;
  }

  for (const group of CATEGORY_KEYWORDS) {
    for (const kw of group.words) {
      if (norm.includes(kw)) {
        return group.category;
      }
    }
  }
  return null;
}

export function getMonthIncomeInfo(incomesMap, ym) {
  if (incomesMap[ym]) {
    return {
      data: incomesMap[ym],
      isOwn: true,
      inheritedFrom: null
    };
  }
  const keys = Object.keys(incomesMap).sort();
  const prevKeys = keys.filter((k) => k < ym);
  if (prevKeys.length > 0) {
    const sourceYM = prevKeys[prevKeys.length - 1];
    return {
      data: incomesMap[sourceYM],
      isOwn: false,
      inheritedFrom: sourceYM
    };
  }
  return {
    data: { willian: 0, ingred: 0, vaIngred: 0, extra: 0, ferias: 0, decimo: 0 },
    isOwn: false,
    inheritedFrom: null
  };
}

export function getMonthIncomeData(incomesMap, ym) {
  return getMonthIncomeInfo(incomesMap, ym).data;
}

export function resolveExpenseForMonth(exp, targetYM, monthVA = 0) {
  const diff = monthDiff(exp.startMonth, targetYM);
  if (diff < 0) return null;

  const owner = exp.owner || "Casa";
  const baseAmount = Number(exp.overrides?.[targetYM] ?? exp.amount);

  if (exp.type === "single") {
    if (diff !== 0) return null;
    const isPaid = Boolean(exp.paidMonths?.[targetYM]);
    return {
      ...exp,
      owner,
      effectiveAmount: baseAmount,
      cashImpact: baseAmount,
      vaCovered: 0,
      paidAmount: isPaid ? baseAmount : 0,
      pendingAmount: isPaid ? 0 : baseAmount,
      labelType: "Só este mês",
      typeGroup: "Avulso",
      isPaid
    };
  }

  if (exp.type === "fixed") {
    if (exp.endMonth && monthDiff(exp.endMonth, targetYM) > 0) return null;
    const isPaid = Boolean(exp.paidMonths?.[targetYM]);
    return {
      ...exp,
      owner,
      effectiveAmount: baseAmount,
      cashImpact: baseAmount,
      vaCovered: 0,
      paidAmount: isPaid ? baseAmount : 0,
      pendingAmount: isPaid ? 0 : baseAmount,
      labelType: exp.endMonth ? `Fixa (até ${formatMonthHuman(exp.endMonth)})` : "Fixa mensal",
      typeGroup: "Fixa",
      isPaid
    };
  }

  if (exp.type === "installment") {
    const currentInst = Number(exp.instCurrent || 1) + diff;
    const totalInst = Number(exp.instTotal || 1);
    if (currentInst > totalInst) return null;
    const isPaid = Boolean(exp.paidMonths?.[targetYM]);
    return {
      ...exp,
      owner,
      effectiveAmount: baseAmount,
      cashImpact: baseAmount,
      vaCovered: 0,
      paidAmount: isPaid ? baseAmount : 0,
      pendingAmount: isPaid ? 0 : baseAmount,
      labelType: `Parcela ${currentInst}/${totalInst}`,
      typeGroup: "Parcelada",
      isPaid
    };
  }

  if (exp.type === "budget") {
    if (exp.endMonth && monthDiff(exp.endMonth, targetYM) > 0) return null;
    const monthDeductions = Array.isArray(exp.deductions?.[targetYM]) ? exp.deductions[targetYM] : [];
    const deductedTotal = monthDeductions.reduce((acc, d) => acc + Number(d.amount || 0), 0);
    const manualClosed = Boolean(exp.paidMonths?.[targetYM]);

    const effectiveAmount = manualClosed ? deductedTotal : Math.max(baseAmount, deductedTotal);
    const vaCovered = exp.useVA ? Math.min(effectiveAmount, Number(monthVA || 0)) : 0;
    const cashImpact = Math.max(0, effectiveAmount - vaCovered);

    const remainingBudget = manualClosed ? 0 : Math.max(0, baseAmount - deductedTotal);
    const cashPaid = manualClosed ? cashImpact : 0;
    const cashPending = manualClosed ? 0 : cashImpact;
    const savedAmount = manualClosed ? Math.max(0, baseAmount - deductedTotal) : 0;
    const isPaid = manualClosed;

    return {
      ...exp,
      owner,
      useVA: Boolean(exp.useVA),
      budgetCap: baseAmount,
      deductedTotal,
      deductionList: monthDeductions,
      remainingBudget,
      savedAmount,
      effectiveAmount,
      vaCovered,
      cashImpact,
      paidAmount: cashPaid,
      pendingAmount: cashPending,
      labelType: exp.endMonth ? `Projeção (até ${formatMonthHuman(exp.endMonth)})` : "Projeção mensal",
      typeGroup: "Projeção",
      isPaid
    };
  }

  return null;
}

export function buildChartData(items, mode = "category") {
  const groups = new Map();

  items.forEach((item) => {
    let key = item.category;
    if (mode === "type") key = item.typeGroup;
    if (mode === "owner") {
      key = item.owner === "Casa" ? "Casa (Conjunto)" : item.owner;
    }
    groups.set(key, (groups.get(key) || 0) + item.effectiveAmount);
  });

  const sorted = [...groups.entries()].sort((a, b) => b[1] - a[1]);
  return {
    labels: sorted.map(([k]) => k),
    values: sorted.map(([, v]) => Number(v.toFixed(2)))
  };
}

export function matchesChartFilter(item, chartFilter) {
  if (!chartFilter || !chartFilter.value) return true;
  if (chartFilter.mode === "category") return item.category === chartFilter.value;
  if (chartFilter.mode === "type") return item.typeGroup === chartFilter.value;
  if (chartFilter.mode === "owner") {
    const label = item.owner === "Casa" ? "Casa (Conjunto)" : item.owner;
    return label === chartFilter.value;
  }
  return true;
}

// Comparador De -> Para para Auditoria (Logs)
export function buildDiffSummary(oldExp, newExp) {
  const changes = [];
  if (oldExp.title !== newExp.title) {
    changes.push(`Nome de "${oldExp.title}" para "${newExp.title}"`);
  }
  if (Number(oldExp.amount) !== Number(newExp.amount)) {
    changes.push(`Valor de ${formatBRL(oldExp.amount)} para ${formatBRL(newExp.amount)}`);
  }
  if (oldExp.category !== newExp.category) {
    changes.push(`Categoria de "${oldExp.category}" para "${newExp.category}"`);
  }
  if ((oldExp.owner || "Casa") !== (newExp.owner || "Casa")) {
    changes.push(`Titular de ${oldExp.owner || "Casa"} para ${newExp.owner || "Casa"}`);
  }
  if (oldExp.account !== newExp.account) {
    changes.push(`Onde pagar de "${oldExp.account}" para "${newExp.account}"`);
  }
  if (oldExp.type !== newExp.type) {
    const mapT = { fixed: "Fixa", installment: "Parcelada", budget: "Projeção", single: "Só este mês" };
    changes.push(`Tipo de ${mapT[oldExp.type] || oldExp.type} para ${mapT[newExp.type] || newExp.type}`);
  }
  if ((oldExp.endMonth || null) !== (newExp.endMonth || null)) {
    const oldEnd = oldExp.endMonth ? formatMonthHuman(oldExp.endMonth) : "Sem fim";
    const newEnd = newExp.endMonth ? formatMonthHuman(newExp.endMonth) : "Sem fim";
    changes.push(`Término de ${oldEnd} para ${newEnd}`);
  }
  return changes.length > 0 ? changes.join(" • ") : "Dados atualizados sem alteração de valores";
}

// Simulador de Transição do Cartão para o À Vista
export function simulateCashTransition(monthlyAmount, monthlyEffort, startYM) {
  const total = Number(monthlyAmount || 0);
  const effort = Number(monthlyEffort || 0);
  if (total <= 0 || effort <= 0) {
    return { monthsToZero: 0, steps: [] };
  }

  const monthsToZero = Math.ceil(total / effort);
  const steps = [];

  for (let i = 0; i < monthsToZero; i++) {
    const ym = addMonths(startYM, i);
    const paidCashNow = Math.min(total, effort * (i + 1));
    const remainingOnCard = Math.max(0, total - paidCashNow);
    const prevCardBill = i === 0 ? total : Math.max(0, total - effort * i);
    const actualOutflowThisMonth = prevCardBill + (paidCashNow - (total - prevCardBill));

    steps.push({
      stepNumber: i + 1,
      ym,
      labelMonth: formatMonthHuman(ym),
      paidCashNow,
      remainingOnCard,
      actualOutflowThisMonth,
      isZeroed: remainingOnCard === 0
    });
  }

  return { monthsToZero, steps };
}

// =========================================================
// REGRAS DO MÓDULO INDEPENDENTE: CASAMENTO DE TORRYTON
// =========================================================

export function evaluateWeddingVenue(venue, criteria = []) {
  const itemsMap = venue.items || {};
  let weightedSum = 0;
  let weightTotal = 0;
  let extrasTotal = 0;
  let includedCount = 0;
  let evaluatedCount = 0;

  criteria.forEach((crit) => {
    const weight = Math.max(1, Number(crit.weight || 1));
    const entry = itemsMap[crit.id] || { inclusion: "incluso", extraCost: 0, score: null };
    const inclusion = entry.inclusion || "incluso";
    const extraCost = inclusion === "incluso" ? 0 : Math.max(0, Number(entry.extraCost || 0));

    extrasTotal += extraCost;
    if (inclusion === "incluso") includedCount += 1;

    const rawScore = entry.score !== null && entry.score !== "" && entry.score !== undefined ? Number(entry.score) : null;
    if (rawScore !== null && !Number.isNaN(rawScore) && rawScore > 0) {
      weightedSum += rawScore * weight;
      weightTotal += weight;
      evaluatedCount += 1;
    }
  });

  const basePrice = Math.max(0, Number(venue.basePrice || 0));
  const totalCost = basePrice + extrasTotal;
  const guests = Math.max(0, Number(venue.guests || 0));
  const costPerGuest = guests > 0 ? totalCost / guests : 0;
  const weightedScore = weightTotal > 0 ? Number((weightedSum / weightTotal).toFixed(2)) : null;
  const includedPct = criteria.length > 0 ? Math.round((includedCount / criteria.length) * 100) : 0;

  return {
    ...venue,
    basePrice,
    extrasTotal,
    totalCost,
    guests,
    costPerGuest,
    weightedScore,
    includedCount,
    evaluatedCount,
    totalCriteria: criteria.length,
    includedPct
  };
}

export function rankWeddingVenues(venues = [], criteria = []) {
  const evaluated = venues.map((v) => evaluateWeddingVenue(v, criteria));
  evaluated.sort((a, b) => {
    const aDisc = a.status === "Descartado" ? 1 : 0;
    const bDisc = b.status === "Descartado" ? 1 : 0;
    if (aDisc !== bDisc) return aDisc - bDisc;

    const scoreA = a.weightedScore !== null ? a.weightedScore : -1;
    const scoreB = b.weightedScore !== null ? b.weightedScore : -1;
    if (scoreB !== scoreA) return scoreB - scoreA;

    return a.totalCost - b.totalCost;
  });
  return evaluated;
}
