import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  FileText,
  Flag,
  Layers,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { TEST_CATALOG } from '../shared/testCatalog';
import { GATE_SUBJECTS, type Question } from '../shared/types';
import { formatCorrectAnswer, isResponseCorrect } from '../shared/scoring';

interface PyqViewProps {
  initialMode?: 'subject' | 'full';
  onStartTest: (testId: string) => void;
}

interface PyqApiResponse {
  questions: Question[];
  totalCount: number;
  years: number[];
  topicsBySubject: Record<string, string[]>;
  progressMap: Record<
    string,
    { isCorrect: boolean; markedForReview: boolean; selectedAnswer: unknown }
  >;
  bookmarkedIds: string[];
}

export function PyqView({ initialMode = 'subject', onStartTest }: PyqViewProps) {
  const { user, openAuthModal } = useAuth();
  const [mode, setMode] = useState<'subject' | 'full'>(initialMode);

  // Subject-wise filters
  const [subject, setSubject] = useState('All');
  const [topic, setTopic] = useState('All');
  const [year, setYear] = useState('All');
  const [marks, setMarks] = useState('All');
  const [qType, setQType] = useState('All');
  const [difficulty, setDifficulty] = useState('All');
  const [search, setSearch] = useState('');

  const [loading, setLoading] = useState(true);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [topicsBySubject, setTopicsBySubject] = useState<Record<string, string[]>>({});
  const [bookmarkedSet, setBookmarkedSet] = useState<Set<string>>(new Set());
  const [reviewSet, setReviewSet] = useState<Set<string>>(new Set());

  // Local interactive practice state per question
  const [draftAnswers, setDraftAnswers] = useState<Record<string, string | string[]>>({});
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>({});
  const [expandedSolutions, setExpandedSolutions] = useState<Record<string, boolean>>({});
  const [visibleCount, setVisibleCount] = useState(12);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (subject !== 'All') params.set('subject', subject);
    if (topic !== 'All') params.set('topic', topic);
    if (year !== 'All') params.set('year', year);
    if (marks !== 'All') params.set('marks', marks);
    if (qType !== 'All') params.set('type', qType);
    if (difficulty !== 'All') params.set('difficulty', difficulty);
    if (search.trim()) params.set('search', search.trim());

    apiRequest<PyqApiResponse>(`/api/pyq?${params.toString()}`)
      .then((res) => {
        if (!active) return;
        setQuestions(res.questions);
        setTopicsBySubject(res.topicsBySubject);
        setBookmarkedSet(new Set(res.bookmarkedIds));

        const rev = new Set<string>();
        const drafts: Record<string, string | string[]> = {};
        const checked: Record<string, boolean> = {};
        Object.entries(res.progressMap || {}).forEach(([qId, prog]) => {
          if (prog.markedForReview) rev.add(qId);
          if (prog.selectedAnswer !== null && prog.selectedAnswer !== undefined) {
            drafts[qId] = prog.selectedAnswer as string | string[];
            checked[qId] = true;
          }
        });
        setReviewSet(rev);
        setDraftAnswers((prev) => ({ ...drafts, ...prev }));
        setCheckedMap((prev) => ({ ...checked, ...prev }));
        setVisibleCount(12);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [subject, topic, year, marks, qType, difficulty, search, user]);

  const availableTopics = useMemo(() => {
    if (subject !== 'All') {
      return topicsBySubject[subject] || [];
    }
    const all = new Set<string>();
    Object.values(topicsBySubject).forEach((arr) => arr.forEach((t) => all.add(t)));
    return Array.from(all).sort();
  }, [subject, topicsBySubject]);

  const fullPyqPapers = useMemo(
    () =>
      TEST_CATALOG.filter((t) => t.category === 'pyq_full').sort(
        (a, b) => (b.year || 0) - (a.year || 0)
      ),
    []
  );

  const handleCheckAnswer = async (q: Question) => {
    const val = draftAnswers[q.id];
    if (!val || (Array.isArray(val) && val.length === 0)) return;
    setCheckedMap((prev) => ({ ...prev, [q.id]: true }));
    setExpandedSolutions((prev) => ({ ...prev, [q.id]: true }));
    if (user) {
      apiRequest(`/api/pyq/${encodeURIComponent(q.id)}/practice`, {
        method: 'POST',
        body: {
          selectedAnswer: val,
          markedForReview: reviewSet.has(q.id),
        },
      }).catch(() => {});
    }
  };

  const handleToggleReview = async (q: Question) => {
    const nextMarked = !reviewSet.has(q.id);
    setReviewSet((prev) => {
      const next = new Set(prev);
      if (nextMarked) next.add(q.id);
      else next.delete(q.id);
      return next;
    });
    if (user) {
      apiRequest(`/api/pyq/${encodeURIComponent(q.id)}/practice`, {
        method: 'POST',
        body: {
          selectedAnswer: draftAnswers[q.id] ?? null,
          markedForReview: nextMarked,
        },
      }).catch(() => {});
    }
  };

  const handleToggleBookmark = async (q: Question) => {
    if (!user) {
      openAuthModal('login');
      return;
    }
    const isBookmarked = bookmarkedSet.has(q.id);
    setBookmarkedSet((prev) => {
      const next = new Set(prev);
      if (isBookmarked) next.delete(q.id);
      else next.add(q.id);
      return next;
    });
    try {
      if (isBookmarked) {
        await apiRequest(`/api/bookmarks/${encodeURIComponent(q.id)}`, { method: 'DELETE' });
      } else {
        await apiRequest('/api/bookmarks', {
          method: 'POST',
          body: { questionId: q.id },
        });
      }
    } catch {
      setBookmarkedSet((prev) => {
        const next = new Set(prev);
        if (isBookmarked) next.add(q.id);
        else next.delete(q.id);
        return next;
      });
    }
  };

  return (
    <div className="space-y-8">
      {/* Header & Mode Switcher */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E5E5E5] pb-6 dark:border-[#27272D] md:flex-row md:items-end">
        <div>
          <p className="text-xs font-semibold text-[#8A6D14] dark:text-[#E5C158]">
            GATE CS & IT Archive (2022 – 2026)
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-[#111111] dark:text-white sm:text-3xl">
            Previous Year Questions
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#525252] dark:text-[#A3A3A8]">
            Practice structured GATE CS & IT questions by subject, topic, year, marks, difficulty,
            and type, or attempt complete year-wise question papers in timed CBT mode.
          </p>
        </div>

        <div
          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#F5F5F5] p-1 dark:bg-[#18181D]"
          role="tablist"
          aria-label="PYQ practice modes"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'subject'}
            onClick={() => setMode('subject')}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'subject'
                ? 'bg-white text-[#111111] shadow-xs dark:bg-[#27272F] dark:text-white'
                : 'text-[#525252] hover:text-[#111111] dark:text-[#A3A3A8] dark:hover:text-white'
            }`}
          >
            Subject-wise PYQ Practice
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'full'}
            onClick={() => setMode('full')}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'full'
                ? 'bg-white text-[#111111] shadow-xs dark:bg-[#27272F] dark:text-white'
                : 'text-[#525252] hover:text-[#111111] dark:text-[#A3A3A8] dark:hover:text-white'
            }`}
          >
            Full Previous Year Papers
          </button>
        </div>
      </div>

      {/* MODE B: FULL PREVIOUS YEAR PAPERS */}
      {mode === 'full' && (
        <section aria-label="Full Previous Year Papers" className="space-y-5">
          <div className="rounded-xl border border-[#E5E5E5] bg-[#F5F5F5]/70 px-5 py-4 text-xs text-[#525252] dark:border-[#27272D] dark:bg-[#141418] dark:text-[#A3A3A8]">
            Every full paper runs in the authentic 3-hour GATE Computer-Based Test interface with
            65 questions (10 General Aptitude + 55 Technical CS), 100 total marks, official negative
            marking, and complete post-exam analytics.
          </div>

          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {fullPyqPapers.map((paper) => (
              <div
                key={paper.id}
                className="flex flex-col justify-between rounded-xl border border-[#E5E5E5] bg-white p-6 transition-colors hover:border-[#111111]/40 dark:border-[#27272D] dark:bg-[#141418] dark:hover:border-[#D4AF37]/60"
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-display text-3xl font-extrabold tracking-tight text-[#111111] tabular-nums dark:text-white">
                      GATE {paper.year}
                    </span>
                    {paper.year === 2026 && (
                      <span className="text-xs font-semibold text-[#8A6D14] dark:text-[#E5C158]">
                        Latest Paper
                      </span>
                    )}
                  </div>
                  <h2 className="mt-2 font-display text-base font-bold text-[#111111] dark:text-white">
                    {paper.title}
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-[#525252] dark:text-[#A3A3A8]">
                    {paper.description}
                  </p>
                </div>

                <div className="mt-6 border-t border-[#E5E5E5] pt-4 dark:border-[#27272D]">
                  <div className="flex items-center justify-between font-mono text-xs text-[#525252] tabular-nums dark:text-[#A3A3A8]">
                    <span className="inline-flex items-center gap-1">
                      <FileText className="h-3.5 w-3.5 text-[#737373] dark:text-[#8E8E96]" />
                      {paper.totalQuestions} Qs
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Layers className="h-3.5 w-3.5 text-[#737373] dark:text-[#8E8E96]" />
                      {paper.maxMarks} Marks
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-[#737373] dark:text-[#8E8E96]" />
                      {paper.durationMinutes} min
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onStartTest(paper.id)}
                    className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-[#111111] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#262626] dark:bg-[#F5F5F5] dark:text-[#111111] dark:hover:bg-white"
                  >
                    Attempt GATE {paper.year} Paper
                    <ArrowRight className="h-3.5 w-3.5 text-[#D4AF37] dark:text-[#8A6D14]" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* MODE A: SUBJECT-WISE PYQ PRACTICE */}
      {mode === 'subject' && (
        <section aria-label="Subject-wise PYQ Practice" className="space-y-6">
          {/* Multi-Facet Filter Bar */}
          <div className="rounded-xl border border-[#E5E5E5] bg-[#F5F5F5]/60 p-4 dark:border-[#27272D] dark:bg-[#141418]">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
              <div>
                <label
                  htmlFor="pyq-subject"
                  className="block text-[11px] font-semibold text-[#525252] dark:text-[#A3A3A8]"
                >
                  Subject
                </label>
                <select
                  id="pyq-subject"
                  value={subject}
                  onChange={(e) => {
                    setSubject(e.target.value);
                    setTopic('All');
                  }}
                  className="mt-1 w-full rounded-lg border border-[#E5E5E5] bg-white px-3 py-2 text-xs text-[#111111] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-white"
                >
                  <option value="All">All 11 Subjects</option>
                  {GATE_SUBJECTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="pyq-topic"
                  className="block text-[11px] font-semibold text-[#525252] dark:text-[#A3A3A8]"
                >
                  Topic
                </label>
                <select
                  id="pyq-topic"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E5E5E5] bg-white px-3 py-2 text-xs text-[#111111] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-white"
                >
                  <option value="All">All Topics</option>
                  {availableTopics.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="pyq-year"
                  className="block text-[11px] font-semibold text-[#525252] dark:text-[#A3A3A8]"
                >
                  Exam Year
                </label>
                <select
                  id="pyq-year"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E5E5E5] bg-white px-3 py-2 text-xs text-[#111111] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-white"
                >
                  <option value="All">All Years</option>
                  {[2026, 2025, 2024, 2023, 2022].map((yr) => (
                    <option key={yr} value={yr}>
                      GATE {yr}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="pyq-marks"
                  className="block text-[11px] font-semibold text-[#525252] dark:text-[#A3A3A8]"
                >
                  Marks
                </label>
                <select
                  id="pyq-marks"
                  value={marks}
                  onChange={(e) => setMarks(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E5E5E5] bg-white px-3 py-2 text-xs text-[#111111] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-white"
                >
                  <option value="All">1 & 2 Marks</option>
                  <option value="1">1 Mark</option>
                  <option value="2">2 Marks</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="pyq-type"
                  className="block text-[11px] font-semibold text-[#525252] dark:text-[#A3A3A8]"
                >
                  Question Type
                </label>
                <select
                  id="pyq-type"
                  value={qType}
                  onChange={(e) => setQType(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E5E5E5] bg-white px-3 py-2 text-xs text-[#111111] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-white"
                >
                  <option value="All">MCQ / MSQ / NAT</option>
                  <option value="MCQ">MCQ</option>
                  <option value="MSQ">MSQ</option>
                  <option value="NAT">NAT</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="pyq-difficulty"
                  className="block text-[11px] font-semibold text-[#525252] dark:text-[#A3A3A8]"
                >
                  Difficulty
                </label>
                <select
                  id="pyq-difficulty"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E5E5E5] bg-white px-3 py-2 text-xs text-[#111111] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-white"
                >
                  <option value="All">All Levels</option>
                  <option value="Easy">Easy</option>
                  <option value="Moderate">Moderate</option>
                  <option value="Hard">Hard</option>
                </select>
              </div>
            </div>

            <div className="mt-3 flex flex-col justify-between gap-3 border-t border-[#E5E5E5] pt-3 dark:border-[#27272D] sm:flex-row sm:items-center">
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search question stem, concept, or GATE year..."
                aria-label="Search previous year questions"
                className="w-full rounded-lg border border-[#E5E5E5] bg-white px-3.5 py-2 text-xs text-[#111111] placeholder:text-[#A3A3A3] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-white dark:placeholder:text-[#737373] sm:max-w-sm"
              />
              <div className="flex items-center justify-between gap-4 text-xs text-[#525252] dark:text-[#A3A3A8] sm:justify-end">
                <span className="font-mono tabular-nums">
                  {questions.length} matching questions
                </span>
                {(subject !== 'All' ||
                  topic !== 'All' ||
                  year !== 'All' ||
                  marks !== 'All' ||
                  qType !== 'All' ||
                  difficulty !== 'All' ||
                  search) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSubject('All');
                      setTopic('All');
                      setYear('All');
                      setMarks('All');
                      setQType('All');
                      setDifficulty('All');
                      setSearch('');
                    }}
                    className="font-semibold text-[#8A6D14] hover:underline dark:text-[#D4AF37]"
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Question List */}
          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-44 animate-pulse rounded-xl border border-[#E5E5E5] bg-[#F5F5F5]/60 dark:border-[#27272D] dark:bg-[#141418]"
                />
              ))}
            </div>
          ) : questions.length === 0 ? (
            <div className="rounded-xl border border-[#E5E5E5] bg-white py-12 text-center dark:border-[#27272D] dark:bg-[#141418]">
              <p className="text-sm font-semibold text-[#111111] dark:text-white">
                No questions match the selected filter combination
              </p>
              <p className="mt-1 text-xs text-[#525252] dark:text-[#A3A3A8]">
                Try broadening the year, topic, or question type filter.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {questions.slice(0, visibleCount).map((q, index) => {
                const draft = draftAnswers[q.id];
                const isChecked = Boolean(checkedMap[q.id]);
                const isCorrect = isChecked ? isResponseCorrect(q, draft ?? null) : false;
                const isSolutionOpen = Boolean(expandedSolutions[q.id]);
                const isBookmarked = bookmarkedSet.has(q.id);
                const isReviewed = reviewSet.has(q.id);

                return (
                  <article
                    key={q.id}
                    className="rounded-xl border border-[#E5E5E5] bg-white p-5 dark:border-[#27272D] dark:bg-[#141418] sm:p-6"
                  >
                    {/* Metadata Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E5E5] pb-3 dark:border-[#27272D]">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#525252] dark:text-[#A3A3A8]">
                        <span className="font-mono font-bold text-[#111111] dark:text-white">
                          #{index + 1}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-[#8A6D14] dark:text-[#E5C158]">
                          {q.sourceLabel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{q.subject}</span>
                        <span aria-hidden="true">·</span>
                        <span>{q.topic}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-semibold text-[#111111] dark:text-white">
                          {q.type} · {q.marks} {q.marks === 1 ? 'Mark' : 'Marks'} ·{' '}
                          {q.marks === 1 && q.type === 'MCQ'
                            ? 'Easy'
                            : q.marks === 2 && (q.type === 'MSQ' || q.type === 'NAT')
                            ? 'Hard'
                            : 'Moderate'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleReview(q)}
                          aria-label={`Mark question ${index + 1} for review`}
                          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                            isReviewed
                              ? 'border-[#7C3AED] bg-[#7C3AED]/10 text-[#7C3AED] dark:bg-[#7C3AED]/20 dark:text-purple-300'
                              : 'border-[#E5E5E5] text-[#525252] hover:text-[#111111] dark:border-[#27272D] dark:text-[#A3A3A8] dark:hover:text-white'
                          }`}
                        >
                          <Flag className="h-3.5 w-3.5" />
                          {isReviewed ? 'In Review' : 'Review'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleBookmark(q)}
                          aria-label={`Bookmark question ${index + 1}`}
                          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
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
                          {isBookmarked ? 'Saved' : 'Bookmark'}
                        </button>
                      </div>
                    </div>

                    {/* Question Stem */}
                    <p className="mt-4 text-sm leading-relaxed text-[#111111] dark:text-[#F5F5F5] sm:text-[15px]">
                      {q.prompt}
                    </p>

                    {q.codeBlock && (
                      <pre className="mt-3 overflow-x-auto rounded-lg border border-[#E5E5E5] bg-[#F5F5F5] p-3.5 font-mono text-xs text-[#111111] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-[#F5F5F5]">
                        <code>{q.codeBlock}</code>
                      </pre>
                    )}

                    {/* Practice Inputs */}
                    <div className="mt-4">
                      {q.type === 'MCQ' && q.options && (
                        <div className="grid gap-2 sm:grid-cols-2">
                          {q.options.map((opt) => {
                            const selected = draft === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  setDraftAnswers((prev) => ({ ...prev, [q.id]: opt.id }));
                                  setCheckedMap((prev) => ({ ...prev, [q.id]: false }));
                                }}
                                className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-left text-xs transition-colors sm:text-sm ${
                                  selected
                                    ? 'border-[#111111] bg-[#FAF6E8] font-medium text-[#111111] dark:border-[#D4AF37] dark:bg-[#231F12] dark:text-white'
                                    : 'border-[#E5E5E5] bg-white text-[#111111] hover:border-[#111111]/40 dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-[#F5F5F5] dark:hover:border-[#D4AF37]/50'
                                }`}
                              >
                                <span className="font-mono font-bold text-[#525252] dark:text-[#A3A3A8]">
                                  ({opt.id})
                                </span>
                                <span>{opt.text}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {q.type === 'MSQ' && q.options && (
                        <div className="grid gap-2 sm:grid-cols-2">
                          {q.options.map((opt) => {
                            const list = Array.isArray(draft) ? draft : [];
                            const selected = list.includes(opt.id);
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  const next = selected
                                    ? list.filter((x) => x !== opt.id)
                                    : [...list, opt.id].sort();
                                  setDraftAnswers((prev) => ({ ...prev, [q.id]: next }));
                                  setCheckedMap((prev) => ({ ...prev, [q.id]: false }));
                                }}
                                className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-left text-xs transition-colors sm:text-sm ${
                                  selected
                                    ? 'border-[#111111] bg-[#FAF6E8] font-medium text-[#111111] dark:border-[#D4AF37] dark:bg-[#231F12] dark:text-white'
                                    : 'border-[#E5E5E5] bg-white text-[#111111] hover:border-[#111111]/40 dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-[#F5F5F5] dark:hover:border-[#D4AF37]/50'
                                }`}
                              >
                                <span className="font-mono font-bold text-[#525252] dark:text-[#A3A3A8]">
                                  [{selected ? '✓' : ' '}] {opt.id}.
                                </span>
                                <span>{opt.text}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {q.type === 'NAT' && (
                        <div className="flex max-w-xs items-center gap-2">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={typeof draft === 'string' ? draft : ''}
                            onChange={(e) => {
                              if (/^-?\d*\.?\d*$/.test(e.target.value)) {
                                setDraftAnswers((prev) => ({ ...prev, [q.id]: e.target.value }));
                                setCheckedMap((prev) => ({ ...prev, [q.id]: false }));
                              }
                            }}
                            placeholder="Enter numerical answer"
                            aria-label={`Numerical answer for question ${index + 1}`}
                            className="w-full rounded-lg border border-[#E5E5E5] bg-white px-3.5 py-2 font-mono text-sm text-[#111111] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-white dark:placeholder:text-[#737373]"
                          />
                        </div>
                      )}
                    </div>

                    {/* Action Bar */}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-2">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleCheckAnswer(q)}
                          disabled={!draft || (Array.isArray(draft) && draft.length === 0)}
                          className="rounded-lg bg-[#111111] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#262626] disabled:opacity-40 dark:bg-[#F5F5F5] dark:text-[#111111] dark:hover:bg-white"
                        >
                          Check Answer
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedSolutions((prev) => ({
                              ...prev,
                              [q.id]: !prev[q.id],
                            }))
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E5E5] bg-white px-3.5 py-2 text-xs font-semibold text-[#111111] hover:bg-[#F5F5F5] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-[#F5F5F5] dark:hover:bg-[#24242C]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          {isSolutionOpen ? 'Hide Solution' : 'View Solution'}
                          {isSolutionOpen ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>

                      {isChecked && (
                        <div
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                            isCorrect
                              ? 'text-[#16A34A] dark:text-emerald-400'
                              : 'text-[#DC2626] dark:text-red-400'
                          }`}
                        >
                          {isCorrect ? (
                            <>
                              <CheckCircle2 className="h-4 w-4" />
                              Correct Answer (+{q.marks} {q.marks === 1 ? 'mark' : 'marks'})
                            </>
                          ) : (
                            <>
                              <XCircle className="h-4 w-4" />
                              Incorrect · Correct: {formatCorrectAnswer(q.correctAnswer)}
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Verified Detailed Solution */}
                    {isSolutionOpen && (
                      <div className="mt-4 rounded-lg border border-[#E5E5E5] bg-[#F5F5F5]/75 p-4 text-xs leading-relaxed text-[#111111] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-[#F5F5F5]">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E5E5] pb-2 dark:border-[#27272D]">
                          <span className="font-bold text-[#111111] dark:text-white">
                            Correct Answer: {formatCorrectAnswer(q.correctAnswer)}
                          </span>
                          <span className="font-medium text-[#8A6D14] dark:text-[#E5C158]">
                            {q.keyConcept}
                          </span>
                        </div>
                        <p className="mt-2.5 text-[#111111] dark:text-[#F5F5F5]">{q.solution}</p>
                        {q.steps.length > 0 && (
                          <ol className="mt-2.5 list-decimal space-y-1 pl-4 text-[#525252] dark:text-[#A3A3A8]">
                            {q.steps.map((step, sIdx) => (
                              <li key={sIdx}>{step}</li>
                            ))}
                          </ol>
                        )}
                        {q.optionExplanations && (
                          <div className="mt-3 space-y-1 border-t border-[#E5E5E5] pt-2.5 text-[#525252] dark:border-[#27272D] dark:text-[#A3A3A8]">
                            {Object.entries(q.optionExplanations).map(([optKey, reason]) => (
                              <p key={optKey}>
                                <strong className="font-mono text-[#111111] dark:text-white">
                                  ({optKey})
                                </strong>{' '}
                                {reason}
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}

              {visibleCount < questions.length && (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((c) => c + 12)}
                    className="rounded-lg border border-[#111111] bg-white px-5 py-2.5 text-xs font-semibold text-[#111111] hover:bg-[#111111] hover:text-white dark:border-[#3F3F46] dark:bg-[#1C1C22] dark:text-[#F5F5F5] dark:hover:border-[#D4AF37] dark:hover:bg-[#D4AF37] dark:hover:text-[#111111]"
                  >
                    Load More Questions ({questions.length - visibleCount} remaining)
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
