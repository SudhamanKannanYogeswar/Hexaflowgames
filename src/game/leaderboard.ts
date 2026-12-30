import type { GameMode, LeaderboardEntry } from './types';

const MAX_ENTRIES_PER_MODE = 10;

export function sanitizeLeaderboard(raw: unknown): LeaderboardEntry[] {
  if (!Array.isArray(raw)) return [];
  const clean: LeaderboardEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const e = item as Partial<LeaderboardEntry>;
    const mode: GameMode = e.mode === 'daily' ? 'daily' : 'classic';
    const score =
      typeof e.score === 'number' && Number.isFinite(e.score) && e.score >= 0
        ? Math.floor(e.score)
        : -1;
    const level =
      typeof e.level === 'number' && Number.isFinite(e.level) && e.level >= 1
        ? Math.floor(e.level)
        : 1;
    const bestCombo =
      typeof e.bestCombo === 'number' && Number.isFinite(e.bestCombo) && e.bestCombo >= 1
        ? Math.floor(e.bestCombo)
        : 1;
    const timestamp =
      typeof e.timestamp === 'number' && Number.isFinite(e.timestamp) && e.timestamp > 0
        ? Math.floor(e.timestamp)
        : Date.now();
    const dateKey = typeof e.dateKey === 'string' ? e.dateKey.slice(0, 10) : undefined;
    if (score < 0) continue;
    const id =
      typeof e.id === 'string' && e.id.length > 0 && e.id.length <= 64
        ? e.id
        : `${mode}-${timestamp}-${score}`;
    clean.push({ id, mode, score, level, bestCombo, timestamp, dateKey });
  }
  return trimLeaderboard(clean);
}

function trimLeaderboard(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  const classic = entries
    .filter((e) => e.mode === 'classic')
    .sort((a, b) => b.score - a.score || b.bestCombo - a.bestCombo || b.timestamp - a.timestamp)
    .slice(0, MAX_ENTRIES_PER_MODE);
  const daily = entries
    .filter((e) => e.mode === 'daily')
    .sort((a, b) => b.score - a.score || b.bestCombo - a.bestCombo || b.timestamp - a.timestamp)
    .slice(0, MAX_ENTRIES_PER_MODE);
  return [...classic, ...daily];
}

export function recordRun(
  existing: LeaderboardEntry[],
  entry: Omit<LeaderboardEntry, 'id' | 'timestamp'>
): LeaderboardEntry[] {
  const timestamp = Date.now();
  const next: LeaderboardEntry = {
    ...entry,
    score: Math.max(0, Math.floor(entry.score)),
    level: Math.max(1, Math.floor(entry.level)),
    bestCombo: Math.max(1, Math.floor(entry.bestCombo)),
    timestamp,
    id: `${entry.mode}-${timestamp}-${Math.floor(Math.random() * 1e5)}`,
  };
  return trimLeaderboard([...existing, next]);
}

export function getRankedEntries(
  entries: LeaderboardEntry[],
  mode: GameMode
): LeaderboardEntry[] {
  return entries
    .filter((e) => e.mode === mode)
    .sort((a, b) => b.score - a.score || b.bestCombo - a.bestCombo || b.timestamp - a.timestamp)
    .slice(0, MAX_ENTRIES_PER_MODE);
}
