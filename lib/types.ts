export type ExerciseType = "single" | "superset" | "giant-set";

export type ExerciseUnit = "reps" | "time";

export type PlannedExercise = {
  id: string;
  name: string;
  muscleGroup: string;
  type: ExerciseType;
  groupId: string | null;
  groupLabel?: string;
  unit: ExerciseUnit;
  sets: number;
  reps: number;
  duration: number;
  weight: number;
  isFreeWeight?: boolean;
  restBetweenSets: number;
  restBetweenReps: number;
  notes?: string;
};

export type WorkoutDay = {
  dayLabel: string;
  category?: string;
  dayOfWeek: number;
  isRestDay: boolean;
  exercises: PlannedExercise[];
};

/**
 * One-off schedule change: the routine that belongs to `from` runs on `to`
 * instead (nowhere when `to` is null). Only that single occurrence moves —
 * the routine itself is untouched and next week is back to normal.
 *
 * e.g. "next week Saturday does Sunday's workout":
 *   { from: "2026-12-20", to: "2026-12-19" }
 */
export type ScheduleMove = {
  from: string; // YYYY-MM-DD the routine belongs to
  to: string | null; // YYYY-MM-DD it runs instead; null = skip this one
};

export type Program = {
  id: string;
  name: string;
  description: string;
  daysPerWeek: number;
  isOwn?: boolean;
  isActive?: boolean;
  workoutDays?: WorkoutDay[];
  scheduleMoves?: ScheduleMove[];
};

// One item in the flattened execution queue for a session.
export type ExecutionStep =
  | {
      type: "exercise";
      exerciseId: string;
      exerciseName: string;
      muscleGroup: string;
      unit: ExerciseUnit;
      setNumber: number;
      totalSets: number;
      groupLabel?: string;
      weight?: number;
      reps?: number;
      duration?: number;
      lastTime?: string; // e.g. "57.5kg x 8", shown as a reference
    }
  | {
      type: "rest";
      seconds: number;
      reason: "betweenSets" | "betweenReps";
      nextExerciseName: string;
      nextSetLabel: string;
    };
