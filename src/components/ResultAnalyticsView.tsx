import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Clock,
  Download,
  Info,
  MinusCircle,
  RotateCcw,
  Target,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AttemptDetail } from '../shared/types';
import {
  formatCorrectAnswer,
  formatDuration,
  formatUserResponse,
} from '../shared/scoring';
import { downloadReportCardPdf } from '../utils/reportPdf';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

interface ResultAnalyticsViewProps {
  attempt: AttemptDetail;
  persisted?: boolean;
  onBack: () => void;
  onRetake: (testId: string) => void;
}

export function ResultAnalyticsView({
  attempt,
  persisted = true,
  onBack,
  onRetake,
}: ResultAnalyticsViewProps) {
  const { user, openAuthModal } = useAuth();
  const { isDark } = useTheme();
  const [activeTab, setActiveTab] = useState<'analytics' | 'solutions'>('analytics');
  const [solutionFilter, setSolutionFilter] = useState<
    'all' | 'incorrect' | 'correct' | 'unattempted' | 'marked'
  >('all');
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(new Set());

  const gridColor = isDark ? '#27272D' : '#E5E5E5';
  const tickColor = isDark ? '#A3A3A8' : '#525252';
  const maxBarColor = isDark ? '#2E2E38' : '#E5E5E5';
  const obtainedBarColor = isDark ? '#D4AF37' : '#111111';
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
    if (!user) return;
    apiRequest<{ bookmarks: Array<{ questionId: string }> }>('/api/bookmarks')
      .then((res) => {
        setBookmarkedIds(new Set(res.bookmarks.map((b) => b.questionId)));
      })
      .catch(() => {});
  }, [user]);

  const handleToggleBookmark = async (questionId: string) => {
    if (!user) {
      openAuthModal('login');
      return;
    }
    const exists = bookmarkedIds.has(questionId);
    setBookmarkedIds((prev) => {
      const next = new Set(prev);
      if (exists) next.delete(questionId);
      else next.add(questionId);
      return next;
    });
    try {
      if (exists) {
        await apiRequest(`/api/bookmarks/${encodeURIComponent(questionId)}`, { method: 'DELETE' });
      } else {
        await apiRequest('/api/bookmarks', {
          method: 'POST',
          body: { questionId },
        });
      }
    } catch {
      setBookmarkedIds((prev) => {
        const next = new Set(prev);
        if (exists) next.add(questionId);
        else next.delete(questionId);
        return next;
      });
    }
  };

  const avgTimePerQuestion =
    attempt.totalQuestions > 0
      ? Math.round(attempt.timeTakenSec / attempt.totalQuestions)
      : 0;

  const outcomePieData = [
    { name: 'Correct', value: attempt.correctCount, color: '#16A34A' },
    { name: 'Incorrect', value: attempt.incorrectCount, color: '#DC2626' },
    { name: 'Unattempted', value: attempt.unattemptedCount, color: isDark ? '#52525B' : '#A3A3A3' },
  ];

  const subjectChartData = attempt.subjectBreakdown.map((s) => ({
    subject:
      s.subject.length > 18 ? `${s.subject.slice(0, 16)}…` : s.subject,
    fullSubject: s.subject,
    marks: s.marksObtained,
    maxMarks: s.maxMarks,
    accuracy: s.accuracy,
  }));

  const timeChartData = attempt.responses.slice(0, 30).map((r) => ({
    q: `Q${r.questionNumber}`,
    seconds: r.timeSpentSec,
    outcome: r.outcome,
  }));

  const filteredSolutions = useMemo(() => {
    return attempt.responses.filter((r) => {
      if (solutionFilter === 'incorrect') return r.outcome === 'incorrect';
      if (solutionFilter === 'correct') return r.outcome === 'correct';
      if (solutionFilter === 'unattempted') return r.outcome === 'unattempted';
      if (solutionFilter === 'marked') {
        return r.status === 'marked_review' || r.status === 'answered_marked';
      }
      return true;
    });
  }, [attempt.responses, solutionFilter]);

  return (
    <div className="space-y-8">
      {/* Top Action Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E5E5E5] pb-6 dark:border-[#27272D] lg:flex-row lg:items-center">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#525252] hover:text-[#111111] dark:text-[#A3A3A8] dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Portal
          </button>
          <h1 className="mt-2 font-display text-2xl font-bold text-[#111111] dark:text-white sm:text-3xl">
            {attempt.testTitle}
          </h1>
          <p className="mt-1 text-xs text-[#525252] dark:text-[#A3A3A8]">
            {attempt.difficulty} · {attempt.subject} · Submitted{' '}
            {new Date(attempt.submittedAt).toLocaleString('en-IN', {
              dateStyle: 'medium',
              timeStyle: 'short',
            })}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => downloadReportCardPdf(attempt)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2.5 text-xs font-bold text-[#111111] transition-colors hover:bg-[#c5a02e] whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            Download Report Card
          </button>
          <button
            type="button"
            onClick={() => onRetake(attempt.testId)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#111111] bg-white px-4 py-2.5 text-xs font-semibold text-[#111111] transition-colors hover:bg-[#111111] hover:text-white whitespace-nowrap dark:border-[#3F3F46] dark:bg-[#1C1C22] dark:text-[#F5F5F5] dark:hover:border-[#D4AF37] dark:hover:bg-[#D4AF37] dark:hover:text-[#111111]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Re-attempt Test
          </button>
        </div>
      </div>

      {/* Guest persistence notice */}
      {!persisted && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D4AF37] bg-[#FAF6E8] px-5 py-3.5 text-xs text-[#111111] dark:border-[#D4AF37]/60 dark:bg-[#1E1B11] dark:text-[#F5F5F5]">
          <p>
            <strong>Guest Evaluation Mode:</strong> Sign in or create a free GateArena student
            account so future attempts are saved to your history and All-India Leaderboard.
          </p>
          <button
            type="button"
            onClick={() => openAuthModal('register')}
            className="rounded-md bg-[#111111] px-3 py-1.5 font-semibold text-white whitespace-nowrap dark:bg-[#D4AF37] dark:text-[#111111]"
          >
            Create Account
          </button>
        </div>
      )}

      {/* Primary KPI Grid */}
      <section aria-label="Result overview metrics" className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="col-span-2 rounded-xl border border-[#111111] bg-[#111111] p-5 text-white dark:border-[#D4AF37]/50 dark:bg-[#18181E] lg:col-span-1">
          <p className="text-xs font-semibold text-[#D4AF37]">Total Marks Obtained</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums">
            {attempt.marksObtained}
            <span className="text-base font-normal text-[#A3A3A3]"> / {attempt.maxMarks}</span>
          </p>
          <p className="mt-1 font-mono text-xs text-[#D4D4D4] tabular-nums">
            {Math.round((attempt.marksObtained / Math.max(1, attempt.maxMarks)) * 1000) / 10}% score
          </p>
        </div>

        <div className="rounded-xl border border-[#E5E5E5] bg-white p-5 dark:border-[#27272D] dark:bg-[#141418]">
          <p className="text-xs font-medium text-[#525252] dark:text-[#A3A3A8]">Accuracy</p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#111111] tabular-nums dark:text-white">
            {attempt.accuracy}%
          </p>
          <p className="mt-1 text-xs text-[#737373] dark:text-[#A3A3A8]">
            {attempt.correctCount + attempt.incorrectCount} attempted of {attempt.totalQuestions}
          </p>
        </div>

        <div className="rounded-xl border border-[#E5E5E5] bg-white p-5 dark:border-[#27272D] dark:bg-[#141418]">
          <p className="text-xs font-medium text-[#525252] dark:text-[#A3A3A8]">
            Correct / Incorrect
          </p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums">
            <span className="text-[#16A34A] dark:text-emerald-400">{attempt.correctCount}</span>
            <span className="mx-1 text-[#D4D4D4] dark:text-[#3F3F46]">/</span>
            <span className="text-[#DC2626] dark:text-red-400">{attempt.incorrectCount}</span>
          </p>
          <p className="mt-1 text-xs text-[#737373] dark:text-[#A3A3A8]">
            {attempt.unattemptedCount} unattempted
          </p>
        </div>

        <div className="rounded-xl border border-[#E5E5E5] bg-white p-5 dark:border-[#27272D] dark:bg-[#141418]">
          <p className="text-xs font-medium text-[#525252] dark:text-[#A3A3A8]">Total Time Taken</p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#111111] tabular-nums dark:text-white">
            {formatDuration(attempt.timeTakenSec)}
          </p>
          <p className="mt-1 font-mono text-xs text-[#737373] tabular-nums dark:text-[#A3A3A8]">
            Avg {avgTimePerQuestion}s / question
          </p>
        </div>

        <div className="rounded-xl border border-[#D4AF37]/60 bg-[#FAF6E8]/50 p-5 dark:border-[#D4AF37]/50 dark:bg-[#1E1B11]">
          <p className="text-xs font-semibold text-[#8A6D14] dark:text-[#E5C158]">
            {attempt.rankEstimation.projectedGateAir ? 'Est. GATE AIR' : 'Platform Standing'}
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#111111] tabular-nums dark:text-white">
            {attempt.rankEstimation.projectedGateAir
              ? `#${attempt.rankEstimation.projectedGateAir.toLocaleString('en-IN')}`
              : `#${attempt.rankEstimation.platformRank} / ${attempt.rankEstimation.platformTotalParticipants}`}
          </p>
          <p className="mt-1 font-mono text-xs text-[#525252] tabular-nums dark:text-[#B4B4BC]">
            {attempt.rankEstimation.projectedGatePercentile
              ? `${attempt.rankEstimation.projectedGatePercentile}%ile (Model)`
              : `${attempt.rankEstimation.platformPercentile}%ile (Cohort)`}
          </p>
        </div>
      </section>

      {/* Primary View Switcher: Analytics vs Detailed Solutions */}
      <div className="flex items-center justify-between border-b border-[#E5E5E5] dark:border-[#27272D]">
        <div className="flex items-center gap-6" role="tablist" aria-label="Result sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'analytics'}
            onClick={() => setActiveTab('analytics')}
            className={`border-b-2 pb-3 text-sm font-semibold transition-colors ${
              activeTab === 'analytics'
                ? 'border-[#111111] text-[#111111] dark:border-[#D4AF37] dark:text-white'
                : 'border-transparent text-[#737373] hover:text-[#111111] dark:text-[#A3A3A8] dark:hover:text-white'
            }`}
          >
            Performance Analytics & Rank
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'solutions'}
            onClick={() => setActiveTab('solutions')}
            className={`border-b-2 pb-3 text-sm font-semibold transition-colors ${
              activeTab === 'solutions'
                ? 'border-[#111111] text-[#111111] dark:border-[#D4AF37] dark:text-white'
                : 'border-transparent text-[#737373] hover:text-[#111111] dark:text-[#A3A3A8] dark:hover:text-white'
            }`}
          >
            Detailed Solutions & Explanations ({attempt.responses.length})
          </button>
        </div>
      </div>

      {/* TAB 1: ANALYTICS & RANK */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          {/* Rank & Percentile Estimation Panel + Feedback */}
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="rounded-xl border border-[#E5E5E5] bg-white p-6 dark:border-[#27272D] dark:bg-[#141418] lg:col-span-2">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-[#8A6D14] dark:text-[#D4AF37]" />
                <h2 className="font-display text-lg font-bold text-[#111111] dark:text-white">
                  Rank & Percentile Estimation
                </h2>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div className="rounded-lg border border-[#E5E5E5] bg-[#F5F5F5]/60 p-4 dark:border-[#27272D] dark:bg-[#1C1C22]">
                  <p className="text-xs font-semibold text-[#525252] dark:text-[#A3A3A8]">
                    GateArena Platform Cohort
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-[#111111] tabular-nums dark:text-white">
                    Rank #{attempt.rankEstimation.platformRank}{' '}
                    <span className="text-sm font-normal text-[#737373] dark:text-[#A3A3A8]">
                      of {attempt.rankEstimation.platformTotalParticipants}
                    </span>
                  </p>
                  <p className="mt-1 font-mono text-xs text-[#8A6D14] tabular-nums dark:text-[#D4AF37]">
                    {attempt.rankEstimation.platformPercentile}th Percentile (Genuine Submissions)
                  </p>
                </div>

                <div className="rounded-lg border border-[#D4AF37]/50 bg-[#FAF6E8]/50 p-4 dark:border-[#D4AF37]/40 dark:bg-[#1E1B11]">
                  <p className="text-xs font-semibold text-[#8A6D14] dark:text-[#E5C158]">
                    Projected All-India GATE Standing
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-[#111111] tabular-nums dark:text-white">
                    {attempt.rankEstimation.projectedGateAir
                      ? `AIR ~${attempt.rankEstimation.projectedGateAir.toLocaleString('en-IN')}`
                      : 'Full-Length Only'}
                  </p>
                  <p className="mt-1 font-mono text-xs text-[#525252] tabular-nums dark:text-[#B4B4BC]">
                    {attempt.rankEstimation.projectedGatePercentile
                      ? `${attempt.rankEstimation.projectedGatePercentile}th Percentile (Statistical Curve)`
                      : 'Available on 100-mark full tests'}
                  </p>
                </div>
              </div>

              <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-[#525252] dark:text-[#A3A3A8]">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#8A6D14] dark:text-[#D4AF37]" />
                <span>{attempt.rankEstimation.methodologyNote}</span>
              </p>
            </div>

            <div className="rounded-xl border border-[#E5E5E5] bg-white p-6 dark:border-[#27272D] dark:bg-[#141418]">
              <div className="flex items-center gap-2">
                <Target className="h-5 w-5 text-[#111111] dark:text-[#D4AF37]" />
                <h2 className="font-display text-lg font-bold text-[#111111] dark:text-white">
                  Diagnostic Summary
                </h2>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-[#525252] dark:text-[#A3A3A8]">
                {attempt.feedbackSummary}
              </p>

              <div className="mt-4 space-y-3 border-t border-[#E5E5E5] pt-4 text-xs dark:border-[#27272D]">
                <div>
                  <p className="font-semibold text-[#16A34A] dark:text-emerald-400">
                    Strong Subjects
                  </p>
                  <p className="mt-0.5 text-[#111111] dark:text-[#F5F5F5]">
                    {attempt.strengths.length > 0
                      ? attempt.strengths.join(' · ')
                      : 'Complete more questions accurately to identify strengths'}
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-[#DC2626] dark:text-red-400">
                    Priority Improvement Areas
                  </p>
                  <p className="mt-0.5 text-[#111111] dark:text-[#F5F5F5]">
                    {attempt.weaknesses.length > 0
                      ? attempt.weaknesses.join(' · ')
                      : 'Strong uniform accuracy across tested subjects'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Charts Row */}
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Subject-wise Performance Chart */}
            <div className="rounded-xl border border-[#E5E5E5] bg-white p-6 dark:border-[#27272D] dark:bg-[#141418] lg:col-span-2">
              <h3 className="font-display text-base font-bold text-[#111111] dark:text-white">
                Subject-wise Marks Obtained vs Maximum Marks
              </h3>
              <p className="text-xs text-[#525252] dark:text-[#A3A3A8]">
                Net GATE marks after negative marking across tested subjects
              </p>
              <div className="mt-4 h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={subjectChartData}
                    margin={{ top: 10, right: 16, left: -10, bottom: 20 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                    <XAxis
                      dataKey="subject"
                      tick={{ fontSize: 11, fill: tickColor }}
                      angle={subjectChartData.length > 4 ? -20 : 0}
                      textAnchor={subjectChartData.length > 4 ? 'end' : 'middle'}
                      interval={0}
                      height={50}
                    />
                    <YAxis tick={{ fontSize: 11, fill: tickColor }} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar
                      dataKey="maxMarks"
                      name="Max Marks"
                      fill={maxBarColor}
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="marks"
                      name="Obtained Marks"
                      fill={obtainedBarColor}
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Outcome Distribution Pie Chart */}
            <div className="rounded-xl border border-[#E5E5E5] bg-white p-6 dark:border-[#27272D] dark:bg-[#141418]">
              <h3 className="font-display text-base font-bold text-[#111111] dark:text-white">
                Attempt Breakdown
              </h3>
              <p className="text-xs text-[#525252] dark:text-[#A3A3A8]">
                Correct vs Incorrect vs Unattempted
              </p>
              <div className="mt-2 h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={outcomePieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={80}
                      paddingAngle={2}
                    >
                      {outcomePieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 flex justify-center gap-4 text-xs">
                {outcomePieData.map((item) => (
                  <div key={item.name} className="flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-xs"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="text-[#525252] dark:text-[#A3A3A8]">
                      {item.name}:{' '}
                      <strong className="font-mono text-[#111111] tabular-nums dark:text-white">
                        {item.value}
                      </strong>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Time Spent Per Question Chart */}
          <div className="rounded-xl border border-[#E5E5E5] bg-white p-6 dark:border-[#27272D] dark:bg-[#141418]">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold text-[#111111] dark:text-white">
                  Time Spent per Question (Seconds)
                </h3>
                <p className="text-xs text-[#525252] dark:text-[#A3A3A8]">
                  {attempt.responses.length > 30
                    ? 'Showing Q1–Q30 pacing profile (full question timings visible in Solutions tab)'
                    : 'Pacing profile across all questions in this examination'}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[#525252] tabular-nums dark:text-[#A3A3A8]">
                <Clock className="h-3.5 w-3.5" />
                Avg {avgTimePerQuestion}s / Q
              </span>
            </div>
            <div className="mt-4 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={timeChartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="q" tick={{ fontSize: 10, fill: tickColor }} />
                  <YAxis tick={{ fontSize: 11, fill: tickColor }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="seconds" name="Seconds Spent" radius={[3, 3, 0, 0]}>
                    {timeChartData.map((entry, idx) => (
                      <Cell
                        key={idx}
                        fill={
                          entry.outcome === 'correct'
                            ? '#16A34A'
                            : entry.outcome === 'incorrect'
                            ? '#DC2626'
                            : '#D4AF37'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Topic-wise Accuracy Table */}
          <div className="rounded-xl border border-[#E5E5E5] bg-white p-6 dark:border-[#27272D] dark:bg-[#141418]">
            <h3 className="font-display text-base font-bold text-[#111111] dark:text-white">
              Topic-wise Accuracy Matrix
            </h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[#E5E5E5] text-xs font-semibold text-[#737373] dark:border-[#27272D] dark:text-[#A3A3A8]">
                    <th className="py-2.5 pr-3">Subject</th>
                    <th className="py-2.5 px-3">Topic</th>
                    <th className="py-2.5 px-3 text-right">Questions</th>
                    <th className="py-2.5 px-3 text-right">Correct</th>
                    <th className="py-2.5 px-3 text-right">Incorrect</th>
                    <th className="py-2.5 pl-3 text-right">Accuracy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5E5] dark:divide-[#27272D]">
                  {attempt.topicBreakdown.map((t, i) => (
                    <tr
                      key={`${t.subject}-${t.topic}-${i}`}
                      className="hover:bg-[#F5F5F5]/60 dark:hover:bg-[#1C1C22]"
                    >
                      <td className="py-2.5 pr-3 font-medium text-[#111111] dark:text-white">
                        {t.subject}
                      </td>
                      <td className="py-2.5 px-3 text-[#525252] dark:text-[#A3A3A8]">{t.topic}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums dark:text-[#F5F5F5]">
                        {t.totalQuestions}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[#16A34A] tabular-nums dark:text-emerald-400">
                        {t.correct}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[#DC2626] tabular-nums dark:text-red-400">
                        {t.incorrect}
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono font-semibold text-[#111111] tabular-nums dark:text-white">
                        {t.accuracy}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DETAILED SOLUTIONS & EXPLANATIONS */}
      {activeTab === 'solutions' && (
        <div className="space-y-5">
          {/* Solution Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-[#F5F5F5] p-1 dark:bg-[#18181D]">
              {(
                [
                  { id: 'all', label: `All (${attempt.responses.length})` },
                  { id: 'incorrect', label: `Incorrect (${attempt.incorrectCount})` },
                  { id: 'correct', label: `Correct (${attempt.correctCount})` },
                  { id: 'unattempted', label: `Unattempted (${attempt.unattemptedCount})` },
                  {
                    id: 'marked',
                    label: `Marked (${
                      attempt.responses.filter(
                        (r) => r.status === 'marked_review' || r.status === 'answered_marked'
                      ).length
                    })`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSolutionFilter(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    solutionFilter === tab.id
                      ? 'bg-white text-[#111111] shadow-xs dark:bg-[#27272F] dark:text-white'
                      : 'text-[#525252] hover:text-[#111111] dark:text-[#A3A3A8] dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredSolutions.length === 0 ? (
            <div className="rounded-xl border border-[#E5E5E5] bg-white py-12 text-center text-sm text-[#525252] dark:border-[#27272D] dark:bg-[#141418] dark:text-[#A3A3A8]">
              No questions match this filter.
            </div>
          ) : (
            <div className="space-y-5">
              {filteredSolutions.map((item) => {
                const isBookmarked = bookmarkedIds.has(item.questionId);
                return (
                  <article
                    key={item.questionId}
                    className="rounded-xl border border-[#E5E5E5] bg-white p-5 dark:border-[#27272D] dark:bg-[#141418] sm:p-6"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E5E5] pb-3 dark:border-[#27272D]">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#525252] dark:text-[#A3A3A8]">
                        <span className="font-mono font-bold text-[#111111] dark:text-white">
                          Q{item.questionNumber}
                        </span>
                        <span>·</span>
                        <span className="font-mono font-semibold text-[#111111] dark:text-white">
                          {item.type}
                        </span>
                        <span>·</span>
                        <span>{item.subject}</span>
                        <span>·</span>
                        <span>{item.topic}</span>
                        <span>·</span>
                        <span className="font-mono tabular-nums">{item.timeSpentSec}s spent</span>
                      </div>

                      <div className="flex items-center gap-3">
                        <span
                          className={`inline-flex items-center gap-1 font-mono text-xs font-bold tabular-nums ${
                            item.outcome === 'correct'
                              ? 'text-[#16A34A] dark:text-emerald-400'
                              : item.outcome === 'incorrect'
                              ? 'text-[#DC2626] dark:text-red-400'
                              : 'text-[#737373] dark:text-[#A3A3A8]'
                          }`}
                        >
                          {item.outcome === 'correct' ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : item.outcome === 'incorrect' ? (
                            <XCircle className="h-3.5 w-3.5" />
                          ) : (
                            <MinusCircle className="h-3.5 w-3.5" />
                          )}
                          {item.marksAwarded > 0 ? `+${item.marksAwarded}` : item.marksAwarded} /{' '}
                          {item.marks} Marks
                        </span>

                        <button
                          type="button"
                          onClick={() => handleToggleBookmark(item.questionId)}
                          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium ${
                            isBookmarked
                              ? 'border-[#D4AF37] bg-[#FAF6E8] text-[#8A6D14] dark:bg-[#231F12] dark:text-[#D4AF37]'
                              : 'border-[#E5E5E5] text-[#525252] hover:text-[#111111] dark:border-[#27272D] dark:text-[#A3A3A8] dark:hover:text-white'
                          }`}
                        >
                          {isBookmarked ? (
                            <BookmarkCheck className="h-3.5 w-3.5" />
                          ) : (
                            <Bookmark className="h-3.5 w-3.5" />
                          )}
                          {isBookmarked ? 'Bookmarked' : 'Bookmark'}
                        </button>
                      </div>
                    </div>

                    <p className="mt-3 text-xs text-[#737373] dark:text-[#A3A3A8]">
                      {item.sourceLabel}
                    </p>
                    <p className="mt-2 text-sm leading-relaxed text-[#111111] dark:text-[#F5F5F5] sm:text-[15px]">
                      {item.prompt}
                    </p>

                    {item.codeBlock && (
                      <pre className="mt-3 overflow-x-auto rounded-lg border border-[#E5E5E5] bg-[#F5F5F5] p-3.5 font-mono text-xs text-[#111111] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-[#F5F5F5]">
                        <code>{item.codeBlock}</code>
                      </pre>
                    )}

                    {item.options && (
                      <div className="mt-4 grid gap-2 sm:grid-cols-2">
                        {item.options.map((opt) => {
                          const isCorrectOpt = Array.isArray(item.correctAnswer)
                            ? item.correctAnswer.includes(opt.id)
                            : item.correctAnswer === opt.id;
                          const isUserOpt = Array.isArray(item.userResponse)
                            ? item.userResponse.includes(opt.id)
                            : item.userResponse === opt.id;

                          let styleClass =
                            'border-[#E5E5E5] bg-white text-[#111111] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-[#F5F5F5]';
                          if (isCorrectOpt) {
                            styleClass =
                              'border-[#16A34A] bg-green-50/70 text-[#111111] font-medium dark:border-emerald-500/70 dark:bg-emerald-950/40 dark:text-white';
                          } else if (isUserOpt && !isCorrectOpt) {
                            styleClass =
                              'border-[#DC2626] bg-red-50/70 text-[#111111] dark:border-red-500/70 dark:bg-red-950/40 dark:text-white';
                          }

                          return (
                            <div
                              key={opt.id}
                              className={`flex items-start justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs sm:text-sm ${styleClass}`}
                            >
                              <div className="flex gap-2">
                                <span className="font-mono font-bold">({opt.id})</span>
                                <span>{opt.text}</span>
                              </div>
                              {isCorrectOpt && (
                                <span className="shrink-0 text-[11px] font-bold text-[#16A34A] dark:text-emerald-400">
                                  Correct
                                </span>
                              )}
                              {isUserOpt && !isCorrectOpt && (
                                <span className="shrink-0 text-[11px] font-bold text-[#DC2626] dark:text-red-400">
                                  Your Choice
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Answer Comparison Strip */}
                    <div className="mt-4 flex flex-wrap gap-6 rounded-lg border border-[#E5E5E5] bg-[#F5F5F5]/60 px-4 py-3 text-xs dark:border-[#27272D] dark:bg-[#1C1C22]">
                      <div>
                        <span className="text-[#737373] dark:text-[#A3A3A8]">Your Response: </span>
                        <strong className="font-mono text-[#111111] dark:text-white">
                          {formatUserResponse(item.type, item.userResponse)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[#737373] dark:text-[#A3A3A8]">
                          Correct Answer:{' '}
                        </span>
                        <strong className="font-mono text-[#16A34A] dark:text-emerald-400">
                          {formatCorrectAnswer(item.correctAnswer)}
                        </strong>
                      </div>
                    </div>

                    {/* Step-by-Step Solution */}
                    <div className="mt-4 rounded-lg border border-[#E5E5E5] bg-white p-4 text-xs leading-relaxed dark:border-[#27272D] dark:bg-[#18181E]">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E5E5] pb-2 dark:border-[#27272D]">
                        <span className="font-bold text-[#111111] dark:text-white">
                          Step-by-Step Explanation
                        </span>
                        <span className="font-medium text-[#8A6D14] dark:text-[#E5C158]">
                          {item.keyConcept}
                        </span>
                      </div>
                      <p className="mt-2.5 text-[#111111] dark:text-[#F5F5F5]">{item.solution}</p>
                      {item.steps.length > 0 && (
                        <ol className="mt-2.5 list-decimal space-y-1 pl-4 text-[#525252] dark:text-[#A3A3A8]">
                          {item.steps.map((st, idx) => (
                            <li key={idx}>{st}</li>
                          ))}
                        </ol>
                      )}
                      {item.optionExplanations && (
                        <div className="mt-3 space-y-1 border-t border-[#E5E5E5] pt-2.5 text-[#525252] dark:border-[#27272D] dark:text-[#A3A3A8]">
                          {Object.entries(item.optionExplanations).map(([k, reason]) => (
                            <p key={k}>
                              <strong className="font-mono text-[#111111] dark:text-white">
                                ({k})
                              </strong>{' '}
                              {reason}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
