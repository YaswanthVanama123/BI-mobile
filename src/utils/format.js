const currencyFormatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const numberFormatter = new Intl.NumberFormat('en-US');

export function toNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'object' && value.$numberDecimal !== undefined ? Number(value.$numberDecimal) : Number(value);
  return Number.isNaN(n) ? null : n;
}

export function formatCurrency(amount) {
  const n = toNumber(amount);
  return n === null ? '-' : currencyFormatter.format(n);
}

export function formatCurrencyShort(amount) {
  const n = toNumber(amount);
  if (n === null) return '-';
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `$${(n / 1_000).toFixed(1)}k`;
  return `$${Math.round(n)}`;
}

export function formatNumber(value) {
  const n = toNumber(value);
  return n === null ? '-' : numberFormatter.format(n);
}

export function formatPercent(value, digits = 1) {
  const n = toNumber(value);
  return n === null ? '-' : `${n.toFixed(digits)}%`;
}

export function formatMinutes(value) {
  const n = toNumber(value);
  if (n === null) return '-';
  const total = Math.max(0, Math.round(n));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h > 0 && m > 0) return `${h}hr ${m} min`;
  if (h > 0) return `${h}hr`;
  return `${m} min`;
}

export function formatDateShort(value) {
  if (!value) return '-';
  let d;
  if (typeof value === 'string') {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
    d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(value);
  } else {
    d = value instanceof Date ? value : new Date(value);
  }
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

const SEVERITY_TONE = { info: 'info', warning: 'warning', error: 'danger', critical: 'danger' };
export const severityTone = (s) => SEVERITY_TONE[String(s || '').toLowerCase()] || 'neutral';

const STATUS_TONE = {
  completed: 'success', complete: 'success', active: 'success', ok: 'success', closed: 'success', paid: 'success',
  pending: 'warning', variance: 'warning', partial: 'warning', suspended: 'warning',
  cancelled: 'danger', void: 'danger', missed: 'danger', error: 'danger', churned: 'danger',
  unmapped: 'warning', unassigned: 'neutral', inactive: 'neutral', unknown: 'neutral',
};
export const statusTone = (s) => STATUS_TONE[String(s || '').toLowerCase()] || 'neutral';
