const DHAKA_TIMEZONE = "Asia/Dhaka";
const DHAKA_OFFSET = "+06:00";

const ymdFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: DHAKA_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const monthShortFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: DHAKA_TIMEZONE,
  month: "short",
});

const YMD_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isValidYmd(value?: string | null): value is string {
  if (!value || !YMD_PATTERN.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000${DHAKA_OFFSET}`);
  return !Number.isNaN(parsed.getTime()) && formatDhakaYmd(parsed) === value;
}

export function formatDhakaYmd(date: Date): string {
  return ymdFormatter.format(date);
}

export function getDhakaTodayYmd(reference: Date = new Date()): string {
  return formatDhakaYmd(reference);
}

export function toDhakaDayStart(ymd: string): Date {
  return new Date(`${ymd}T00:00:00.000${DHAKA_OFFSET}`);
}

export function toDhakaDayEnd(ymd: string): Date {
  return new Date(`${ymd}T23:59:59.999${DHAKA_OFFSET}`);
}

/**
 * Converts a YYYY-MM-DD accounting date to Dhaka noon (12:00+06:00) so storing
 * in MySQL DATETIME(3) UTC never crosses backward into the prior calendar day.
 */
export function toDhakaNoon(ymd: string): Date {
  return new Date(`${ymd}T12:00:00.000${DHAKA_OFFSET}`);
}

export function getDhakaYear(ymdOrDate: string | Date): string {
  const ymd =
    typeof ymdOrDate === "string" ? ymdOrDate : formatDhakaYmd(ymdOrDate);
  return ymd.slice(0, 4);
}

/**
 * Returns default Bangladesh NGO fiscal year range (July 1 -> Today in Asia/Dhaka).
 */
export function getDefaultFiscalRangeYmd(reference: Date = new Date()): {
  from: string;
  to: string;
} {
  const today = getDhakaTodayYmd(reference);
  const year = Number.parseInt(today.slice(0, 4), 10);
  const month = Number.parseInt(today.slice(5, 7), 10);
  const fiscalStartYear = month >= 7 ? year : year - 1;
  return {
    from: `${fiscalStartYear}-07-01`,
    to: today,
  };
}

export function resolveDateRangeYmd(
  rawFrom?: string | null,
  rawTo?: string | null
): { fromYmd: string; toYmd: string; fromDate: Date; toDate: Date } {
  const defaults = getDefaultFiscalRangeYmd();
  let fromYmd = isValidYmd(rawFrom) ? rawFrom : defaults.from;
  let toYmd = isValidYmd(rawTo) ? rawTo : defaults.to;

  if (fromYmd > toYmd) {
    const tmp = fromYmd;
    fromYmd = toYmd;
    toYmd = tmp;
  }

  return {
    fromYmd,
    toYmd,
    fromDate: toDhakaDayStart(fromYmd),
    toDate: toDhakaDayEnd(toYmd),
  };
}

/**
 * Computes exact Dhaka calendar-day difference (toDate - fromDate).
 */
export function diffDhakaDays(
  fromDate: Date,
  toDate: Date = new Date()
): number {
  const start = toDhakaDayStart(formatDhakaYmd(fromDate)).getTime();
  const end = toDhakaDayStart(formatDhakaYmd(toDate)).getTime();
  return Math.max(0, Math.floor((end - start) / 86_400_000));
}

export interface DhakaMonthBucket {
  key: string; // YYYY-MM
  label: string; // e.g., "Dec"
  start: Date;
  end: Date;
}

export function getLastSixDhakaMonths(
  reference: Date = new Date()
): DhakaMonthBucket[] {
  const todayYmd = getDhakaTodayYmd(reference);
  const baseYear = Number.parseInt(todayYmd.slice(0, 4), 10);
  const baseMonthIndex = Number.parseInt(todayYmd.slice(5, 7), 10) - 1;

  const buckets: DhakaMonthBucket[] = [];
  for (let offset = 5; offset >= 0; offset--) {
    const totalMonths = baseYear * 12 + baseMonthIndex - offset;
    const year = Math.floor(totalMonths / 12);
    const monthIndex = ((totalMonths % 12) + 12) % 12;
    const monthNum = String(monthIndex + 1).padStart(2, "0");
    const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
    const startYmd = `${year}-${monthNum}-01`;
    const endYmd = `${year}-${monthNum}-${String(lastDay).padStart(2, "0")}`;
    const sampleDate = toDhakaNoon(startYmd);

    buckets.push({
      key: `${year}-${monthNum}`,
      label: monthShortFormatter.format(sampleDate),
      start: toDhakaDayStart(startYmd),
      end: toDhakaDayEnd(endYmd),
    });
  }

  return buckets;
}
