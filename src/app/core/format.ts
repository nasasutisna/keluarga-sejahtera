const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });

export function rupiah(value: number): string {
  return `${value < 0 ? '-' : ''}Rp ${number.format(Math.abs(value))}`;
}

/** "150000" / "150.000" -> 150000 */
export function parseAmount(text: string): number {
  return Number(text.replace(/\D/g, '').slice(0, 13));
}

export function formatAmount(value: number): string {
  return value ? number.format(value) : '';
}

/** Tanggal lokal (bukan UTC) dalam format YYYY-MM-DD */
export function toDateString(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
}

export function dayLabel(date: string, now = new Date()): string {
  if (date === toDateString(now)) {
    return 'Hari ini';
  }
  if (date === toDateString(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) {
    return 'Kemarin';
  }
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

/** "2027-01-02" -> "Sab, 2 Jan 2027" */
export function dateLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function shiftMonth(month: string, step: number): string {
  const [y, m] = month.split('-').map(Number);
  return toDateString(new Date(y, m - 1 + step, 1)).slice(0, 7);
}
