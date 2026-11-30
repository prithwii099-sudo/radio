export type StudyPresetMode = '25/5' | '50/10' | 'custom';
export type StudyPhase = 'idle' | 'focus' | 'break';

export interface StudySettings {
  enabled: boolean;
  mode: StudyPresetMode;
  focusMinutes: number;
  breakMinutes: number;
}

export interface StudyRuntime {
  phase: StudyPhase;
  phaseEndAtMs: number | null;
  phaseDurationMs: number;
  pausedRemainingMs: number | null;
}

export interface StudyTickResult {
  nextRuntime: StudyRuntime;
  remainingMs: number;
  progress: number; // 0..1 elapsed in current phase
  transitionedTo: 'focus' | 'break' | null;
}

const STUDY_STORAGE_KEY = 'rain_radio_study_v1';

export const DEFAULT_STUDY_SETTINGS: StudySettings = {
  enabled: false,
  mode: '25/5',
  focusMinutes: 25,
  breakMinutes: 5,
};

export function clampStudyMinutes(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, Math.round(val)));
}

export function getDurationsForMode(settings: StudySettings): {
  focusMinutes: number;
  breakMinutes: number;
} {
  if (settings.mode === '25/5') return { focusMinutes: 25, breakMinutes: 5 };
  if (settings.mode === '50/10') return { focusMinutes: 50, breakMinutes: 10 };
  return {
    focusMinutes: clampStudyMinutes(settings.focusMinutes, 1, 180),
    breakMinutes: clampStudyMinutes(settings.breakMinutes, 1, 60),
  };
}

export function startStudyFocus(settings: StudySettings, nowMs: number): StudyRuntime {
  const { focusMinutes } = getDurationsForMode(settings);
  const durationMs = focusMinutes * 60 * 1000;
  return {
    phase: 'focus',
    phaseEndAtMs: nowMs + durationMs,
    phaseDurationMs: durationMs,
    pausedRemainingMs: null,
  };
}

export function startStudyBreak(settings: StudySettings, nowMs: number): StudyRuntime {
  const { breakMinutes } = getDurationsForMode(settings);
  const durationMs = breakMinutes * 60 * 1000;
  return {
    phase: 'break',
    phaseEndAtMs: nowMs + durationMs,
    phaseDurationMs: durationMs,
    pausedRemainingMs: null,
  };
}

export function pauseStudyRuntime(runtime: StudyRuntime, nowMs: number): StudyRuntime {
  if (runtime.phase === 'idle' || runtime.phaseEndAtMs === null) return runtime;
  return {
    ...runtime,
    pausedRemainingMs: Math.max(0, runtime.phaseEndAtMs - nowMs),
    phaseEndAtMs: null,
  };
}

export function resumeStudyRuntime(runtime: StudyRuntime, nowMs: number): StudyRuntime {
  if (runtime.phase === 'idle' || runtime.pausedRemainingMs === null) return runtime;
  return {
    ...runtime,
    phaseEndAtMs: nowMs + runtime.pausedRemainingMs,
    pausedRemainingMs: null,
  };
}

/**
 * Pure timestamp-based study cycle evaluator. Safe across throttled background tabs:
 * uses wall-clock phaseEndAtMs - nowMs and advances cleanly even across long sleeps.
 */
export function computeStudyTick(
  runtime: StudyRuntime,
  settings: StudySettings,
  nowMs: number
): StudyTickResult {
  if (!settings.enabled || runtime.phase === 'idle') {
    return {
      nextRuntime: {
        phase: 'idle',
        phaseEndAtMs: null,
        phaseDurationMs: 0,
        pausedRemainingMs: null,
      },
      remainingMs: 0,
      progress: 0,
      transitionedTo: null,
    };
  }

  // Paused inside a phase: preserve exact remaining time and progress bar
  if (runtime.phaseEndAtMs === null) {
    const rem = Math.max(0, runtime.pausedRemainingMs ?? 0);
    const total = Math.max(1, runtime.phaseDurationMs);
    const prog = Math.min(1, Math.max(0, 1 - rem / total));
    return {
      nextRuntime: runtime,
      remainingMs: rem,
      progress: prog,
      transitionedTo: null,
    };
  }

  const { focusMinutes, breakMinutes } = getDurationsForMode(settings);
  const focusMs = focusMinutes * 60 * 1000;
  const breakMs = breakMinutes * 60 * 1000;

  let current = runtime;
  let transitionedTo: 'focus' | 'break' | null = null;

  // Catch up cleanly across any elapsed boundaries if the tab slept in background
  let guard = 0;
  while (current.phaseEndAtMs !== null && nowMs >= current.phaseEndAtMs && guard < 12) {
    guard += 1;
    const overshoot = nowMs - current.phaseEndAtMs;
    if (current.phase === 'focus') {
      transitionedTo = 'break';
      current = {
        phase: 'break',
        phaseDurationMs: breakMs,
        phaseEndAtMs: nowMs + Math.max(0, breakMs - overshoot),
        pausedRemainingMs: null,
      };
    } else {
      transitionedTo = 'focus';
      current = {
        phase: 'focus',
        phaseDurationMs: focusMs,
        phaseEndAtMs: nowMs + Math.max(0, focusMs - overshoot),
        pausedRemainingMs: null,
      };
    }
  }

  const remainingMs = Math.max(0, (current.phaseEndAtMs ?? nowMs) - nowMs);
  const total = Math.max(1, current.phaseDurationMs);
  const progress = Math.min(1, Math.max(0, 1 - remainingMs / total));

  return {
    nextRuntime: current,
    remainingMs,
    progress,
    transitionedTo,
  };
}

export function loadStudySettings(): StudySettings {
  if (typeof window === 'undefined') return { ...DEFAULT_STUDY_SETTINGS };
  try {
    const raw = window.localStorage.getItem(STUDY_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STUDY_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<StudySettings>;
    const mode: StudyPresetMode =
      parsed.mode === '25/5' || parsed.mode === '50/10' || parsed.mode === 'custom'
        ? parsed.mode
        : '25/5';
    return {
      enabled: Boolean(parsed.enabled),
      mode,
      focusMinutes: clampStudyMinutes(parsed.focusMinutes ?? 25, 1, 180),
      breakMinutes: clampStudyMinutes(parsed.breakMinutes ?? 5, 1, 60),
    };
  } catch {
    return { ...DEFAULT_STUDY_SETTINGS };
  }
}

export function saveStudySettings(settings: StudySettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STUDY_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}
