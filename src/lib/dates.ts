/** Dates without a time, kept at midnight UTC so that clock changes cannot shift them. */
const DAY_MS = 86_400_000;

export function parseDate(text: string): Date {
  const date = new Date(`${text}T00:00:00Z`);
  if (!/^\d{4}-\d\d-\d\d$/.test(text) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== text) throw new RangeError('Choose a valid date.');
  return date;
}

export const isWorkday = (date: Date): boolean => date.getUTCDay() !== 0 && date.getUTCDay() !== 6;
export const addDays = (date: Date, days: number): Date => new Date(date.getTime() + days * DAY_MS);
export const daysBetween = (from: Date, to: Date): number => Math.round((to.getTime() - from.getTime()) / DAY_MS);

/** The 31st plus one month is the last day of a shorter month, not a day in the month after. */
export function addMonths(date: Date, months: number): Date {
  const [year, month] = [date.getUTCFullYear(), date.getUTCMonth() + months];
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(date.getUTCDate(), lastDay)));
}

export function addWorkdays(date: Date, days: number): Date {
  const step = Math.sign(days);
  let [current, left] = [date, Math.abs(days)];
  while (left > 0) {
    current = addDays(current, step);
    if (isWorkday(current)) left -= 1;
  }
  return current;
}

/** Monday to Friday, counting the later date but not the earlier one, like the day count. */
export function workdaysBetween(from: Date, to: Date): number {
  if (to < from) return -workdaysBetween(to, from);
  const total = daysBetween(from, to);
  const weeks = Math.floor(total / 7);
  let count = weeks * 5;
  for (let i = weeks * 7 + 1; i <= total; i += 1) if (isWorkday(addDays(from, i))) count += 1;
  return count;
}

export function calendarGap(a: Date, b: Date): { years: number; months: number; days: number } {
  const [from, to] = a <= b ? [a, b] : [b, a];
  let months = (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + to.getUTCMonth() - from.getUTCMonth();
  if (addMonths(from, months) > to) months -= 1;
  return { years: Math.floor(months / 12), months: months % 12, days: daysBetween(addMonths(from, months), to) };
}
