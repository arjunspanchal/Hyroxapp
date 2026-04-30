export interface NextExercise {
  name: string;
  meta: string;
  cue: string;
}

export type ExerciseMode = 'reps' | 'time' | 'distance';

export interface SessionExercise {
  id: string;
  name: string;
  station?: string;
  mode: ExerciseMode;
  // Reps mode: how many sets, target reps, optional weight
  sets?: number;
  repsTarget?: number;
  weight?: string;
  // Time mode: target seconds (e.g. plank, sled push capped at last best)
  durationSeconds?: number;
  // Distance mode: target meters with estimated time from user pace
  distanceMeters?: number;
  estimatedSeconds?: number;
  cue: string;
  // Rest in seconds between sets within this exercise
  restBetweenSetsSeconds?: number;
  // Rest before moving to the NEXT exercise
  restAfterSeconds?: number;
  // Optional media (placeholder for now)
  mediaUrl?: string;
}

export interface SessionFixture {
  id: string;
  title: string;
  dayContext: string;
  recovery: number;
  exercises: SessionExercise[];
}

export interface ActiveSetParams {
  exerciseName: string;
  setNumber: number;
  totalSets: number;
  repsTarget: number;
  weight: string;
  cue: string;
  recovery: number;
  dayContext: string;
}

export interface RestParams {
  restSeconds: number;
  nextExercise: NextExercise;
  recovery: number;
  dayContext: string;
}
