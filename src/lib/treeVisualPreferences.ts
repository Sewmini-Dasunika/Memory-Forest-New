import type { Season } from '@/types/memory';
import type { LightingMode } from '@/components/TreeEffects';

export type VisualSeason = Season | 'Natural';

export interface TreeVisualPreferences {
  lightingMode: LightingMode;
  season: VisualSeason;
}

interface PreferenceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const SEASONS: VisualSeason[] = ['Natural', 'Spring', 'Summer', 'Autumn', 'Winter'];
const LIGHTING_MODES: LightingMode[] = ['day', 'night', 'auto'];

function keys(userId: string) {
  return {
    lighting: `memory-forest:${userId}:lighting`,
    season: `memory-forest:${userId}:season`,
  };
}

export function loadTreeVisualPreferences(
  userId: string,
  storage: PreferenceStorage = window.localStorage,
): TreeVisualPreferences {
  const preferenceKeys = keys(userId);
  const lighting = storage.getItem(preferenceKeys.lighting);
  const season = storage.getItem(preferenceKeys.season);
  return {
    lightingMode: LIGHTING_MODES.find((mode) => mode === lighting) ?? 'day',
    season: SEASONS.find((value) => value === season) ?? 'Natural',
  };
}

export function saveTreeVisualPreferences(
  userId: string,
  preferences: TreeVisualPreferences,
  storage: PreferenceStorage = window.localStorage,
): void {
  const preferenceKeys = keys(userId);
  storage.setItem(preferenceKeys.lighting, preferences.lightingMode);
  storage.setItem(preferenceKeys.season, preferences.season);
}
