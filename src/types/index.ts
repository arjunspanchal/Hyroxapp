import type {
  ExperienceLevel,
  PlanPhase,
  IntensityZone,
  WorkoutType,
  HyroxStation,
} from '../lib/constants';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  experience_level: ExperienceLevel;
  race_date: string | null;
  days_per_week: number;
  five_k_time: number | null; // seconds
  available_equipment: string[];
  created_at: string;
  updated_at: string;
}

export interface OnboardingData {
  full_name: string;
  experience_level: ExperienceLevel;
  race_date: string | null;
  days_per_week: number;
  five_k_time: number | null;
  available_equipment: string[];
}

export interface TrainingPlan {
  id: string;
  user_id: string;
  tier: ExperienceLevel;
  race_date: string | null;
  start_date: string;
  total_weeks: number;
  current_week: number;
  current_phase: PlanPhase;
  status: 'active' | 'archived' | 'completed';
  published_plan_id: string | null;
  created_at: string;
}

export interface PlanWeek {
  id: string;
  plan_id: string;
  week_number: number;
  phase: PlanPhase;
  focus_areas: string[];
  description: string;
  workouts?: PlanWorkoutSummary[]; // included by GET /api/plans
}

// Lightweight workout shape (no exercises) for the full plan calendar
export interface PlanWorkoutSummary {
  id: string;
  plan_week_id: string;
  day_number: number;
  title: string;
  type: WorkoutType;
  intensity_zone: IntensityZone;
  estimated_duration: number;
  is_completed: boolean;
  status: 'pending' | 'skipped';
}

export interface WorkoutTemplateSummary {
  key: string;
  title: string;
  type: WorkoutType;
  intensity_zone: IntensityZone;
  estimated_duration: number;
  exercise_count: number;
  phase: string;
}

export interface Workout {
  id: string;
  plan_week_id: string;
  day_number: number;
  title: string;
  type: WorkoutType;
  intensity_zone: IntensityZone;
  estimated_duration: number; // minutes
  exercises: Exercise[];
  is_completed: boolean;
  status: 'pending' | 'skipped';
}

export interface Exercise {
  id: string;
  workout_id: string;
  name: string;
  station: HyroxStation | null;
  sets: number | null;
  reps: number | null;
  weight: string | null; // e.g. "20kg" or "bodyweight"
  rest_seconds: number | null;
  duration_seconds: number | null;
  distance_meters: number | null;
  notes: string | null;
  order: number;
}

export interface WorkoutLog {
  id: string;
  user_id: string;
  workout_id: string;
  completed_at: string;
  perceived_effort: number; // 1-10
  notes: string | null;
  duration_seconds: number | null;
}

export interface ExerciseLog {
  id: string;
  user_id: string;
  workout_log_id: string | null;
  exercise_id: string;
  set_number: number | null;
  actual_sets: number | null;
  actual_reps: number | null;
  actual_weight: string | null;
  actual_duration_seconds: number | null;
  actual_distance_meters: number | null;
  notes: string | null;
  created_at: string;
}

export interface ExerciseLogInput {
  exercise_id: string;
  set_number?: number;
  actual_sets?: number;
  actual_reps?: number;
  actual_weight?: string;
  actual_duration_seconds?: number;
  actual_distance_meters?: number;
  notes?: string;
}

export interface SetInput {
  reps: string;
  weight: string;
  done?: boolean;
}

// New-PR celebration shape, returned in the /api/workouts/:id/complete
// response. Source: pr-extractors.ts auto-detection. previous_value is
// null on first-ever PR for that definition.
export interface NewPR {
  definition_slug: string;
  display_name: string;
  unit: 'seconds' | 'kg' | 'reps';
  value: number;
  previous_value: number | null;
}

export interface ExerciseHistoryEntry {
  id: string;
  actual_reps: number | null;
  actual_weight: string | null;
  actual_duration_seconds: number | null;
  actual_distance_meters: number | null;
  notes: string | null;
  completed_at: string;
}

export interface PersonalBest {
  station: string | null;
  name: string;
  best_reps: number | null;
  best_weight: string | null;
  best_duration_seconds: number | null;
  last_performed: string;
  workout_count: number;
}

export interface RaceResult {
  id: string;
  user_id: string;
  race_name: string;
  race_date: string;
  total_time: number; // seconds
  station_times: StationTime[];
}

export interface StationTime {
  station: HyroxStation;
  time_seconds: number;
}

export type RaceBucket = 'critical' | 'needs_work' | 'strong';

export interface RaceAnalysis {
  station: HyroxStation;
  time_seconds: number;
  benchmark_seconds: number;
  severity: number;
  bucket: RaceBucket;
}

export interface RaceWithAnalysis {
  race: RaceResult | null;
  analysis: RaceAnalysis[];
}

export interface WeekData {
  week: {
    number: number;
    total: number;
    phase: PlanPhase;
    start_date: string;
  } | null;
  workouts: (Workout & { exercises: Exercise[] })[];
  today_day_number: number;
  message?: string;
}
