import { addDays, addMonths, addWorkdays, calendarGap, daysBetween, parseDate, workdaysBetween } from '../lib/dates';
import { describeError, find, toolRoot } from './dom';

const LIMIT = 100_000;
const root = toolRoot();
const field = (id: string): HTMLInputElement => find(root, `#${id}`);
const now = new Date();
const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())).toISOString().slice(0, 10);
const longDate = new Intl.DateTimeFormat('en', { dateStyle: 'full', timeZone: 'UTC' });
const count = (value: number, unit: string): string => `${value.toLocaleString('en')} ${unit}${Math.abs(value) === 1 ? '' : 's'}`;

function describeGap(): string {
  const [from, to] = [parseDate(field('from').value), parseDate(field('to').value)];
  const days = daysBetween(from, to);
  const { years, months, days: rest } = calendarGap(from, to);
  const parts = [[years, 'year'], [months, 'month'], [rest, 'day']] as const;
  const calendar = parts.filter(([value]) => value > 0).map(([value, unit]) => count(value, unit)).join(', ');
  const lines = [count(days, 'day'), count(workdaysBetween(from, to), 'workday')];
  return [...lines, ...(Math.abs(days) > 31 ? [calendar] : [])].join('\n');
}

function findDate(): string {
  const [start, amount] = [parseDate(field('start').value), Number(field('amount').value)];
  if (!Number.isInteger(amount) || Math.abs(amount) > LIMIT) throw new RangeError('Use a whole number up to 100,000.');
  const add = { days: () => addDays(start, amount), workdays: () => addWorkdays(start, amount), weeks: () => addDays(start, amount * 7), months: () => addMonths(start, amount), years: () => addMonths(start, amount * 12) };
  const date = add[field('unit').value as keyof typeof add]();
  if (Number.isNaN(date.getTime())) throw new RangeError('That date is too far away.');
  return longDate.format(date);
}

function show(id: string, calculate: () => string): void {
  const output = find<HTMLOutputElement>(root, `#${id}`);
  try {
    output.textContent = calculate();
  } catch (error) {
    output.textContent = describeError(error);
  }
}

for (const id of ['from', 'to', 'start']) field(id).value ||= today;
const update = (): void => {
  show('gap', describeGap);
  show('result', findDate);
};
root.addEventListener('input', update);
update();
