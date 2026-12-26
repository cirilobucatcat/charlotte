/*
 * When an Order can be collected or delivered. Pure, and used on both sides: the Bag and checkout
 * offer only what these rules allow, and the server checks again before taking payment.
 *
 * Dates are "yyyy-mm-dd" strings in the shop's time zone. Arithmetic is done in UTC, so no
 * machine's own time zone or daylight saving can move a day.
 */

/** The shop's time zone: "2 days ahead" counts from today's date here. */
export const SHOP_TIME_ZONE = "Asia/Manila";

export const MIN_DAYS_AHEAD = 2;
export const MAX_DAYS_AHEAD = 60;
/** The one day of the week the shop is closed, as `Date.getUTCDay` numbers it: Monday. */
export const CLOSED_WEEKDAY = 1;

/** The starting hour of each two-hour Time window, 10:00 to 18:00. */
export const TIME_WINDOWS = [10, 12, 14, 16] as const;
export type TimeWindow = (typeof TIME_WINDOWS)[number];

export function isTimeWindow(value: unknown): value is TimeWindow {
  return TIME_WINDOWS.includes(value as TimeWindow);
}

export function formatWindow(start: number) {
  return `${start}:00 – ${start + 2}:00`;
}

const todayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: SHOP_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function shopToday(now: Date = new Date()) {
  return todayFormat.format(now);
}

function parseDate(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const date = new Date(`${iso}T00:00:00Z`);
  // "2027-02-30" parses as March: only a date that reads back the same is real.
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso ? null : date;
}

function addDays(date: Date, days: number) {
  return new Date(date.getTime() + days * 86_400_000);
}

/** Why `date` cannot be chosen on `today`, or null when it can. */
export function dateProblem(date: string, today: string): string | null {
  const chosen = parseDate(date);
  const from = parseDate(today);
  if (!chosen || !from) return "Choose a date.";
  if (chosen < addDays(from, MIN_DAYS_AHEAD)) return `Choose a date at least ${MIN_DAYS_AHEAD} days ahead.`;
  if (chosen > addDays(from, MAX_DAYS_AHEAD)) return `Choose a date within ${MAX_DAYS_AHEAD} days.`;
  if (chosen.getUTCDay() === CLOSED_WEEKDAY) return "We are closed on Mondays. Choose another date.";
  return null;
}

export function availableDates(today: string): string[] {
  const from = parseDate(today);
  if (!from) return [];
  const dates: string[] = [];
  for (let ahead = MIN_DAYS_AHEAD; ahead <= MAX_DAYS_AHEAD; ahead++) {
    const date = addDays(from, ahead).toISOString().slice(0, 10);
    if (!dateProblem(date, today)) dates.push(date);
  }
  return dates;
}
