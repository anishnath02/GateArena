import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Minus, Trophy } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { GATE_SUBJECTS, type LeaderboardEntry } from '../shared/types';
import { TEST_CATALOG } from '../shared/testCatalog';

interface LeaderboardViewProps {
  onStartTest: (testId: string) => void;
}

export function LeaderboardView({ onStartTest }: LeaderboardViewProps) {
  const [scope, setScope] = useState<'overall' | 'subject' | 'test'>('overall');
  const [subject, setSubject] = useState<string>(GATE_SUBJECTS[0]);
  const [testId, setTestId] = useState<string>('mock-gate-full-1');
  const [timeframe, setTimeframe] = useState<'all' | 'weekly' | 'monthly'>('all');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ scope, timeframe });
    if (scope === 'subject') params.set('subject', subject);
    if (scope === 'test') params.set('testId', testId);

    apiRequest<{ entries: LeaderboardEntry[] }>(`/api/leaderboard?${params.toString()}`)
      .then((res) => {
        if (active) setEntries(res.entries);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load leaderboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [scope, subject, testId, timeframe]);

  const myRow = entries.find((e) => e.isCurrentUser);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[#E5E5E5] pb-5 dark:border-[#27272D] md:flex-row md:items-end">
        <div>
          <p className="text-xs font-semibold text-[#8A6D14] dark:text-[#E5C158]">
            Verified Genuine Submissions Only
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-[#111111] dark:text-white sm:text-3xl">
            All-India Leaderboard
          </h1>
          <p className="mt-1 text-sm text-[#525252] dark:text-[#A3A3A8]">
            Live rankings compiled strictly from genuine server-evaluated student examination
            submissions.
          </p>
        </div>

        {/* Timeframe Segmented Filter */}
        <div
          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#F5F5F5] p-1 dark:bg-[#18181D]"
          role="tablist"
          aria-label="Leaderboard timeframe"
        >
          {(
            [
              { id: 'all', label: 'All Time' },
              { id: 'monthly', label: 'Monthly' },
              { id: 'weekly', label: 'Weekly' },
            ] as const
          ).map((tf) => (
            <button
              key={tf.id}
              type="button"
              role="tab"
              aria-selected={timeframe === tf.id}
              onClick={() => setTimeframe(tf.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                timeframe === tf.id
                  ? 'bg-white text-[#111111] shadow-xs dark:bg-[#27272F] dark:text-white'
                  : 'text-[#525252] hover:text-[#111111] dark:text-[#A3A3A8] dark:hover:text-white'
              }`}
            >
              {tf.label}
            </button>
          ))}
        </div>
      </div>

      {/* Scope Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#E5E5E5] bg-[#F5F5F5]/60 p-4 dark:border-[#27272D] dark:bg-[#141418]">
        <div className="inline-flex items-center gap-1 rounded-lg border border-[#E5E5E5] bg-white p-1 dark:border-[#27272D] dark:bg-[#1C1C22]">
          {(
            [
              { id: 'overall', label: 'Overall Leaderboard' },
              { id: 'subject', label: 'Subject-wise' },
              { id: 'test', label: 'Test-specific' },
            ] as const
          ).map((sc) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => setScope(sc.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                scope === sc.id
                  ? 'bg-[#111111] text-white dark:bg-[#D4AF37] dark:text-[#111111]'
                  : 'text-[#525252] hover:text-[#111111] dark:text-[#A3A3A8] dark:hover:text-white'
              }`}
            >
              {sc.label}
            </button>
          ))}
        </div>

        {scope === 'subject' && (
          <select
            aria-label="Filter leaderboard by subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="rounded-lg border border-[#E5E5E5] bg-white px-3 py-2 text-xs text-[#111111] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-white"
          >
            {GATE_SUBJECTS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        )}

        {scope === 'test' && (
          <select
            aria-label="Filter leaderboard by specific test"
            value={testId}
            onChange={(e) => setTestId(e.target.value)}
            className="max-w-xs rounded-lg border border-[#E5E5E5] bg-white px-3 py-2 text-xs text-[#111111] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-white"
          >
            {TEST_CATALOG.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Current User Highlight Banner */}
      {myRow && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#D4AF37] bg-[#FAF6E8]/70 px-5 py-4 dark:border-[#D4AF37]/60 dark:bg-[#1E1B11]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#111111] font-mono text-sm font-bold text-[#D4AF37] tabular-nums dark:bg-[#D4AF37] dark:text-[#111111]">
              #{myRow.rank}
            </div>
            <div>
              <p className="text-xs font-semibold text-[#8A6D14] dark:text-[#E5C158]">
                Your Current Standing
              </p>
              <p className="text-sm font-bold text-[#111111] dark:text-white">
                {myRow.fullName} (@{myRow.username})
              </p>
            </div>
          </div>
          <div className="flex items-center gap-6 font-mono text-xs tabular-nums">
            <div>
              <p className="text-[#737373] dark:text-[#A3A3A8]">Best Score</p>
              <p className="font-bold text-[#111111] dark:text-white">
                {myRow.bestScore} / {myRow.maxMarks}
              </p>
            </div>
            <div>
              <p className="text-[#737373] dark:text-[#A3A3A8]">Percentile</p>
              <p className="font-bold text-[#8A6D14] dark:text-[#D4AF37]">{myRow.percentile}%</p>
            </div>
            <div>
              <p className="text-[#737373] dark:text-[#A3A3A8]">Tests</p>
              <p className="font-bold text-[#111111] dark:text-white">{myRow.testsAttempted}</p>
            </div>
          </div>
        </div>
      )}

      {/* Leaderboard Table */}
      <div className="overflow-hidden rounded-xl border border-[#E5E5E5] bg-white dark:border-[#27272D] dark:bg-[#141418]">
        {loading ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded bg-[#F5F5F5] dark:bg-[#1C1C22]" />
            ))}
          </div>
        ) : error ? (
          <div className="p-8 text-center text-sm text-red-600 dark:text-red-400">{error}</div>
        ) : entries.length === 0 ? (
          <div className="p-12 text-center">
            <Trophy className="mx-auto h-8 w-8 text-[#D4AF37]" />
            <h2 className="mt-3 font-display text-lg font-bold text-[#111111] dark:text-white">
              No Ranked Submissions for This Filter Yet
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#525252] dark:text-[#A3A3A8]">
              GateArena displays only genuine submitted test attempts — never fabricated entries.
              Sign in and submit an examination to establish the benchmark and claim Rank #1.
            </p>
            <button
              type="button"
              onClick={() => onStartTest(scope === 'test' ? testId : 'mock-gate-full-1')}
              className="mt-5 rounded-lg bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#262626] dark:bg-[#F5F5F5] dark:text-[#111111] dark:hover:bg-white"
            >
              Take Examination & Claim #1
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5E5E5] bg-[#F5F5F5]/70 text-xs font-semibold text-[#525252] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-[#A3A3A8]">
                  <th className="py-3 pl-5 pr-3">Rank</th>
                  <th className="py-3 px-3">Student</th>
                  <th className="py-3 px-3 text-right">Best Score</th>
                  <th className="py-3 px-3 text-right">Accuracy</th>
                  <th className="py-3 px-3 text-right">Percentile</th>
                  <th className="py-3 px-3 text-right">Tests</th>
                  <th className="py-3 pl-3 pr-5 text-right">Trend</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5] dark:divide-[#27272D]">
                {entries.map((row) => (
                  <tr
                    key={row.userId}
                    className={
                      row.isCurrentUser
                        ? 'bg-[#FAF6E8]/70 dark:bg-[#1E1B11]'
                        : 'hover:bg-[#F5F5F5]/50 dark:hover:bg-[#1C1C22]'
                    }
                  >
                    <td className="py-3.5 pl-5 pr-3 font-mono font-bold tabular-nums">
                      <span
                        className={
                          row.rank === 1
                            ? 'text-[#8A6D14] dark:text-[#D4AF37]'
                            : row.rank <= 3
                            ? 'text-[#111111] dark:text-white'
                            : 'text-[#525252] dark:text-[#A3A3A8]'
                        }
                      >
                        #{row.rank}
                      </span>
                    </td>
                    <td className="py-3.5 px-3">
                      <p className="font-semibold text-[#111111] dark:text-white">
                        {row.fullName}
                        {row.isCurrentUser && (
                          <span className="ml-2 text-xs font-semibold text-[#8A6D14] dark:text-[#D4AF37]">
                            (You)
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-[#737373] dark:text-[#A3A3A8]">
                        @{row.username}
                        {row.college ? ` · ${row.college}` : ''}
                      </p>
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono font-semibold text-[#111111] tabular-nums dark:text-white">
                      {row.bestScore}
                      <span className="text-xs font-normal text-[#737373] dark:text-[#A3A3A8]">
                        /{row.maxMarks}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono text-[#525252] tabular-nums dark:text-[#A3A3A8]">
                      {row.accuracy}%
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono font-semibold text-[#8A6D14] tabular-nums dark:text-[#D4AF37]">
                      {row.percentile}%
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono text-[#525252] tabular-nums dark:text-[#A3A3A8]">
                      {row.testsAttempted}
                    </td>
                    <td className="py-3.5 pl-3 pr-5 text-right font-mono text-xs tabular-nums">
                      {row.rankDelta > 0 ? (
                        <span className="inline-flex items-center gap-0.5 font-semibold text-[#16A34A] dark:text-emerald-400">
                          <ArrowUp className="h-3.5 w-3.5" />+{row.rankDelta}
                        </span>
                      ) : row.rankDelta < 0 ? (
                        <span className="inline-flex items-center gap-0.5 font-semibold text-[#DC2626] dark:text-red-400">
                          <ArrowDown className="h-3.5 w-3.5" />
                          {row.rankDelta}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-0.5 text-[#737373] dark:text-[#A3A3A8]">
                          <Minus className="h-3.5 w-3.5" />0
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
