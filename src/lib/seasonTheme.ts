import { Memory, Season, getSeason } from '@/types/memory';

export interface SeasonTheme {
  season: Season;
  ambientColor: string;
  ambientIntensity: number;
  directionalColor: string;
  directionalIntensity: number;
  fogColor: string;
  groundColor: string;
  skyGradient: [string, string];
  foliageColors: [string, string, string, string];
}

const SEASON_THEMES: Record<Season, SeasonTheme> = {
  Spring: {
    season: 'Spring',
    ambientColor: '#88cc88',
    ambientIntensity: 0.6,
    directionalColor: '#ffeedd',
    directionalIntensity: 1.2,
    fogColor: '#bad5c5',
    groundColor: '#304b32',
    skyGradient: ['#18372a', '#334b35'],
    foliageColors: ['#28633a', '#397947', '#579454', '#8eb45f'],
  },
  Summer: {
    season: 'Summer',
    ambientColor: '#ffffaa',
    ambientIntensity: 0.7,
    directionalColor: '#fff5cc',
    directionalIntensity: 1.5,
    fogColor: '#bad9d8',
    groundColor: '#293f2d',
    skyGradient: ['#163328', '#314a34'],
    foliageColors: ['#1e5934', '#2d7040', '#43894e', '#89aa58'],
  },
  Autumn: {
    season: 'Autumn',
    ambientColor: '#cba777',
    ambientIntensity: 0.62,
    directionalColor: '#ffdda7',
    directionalIntensity: 1.25,
    fogColor: '#334235',
    groundColor: '#493b2d',
    skyGradient: ['#2b3629', '#534531'],
    foliageColors: ['#315a37', '#527341', '#6b8242', '#a67b42'],
  },
  Winter: {
    season: 'Winter',
    ambientColor: '#9eae9d',
    ambientIntensity: 0.74,
    directionalColor: '#d8d1b3',
    directionalIntensity: 1.1,
    fogColor: '#26372e',
    groundColor: '#34433a',
    skyGradient: ['#182c27', '#344239'],
    foliageColors: ['#365c45', '#4b7554', '#6c895f', '#91a07b'],
  },
};

export function getDominantSeason(memories: Memory[]): Season {
  if (memories.length === 0) return 'Spring';
  const counts: Record<Season, number> = { Spring: 0, Summer: 0, Autumn: 0, Winter: 0 };
  for (const m of memories) {
    counts[getSeason(m.memoryDate)]++;
  }
  let max: Season = 'Spring';
  for (const s of Object.keys(counts) as Season[]) {
    if (counts[s] > counts[max]) max = s;
  }
  return max;
}

export function getSeasonTheme(memories: Memory[], season?: Season): SeasonTheme {
  return SEASON_THEMES[season || getDominantSeason(memories)];
}
