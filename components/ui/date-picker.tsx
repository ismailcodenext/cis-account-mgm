"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { getDhakaTodayYmd } from "@/lib/dhaka-date";

// ============================================================================
// Pure Calendar Integer Helpers (Zero Local-Timezone Shift)
// ============================================================================

const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const MONTH_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;

const DEFAULT_MIN_YEAR = 1990;
const DEFAULT_MAX_YEAR = 2040;
const YEARS_PER_PAGE = 12;

interface CalendarDate {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

interface CalendarMonth {
  year: number;
  month: number; // 1-12
}

function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function getFirstWeekdayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
}

function parseYmd(value?: string | null): CalendarDate | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  if (month < 1 || month > 12) return null;
  const maxDay = getDaysInMonth(year, month);
  if (day < 1 || day > maxDay) return null;
  return { year, month, day };
}

function formatYmd(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function formatDisplayDate(value?: string | null): string | null {
  const parsed = parseYmd(value);
  if (!parsed) return null;
  return `${String(parsed.day).padStart(2, "0")} ${MONTH_SHORT[parsed.month - 1]} ${parsed.year}`;
}

function parseYm(value?: string | null): CalendarMonth | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  if (month < 1 || month > 12) return null;
  return { year, month };
}

function formatYm(year: number, month: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
}

function formatDisplayMonth(value?: string | null): string | null {
  const parsed = parseYm(value);
  if (!parsed) return null;
  return `${MONTH_SHORT[parsed.month - 1]} ${parsed.year}`;
}

function isDateDisabled(
  ymd: string,
  min?: string,
  max?: string
): boolean {
  if (min && parseYmd(min) && ymd < min) return true;
  if (max && parseYmd(max) && ymd > max) return true;
  return false;
}

function isMonthDisabled(
  ym: string,
  min?: string,
  max?: string
): boolean {
  if (min && parseYm(min) && ym < min) return true;
  if (max && parseYm(max) && ym > max) return true;
  return false;
}

// ============================================================================
// Shared Viewport-Safe Fixed Portal Positioning Hook (Radix Dialog-Safe)
// ============================================================================

interface PopoverCoords {
  top: number;
  left: number;
  width: number;
  ready: boolean;
}

function useFloatingPopoverPosition(
  open: boolean,
  triggerRef: React.RefObject<HTMLButtonElement | null>,
  popoverRef: React.RefObject<HTMLDivElement | null>,
  align: "start" | "end",
  preferredWidth: number,
  estimatedHeight: number,
  onClose: () => void
): PopoverCoords {
  const [coords, setCoords] = React.useState<PopoverCoords>({
    top: -9999,
    left: -9999,
    width: preferredWidth,
    ready: false,
  });

  const updatePosition = React.useCallback(() => {
    const triggerEl = triggerRef.current;
    if (!triggerEl) return;

    const rect = triggerEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const gap = 6;

    // Close automatically if trigger scrolled completely out of view
    if (rect.bottom < 0 || rect.top > vh || rect.right < 0 || rect.left > vw) {
      onClose();
      return;
    }

    const width = Math.min(preferredWidth, vw - margin * 2);
    const measuredHeight = popoverRef.current?.offsetHeight || estimatedHeight;

    let left = align === "end" ? rect.right - width : rect.left;
    left = Math.max(margin, Math.min(left, vw - width - margin));

    const spaceBelow = vh - rect.bottom - margin;
    const spaceAbove = rect.top - margin;

    let top: number;
    if (spaceBelow >= measuredHeight + gap || spaceBelow >= spaceAbove) {
      top = Math.min(rect.bottom + gap, vh - measuredHeight - margin);
    } else {
      top = Math.max(margin, rect.top - measuredHeight - gap);
    }

    setCoords({ top, left, width, ready: true });
  }, [triggerRef, popoverRef, align, preferredWidth, estimatedHeight, onClose]);

  React.useLayoutEffect(() => {
    if (!open) {
      setCoords((prev) => (prev.ready ? { ...prev, ready: false } : prev));
      return;
    }

    updatePosition();
    const rafId = window.requestAnimationFrame(updatePosition);

    const handleViewportChange = () => {
      updatePosition();
    };

    window.addEventListener("resize", handleViewportChange, { passive: true });
    window.addEventListener("scroll", handleViewportChange, {
      capture: true,
      passive: true,
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [open, updatePosition]);

  return coords;
}

/**
 * Handles outside pointer-down dismissal and window-capture Escape key dismissal
 * (intercepting Escape BEFORE Radix Dialog's document-level capture listener so
 * pressing Escape closes ONLY the calendar popover, never the parent modal).
 */
function usePopoverDismiss(
  open: boolean,
  triggerRef: React.RefObject<HTMLButtonElement | null>,
  popoverRef: React.RefObject<HTMLDivElement | null>,
  onClose: () => void
) {
  React.useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      onClose();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("keydown", handleKeyDown, true);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [open, triggerRef, popoverRef, onClose]);
}

// ============================================================================
// 1. DatePicker (YYYY-MM-DD Contract, DD MMM YYYY Display)
// ============================================================================

export interface DatePickerProps {
  id?: string;
  name?: string;
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  clearable?: boolean;
  min?: string;
  max?: string;
  size?: "default" | "sm";
  align?: "start" | "end";
  className?: string;
  "aria-label"?: string;
}

type CalendarViewMode = "days" | "months" | "years";

interface CalendarGridCell {
  year: number;
  month: number;
  day: number;
  ymd: string;
  inCurrentMonth: boolean;
}

function buildCalendarGrid(year: number, month: number): CalendarGridCell[] {
  const firstWeekday = getFirstWeekdayOfMonth(year, month);
  const daysInMonth = getDaysInMonth(year, month);

  const prevMonth = month === 1 ? 12 : month - 1;
  const prevYear = month === 1 ? year - 1 : year;
  const daysInPrevMonth = getDaysInMonth(prevYear, prevMonth);

  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;

  const cells: CalendarGridCell[] = [];

  for (let i = firstWeekday - 1; i >= 0; i--) {
    const day = daysInPrevMonth - i;
    cells.push({
      year: prevYear,
      month: prevMonth,
      day,
      ymd: formatYmd(prevYear, prevMonth, day),
      inCurrentMonth: false,
    });
  }

  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({
      year,
      month,
      day,
      ymd: formatYmd(year, month, day),
      inCurrentMonth: true,
    });
  }

  const remaining = 42 - cells.length;
  for (let day = 1; day <= remaining; day++) {
    cells.push({
      year: nextYear,
      month: nextMonth,
      day,
      ymd: formatYmd(nextYear, nextMonth, day),
      inCurrentMonth: false,
    });
  }

  return cells;
}

export function DatePicker({
  id,
  name,
  value,
  onChange,
  placeholder = "Select date",
  disabled = false,
  required = false,
  clearable = false,
  min,
  max,
  size = "default",
  align = "start",
  className,
  "aria-label": ariaLabel,
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false);
  const [viewMode, setViewMode] = React.useState<CalendarViewMode>("days");

  const parsedSelected = React.useMemo(() => parseYmd(value), [value]);
  const displayValue = React.useMemo(() => formatDisplayDate(value), [value]);

  const [viewYear, setViewYear] = React.useState<number>(() => {
    if (parsedSelected) return parsedSelected.year;
    return Number.parseInt(getDhakaTodayYmd().slice(0, 4), 10);
  });
  const [viewMonth, setViewMonth] = React.useState<number>(() => {
    if (parsedSelected) return parsedSelected.month;
    return Number.parseInt(getDhakaTodayYmd().slice(5, 7), 10);
  });
  const [yearPageStart, setYearPageStart] = React.useState<number>(() => {
    const base = parsedSelected
      ? parsedSelected.year
      : Number.parseInt(getDhakaTodayYmd().slice(0, 4), 10);
    return Math.floor(base / YEARS_PER_PAGE) * YEARS_PER_PAGE;
  });

  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const popoverRef = React.useRef<HTMLDivElement | null>(null);

  const handleClose = React.useCallback(() => {
    setOpen(false);
  }, []);

  const coords = useFloatingPopoverPosition(
    open,
    triggerRef,
    popoverRef,
    align,
    292,
    356,
    handleClose
  );

  usePopoverDismiss(open, triggerRef, popoverRef, handleClose);

  const todayYmd = open ? getDhakaTodayYmd() : "";
  const isTodayBlocked = open ? isDateDisabled(todayYmd, min, max) : false;

  const minAllowedYear = React.useMemo(() => {
    const minParsed = parseYmd(min);
    return minParsed ? Math.min(DEFAULT_MIN_YEAR, minParsed.year) : DEFAULT_MIN_YEAR;
  }, [min]);

  const maxAllowedYear = React.useMemo(() => {
    const maxParsed = parseYmd(max);
    return maxParsed ? Math.max(DEFAULT_MAX_YEAR, maxParsed.year) : DEFAULT_MAX_YEAR;
  }, [max]);

  const handleToggleOpen = () => {
    if (disabled) return;
    if (!open) {
      const anchor = parsedSelected ?? parseYmd(getDhakaTodayYmd());
      if (anchor) {
        setViewYear(anchor.year);
        setViewMonth(anchor.month);
        setYearPageStart(
          Math.max(
            minAllowedYear,
            Math.floor(anchor.year / YEARS_PER_PAGE) * YEARS_PER_PAGE
          )
        );
      }
      setViewMode("days");
    }
    setOpen((prev) => !prev);
  };

  const handleSelectDay = (ymd: string) => {
    if (isDateDisabled(ymd, min, max)) return;
    onChange(ymd);
    setOpen(false);
  };

  const handleSelectToday = () => {
    const today = getDhakaTodayYmd();
    if (isDateDisabled(today, min, max)) return;
    onChange(today);
    setOpen(false);
  };

  const handleClear = (event?: React.MouseEvent) => {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    if (disabled) return;
    onChange("");
    setOpen(false);
  };

  const stepMonth = (delta: number) => {
    let nextMonth = viewMonth + delta;
    let nextYear = viewYear;
    if (nextMonth < 1) {
      nextMonth = 12;
      nextYear -= 1;
    } else if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }
    if (nextYear < minAllowedYear || nextYear > maxAllowedYear) return;
    setViewYear(nextYear);
    setViewMonth(nextMonth);
  };

  const stepYear = (delta: number) => {
    const nextYear = viewYear + delta;
    if (nextYear < minAllowedYear || nextYear > maxAllowedYear) return;
    setViewYear(nextYear);
  };

  const stepYearPage = (delta: number) => {
    const nextStart = yearPageStart + delta * YEARS_PER_PAGE;
    if (nextStart + YEARS_PER_PAGE - 1 < minAllowedYear) return;
    if (nextStart > maxAllowedYear) return;
    setYearPageStart(nextStart);
  };

  const dayCells = React.useMemo(
    () => (open && viewMode === "days" ? buildCalendarGrid(viewYear, viewMonth) : []),
    [open, viewMode, viewYear, viewMonth]
  );

  const yearGrid = React.useMemo(() => {
    const years: number[] = [];
    for (let i = 0; i < YEARS_PER_PAGE; i++) {
      const y = yearPageStart + i;
      if (y >= minAllowedYear && y <= maxAllowedYear) {
        years.push(y);
      }
    }
    return years;
  }, [yearPageStart, minAllowedYear, maxAllowedYear]);

  const showClearIcon = clearable && Boolean(displayValue) && !disabled;

  return (
    <div className="relative w-full min-w-0">
      {/* Hidden input preserves form name & native required semantics when applicable */}
      {(name || required) && (
        <input
          type="text"
          name={name}
          value={value}
          required={required}
          readOnly
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only pointer-events-none"
        />
      )}

      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={handleToggleOpen}
        className={cn(
          "flex w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-white text-left text-slate-800 shadow-2xs transition-all hover:border-blue-300/90 hover:bg-slate-50/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/25 focus-visible:border-blue-500 disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer",
          size === "sm" ? "h-9 px-2.5 text-xs" : "h-10 px-3 text-sm",
          showClearIcon && (size === "sm" ? "pr-12" : "pr-13"),
          open && "border-blue-500 ring-2 ring-blue-500/20",
          className
        )}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <Calendar
            className={cn(
              "shrink-0 text-blue-600/80",
              size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"
            )}
          />
          <span
            className={cn(
              "truncate font-tabular",
              displayValue ? "font-medium text-slate-800" : "text-slate-400"
            )}
          >
            {displayValue ?? placeholder}
          </span>
        </span>

        <ChevronDown
          className={cn(
            "h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150",
            open && "rotate-180 text-blue-600"
          )}
        />
      </button>

      {showClearIcon && (
        <button
          type="button"
          aria-label="Clear date"
          onClick={handleClear}
          className={cn(
            "absolute top-1/2 -translate-y-1/2 flex h-5 w-5 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer",
            size === "sm" ? "right-7" : "right-8"
          )}
        >
          <X className="h-3 w-3" />
        </button>
      )}

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Calendar date picker"
            onMouseDown={(e) => {
              // Keeps focus cleanly inside trigger/Dialog FocusScope while letting all clicks fire
              e.preventDefault();
            }}
            style={{
              position: "fixed",
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              width: `${coords.width}px`,
              pointerEvents: "auto",
              visibility: coords.ready ? "visible" : "hidden",
            }}
            className="z-[80] select-none rounded-2xl border border-slate-200/90 bg-white/98 p-3.5 shadow-[0_20px_48px_-12px_rgba(15,23,42,0.22)] ring-1 ring-slate-900/5 backdrop-blur-xl"
          >
            {/* Header Navigation Row */}
            <div className="mb-3 flex items-center justify-between gap-1">
              <button
                type="button"
                aria-label={
                  viewMode === "days"
                    ? "Previous month"
                    : viewMode === "months"
                    ? "Previous year"
                    : "Previous years"
                }
                onClick={() => {
                  if (viewMode === "days") stepMonth(-1);
                  else if (viewMode === "months") stepYear(-1);
                  else stepYearPage(-1);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-blue-50 hover:text-[#0B46B8] cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <div className="flex items-center gap-1">
                {viewMode === "years" ? (
                  <button
                    type="button"
                    onClick={() => setViewMode("days")}
                    className="rounded-lg px-2.5 py-1 text-xs font-bold tracking-tight text-slate-800 transition-colors hover:bg-blue-50 hover:text-[#0B46B8] font-tabular cursor-pointer"
                  >
                    {yearGrid[0] ?? yearPageStart} –{" "}
                    {yearGrid[yearGrid.length - 1] ?? yearPageStart + YEARS_PER_PAGE - 1}
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setViewMode((prev) =>
                          prev === "months" ? "days" : "months"
                        )
                      }
                      className={cn(
                        "rounded-lg px-2 py-1 text-xs font-bold tracking-tight transition-colors cursor-pointer",
                        viewMode === "months"
                          ? "bg-blue-50 text-[#0B46B8]"
                          : "text-slate-900 hover:bg-blue-50 hover:text-[#0B46B8]"
                      )}
                    >
                      {MONTH_LONG[viewMonth - 1]}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setYearPageStart(
                          Math.max(
                            minAllowedYear,
                            Math.floor(viewYear / YEARS_PER_PAGE) * YEARS_PER_PAGE
                          )
                        );
                        setViewMode("years");
                      }}
                      className="rounded-lg px-2 py-1 text-xs font-bold tracking-tight text-slate-700 transition-colors hover:bg-blue-50 hover:text-[#0B46B8] font-tabular cursor-pointer"
                    >
                      {viewYear}
                    </button>
                  </>
                )}
              </div>

              <button
                type="button"
                aria-label={
                  viewMode === "days"
                    ? "Next month"
                    : viewMode === "months"
                    ? "Next year"
                    : "Next years"
                }
                onClick={() => {
                  if (viewMode === "days") stepMonth(1);
                  else if (viewMode === "months") stepYear(1);
                  else stepYearPage(1);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-blue-50 hover:text-[#0B46B8] cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* View 1: Day Grid */}
            {viewMode === "days" && (
              <>
                <div className="mb-1.5 grid grid-cols-7 gap-1 text-center">
                  {WEEKDAYS.map((wd) => (
                    <div
                      key={wd}
                      className="flex h-7 items-center justify-center text-[11px] font-semibold uppercase tracking-wide text-slate-400"
                    >
                      {wd}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1">
                  {dayCells.map((cell) => {
                    const isSelected = value === cell.ymd;
                    const isToday = todayYmd === cell.ymd;
                    const isDisabled = isDateDisabled(cell.ymd, min, max);

                    return (
                      <button
                        key={cell.ymd}
                        type="button"
                        disabled={isDisabled}
                        onClick={() => handleSelectDay(cell.ymd)}
                        className={cn(
                          "mx-auto flex h-8 w-8 items-center justify-center rounded-lg text-xs font-medium font-tabular transition-all cursor-pointer",
                          isSelected
                            ? "bg-gradient-to-br from-[#0B5CE5] to-[#1D7BFF] font-semibold text-white shadow-sm shadow-blue-600/30"
                            : isToday
                            ? "bg-blue-50/70 font-semibold text-blue-700 ring-1 ring-blue-500/50 hover:bg-blue-100/80"
                            : cell.inCurrentMonth
                            ? "text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                            : "text-slate-300 hover:bg-slate-50 hover:text-slate-500",
                          isDisabled &&
                            "pointer-events-none cursor-not-allowed opacity-35"
                        )}
                      >
                        {cell.day}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {/* View 2: 3x4 Month Picker Grid */}
            {viewMode === "months" && (
              <div className="grid grid-cols-3 gap-1.5 py-1">
                {MONTH_SHORT.map((label, idx) => {
                  const monthNum = idx + 1;
                  const isCurrentSelected =
                    parsedSelected?.year === viewYear &&
                    parsedSelected?.month === monthNum;
                  const isViewingMonth = viewMonth === monthNum;
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => {
                        setViewMonth(monthNum);
                        setViewMode("days");
                      }}
                      className={cn(
                        "flex h-9 items-center justify-center rounded-xl text-xs font-semibold transition-all cursor-pointer",
                        isCurrentSelected
                          ? "bg-gradient-to-br from-[#0B5CE5] to-[#1D7BFF] text-white shadow-sm shadow-blue-600/30"
                          : isViewingMonth
                          ? "bg-blue-50 text-blue-700 ring-1 ring-blue-500/40"
                          : "text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                      )}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* View 3: 3x4 Year Picker Grid (1990-2040) */}
            {viewMode === "years" && (
              <div className="grid grid-cols-3 gap-1.5 py-1">
                {yearGrid.map((yr) => {
                  const isCurrentSelected = parsedSelected?.year === yr;
                  const isViewingYear = viewYear === yr;
                  return (
                    <button
                      key={yr}
                      type="button"
                      onClick={() => {
                        setViewYear(yr);
                        setViewMode("months");
                      }}
                      className={cn(
                        "flex h-9 items-center justify-center rounded-xl text-xs font-semibold font-tabular transition-all cursor-pointer",
                        isCurrentSelected
                          ? "bg-gradient-to-br from-[#0B5CE5] to-[#1D7BFF] text-white shadow-sm shadow-blue-600/30"
                          : isViewingYear
                          ? "bg-blue-50 text-blue-700 ring-1 ring-blue-500/40"
                          : "text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                      )}
                    >
                      {yr}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Compact Footer Bar */}
            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
              <button
                type="button"
                disabled={isTodayBlocked}
                onClick={handleSelectToday}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-xs font-semibold text-[#0B46B8] transition-colors hover:bg-blue-50 cursor-pointer",
                  isTodayBlocked &&
                    "pointer-events-none cursor-not-allowed opacity-40"
                )}
              >
                Today
              </button>

              {clearable ? (
                <button
                  type="button"
                  disabled={!value}
                  onClick={() => handleClear()}
                  className={cn(
                    "rounded-lg px-2.5 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 cursor-pointer",
                    !value && "pointer-events-none opacity-40"
                  )}
                >
                  Clear
                </button>
              ) : (
                <span className="text-[10px] font-medium text-slate-400 font-tabular">
                  {formatDisplayDate(todayYmd)}
                </span>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

// ============================================================================
// 2. MonthPicker (YYYY-MM Contract, MMM YYYY Display)
// ============================================================================

export interface MonthPickerProps {
  id?: string;
  name?: string;
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  clearable?: boolean;
  min?: string; // YYYY-MM
  max?: string; // YYYY-MM
  size?: "default" | "sm";
  align?: "start" | "end";
  className?: string;
  "aria-label"?: string;
}

export function MonthPicker({
  id,
  name,
  value,
  onChange,
  placeholder = "Select month",
  disabled = false,
  required = false,
  clearable = false,
  min,
  max,
  size = "default",
  align = "start",
  className,
  "aria-label": ariaLabel,
}: MonthPickerProps) {
  const [open, setOpen] = React.useState(false);

  const parsedSelected = React.useMemo(() => parseYm(value), [value]);
  const displayValue = React.useMemo(() => formatDisplayMonth(value), [value]);

  const [viewYear, setViewYear] = React.useState<number>(() => {
    if (parsedSelected) return parsedSelected.year;
    return Number.parseInt(getDhakaTodayYmd().slice(0, 4), 10);
  });

  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const popoverRef = React.useRef<HTMLDivElement | null>(null);

  const handleClose = React.useCallback(() => {
    setOpen(false);
  }, []);

  const coords = useFloatingPopoverPosition(
    open,
    triggerRef,
    popoverRef,
    align,
    276,
    256,
    handleClose
  );

  usePopoverDismiss(open, triggerRef, popoverRef, handleClose);

  const currentDhakaYm = open ? getDhakaTodayYmd().slice(0, 7) : "";
  const isCurrentMonthBlocked = open
    ? isMonthDisabled(currentDhakaYm, min, max)
    : false;

  const handleToggleOpen = () => {
    if (disabled) return;
    if (!open) {
      const anchorYear = parsedSelected
        ? parsedSelected.year
        : Number.parseInt(getDhakaTodayYmd().slice(0, 4), 10);
      setViewYear(anchorYear);
    }
    setOpen((prev) => !prev);
  };

  const handleSelectMonth = (monthNum: number) => {
    const nextYm = formatYm(viewYear, monthNum);
    if (isMonthDisabled(nextYm, min, max)) return;
    onChange(nextYm);
    setOpen(false);
  };

  const handleSelectThisMonth = () => {
    const ym = getDhakaTodayYmd().slice(0, 7);
    if (isMonthDisabled(ym, min, max)) return;
    onChange(ym);
    setOpen(false);
  };

  const handleClear = (event?: React.MouseEvent) => {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    if (disabled) return;
    onChange("");
    setOpen(false);
  };

  const showClearIcon = clearable && Boolean(displayValue) && !disabled;

  return (
    <div className="relative w-full min-w-0">
      {(name || required) && (
        <input
          type="text"
          name={name}
          value={value}
          required={required}
          readOnly
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only pointer-events-none"
        />
      )}

      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={handleToggleOpen}
        className={cn(
          "flex w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-white text-left text-slate-800 shadow-2xs transition-all hover:border-blue-300/90 hover:bg-slate-50/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/25 focus-visible:border-blue-500 disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer",
          size === "sm" ? "h-9 px-2.5 text-xs" : "h-10 px-3 text-sm",
          showClearIcon && (size === "sm" ? "pr-12" : "pr-13"),
          open && "border-blue-500 ring-2 ring-blue-500/20",
          className
        )}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <Calendar
            className={cn(
              "shrink-0 text-blue-600/80",
              size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"
            )}
          />
          <span
            className={cn(
              "truncate font-tabular",
              displayValue ? "font-medium text-slate-800" : "text-slate-400"
            )}
          >
            {displayValue ?? placeholder}
          </span>
        </span>

        <ChevronDown
          className={cn(
            "h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150",
            open && "rotate-180 text-blue-600"
          )}
        />
      </button>

      {showClearIcon && (
        <button
          type="button"
          aria-label="Clear month"
          onClick={handleClear}
          className={cn(
            "absolute top-1/2 -translate-y-1/2 flex h-5 w-5 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer",
            size === "sm" ? "right-7" : "right-8"
          )}
        >
          <X className="h-3 w-3" />
        </button>
      )}

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Month picker"
            onMouseDown={(e) => {
              e.preventDefault();
            }}
            style={{
              position: "fixed",
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              width: `${coords.width}px`,
              pointerEvents: "auto",
              visibility: coords.ready ? "visible" : "hidden",
            }}
            className="z-[80] select-none rounded-2xl border border-slate-200/90 bg-white/98 p-3.5 shadow-[0_20px_48px_-12px_rgba(15,23,42,0.22)] ring-1 ring-slate-900/5 backdrop-blur-xl"
          >
            {/* Year Navigation Row */}
            <div className="mb-3 flex items-center justify-between gap-2">
              <button
                type="button"
                aria-label="Previous year"
                onClick={() =>
                  setViewYear((y) => Math.max(DEFAULT_MIN_YEAR, y - 1))
                }
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-blue-50 hover:text-[#0B46B8] cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <span className="text-sm font-bold tracking-tight text-slate-900 font-tabular">
                {viewYear}
              </span>

              <button
                type="button"
                aria-label="Next year"
                onClick={() =>
                  setViewYear((y) => Math.min(DEFAULT_MAX_YEAR, y + 1))
                }
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-blue-50 hover:text-[#0B46B8] cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* 3x4 Month Grid */}
            <div className="grid grid-cols-3 gap-1.5">
              {MONTH_SHORT.map((label, idx) => {
                const monthNum = idx + 1;
                const ym = formatYm(viewYear, monthNum);
                const isSelected = value === ym;
                const isCurrentMonth = currentDhakaYm === ym;
                const isDisabled = isMonthDisabled(ym, min, max);

                return (
                  <button
                    key={label}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => handleSelectMonth(monthNum)}
                    className={cn(
                      "flex h-9 items-center justify-center rounded-xl text-xs font-semibold transition-all cursor-pointer",
                      isSelected
                        ? "bg-gradient-to-br from-[#0B5CE5] to-[#1D7BFF] text-white shadow-sm shadow-blue-600/30"
                        : isCurrentMonth
                        ? "bg-blue-50/70 text-blue-700 ring-1 ring-blue-500/50 hover:bg-blue-100/80"
                        : "text-slate-700 hover:bg-blue-50 hover:text-blue-700",
                      isDisabled &&
                        "pointer-events-none cursor-not-allowed opacity-35"
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {/* Compact Footer Bar */}
            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
              <button
                type="button"
                disabled={isCurrentMonthBlocked}
                onClick={handleSelectThisMonth}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-xs font-semibold text-[#0B46B8] transition-colors hover:bg-blue-50 cursor-pointer",
                  isCurrentMonthBlocked &&
                    "pointer-events-none cursor-not-allowed opacity-40"
                )}
              >
                This Month
              </button>

              {clearable ? (
                <button
                  type="button"
                  disabled={!value}
                  onClick={() => handleClear()}
                  className={cn(
                    "rounded-lg px-2.5 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 cursor-pointer",
                    !value && "pointer-events-none opacity-40"
                  )}
                >
                  Clear
                </button>
              ) : (
                <span className="text-[10px] font-medium text-slate-400 font-tabular">
                  {formatDisplayMonth(currentDhakaYm)}
                </span>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
