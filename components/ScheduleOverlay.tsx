"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import {
  IconCalendar,
  IconChevronLeft,
  IconChevronRight,
  IconCircleCheck,
  IconList,
  IconX,
} from "@tabler/icons-react";
import { api, queryKeys, useApiInvalidations } from "@/lib/api";
import { Program } from "@/lib/types";
import {
  DAY_NAMES,
  ScheduleSlot,
  addDays,
  applyAssignment,
  buildSchedule,
  dayOfWeekOf,
  localDateKey,
  shortDateLabel,
  sortWorkoutDays,
} from "@/lib/todayWorkout";

/** The app's week runs Saturday → Friday (same as sortWorkoutDays). */
const WEEK_HEADERS = [6, 0, 1, 2, 3, 4, 5].map((d) => DAY_NAMES[d].slice(0, 3));
const MONTH_NAMES = [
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
];
const LIST_DAYS = 28;

/** 6 weeks × 7 days covering `month` (0-11), padded to whole weeks. */
function buildMonthGrid(year: number, month: number) {
  const first = localDateKey(new Date(year, month, 1));
  const pad = (dayOfWeekOf(first) - 6 + 7) % 7; // week starts on Saturday
  const start = addDays(first, -pad);
  const prefix = `${year}-${String(month + 1).padStart(2, "0")}`;
  return Array.from({ length: 42 }, (_, i) => {
    const date = addDays(start, i);
    return { date, inMonth: date.slice(0, 7) === prefix };
  });
}

/** One-line state of a date, used in the day sheet. */
function currentNote(slot: ScheduleSlot): string {
  const name = slot.day && !slot.day.isRestDay ? slot.day.dayLabel : "No workout";
  if (slot.isDefault) return `${name} · normal`;
  if (slot.movedFrom) return `${name} · moved from ${shortDateLabel(slot.movedFrom)}`;
  if (slot.movedTo === null) return `${name} · this date skipped`;
  if (slot.movedTo) return `${name} · moved to ${shortDateLabel(slot.movedTo)}`;
  return `${name} · routine moved away`;
}

/** Two-line state for a list row. */
function slotNote(slot: ScheduleSlot): string {
  if (slot.isDefault) {
    return slot.defaultDay && !slot.defaultDay.isRestDay
      ? `${slot.defaultDay.exercises.length} exercises${
          slot.defaultDay.category ? ` · ${slot.defaultDay.category}` : ""
        }`
      : "No workout";
  }
  if (slot.movedFrom) return `moved from ${shortDateLabel(slot.movedFrom)}`;
  if (slot.movedTo === null) return "Skipped this date";
  if (slot.movedTo) return `moved to ${shortDateLabel(slot.movedTo)}`;
  return "Routine moved away";
}

export default function ScheduleOverlay({
  program: fallback,
  onClose,
}: {
  program: Program;
  onClose: () => void;
}) {
  const programId = fallback.id;
  const { invalidate } = useApiInvalidations();
  const [view, setView] = useState<"calendar" | "list">("calendar");
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [selected, setSelected] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const today = localDateKey();

  // The prop goes stale after the first save — re-read the program from the
  // cache so consecutive moves build on each other.
  const { data } = useQuery<{ myWorkouts: Program[] }>({
    queryKey: queryKeys.programs,
    queryFn: () => api.get<{ myWorkouts: Program[] }>("/api/programs"),
  });
  const program = useMemo(
    () => data?.myWorkouts?.find((p) => p.id === programId) ?? fallback,
    [data, programId, fallback]
  );

  // Lock page scroll and allow Esc while the overlay is open.
  useEffect(() => {
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const grid = useMemo(() => buildMonthGrid(cursor.year, cursor.month), [cursor]);
  const monthSlots = useMemo(
    () => buildSchedule(program, grid[0].date, grid.length),
    [program, grid]
  );
  const listSlots = useMemo(
    () => buildSchedule(program, today, LIST_DAYS),
    [program, today]
  );
  const slots = view === "calendar" ? monthSlots : listSlots;
  const selectedSlot = selected ? slots.find((s) => s.date === selected) : undefined;
  const nowKey = `${cursor.year}-${String(cursor.month + 1).padStart(2, "0")}`;
  const isCurrentMonth = today.slice(0, 7) === nowKey;

  const stepMonth = (delta: number) => {
    setCursor(({ year, month }) => {
      const next = month + delta;
      return {
        year: year + Math.floor(next / 12),
        month: ((next % 12) + 12) % 12,
      };
    });
  };

  const save = async (date: string, targetDow: number | null) => {
    setSaving(true);
    try {
      await api.put(`/api/programs/${program.id}`, {
        scheduleMoves: applyAssignment(program, date, targetDow),
      });
      await invalidate(queryKeys.programs, queryKeys.activeProgram);
      setSelected(null);
    } finally {
      setSaving(false);
    }
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex flex-col bg-rubber">
      {/* Header */}
      <div className="shrink-0 px-5 pt-4">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-[11px] uppercase tracking-wide text-chalk-faint">
              Schedule
            </p>
            <p className="truncate font-display text-lg font-semibold text-chalk">
              {program.name}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close schedule"
            className="rounded-md p-1.5 text-chalk-faint hover:text-chalk"
          >
            <IconX size={20} />
          </button>
        </div>

        <div className="mb-3 flex gap-1 rounded-[10px] bg-rubber-2 p-1">
          {(
            [
              { key: "calendar", label: "Calendar", icon: <IconCalendar size={14} /> },
              { key: "list", label: "List", icon: <IconList size={14} /> },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              onClick={() => setView(tab.key)}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors ${
                view === tab.key ? "bg-plate-red text-white" : "text-chalk-faint"
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Body */}
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-8">
        {view === "calendar" ? (
          <>
            <div className="mb-2.5 flex items-center justify-between">
              <button
                onClick={() => stepMonth(-1)}
                aria-label="Previous month"
                className="rounded-md p-1.5 text-chalk-faint hover:text-chalk"
              >
                <IconChevronLeft size={18} />
              </button>
              <p className="font-mono text-[13px] font-semibold text-chalk">
                {MONTH_NAMES[cursor.month]} {cursor.year}
              </p>
              <button
                onClick={() => stepMonth(1)}
                aria-label="Next month"
                className="rounded-md p-1.5 text-chalk-faint hover:text-chalk"
              >
                <IconChevronRight size={18} />
              </button>
            </div>

            <div className="mb-1.5 grid grid-cols-7 gap-1">
              {WEEK_HEADERS.map((h, i) => (
                <p
                  key={`${h}-${i}`}
                  className="text-center font-mono text-[9px] font-bold uppercase text-chalk-faint"
                >
                  {h}
                </p>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {grid.map((cell, i) => {
                const slot = monthSlots[i];
                const runs = !!slot.day && !slot.day.isRestDay;
                const moved = runs && !slot.isDefault;
                const isToday = cell.date === today;
                return (
                  <button
                    key={cell.date}
                    onClick={() => setSelected(cell.date)}
                    aria-label={`${shortDateLabel(cell.date)} — ${currentNote(slot)}`}
                    className={`relative flex h-[52px] flex-col items-center rounded-lg bg-rubber-2 pt-1.5 ${
                      cell.inMonth ? "" : "opacity-35"
                    } ${isToday ? "ring-1 ring-plate-green" : ""}`}
                  >
                    <span
                      className={`font-mono text-[11px] font-bold ${
                        isToday ? "text-plate-green" : "text-chalk"
                      }`}
                    >
                      {Number(cell.date.slice(8))}
                    </span>
                    <span
                      className={`mt-0.5 w-full truncate px-1 text-center text-[9px] font-semibold ${
                        !runs
                          ? "text-chalk-faint"
                          : moved
                            ? "text-plate-yellow"
                            : "text-plate-green"
                      }`}
                    >
                      {runs && slot.day ? slot.day.dayLabel : ""}
                    </span>
                    {moved && (
                      <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-plate-yellow" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 font-mono text-[10px] text-chalk-faint">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-plate-green" /> Workout
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-plate-yellow" /> Moved
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-rubber" /> Rest
              </span>
            </div>

            {!isCurrentMonth && (
              <button
                onClick={() => {
                  const now = new Date();
                  setCursor({ year: now.getFullYear(), month: now.getMonth() });
                }}
                className="mt-3 w-full rounded-[10px] border border-rubber-2 py-2.5 text-xs font-semibold text-chalk-dim"
              >
                Back to today
              </button>
            )}
          </>
        ) : (
          <div className="flex flex-col gap-1.5">
            {listSlots.map((slot) => {
              const isToday = slot.date === today;
              const runs = !!slot.day && !slot.day.isRestDay;
              return (
                <button
                  key={slot.date}
                  onClick={() => setSelected(slot.date)}
                  className="flex items-center gap-2.5 rounded-[10px] bg-rubber-2 px-2.5 py-2 text-left"
                >
                  <span className="flex w-10 shrink-0 flex-col items-center rounded-lg bg-rubber py-1">
                    <span
                      className={`font-mono text-[9px] font-bold uppercase ${
                        isToday ? "text-plate-green" : "text-chalk-faint"
                      }`}
                    >
                      {(DAY_NAMES[dayOfWeekOf(slot.date)] ?? "").slice(0, 3)}
                    </span>
                    <span className="font-mono text-[12px] font-bold text-chalk">
                      {slot.date.slice(8)}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-medium text-chalk">
                        {runs && slot.day ? slot.day.dayLabel : "Rest"}
                      </span>
                      {isToday && (
                        <span className="rounded-full bg-plate-green px-1.5 py-px text-[9px] font-bold uppercase tracking-wide text-white">
                          Today
                        </span>
                      )}
                    </span>
                    <span
                      className={`mt-0.5 block truncate font-mono text-[10px] ${
                        slot.isDefault ? "text-chalk-faint" : "text-plate-yellow"
                      }`}
                    >
                      {slotNote(slot)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Day sheet */}
      {selected && selectedSlot && (
        <div
          className="fixed inset-0 z-10 flex items-end justify-center bg-black/55"
          onClick={() => setSelected(null)}
        >
          <div
            className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-rubber px-5 pb-8 pt-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-display text-lg font-semibold text-chalk">
                  {shortDateLabel(selected)}
                </p>
                <p className="mt-0.5 truncate font-mono text-[11px] text-chalk-faint">
                  {currentNote(selectedSlot)}
                </p>
              </div>
              <button
                onClick={() => setSelected(null)}
                aria-label="Close"
                className="rounded-md p-1 text-chalk-faint"
              >
                <IconX size={18} />
              </button>
            </div>
            <ScheduleDayOptions
              program={program}
              slot={selectedSlot}
              saving={saving}
              onPick={(targetDow) => save(selected, targetDow)}
            />
          </div>
        </div>
      )}
    </div>,
    document.body
  );
}

/** Picker for one date: normal schedule, any routine, or rest. */
function ScheduleDayOptions({
  program,
  slot,
  saving,
  onPick,
}: {
  program: Program;
  slot: ScheduleSlot;
  saving: boolean;
  onPick: (targetDow: number | null) => void;
}) {
  const defaultDow = dayOfWeekOf(slot.date);
  const running = slot.day && !slot.day.isRestDay ? slot.day : null;
  const currentKey = running
    ? `day-${running.dayOfWeek}`
    : slot.isDefault
      ? "normal"
      : slot.movedTo === null
        ? "rest"
        : "";

  const options: { key: string; target: number | null; label: string; sub: string }[] = [
    {
      key: "normal",
      target: defaultDow,
      label: "Normal schedule",
      sub:
        slot.defaultDay && !slot.defaultDay.isRestDay
          ? `${slot.defaultDay.dayLabel} · ${DAY_NAMES[defaultDow] ?? ""}`
          : `No workout · ${DAY_NAMES[defaultDow] ?? ""}`,
    },
    ...sortWorkoutDays(program.workoutDays ?? [])
      .filter((d) => !d.isRestDay)
      .map((d) => ({
        key: `day-${d.dayOfWeek}`,
        target: d.dayOfWeek,
        label: d.dayLabel,
        sub: `${DAY_NAMES[d.dayOfWeek] ?? ""} · ${d.exercises.length} exercises${
          d.category ? ` · ${d.category}` : ""
        }`,
      })),
  ];

  if ((slot.defaultDay && !slot.defaultDay.isRestDay) || (!slot.isDefault && !slot.day)) {
    options.push({
      key: "rest",
      target: null,
      label: "Rest — no workout",
      sub: "Skip this date only",
    });
  }

  return (
    <div className="flex flex-col gap-1.5">
      <p className="mb-1.5 text-[11px] font-mono leading-relaxed text-chalk-faint">
        Only this date changes — the routine itself and every other week stay as planned.
      </p>
      {options.map((opt) => {
        const selected = opt.key === currentKey;
        return (
          <button
            key={opt.key}
            disabled={saving}
            onClick={() => onPick(opt.target)}
            className={`flex items-center justify-between gap-3 rounded-[10px] px-3.5 py-3 text-left active:scale-[0.99] disabled:opacity-60 ${
              selected ? "bg-plate-red text-white" : "bg-rubber-2 text-chalk"
            }`}
          >
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{opt.label}</span>
              <span
                className={`mt-0.5 block truncate font-mono text-[11px] ${
                  selected ? "text-white/70" : "text-chalk-faint"
                }`}
              >
                {opt.sub}
              </span>
            </span>
            {selected && <IconCircleCheck size={16} className="shrink-0" />}
          </button>
        );
      })}
    </div>
  );
}
