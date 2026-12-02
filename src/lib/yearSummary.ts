import type { Emotion, Memory } from '@/types/memory';

export const MEMORY_EMOTIONS: Emotion[] = ['Happy', 'Sad', 'Normal', 'Special'];

export interface MonthlyMemoryCount {
  month: number;
  label: string;
  count: number;
}

export interface YearMemorySummary {
  year: number;
  memories: Memory[];
  total: number;
  emotionCounts: Record<Emotion, number>;
  months: MonthlyMemoryCount[];
  mostActiveMonth: MonthlyMemoryCount | null;
  mostActiveMonths: MonthlyMemoryCount[];
  lifeEvents: string[];
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function buildYearMemorySummary(memories: Memory[], year: number): YearMemorySummary {
  const inYear = memories
    .filter((memory) => {
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(memory.memoryDate);
      if (!match) return false;
      const month = Number(match[2]);
      const day = Number(match[3]);
      return Number(match[1]) === year
        && month >= 1 && month <= 12
        && day >= 1 && day <= new Date(year, month, 0).getDate();
    })
    .sort((first, second) => (
      first.memoryDate.localeCompare(second.memoryDate)
      || first.id.localeCompare(second.id)
    ));

  const emotionCounts: Record<Emotion, number> = {
    Happy: 0,
    Sad: 0,
    Normal: 0,
    Special: 0,
  };
  const monthCounts = Array.from({ length: 12 }, (_, index) => ({
    month: index + 1,
    label: MONTHS[index],
    count: 0,
  }));
  const lifeEvents = new Set<string>();

  for (const memory of inYear) {
    if (Object.prototype.hasOwnProperty.call(emotionCounts, memory.emotion)) {
      emotionCounts[memory.emotion] += 1;
    }
    const month = Number(memory.memoryDate.slice(5, 7));
    monthCounts[month - 1].count += 1;
    if (memory.eventName?.trim()) lifeEvents.add(memory.eventName.trim());
  }

  const peakCount = monthCounts.reduce((peak, month) => Math.max(peak, month.count), 0);
  const mostActiveMonths = peakCount > 0
    ? monthCounts.filter((month) => month.count === peakCount)
    : [];

  return {
    year,
    memories: inYear,
    total: inYear.length,
    emotionCounts,
    months: monthCounts,
    mostActiveMonth: mostActiveMonths[0] ?? null,
    mostActiveMonths,
    lifeEvents: [...lifeEvents].sort((first, second) => first.localeCompare(second)),
  };
}

export function formatMostActiveMonths(months: MonthlyMemoryCount[]): string {
  if (months.length === 0) return 'No memories recorded';
  if (months.length === 1) return months[0].label;
  return `${months.map((month) => month.label).join(', ')} (tie)`;
}
