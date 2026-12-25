"use client";

import { useDashboardEnglish } from "../language";
import { calendarMonth } from "./dates";

export default function Calendar({ month, selected, end, minimum, choose, move, double, count }: {
  month: string; selected?: string; end?: string; minimum?: string; choose: (day: string) => void;
  move: (month: string) => void; double?: boolean; count?: (day: string) => number;
}) {
  const en = useDashboardEnglish();
  const locale = en ? "en-GB" : "id-ID";
  const title = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" });
  return <div className="space-y-2">
    <div className="flex justify-between">
      {[-1, 1].map(n => <button type="button" key={n} className="min-h-11 px-2 text-accent hover:underline"
        disabled={n < 0 ? month <= "0100-01" : month >= "9999-11"} onClick={() => move(calendarMonth(month, n).id)}>
        {n < 0 ? (en ? "Previous" : "Sebelumnya") : (en ? "Next" : "Berikutnya")}</button>)}
    </div>
    <div className={double ? "grid gap-4 md:grid-cols-2" : ""}>
      {(double ? [0, 1] : [0]).map(offset => {
        const { first, days, start } = calendarMonth(month, offset);
        const heading = title.format(first);
        return <div key={offset} className={offset ? "hidden md:block" : ""}>
          <p className="text-center font-semibold" aria-live="polite">{heading}</p>
          <div className="grid grid-cols-7 text-center">
            {(en ? "Mo Tu We Th Fr Sa Su" : "Sen Sel Rab Kam Jum Sab Min").split(" ").map(text =>
              <span key={text} className="py-2 text-xs text-muted">{text}</span>)}
            {days.map((day, index) => {
              const entries = count?.(day) ?? 0;
              const dateLabel = index + 1 + " " + heading;
              return <button key={day} type="button" disabled={!!minimum && day < minimum}
              aria-label={entries ? `${dateLabel}, ${entries} ${en ? "tasks" : "pekerjaan"}` : dateLabel} aria-pressed={selected === day || end === day}
              style={index ? undefined : { gridColumnStart: start }} className={"min-h-11 rounded-control hover:ring-1 hover:ring-accent disabled:opacity-40 md:min-h-9 " +
                (selected === day || end === day ? "bg-ui-primary text-ui-on-primary" :
                  selected && end && day > selected && day < end ? "bg-ui-surface-2" : "")}
              onClick={() => choose(day)}>{index + 1}
              {entries > 0 && <span aria-hidden="true" className="mx-auto block size-1 rounded-full bg-current" />}
            </button>;
            })}
          </div>
        </div>;
      })}
    </div>
  </div>;
}
