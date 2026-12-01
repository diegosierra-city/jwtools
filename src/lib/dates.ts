export const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export function pad(value: number) {
  return String(value).padStart(2, '0');
}

export function toDateKey(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function fromDateKey(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function addDays(date: Date, amount: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + amount);
  return result;
}

export function startOfWeek(date: Date) {
  const result = new Date(date);
  const day = result.getDay();
  result.setDate(result.getDate() - (day === 0 ? 6 : day - 1));
  result.setHours(0, 0, 0, 0);
  return result;
}

export function getWeekDays(date: Date) {
  const start = startOfWeek(date);
  return Array.from({ length: 7 }, (_, index) => addDays(start, index));
}

export function getMonthGrid(date: Date) {
  const first = new Date(date.getFullYear(), date.getMonth(), 1);
  const start = startOfWeek(first);
  return Array.from({ length: 42 }, (_, index) => addDays(start, index));
}

function sentenceCase(value: string) {
  return value.charAt(0).toLowerCase() + value.slice(1);
}

export function formatMonthYear(date: Date) {
  return sentenceCase(new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric' }).format(date));
}

export function formatShortMonth(date: Date) {
  return sentenceCase(new Intl.DateTimeFormat('es', { month: 'short' }).format(date)).replace('.', '');
}

export function formatLongDate(date: Date) {
  return sentenceCase(new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long' }).format(date));
}

export function formatShortDate(value: string | Date) {
  const date = typeof value === 'string'
    ? (/^\d{4}-\d{2}-\d{2}$/.test(value) ? fromDateKey(value) : new Date(value))
    : value;
  return new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' }).format(date);
}

export function formatDateTime(value: string) {
  return new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(value));
}

export function formatTime(value: string) {
  return new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit' }).format(new Date(value));
}

export function minutesToLabel(total: number) {
  const safe = Math.max(0, Math.round(total));
  const hours = Math.floor(safe / 60);
  const minutes = safe % 60;
  return hours > 0 ? `${hours}h ${pad(minutes)}m` : `${minutes}m`;
}

export function totalMinutes(entry: { hours: number; minutes: number }) {
  return entry.hours * 60 + entry.minutes;
}

export function isSameDay(a: Date, b: Date) {
  return toDateKey(a) === toDateKey(b);
}

export function isSameMonth(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
}

export function dateTimeLocalValue(date: Date) {
  return `${toDateKey(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function monthKey(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

export function expectedMonthMinutes(goalMinutes: number, monthDate: Date, today = new Date()) {
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthDifference = (today.getFullYear() - year) * 12 + today.getMonth() - month;
  const elapsedDays = monthDifference < 0 ? 0 : monthDifference > 0 ? daysInMonth : today.getDate();
  return Math.round(goalMinutes * elapsedDays / daysInMonth);
}

export function getServiceYear(date: Date) {
  const startYear = date.getMonth() >= 8 ? date.getFullYear() : date.getFullYear() - 1;
  const months = Array.from({ length: 12 }, (_, index) => new Date(startYear, 8 + index, 1));
  return {
    startYear,
    endYear: startYear + 1,
    label: `${startYear}–${startYear + 1}`,
    months
  };
}

export function expectedServiceYearMinutes(goalMinutes: number, date: Date, today = new Date()) {
  return getServiceYear(date).months.reduce((sum, month) => sum + expectedMonthMinutes(goalMinutes, month, today), 0);
}

export function isPastMonth(date: Date, today = new Date()) {
  return date.getFullYear() < today.getFullYear() || (date.getFullYear() === today.getFullYear() && date.getMonth() < today.getMonth());
}

export function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}
