import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpenCheck,
  Clock,
  FileCheck2,
  Target,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import type { AttemptSummary, MockDifficulty, TestConfig } from '../shared/types';
import { formatDuration } from '../shared/scoring';
import type { NavSection } from './Layout';

interface OverviewAnalytics {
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
  recommendedTest: TestConfig;
}

interface DashboardViewProps {
  onNavigate: (nav: NavSection) => void;
  onOpenMockWithDifficulty: (diff: MockDifficulty, mode?: 'full' | 'subject') => void;
  onOpenPyqWithMode: (mode: 'subject' | 'full') => void;
  onStartTest: (testId: string) => void;
  onOpenAttempt: (attemptId: number) => void;
}

export function DashboardView({
  onNavigate,
  onOpenMockWithDifficulty,
  onOpenPyqWithMode,
  onStartTest,
  onOpenAttempt,
}: DashboardViewProps) {
  const { user, openAuthModal } = useAuth();
  const [analytics, setAnalytics] = useState<OverviewAnalytics | null>(null);
  const [recentAttempts, setRecentAttempts] = useState<AttemptSummary[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!user) {
      setAnalytics(null);
      setRecentAttempts([]);
      return;
    }
    let active = true;
    setLoading(true);
    Promise.all([
      apiRequest<OverviewAnalytics>('/api/analytics/overview'),
      apiRequest<{ attempts: AttemptSummary[] }>('/api/attempts'),
    ])
      .then(([anaRes, attRes]) => {
        if (!active) return;
        setAnalytics(anaRes);
        setRecentAttempts(attRes.attempts.slice(0, 5));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const attemptedSubjectsCount =
    analytics?.subjectStats.filter((s) => s.attempted).length ?? 0;

  return (
    <div className="space-y-8">
      {/* Hero / Welcome Banner */}
      <section className="rounded-xl border border-[#E5E5E5] bg-[#111111] px-6 py-7 text-white dark:border-[#27272D] dark:bg-[#141418] sm:px-8 sm:py-9">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wide text-[#D4AF37]">
              GATE Computer Science & Information Technology · Prepare. Compete. Conquer.
            </p>
            <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-white text-balance sm:text-3xl">
              {user
                ? `Welcome back, ${user.fullName}`
                : 'Precision GATE CS & IT Examination Portal'}
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-[#D4D4D4] dark:text-[#A3A3A8]">
              Train in an authentic GATE Computer-Based Test environment with exact negative
              marking, structured Previous Year Questions, subject-level diagnostics, and
              printable performance report cards.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onStartTest('mock-gate-full-1')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-bold text-[#111111] transition-colors hover:bg-[#c5a02e] whitespace-nowrap"
            >
              Start GATE-Level Full Mock
              <ArrowRight className="h-4 w-4" />
            </button>
            {!user && (
              <button
                type="button"
                onClick={() => openAuthModal('register')}
                className="rounded-lg border border-white/25 bg-white/5 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/10 whitespace-nowrap"
              >
                Create Student Account
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section aria-label="Performance overview">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-xl border border-[#E5E5E5] bg-white p-5 dark:border-[#27272D] dark:bg-[#141418]">
            <p className="text-xs font-medium text-[#525252] dark:text-[#A3A3A8]">
              Total Tests Attempted
            </p>
            <p className="mt-2 font-mono text-2xl font-bold text-[#111111] tabular-nums dark:text-white">
              {loading ? '—' : analytics?.totalTests ?? 0}
            </p>
            <p className="mt-1 text-xs text-[#737373] dark:text-[#8E8E96]">
              {user ? 'Saved to your record' : 'Sign in to track history'}
            </p>
          </div>
          <div className="rounded-xl border border-[#E5E5E5] bg-white p-5 dark:border-[#27272D] dark:bg-[#141418]">
            <p className="text-xs font-medium text-[#525252] dark:text-[#A3A3A8]">Average Score</p>
            <p className="mt-2 font-mono text-2xl font-bold text-[#111111] tabular-nums dark:text-white">
              {loading ? '—' : `${analytics?.avgScorePct ?? 0}%`}
            </p>
            <p className="mt-1 text-xs text-[#737373] dark:text-[#8E8E96]">
              Across submitted attempts
            </p>
          </div>
          <div className="rounded-xl border border-[#E5E5E5] bg-white p-5 dark:border-[#27272D] dark:bg-[#141418]">
            <p className="text-xs font-medium text-[#525252] dark:text-[#A3A3A8]">Best Score</p>
            <p className="mt-2 font-mono text-2xl font-bold text-[#8A6D14] tabular-nums dark:text-[#D4AF37]">
              {loading ? '—' : `${analytics?.bestScorePct ?? 0}%`}
            </p>
            <p className="mt-1 text-xs text-[#737373] dark:text-[#8E8E96]">
              Personal peak percentage
            </p>
          </div>
          <div className="rounded-xl border border-[#E5E5E5] bg-white p-5 dark:border-[#27272D] dark:bg-[#141418]">
            <p className="text-xs font-medium text-[#525252] dark:text-[#A3A3A8]">
              Overall Accuracy
            </p>
            <p className="mt-2 font-mono text-2xl font-bold text-[#111111] tabular-nums dark:text-white">
              {loading ? '—' : `${analytics?.overallAccuracy ?? 0}%`}
            </p>
            <p className="mt-1 text-xs text-[#737373] dark:text-[#8E8E96]">
              {analytics?.totalQuestionsSolved ?? 0} questions solved
            </p>
          </div>
        </div>
      </section>

      {/* TWO MAJOR PROMINENT PLATFORM SECTIONS */}
      <section aria-label="Primary examination modules" className="grid gap-6 lg:grid-cols-2">
        {/* SECTION 1: MOCK TESTS */}
        <div className="flex flex-col justify-between rounded-xl border border-[#E5E5E5] bg-white p-6 dark:border-[#27272D] dark:bg-[#141418]">
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#8A6D14] dark:text-[#E5C158]">
                Section 01 · Timed CBT Assessment
              </p>
              <FileCheck2 className="h-5 w-5 text-[#111111] dark:text-[#F5F5F5]" />
            </div>
            <h2 className="mt-2 font-display text-2xl font-bold text-[#111111] dark:text-white">
              Mock Tests
            </h2>
            <p className="mt-1.5 text-sm text-[#525252] dark:text-[#A3A3A8]">
              Three calibrated difficulty tiers across all 11 GATE CS & IT subjects (25 Qs · 30
              Marks) and full 3-hour GATE simulations (65 Qs · 100 Marks).
            </p>

            <div className="mt-5 divide-y divide-[#E5E5E5] border-y border-[#E5E5E5] dark:divide-[#27272D] dark:border-[#27272D]">
              <button
                type="button"
                onClick={() => onOpenMockWithDifficulty('Beginner')}
                className="flex w-full items-center justify-between gap-4 rounded-md px-2 py-3.5 text-left transition-colors hover:bg-[#F5F5F5]/80 dark:hover:bg-[#1C1C22]"
              >
                <div>
                  <p className="text-sm font-semibold text-[#111111] dark:text-white">
                    Beginner Level
                  </p>
                  <p className="text-xs text-[#525252] dark:text-[#A3A3A8]">
                    Foundational concepts · Subject-wise & Full-Length Tests
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-[#737373] dark:text-[#A3A3A8]" />
              </button>

              <button
                type="button"
                onClick={() => onOpenMockWithDifficulty('GATE Level')}
                className="flex w-full items-center justify-between gap-4 rounded-md bg-[#FAF6E8]/70 px-2 py-3.5 text-left transition-colors hover:bg-[#FAF6E8] dark:bg-[#231F12]/70 dark:hover:bg-[#2A2414]"
              >
                <div>
                  <p className="text-sm font-bold text-[#111111] dark:text-white">
                    GATE Level{' '}
                    <span className="ml-1.5 text-xs font-semibold text-[#8A6D14] dark:text-[#D4AF37]">
                      · Recommended
                    </span>
                  </p>
                  <p className="text-xs text-[#525252] dark:text-[#B4B4BC]">
                    Actual exam standard · Subject-wise (25Q/30M) & Full-Length (65Q/100M)
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-[#8A6D14] dark:text-[#D4AF37]" />
              </button>

              <button
                type="button"
                onClick={() => onOpenMockWithDifficulty('Extremely Hard')}
                className="flex w-full items-center justify-between gap-4 rounded-md px-2 py-3.5 text-left transition-colors hover:bg-[#F5F5F5]/80 dark:hover:bg-[#1C1C22]"
              >
                <div>
                  <p className="text-sm font-semibold text-[#111111] dark:text-white">
                    Extremely Hard Level
                  </p>
                  <p className="text-xs text-[#525252] dark:text-[#A3A3A8]">
                    Multi-topic rank boosters · Advanced numerical & conceptual traps
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-[#737373] dark:text-[#A3A3A8]" />
              </button>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[#737373] dark:text-[#8E8E96]">
              40 Mock Tests · 11 GATE CS & IT Subjects
            </span>
            <button
              type="button"
              onClick={() => onNavigate('mock-tests')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#111111] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#262626] whitespace-nowrap dark:bg-[#F5F5F5] dark:text-[#111111] dark:hover:bg-white"
            >
              Explore All Mock Tests
              <ArrowRight className="h-3.5 w-3.5 text-[#D4AF37] dark:text-[#8A6D14]" />
            </button>
          </div>
        </div>

        {/* SECTION 2: PREVIOUS YEAR QUESTIONS */}
        <div className="flex flex-col justify-between rounded-xl border border-[#E5E5E5] bg-white p-6 dark:border-[#27272D] dark:bg-[#141418]">
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#8A6D14] dark:text-[#E5C158]">
                Section 02 · GATE 2022–2026 Archive
              </p>
              <BookOpenCheck className="h-5 w-5 text-[#111111] dark:text-[#F5F5F5]" />
            </div>
            <h2 className="mt-2 font-display text-2xl font-bold text-[#111111] dark:text-white">
              Previous Year Questions
            </h2>
            <p className="mt-1.5 text-sm text-[#525252] dark:text-[#A3A3A8]">
              Master official GATE CS & IT patterns through filtered topic-wise practice or
              full-length timed previous year papers with verified step-by-step solutions.
            </p>

            <div className="mt-5 space-y-3">
              <button
                type="button"
                onClick={() => onOpenPyqWithMode('subject')}
                className="flex w-full items-start justify-between gap-4 rounded-lg border border-[#E5E5E5] bg-[#F5F5F5]/60 p-4 text-left transition-colors hover:border-[#111111]/30 hover:bg-[#F5F5F5] dark:border-[#27272D] dark:bg-[#1C1C22] dark:hover:border-[#D4AF37]/50 dark:hover:bg-[#22222A]"
              >
                <div>
                  <p className="text-sm font-semibold text-[#111111] dark:text-white">
                    Subject-wise PYQ Practice
                  </p>
                  <p className="mt-1 text-xs text-[#525252] dark:text-[#A3A3A8]">
                    Filter by Subject, Topic, Year (2022–2026), Marks (1 or 2), Difficulty, and
                    Question Type (MCQ / MSQ / NAT). Check answers instantly and bookmark for
                    revision.
                  </p>
                </div>
                <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-[#525252] dark:text-[#A3A3A8]" />
              </button>

              <button
                type="button"
                onClick={() => onOpenPyqWithMode('full')}
                className="flex w-full items-start justify-between gap-4 rounded-lg border border-[#E5E5E5] bg-[#F5F5F5]/60 p-4 text-left transition-colors hover:border-[#111111]/30 hover:bg-[#F5F5F5] dark:border-[#27272D] dark:bg-[#1C1C22] dark:hover:border-[#D4AF37]/50 dark:hover:bg-[#22222A]"
              >
                <div>
                  <p className="text-sm font-semibold text-[#111111] dark:text-white">
                    Full Previous Year Papers
                  </p>
                  <p className="mt-1 text-xs text-[#525252] dark:text-[#A3A3A8]">
                    GATE 2026 · GATE 2025 · GATE 2024 · GATE 2023 · GATE 2022 — complete 65-question,
                    100-mark papers in realistic 3-hour CBT mode.
                  </p>
                </div>
                <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-[#525252] dark:text-[#A3A3A8]" />
              </button>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[#737373] dark:text-[#8E8E96]">
              5 Full Year Papers · 130+ Structured PYQ Practice Items
            </span>
            <button
              type="button"
              onClick={() => onNavigate('pyq')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#111111] bg-white px-4 py-2 text-xs font-semibold text-[#111111] transition-colors hover:bg-[#111111] hover:text-white whitespace-nowrap dark:border-[#3F3F46] dark:bg-[#1C1C22] dark:text-[#F5F5F5] dark:hover:border-[#D4AF37] dark:hover:bg-[#D4AF37] dark:hover:text-[#111111]"
            >
              Open PYQ Archive
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Bottom Grid: Recent History + Preparation Progress & Recommended Test */}
      <section className="grid gap-6 lg:grid-cols-3">
        {/* Recent Test History */}
        <div className="rounded-xl border border-[#E5E5E5] bg-white p-6 dark:border-[#27272D] dark:bg-[#141418] lg:col-span-2">
          <div className="flex items-center justify-between gap-4 border-b border-[#E5E5E5] pb-4 dark:border-[#27272D]">
            <div>
              <h3 className="font-display text-lg font-bold text-[#111111] dark:text-white">
                Recent Test History
              </h3>
              <p className="text-xs text-[#525252] dark:text-[#A3A3A8]">
                Your latest submitted GATE examinations
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('attempts')}
              className="text-xs font-semibold text-[#111111] underline decoration-[#D4AF37] underline-offset-4 hover:text-[#8A6D14] whitespace-nowrap dark:text-[#F5F5F5] dark:hover:text-[#D4AF37]"
            >
              View All Attempts
            </button>
          </div>

          {!user ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-[#111111] dark:text-white">
                Sign in to persist your mock test history and analytics
              </p>
              <p className="mt-1 text-xs text-[#525252] dark:text-[#A3A3A8]">
                Every submitted attempt is automatically graded on the server and saved to your
                student profile.
              </p>
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="mt-4 rounded-lg bg-[#111111] px-4 py-2 text-xs font-semibold text-white hover:bg-[#262626] dark:bg-[#F5F5F5] dark:text-[#111111] dark:hover:bg-white"
              >
                Sign In to Track Progress
              </button>
            </div>
          ) : recentAttempts.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-[#111111] dark:text-white">
                No tests submitted yet
              </p>
              <p className="mt-1 text-xs text-[#525252] dark:text-[#A3A3A8]">
                Complete your first Subject-wise or Full-Length Mock Test to unlock trend graphs and
                All-India leaderboard ranking.
              </p>
              <button
                type="button"
                onClick={() => onStartTest('mock-gate-sub-operating-systems')}
                className="mt-4 rounded-lg bg-[#111111] px-4 py-2 text-xs font-semibold text-white hover:bg-[#262626] dark:bg-[#F5F5F5] dark:text-[#111111] dark:hover:bg-white"
              >
                Start Operating Systems Subject Test (25Q · 30M)
              </button>
            </div>
          ) : (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E5E5E5] text-xs font-medium text-[#737373] dark:border-[#27272D] dark:text-[#A3A3A8]">
                    <th className="py-3 pr-3">Examination</th>
                    <th className="py-3 px-3 text-right">Score</th>
                    <th className="py-3 px-3 text-right">Accuracy</th>
                    <th className="py-3 px-3 text-right">Time</th>
                    <th className="py-3 pl-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5E5] dark:divide-[#27272D]">
                  {recentAttempts.map((att) => (
                    <tr
                      key={att.id}
                      className="hover:bg-[#F5F5F5]/60 dark:hover:bg-[#1C1C22]"
                    >
                      <td className="py-3 pr-3">
                        <p className="font-medium text-[#111111] dark:text-white">
                          {att.testTitle}
                        </p>
                        <p className="text-xs text-[#737373] dark:text-[#A3A3A8]">
                          {att.difficulty} · {new Date(att.submittedAt).toLocaleDateString('en-IN')}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold text-[#111111] tabular-nums dark:text-white">
                        {att.marksObtained}/{att.maxMarks}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-[#525252] tabular-nums dark:text-[#A3A3A8]">
                        {att.accuracy}%
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-[#525252] tabular-nums dark:text-[#A3A3A8]">
                        {formatDuration(att.timeTakenSec)}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenAttempt(att.id)}
                          className="text-xs font-semibold text-[#8A6D14] hover:underline whitespace-nowrap dark:text-[#D4AF37]"
                        >
                          View Report
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Preparation Progress & Recommended Next Test */}
        <div className="space-y-6">
          <div className="rounded-xl border border-[#E5E5E5] bg-white p-6 dark:border-[#27272D] dark:bg-[#141418]">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#111111] dark:text-white">
                Syllabus Coverage
              </h3>
              <TrendingUp className="h-4 w-4 text-[#8A6D14] dark:text-[#D4AF37]" />
            </div>
            <p className="mt-1 text-xs text-[#525252] dark:text-[#A3A3A8]">
              {attemptedSubjectsCount} of 11 GATE CS & IT subjects tested
            </p>
            <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[#F5F5F5] dark:bg-[#222229]">
              <div
                className="h-full rounded-full bg-[#D4AF37] transition-all"
                style={{ width: `${Math.round((attemptedSubjectsCount / 11) * 100)}%` }}
              />
            </div>
            <div className="mt-4 flex items-center justify-between text-xs text-[#525252] dark:text-[#A3A3A8]">
              <span className="font-mono tabular-nums">
                {Math.round((attemptedSubjectsCount / 11) * 100)}% complete
              </span>
              <button
                type="button"
                onClick={() => onNavigate('analytics')}
                className="font-semibold text-[#111111] hover:underline dark:text-white"
              >
                Full Analytics
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-[#D4AF37]/50 bg-[#FAF6E8]/50 p-6 dark:border-[#D4AF37]/40 dark:bg-[#1E1B11]">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[#8A6D14] dark:text-[#E5C158]">
                Recommended Next Test
              </p>
              <Target className="h-4 w-4 text-[#8A6D14] dark:text-[#D4AF37]" />
            </div>
            <h3 className="mt-2 font-display text-base font-bold text-[#111111] dark:text-white">
              {analytics?.recommendedTest?.title || 'GATE Level Full-Length Mock Test 1'}
            </h3>
            <p className="mt-1.5 text-xs text-[#525252] dark:text-[#B4B4BC]">
              {(analytics?.recommendedTest?.totalQuestions ?? 65)} Questions ·{' '}
              {(analytics?.recommendedTest?.maxMarks ?? 100)} Marks ·{' '}
              {(analytics?.recommendedTest?.durationMinutes ?? 180)} Minutes
            </p>
            <div className="mt-4 flex items-center gap-3 text-xs text-[#525252] dark:text-[#B4B4BC]">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                Timed CBT
              </span>
              <span className="inline-flex items-center gap-1">
                <Award className="h-3.5 w-3.5 text-[#8A6D14] dark:text-[#D4AF37]" />
                PDF Report & AIR Est.
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                onStartTest(analytics?.recommendedTest?.id || 'mock-gate-full-1')
              }
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-[#111111] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#262626] dark:bg-[#D4AF37] dark:text-[#111111] dark:hover:bg-[#c5a02e]"
            >
              Launch Examination
              <ArrowRight className="h-3.5 w-3.5 text-[#D4AF37] dark:text-[#111111]" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
