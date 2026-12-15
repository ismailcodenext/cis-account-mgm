"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";

interface FormattedDhakaClock {
  full: string;
  compact: string;
}

const DHAKA_TIMEZONE = "Asia/Dhaka";

const dhakaDatePartsFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: DHAKA_TIMEZONE,
  weekday: "short",
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const dhakaTimeFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: DHAKA_TIMEZONE,
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

function formatDhakaClock(date: Date): FormattedDhakaClock {
  const parts = dhakaDatePartsFormatter.formatToParts(date);
  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "";
  const day = parts.find((p) => p.type === "day")?.value ?? "";
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  const year = parts.find((p) => p.type === "year")?.value ?? "";
  const time = dhakaTimeFormatter.format(date);

  return {
    full: `${weekday}, ${day} ${month} ${year} · ${time}`,
    compact: `${day} ${month} · ${time}`,
  };
}

export function TopbarClock() {
  const [clock, setClock] = useState<FormattedDhakaClock | null>(null);

  useEffect(() => {
    const syncClock = () => setClock(formatDhakaClock(new Date()));
    syncClock();
    const timer = window.setInterval(syncClock, 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div
      title="Bangladesh Standard Time (Asia/Dhaka · BST)"
      aria-label="Current date and time in Bangladesh Standard Time"
      className="hidden lg:flex h-9 items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-100/80 px-3 text-xs font-medium text-slate-700 backdrop-blur-md whitespace-nowrap"
    >
      <Clock className="h-3.5 w-3.5 shrink-0 text-[#0B46B8]" aria-hidden="true" />
      {clock ? (
        <>
          <span className="hidden xl:inline font-tabular">{clock.full}</span>
          <span className="inline xl:hidden font-tabular">{clock.compact}</span>
        </>
      ) : (
        <>
          <span
            aria-hidden="true"
            className="hidden xl:inline-block h-3 w-[176px] rounded bg-slate-200/80 animate-pulse"
          />
          <span
            aria-hidden="true"
            className="inline-block xl:hidden h-3 w-[112px] rounded bg-slate-200/80 animate-pulse"
          />
        </>
      )}
    </div>
  );
}
