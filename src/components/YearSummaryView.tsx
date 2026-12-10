import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CalendarDays, Heart, Sparkles } from 'lucide-react';
import type { Memory } from '@/types/memory';
import { MemoryMedia } from '@/components/MemoryMedia';
import { buildYearMemorySummary, formatMostActiveMonths, MEMORY_EMOTIONS } from '@/lib/yearSummary';

interface YearSummaryViewProps {
  memories: Memory[];
  onMemoryClick: (memory: Memory) => void;
}

const EMOTION_STYLES = {
  Happy: 'text-forest-happy',
  Sad: 'text-forest-sad',
  Normal: 'text-forest-normal',
  Special: 'text-forest-special',
} as const;

export function YearSummaryView({ memories, onMemoryClick }: YearSummaryViewProps) {
  const years = useMemo(() => {
    const recorded = new Set<number>();
    for (const memory of memories) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(memory.memoryDate)) {
        recorded.add(Number(memory.memoryDate.slice(0, 4)));
      }
    }
    return [...recorded].sort((first, second) => second - first);
  }, [memories]);
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear());
  const summary = useMemo(
    () => buildYearMemorySummary(memories, selectedYear),
    [memories, selectedYear],
  );

  return (
    <div className="h-full overflow-y-auto bg-background/70 p-4 sm:p-6">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 text-sm text-primary">
              <Sparkles className="h-4 w-4" /> Your year in memories
            </p>
            <h2 className="mt-1 font-display text-2xl text-foreground">A year worth remembering</h2>
          </div>
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <span>Year</span>
            <select
              aria-label="Select memory year"
              value={selectedYear}
              onChange={(event) => setSelectedYear(Number(event.target.value))}
              className="rounded-md border border-border bg-card px-3 py-2 text-foreground"
            >
              {[...new Set([new Date().getFullYear(), ...years])].sort((a, b) => b - a).map((year) => (
                <option key={year} value={year}>{year}</option>
              ))}
            </select>
          </label>
        </header>

        <section aria-label={`${selectedYear} memory totals`} className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <article className="rounded-xl border border-border bg-card/70 p-4">
            <p className="text-xs text-muted-foreground">Total memories</p>
            <p className="mt-1 text-2xl font-semibold text-foreground">{summary.total}</p>
          </article>
          {MEMORY_EMOTIONS.map((emotion) => (
            <article key={emotion} className="rounded-xl border border-border bg-card/70 p-4">
              <p className={`text-xs ${EMOTION_STYLES[emotion]}`}>{emotion}</p>
              <p className="mt-1 text-2xl font-semibold text-foreground">{summary.emotionCounts[emotion]}</p>
            </article>
          ))}
        </section>

        <section className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(16rem,0.8fr)]">
          <article className="min-h-72 rounded-xl border border-border bg-card/70 p-4">
            <h3 className="mb-3 flex items-center gap-2 font-medium text-foreground">
              <CalendarDays className="h-4 w-4 text-primary" /> Monthly memories
            </h3>
            <div className="h-56 w-full" role="img" aria-label={`Monthly memory distribution for ${selectedYear}`}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.months} margin={{ top: 8, right: 12, bottom: 4, left: -18 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} interval={0} angle={-30} textAnchor="end" height={45} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Memories" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              Most active {summary.mostActiveMonths.length > 1 ? 'months' : 'month'}:{' '}
              <span className="font-medium text-foreground">
                {formatMostActiveMonths(summary.mostActiveMonths)}
              </span>
            </p>
          </article>

          <article className="rounded-xl border border-border bg-card/70 p-4">
            <h3 className="mb-3 flex items-center gap-2 font-medium text-foreground">
              <Heart className="h-4 w-4 text-primary" /> Life events
            </h3>
            {summary.lifeEvents.length > 0 ? (
              <ul className="flex flex-wrap gap-2">
                {summary.lifeEvents.map((event) => (
                  <li key={event} className="rounded-full border border-border bg-muted/50 px-3 py-1 text-sm text-foreground">
                    {event}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No named life events for this year.</p>
            )}
          </article>
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-medium text-foreground">Memory gallery</h3>
            <span className="text-xs text-muted-foreground">{summary.total} memories</span>
          </div>
          {summary.memories.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              No memories recorded for {selectedYear}.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {summary.memories.map((memory) => (
                <button
                  type="button"
                  key={memory.id}
                  onClick={() => onMemoryClick(memory)}
                  className="overflow-hidden rounded-xl border border-border bg-card text-left transition hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="aspect-[4/3]">
                    <MemoryMedia
                      path={memory.imageUrls?.[0] || memory.imageUrl}
                      alt={memory.description}
                      className="h-full w-full"
                    />
                  </div>
                  <div className="p-3">
                    <p className="line-clamp-2 text-sm text-foreground">{memory.description}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {new Date(`${memory.memoryDate}T00:00:00`).toLocaleDateString()}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
