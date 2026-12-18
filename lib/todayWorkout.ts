import type { Program, ScheduleMove, WorkoutDay } from "./types";

export const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

/** `YYYY-MM-DD` in the local (wall-clock) calendar — what the user sees. */
export function localDateKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

/** Weekday (0=Sun … 6=Sat) encoded in a `YYYY-MM-DD` key. */
export function dayOfWeekOf(dateKey: string): number {
  return new Date(`${dateKey}T00:00:00Z`).getUTCDay();
}

/** Shifts a `YYYY-MM-DD` key by whole days. */
export function addDays(dateKey: string, days: number): string {
  const d = new Date(`${dateKey}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Short label like `Sat, Dec 19`. */
export function shortDateLabel(dateKey: string): string {
  const d = new Date(`${dateKey}T00:00:00Z`);
  const day = DAY_NAMES[d.getUTCDay()]?.slice(0, 3) ?? "";
  const month = d.toLocaleDateString(undefined, { month: "short", timeZone: "UTC" });
  return `${day}, ${month} ${d.getUTCDate()}`;
}

export function movesFor(program?: Program): ScheduleMove[] {
  return program?.scheduleMoves ?? [];
}

/** The move that brings another routine onto `dateKey`, if any. */
export function incomingMove(program: Program | undefined, dateKey: string) {
  return movesFor(program).find((m) => m.to === dateKey);
}

/** The move that takes `dateKey`'s own routine elsewhere, if any. */
export function outgoingMove(program: Program | undefined, dateKey: string) {
  return movesFor(program).find((m) => m.from === dateKey);
}

/**
 * The workout that runs on `dateKey`, moves applied:
 *  - a date receiving a move runs the routine of the date it came from,
 *  - a date whose routine moved away runs nothing that day,
 *  - an incoming move wins over an outgoing one, so a swap works both ways.
 * Without moves this is the plain day-of-week lookup.
 */
export function resolveWorkoutForDate(
  program: Program | undefined,
  dateKey: string
): WorkoutDay | undefined {
  const days = program?.workoutDays;
  if (!days?.length) return undefined;

  const incoming = incomingMove(program, dateKey);
  if (incoming) return days.find((d) => d.dayOfWeek === dayOfWeekOf(incoming.from));
  if (outgoingMove(program, dateKey)) return undefined; // moved away / skipped
  return days.find((d) => d.dayOfWeek === dayOfWeekOf(dateKey));
}

export function getTodaysWorkout(program?: Program): WorkoutDay | undefined {
  return resolveWorkoutForDate(program, localDateKey());
}

export function todayName(dow?: number): string {
  return DAY_NAMES[dow ?? new Date().getDay()] ?? "Today";
}

export function sortWorkoutDays(days: WorkoutDay[]): WorkoutDay[] {
  const weekStart = 6; // Saturday
  return [...days].sort(
    (a, b) => ((a.dayOfWeek - weekStart + 7) % 7) - ((b.dayOfWeek - weekStart + 7) % 7)
  );
}

/**
 * The routine's home date: the nearest occurrence of `dow` to `dateKey`.
 * Two weekdays are never more than 3 days apart, so this is always found —
 * "this week's Sunday" is picked for a Saturday.
 */
export function occurrenceOf(dow: number, dateKey: string): string {
  for (const offset of [1, -1, 2, -2, 3, -3]) {
    const candidate = addDays(dateKey, offset);
    if (dayOfWeekOf(candidate) === dow) return candidate;
  }
  return addDays(dateKey, 1); // unreachable: every weekday occurs within 3 days
}

export type ScheduleSlot = {
  date: string;
  /** Routine actually running that day — undefined means rest. */
  day: WorkoutDay | undefined;
  /** What would run there with no moves. */
  defaultDay: WorkoutDay | undefined;
  /** True when no move touches this date (it matches the normal schedule). */
  isDefault: boolean;
  movedFrom?: string;
  movedTo?: string | null;
};

/** One row per day of the upcoming schedule, moves applied. */
export function buildSchedule(program: Program | undefined, start: string, count: number): ScheduleSlot[] {
  const slots: ScheduleSlot[] = [];
  for (let i = 0; i < count; i++) {
    const date = addDays(start, i);
    const defaultDow = dayOfWeekOf(date);
    const defaultDay = program?.workoutDays?.find((d) => d.dayOfWeek === defaultDow);
    const incoming = incomingMove(program, date);
    const outgoing = outgoingMove(program, date);
    slots.push({
      date,
      day: resolveWorkoutForDate(program, date),
      defaultDay,
      isDefault: !incoming && !outgoing,
      movedFrom: incoming?.from,
      movedTo: outgoing ? outgoing.to : undefined,
    });
  }
  return slots;
}

/**
 * New `scheduleMoves` after assigning `targetDow` (null = rest) to `date`.
 * Everything touching that date is rebuilt, so picking another routine swaps
 * the two dates and picking the normal one undoes the change completely.
 */
export function applyAssignment(
  program: Program | undefined,
  date: string,
  targetDow: number | null
): ScheduleMove[] {
  const moves = movesFor(program);
  const defaultDow = dayOfWeekOf(date);
  const defaultDay = program?.workoutDays?.find((d) => d.dayOfWeek === defaultDow);
  const source =
    targetDow === null || targetDow === defaultDow ? null : occurrenceOf(targetDow, date);

  // Drop: this date's routine leaving, any routine arriving here, and the old
  // home of the routine being placed (a routine runs in exactly one place).
  let kept = moves.filter(
    (m) => m.from !== date && m.to !== date && (source === null || m.from !== source)
  );

  if (targetDow === null) {
    // Rest: send anything arriving home and skip this date's own routine.
    if (defaultDay) kept = [...kept, { from: date, to: null }];
    return kept;
  }

  if (targetDow === defaultDow) {
    // Back to the normal schedule for this date.
    return kept;
  }

  kept = [...kept, { from: source!, to: date }];
  // Swap: the date's own routine takes the slot the placed one just left.
  if (defaultDay) kept = [...kept, { from: date, to: source! }];
  return kept;
}
