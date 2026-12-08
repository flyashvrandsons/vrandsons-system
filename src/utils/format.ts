import { WeightUnit, PurchaseRateUnit, SalesRateUnit } from '../types/erp';

export function formatINR(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const absVal = Math.abs(safe);
  const formatted = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(absVal);
  return safe < 0 ? `-${formatted}` : formatted;
}

export function formatNumber(val: number, decimals = 0): string {
  const safe = Number.isFinite(val) ? val : 0;
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe);
}

export function formatDate(isoDate: string): string {
  if (!isoDate) return '-';
  const clean = isoDate.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  return `${d}/${m}/${y}`;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(isoDate: string, days: number): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getFinancialYear(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return 'FY 2026-27';
  const year = d.getFullYear();
  const month = d.getMonth() + 1; // 1-12
  if (month >= 4) {
    const next = String((year + 1) % 100).padStart(2, '0');
    return `FY ${year}-${next}`;
  } else {
    const curr = String(year % 100).padStart(2, '0');
    return `FY ${year - 1}-${curr}`;
  }
}

export function toKg(qty: number, unit: WeightUnit): number {
  return unit === 'TON' ? qty * 1000 : qty;
}

export function kgToUnit(kg: number, unit: WeightUnit): number {
  return unit === 'TON' ? kg / 1000 : kg;
}

export function formatWeight(kg: number): string {
  if (Math.abs(kg) >= 1000) {
    const tons = kg / 1000;
    return `${formatNumber(tons, tons % 1 === 0 ? 0 : 2)} TON`;
  }
  return `${formatNumber(kg, kg % 1 === 0 ? 0 : 2)} KG`;
}

export function computePurchaseSubtotal(
  quantity: number,
  unit: WeightUnit,
  rate: number,
  rateUnit: PurchaseRateUnit
): number {
  const kg = toKg(quantity, unit);
  if (rateUnit === 'Per KG') {
    return Math.round(kg * rate * 100) / 100;
  }
  return Math.round((kg / 1000) * rate * 100) / 100;
}

export function computeSalesSubtotal(
  quantity: number,
  rate: number,
  rateUnit: SalesRateUnit
): number {
  if (rateUnit === 'Per 1000 Bricks') {
    return Math.round((quantity / 1000) * rate * 100) / 100;
  }
  return Math.round(quantity * rate * 100) / 100;
}

export function amountToWordsINR(num: number): string {
  const n = Math.round(Math.abs(num));
  if (n === 0) return 'Zero Rupees Only';

  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen'
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const twoDigits = (x: number): string => {
    if (x < 20) return ones[x];
    return tens[Math.floor(x / 10)] + (x % 10 ? ' ' + ones[x % 10] : '');
  };

  const threeDigits = (x: number): string => {
    const h = Math.floor(x / 100);
    const rem = x % 100;
    return (h ? ones[h] + ' Hundred' + (rem ? ' ' : '') : '') + (rem ? twoDigits(rem) : '');
  };

  let remainder = n;
  const crore = Math.floor(remainder / 10000000);
  remainder %= 10000000;
  const lakh = Math.floor(remainder / 100000);
  remainder %= 100000;
  const thousand = Math.floor(remainder / 1000);
  remainder %= 1000;

  const parts: string[] = [];
  if (crore) parts.push(`${twoDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (remainder) parts.push(threeDigits(remainder));

  return `${parts.join(' ')} Rupees Only`;
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function nextDocNumber(prefix: string, existingNumbers: string[], fy = '26-27'): string {
  let maxNum = 0;
  for (const numStr of existingNumbers) {
    const match = numStr.match(/(\d+)$/);
    if (match) {
      const val = parseInt(match[1], 10);
      if (val > maxNum) maxNum = val;
    }
  }
  const next = String(maxNum + 1).padStart(4, '0');
  return `${prefix}-${fy}/${next}`;
}

export function exportToCSV(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escape = (cell: string | number) => {
    const str = String(cell ?? '').replace(/\r?\n/g, ' ');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [
    headers.map(escape).join(','),
    ...rows.map((r) => r.map(escape).join(',')),
  ].join('\n');

  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function formatBusinessAddressLine(settings: {
  factoryAddress?: string;
  city?: string;
  state?: string;
  pinCode?: string;
}): string {
  const addr = (settings.factoryAddress || '').trim();
  const city = (settings.city || '').trim();
  const st = (settings.state || '').trim();
  const pin = (settings.pinCode || '').trim();

  if (addr) {
    const parts: string[] = [addr];
    const lower = addr.toLowerCase();
    if (city && !lower.includes(city.toLowerCase())) parts.push(city);
    if (st && !lower.includes(st.toLowerCase())) parts.push(st);
    if (pin && !lower.includes(pin.toLowerCase())) parts.push(pin);
    return parts.join(', ');
  }

  const cityState = [city, st].filter(Boolean).join(', ');
  if (cityState && pin) return `${cityState} - ${pin}`;
  return cityState || pin || '';
}
