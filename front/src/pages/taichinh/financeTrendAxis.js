/**
 * Compute linear Y-axis domain and ticks for the 4-month finance trend chart.
 * Prioritizes 0 đ, 200k, 500k, 1tr, 3tr while scaling smoothly for small
 * or large amounts and pruning crowded lower ticks at higher scales.
 */
export function computeTrendAxis(rows = []) {
  let maxVal = 0;
  for (const item of rows) {
    for (const key of ['thu', 'chi']) {
      const v = item?.[key];
      if (v !== null && v !== undefined && v !== '') {
        const num = Number(v);
        if (Number.isFinite(num) && num > maxVal) {
          maxVal = num;
        }
      }
    }
  }

  if (maxVal <= 0) {
    return { domainMax: 100_000, ticks: [0, 50_000, 100_000] };
  }
  if (maxVal <= 50_000) {
    return { domainMax: 50_000, ticks: [0, 25_000, 50_000] };
  }
  if (maxVal <= 100_000) {
    return { domainMax: 100_000, ticks: [0, 50_000, 100_000] };
  }
  if (maxVal <= 200_000) {
    return { domainMax: 200_000, ticks: [0, 100_000, 200_000] };
  }
  if (maxVal <= 500_000) {
    return { domainMax: 500_000, ticks: [0, 200_000, 500_000] };
  }
  if (maxVal <= 1_000_000) {
    return { domainMax: 1_000_000, ticks: [0, 200_000, 500_000, 1_000_000] };
  }
  if (maxVal <= 2_000_000) {
    return { domainMax: 2_000_000, ticks: [0, 200_000, 500_000, 2_000_000] };
  }
  if (maxVal <= 5_000_000) {
    return { domainMax: 5_000_000, ticks: [0, 200_000, 500_000, 2_000_000, 5_000_000] };
  }
  if (maxVal <= 10_000_000) {
    return { domainMax: 10_000_000, ticks: [0, 1_000_000, 3_000_000, 5_000_000, 10_000_000] };
  }

  const magnitude = 10 ** Math.floor(Math.log10(maxVal));
  const candidates = [1, 2, 3, 5, 10];
  let domainMax = 10 * magnitude;
  for (const mult of candidates) {
    if (mult * magnitude >= maxVal) {
      domainMax = mult * magnitude;
      break;
    }
  }
  const quarter = Math.round(domainMax / 4);
  const half = Math.round(domainMax / 2);
  const threeQuarter = Math.round((domainMax * 3) / 4);
  return { domainMax, ticks: [0, quarter, half, threeQuarter, domainMax] };
}

/**
 * Format a Y-axis tick value compactly (e.g. "0 đ", "200k", "1tr", "3tr").
 */
export function formatTrendAxisTick(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num === 0) return '0 đ';
  if (num >= 1_000_000) {
    const millions = num / 1_000_000;
    return Number.isInteger(millions) ? `${millions}tr` : `${millions.toFixed(1).replace(/\.0$/, '')}tr`;
  }
  if (num >= 1_000) {
    const thousands = num / 1_000;
    return Number.isInteger(thousands) ? `${thousands}k` : `${thousands.toFixed(1).replace(/\.0$/, '')}k`;
  }
  return `${Math.round(num)} đ`;
}

/**
 * Normalize trend rows so confirmed 0 stays 0 while missing/loading/error
 * entries become null rather than misleadingly plotting 0.
 */
export function normalizeTrendRows(xuHuong) {
  if (!Array.isArray(xuHuong)) return [];
  return xuHuong.map((item) => {
    const missing = Boolean(item?.loading || item?.error || item?.missing);
    const parseVal = (raw) => {
      if (missing || raw === null || raw === undefined || raw === '') return null;
      const num = Number(raw);
      return Number.isFinite(num) ? num : null;
    };
    return {
      ...item,
      thu: parseVal(item?.thu),
      chi: parseVal(item?.chi),
    };
  });
}
