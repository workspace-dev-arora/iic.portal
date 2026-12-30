// UTC storage, IST display, and IST calendar-date math (month-end safe).
// India Standard Time is fixed UTC+05:30 with no DST.

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

export function nowUtcIso(clock: () => Date = () => new Date()): string {
  return clock().toISOString();
}

export function toIstCalendarDate(isoOrDate: string | Date): string {
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatUtcAsIst(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  const mon = months[shifted.getUTCMonth()];
  const y = shifted.getUTCFullYear();
  const hh = String(shifted.getUTCHours()).padStart(2, '0');
  const mm = String(shifted.getUTCMinutes()).padStart(2, '0');
  return `${d} ${mon} ${y}, ${hh}:${mm} IST`;
}

export function parseCalendarDate(ymd: string): { y: number; m: number; d: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) {
    throw new Error(`Invalid IST calendar date: ${ymd}`);
  }
  return {
    y: Number(match[1]),
    m: Number(match[2]),
    d: Number(match[3]),
  };
}

export function daysInMonth(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

export function addCalendarOffset(
  ymd: string,
  value: number,
  unit: 'DAYS' | 'MONTHS' | 'YEARS'
): string {
  const { y, m, d } = parseCalendarDate(ymd);
  if (unit === 'DAYS') {
    const dt = new Date(Date.UTC(y, m - 1, d + value));
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
  }
  if (unit === 'MONTHS') {
    const totalMonths = y * 12 + (m - 1) + value;
    const ny = Math.floor(totalMonths / 12);
    const nm = (totalMonths % 12 + 12) % 12 + 1;
    const nd = Math.min(d, daysInMonth(ny, nm));
    return `${ny}-${String(nm).padStart(2, '0')}-${String(nd).padStart(2, '0')}`;
  }
  const ny = y + value;
  const nd = Math.min(d, daysInMonth(ny, m));
  return `${ny}-${String(m).padStart(2, '0')}-${String(nd).padStart(2, '0')}`;
}

export function diffCalendarDays(fromYmd: string, toYmd: string): number {
  const a = parseCalendarDate(fromYmd);
  const b = parseCalendarDate(toYmd);
  const msA = Date.UTC(a.y, a.m - 1, a.d);
  const msB = Date.UTC(b.y, b.m - 1, b.d);
  return Math.round((msB - msA) / 86_400_000);
}

export function isDateWithinRange(
  checkYmd: string,
  startsOn: string,
  endsOn: string | null
): boolean {
  if (checkYmd < startsOn) return false;
  if (endsOn !== null && checkYmd > endsOn) return false;
  return true;
}

export function workingDaysBetween(fromIso: string, toIso: string): number {
  const start = new Date(fromIso);
  const end = new Date(toIso);
  if (end <= start) return 0;
  let count = 0;
  const cursor = new Date(start.getTime() + IST_OFFSET_MS);
  const target = new Date(end.getTime() + IST_OFFSET_MS);
  cursor.setUTCHours(0, 0, 0, 0);
  target.setUTCHours(0, 0, 0, 0);
  while (cursor < target) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) count += 1;
  }
  return count;
}

export function defaultIicCycleEnd(fromYmd: string): string {
  // IIC cycle runs 1 Sep to 31 Aug
  const { y, m } = parseCalendarDate(fromYmd);
  const endYear = m >= 9 ? y + 1 : y;
  return `${endYear}-08-31`;
}
