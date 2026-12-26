/*
 * The shop's practical details, as the store's copy states them. Charlotte is a concept shop: the
 * address is made up, and the email uses the reserved `.example` domain, which reaches nobody.
 * Hours, lead time and fee come from the rules checkout enforces, so the copy cannot disagree.
 */

import { DELIVERY_FEE_CENTS } from "./bag";
import { formatPrice } from "./format";
import { CLOSED_WEEKDAY, MAX_DAYS_AHEAD, MIN_DAYS_AHEAD, TIME_WINDOWS } from "./schedule";

const opens = TIME_WINDOWS[0];
const closes = TIME_WINDOWS[TIME_WINDOWS.length - 1] + 2;

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** Open every day but one: from the day after it round to the day before it. */
const OPEN_DAYS = `${WEEKDAYS[(CLOSED_WEEKDAY + 1) % 7]} to ${WEEKDAYS[(CLOSED_WEEKDAY + 6) % 7]}`;

export const OPENING_HOURS = `${OPEN_DAYS}, ${opens}:00 to ${closes}:00`;
export const LEAD_TIME = `${MIN_DAYS_AHEAD} days`;
export const BOOKING_LIMIT = `${MAX_DAYS_AHEAD} days`;
export const DELIVERY_FEE = formatPrice(DELIVERY_FEE_CENTS);
export const SHOP_ADDRESS = "1 Make-Believe Lane, Storybook Quarter";
export const SHOP_EMAIL = "hello@charlotte.example";
