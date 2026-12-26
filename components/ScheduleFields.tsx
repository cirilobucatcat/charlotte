"use client";

import { useCart } from "@/lib/cart";
import { formatDate } from "@/lib/format";
import { availableDates, formatWindow, isTimeWindow, shopToday, TIME_WINDOWS } from "@/lib/schedule";
import { SelectField } from "./FormFields";

/**
 * The Order's one date and Time window. Only days that can be chosen are offered, so a Monday or
 * tomorrow cannot be. Before the stored Bag is read there is no "today" to offer them from.
 */
export function ScheduleFields({
  dateError,
  windowError,
  dateId,
  windowId,
}: {
  dateError?: string;
  windowError?: string;
  /** Set where an error summary links to the fields. */
  dateId?: string;
  windowId?: string;
}) {
  const { date, window: timeWindow, setDate, setWindow, hydrated } = useCart();
  const dates = hydrated ? availableDates(shopToday()) : [];

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <SelectField
        id={dateId}
        label="Date"
        error={dateError}
        // A date saved earlier may have passed since.
        value={dates.includes(date) ? date : ""}
        onChange={(e) => setDate(e.target.value)}
      >
        <option value="">Choose a date</option>
        {dates.map((value) => (
          <option key={value} value={value}>
            {formatDate(value)}
          </option>
        ))}
      </SelectField>
      <SelectField
        id={windowId}
        label="Time"
        error={windowError}
        value={timeWindow ?? ""}
        onChange={(e) => {
          const start = Number(e.target.value);
          setWindow(isTimeWindow(start) ? start : null);
        }}
      >
        <option value="">Choose a time</option>
        {TIME_WINDOWS.map((start) => (
          <option key={start} value={start}>
            {formatWindow(start)}
          </option>
        ))}
      </SelectField>
    </div>
  );
}
