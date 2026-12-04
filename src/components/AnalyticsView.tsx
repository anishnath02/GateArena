import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { apiRequest } from '../lib/api';
import type { TestConfig } from '../shared/types';

interface AnalyticsPayload {
  totalTests: number;
  avgScorePct: number;
  bestScorePct: number;
  overallAccuracy: number;
  totalQuestionsSolved: number;
  subjectStats: Array<{
    subject: string;
    scorePct: number;
    accuracy: number;
    questionsPracticed: number;
    attempted: boolean;
  }>;
  difficultyStats: Array<{
    difficulty: string;
    attempts: number;
    avgScorePct: number;
    avgAccuracy: number;
  }>;
  trend: Array<{
    label: string;
    testTitle: string;
    scorePct: number;
    accuracy: number;
    date: string;
  }>;
  recommendedTest: TestConfig;
}

interface AnalyticsViewProps {
  onStartTest: (testId: string) => void;
}

export function AnalyticsView({ onStartTest }: AnalyticsViewProps) {
  const { user, openAuthModal } = useAuth();
  const { isDark } = useTheme();
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(false);

  const gridColor = isDark ? '#27272D' : '#E5E5E5';
  const tickColor = isDark ? '#A3A3A8' : '#525252';
  const primarySeries = isDark ? '#F5F5F5' : '#111111';
  const tooltipStyle = isDark
    ? {
        backgroundColor: '#141418',
        borderColor: '#27272D',
        borderRadius: '8px',
        fontSize: '12px',
        color: '#F5F5F5',
      }
    : {
        backgroundColor: '#FFFFFF',
        borderColor: '#E5E5E5',
        borderRadius: '8px',
        fontSize: '12px',
        color: '#111111',
      };

  useEffect(() => {
    if (!user) {
      setData(null);
      return;
    }
    let active = true;
    setLoading(true);
    apiRequest<AnalyticsPayload>('/api/analytics/overview')
      .then((res) => {
        if (active) setData(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  if (!user) {
    return (
      <div className="rounded-xl border border-[#E5E5E5] bg-white p-10 text-center dark:border-[#27272D] dark:bg-[#141418]">
        <h1 className="font-display text-2xl font-bold text-[#111111] dark:text-white">
          Performance Analytics
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#525252] dark:text-[#A3A3A8]">
          Sign in to unlock multi-attempt progression charts, 11-subject mastery diagnostics, and
          difficulty-tier benchmarks derived from your real submissions.
        </p>
        <button
          type="button"
          onClick={() => openAuthModal('login')}
          className="mt-5 rounded-lg bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#262626] dark:bg-[#F5F5F5] dark:text-[#111111] dark:hover:bg-white"
        >
          Sign In to View Analytics
        </button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-xl bg-[#F5F5F5] dark:bg-[#18181D]" />
        <div className="h-72 animate-pulse rounded-xl bg-[#F5F5F5] dark:bg-[#18181D]" />
      </div>
    );
  }

  if (!data || data.totalTests === 0) {
    return (
      <div className="rounded-xl border border-[#E5E5E5] bg-white p-10 text-center dark:border-[#27272D] dark:bg-[#141418]">
        <p className="text-xs font-semibold text-[#8A6D14] dark:text-[#E5C158]">
          Performance Analytics
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold text-[#111111] dark:text-white">
          No Submitted Attempts Yet
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#525252] dark:text-[#A3A3A8]">
          GateArena computes analytics strictly from your genuine submitted mock tests and full PYQ
          papers — never simulated numbers. Complete your first test to build your diagnostic
          profile.
        </p>
        <button
          type="button"
          onClick={() => onStartTest('mock-gate-sub-operating-systems')}
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#262626] dark:bg-[#F5F5F5] dark:text-[#111111] dark:hover:bg-white"
        >
          Attempt First Subject Test (25Q · 30M)
          <ArrowRight className="h-3.5 w-3.5 text-[#D4AF37] dark:text-[#8A6D14]" />
        </button>
      </div>
    );
  }

  const attemptedSubjects = data.subjectStats.filter((s) => s.attempted);
  const strongSubjects = [...attemptedSubjects]
    .sort((a, b) => b.scorePct - a.scorePct)
    .slice(0, 3);
  const weakSubjects = [...attemptedSubjects]
    .sort((a, b) => a.scorePct - b.scorePct)
    .slice(0, 3);

  return (
    <div className="space-y-8">
      <div className="border-b border-[#E5E5E5] pb-5 dark:border-[#27272D]">
        <p className="text-xs font-semibold text-[#8A6D14] dark:text-[#E5C158]">
          Cumulative Performance Intelligence
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold text-[#111111] dark:text-white sm:text-3xl">
          Performance Analytics
        </h1>
        <p className="mt-1 text-sm text-[#525252] dark:text-[#A3A3A8]">
          Aggregated across {data.totalTests} genuine submitted examination
          {data.totalTests === 1 ? '' : 's'} ({data.totalQuestionsSolved} questions solved).
        </p>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-5 dark:border-[#27272D] dark:bg-[#141418]">
          <p className="text-xs text-[#525252] dark:text-[#A3A3A8]">Tests Completed</p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#111111] tabular-nums dark:text-white">
            {data.totalTests}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-5 dark:border-[#27272D] dark:bg-[#141418]">
          <p className="text-xs text-[#525252] dark:text-[#A3A3A8]">Average Score</p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#111111] tabular-nums dark:text-white">
            {data.avgScorePct}%
          </p>
        </div>
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-5 dark:border-[#27272D] dark:bg-[#141418]">
          <p className="text-xs text-[#525252] dark:text-[#A3A3A8]">Personal Best</p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#8A6D14] tabular-nums dark:text-[#D4AF37]">
            {data.bestScorePct}%
          </p>
        </div>
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-5 dark:border-[#27272D] dark:bg-[#141418]">
          <p className="text-xs text-[#525252] dark:text-[#A3A3A8]">Overall Accuracy</p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#111111] tabular-nums dark:text-white">
            {data.overallAccuracy}%
          </p>
        </div>
      </div>

      {/* Progression & Difficulty Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-6 dark:border-[#27272D] dark:bg-[#141418]">
          <h2 className="font-display text-base font-bold text-[#111111] dark:text-white">
            Attempt-to-Attempt Progression
          </h2>
          <p className="text-xs text-[#525252] dark:text-[#A3A3A8]">
            Score (%) vs Accuracy (%) across recent tests
          </p>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.trend} margin={{ top: 10, right: 16, left: -12, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: tickColor }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: tickColor }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Line
                  type="monotone"
                  dataKey="scorePct"
                  name="Score %"
                  stroke={primarySeries}
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: primarySeries }}
                />
                <Line
                  type="monotone"
                  dataKey="accuracy"
                  name="Accuracy %"
                  stroke="#D4AF37"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#D4AF37' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-[#E5E5E5] bg-white p-6 dark:border-[#27272D] dark:bg-[#141418]">
          <h2 className="font-display text-base font-bold text-[#111111] dark:text-white">
            Difficulty-wise Performance
          </h2>
          <p className="text-xs text-[#525252] dark:text-[#A3A3A8]">
            Average score and accuracy grouped by examination tier
          </p>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.difficultyStats}
                margin={{ top: 10, right: 16, left: -12, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="difficulty" tick={{ fontSize: 11, fill: tickColor }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: tickColor }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar
                  dataKey="avgScorePct"
                  name="Avg Score %"
                  fill={primarySeries}
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="avgAccuracy"
                  name="Avg Accuracy %"
                  fill="#D4AF37"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Subject Mastery Table & Strong/Weak Breakdown */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-6 dark:border-[#27272D] dark:bg-[#141418] lg:col-span-2">
          <h2 className="font-display text-base font-bold text-[#111111] dark:text-white">
            GATE CS & IT Syllabus Subject Mastery
          </h2>
          <div className="mt-4 space-y-3.5">
            {data.subjectStats.map((s) => (
              <div key={s.subject} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#111111] dark:text-[#F5F5F5]">
                    {s.subject}
                  </span>
                  <span className="font-mono text-[#525252] tabular-nums dark:text-[#A3A3A8]">
                    {s.attempted
                      ? `${s.scorePct}% score · ${s.accuracy}% acc (${s.questionsPracticed} Qs)`
                      : 'Not yet tested'}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#F5F5F5] dark:bg-[#222229]">
                  <div
                    className={`h-full rounded-full ${
                      s.scorePct >= 65
                        ? 'bg-[#111111] dark:bg-[#F5F5F5]'
                        : s.scorePct >= 40
                        ? 'bg-[#D4AF37]'
                        : 'bg-[#A3A3A3] dark:bg-[#52525B]'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, s.scorePct))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-[#E5E5E5] bg-white p-5 dark:border-[#27272D] dark:bg-[#141418]">
            <h3 className="font-display text-sm font-bold text-[#16A34A] dark:text-emerald-400">
              Strongest Subjects
            </h3>
            <ul className="mt-3 space-y-2 text-xs">
              {strongSubjects.map((s) => (
                <li key={s.subject} className="flex items-center justify-between">
                  <span className="text-[#111111] dark:text-[#F5F5F5]">{s.subject}</span>
                  <span className="font-mono font-bold text-[#111111] tabular-nums dark:text-white">
                    {s.scorePct}%
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-[#E5E5E5] bg-white p-5 dark:border-[#27272D] dark:bg-[#141418]">
            <h3 className="font-display text-sm font-bold text-[#DC2626] dark:text-red-400">
              Needs Targeted Revision
            </h3>
            <ul className="mt-3 space-y-2 text-xs">
              {weakSubjects.map((s) => (
                <li key={s.subject} className="flex items-center justify-between">
                  <span className="text-[#111111] dark:text-[#F5F5F5]">{s.subject}</span>
                  <span className="font-mono font-bold text-[#DC2626] tabular-nums dark:text-red-400">
                    {s.scorePct}%
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
