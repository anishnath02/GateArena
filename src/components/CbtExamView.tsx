import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookmarkCheck,
  Calculator,
  CheckCircle2,
  Clock,
  Grid3X3,
  Moon,
  RotateCcw,
  Send,
  Sun,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { formatDuration } from '../shared/scoring';
import type {
  AttemptDetail,
  PaletteStatus,
  PublicQuestion,
  TestConfig,
  UserAnswerState,
} from '../shared/types';

interface CbtExamViewProps {
  testId: string;
  onExit: () => void;
  onSubmitted: (attempt: AttemptDetail, persisted: boolean) => void;
}

interface StartExamResponse {
  test: TestConfig;
  questions: PublicQuestion[];
  savedSession: {
    currentQuestionIndex: number;
    remainingSec: number;
    state: Record<string, UserAnswerState>;
    updatedAt: string;
  } | null;
}

function hasAnswerValue(q: PublicQuestion, st?: UserAnswerState): boolean {
  if (!st) return false;
  if (q.type === 'MCQ') return Boolean(st.selectedOption);
  if (q.type === 'MSQ') return Boolean(st.selectedOptions && st.selectedOptions.length > 0);
  return Boolean(st.natValue && st.natValue.trim() !== '');
}

export function CbtExamView({ testId, onExit, onSubmitted }: CbtExamViewProps) {
  const { user } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [test, setTest] = useState<TestConfig | null>(null);
  const [questions, setQuestions] = useState<PublicQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, UserAnswerState>>({});
  const [remainingSec, setRemainingSec] = useState(3600);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showExitModal, setShowExitModal] = useState(false);
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);
  const [showNumpad, setShowNumpad] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [resumedNotice, setResumedNotice] = useState(false);

  const answersRef = useRef(answers);
  answersRef.current = answers;
  const remainingRef = useRef(remainingSec);
  remainingRef.current = remainingSec;
  const currentIdxRef = useRef(currentIdx);
  currentIdxRef.current = currentIdx;
  const hasAutoSubmittedRef = useRef(false);
  const lastTickRef = useRef<number>(Date.now());

  // Load exam paper from server (answer keys stripped on backend)
  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    hasAutoSubmittedRef.current = false;

    apiRequest<StartExamResponse>(`/api/tests/${encodeURIComponent(testId)}/start`)
      .then((res) => {
        if (!active) return;
        setTest(res.test);
        setQuestions(res.questions);

        const initialMap: Record<string, UserAnswerState> = {};
        res.questions.forEach((q, idx) => {
          initialMap[q.id] = {
            questionId: q.id,
            status: idx === 0 ? 'not_answered' : 'not_visited',
            timeSpentSec: 0,
          };
        });

        if (res.savedSession && res.savedSession.remainingSec > 0) {
          const restored: Record<string, UserAnswerState> = { ...initialMap };
          Object.entries(res.savedSession.state || {}).forEach(([k, v]) => {
            if (restored[k] && v) restored[k] = v;
          });
          setAnswers(restored);
          setCurrentIdx(
            Math.min(res.questions.length - 1, Math.max(0, res.savedSession.currentQuestionIndex))
          );
          setRemainingSec(res.savedSession.remainingSec);
          setResumedNotice(true);
        } else {
          setAnswers(initialMap);
          setCurrentIdx(0);
          setRemainingSec(res.test.durationMinutes * 60);
        }
        lastTickRef.current = Date.now();
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load examination.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [testId]);

  // Persist progress helper for signed-in users
  const persistProgress = useCallback(() => {
    if (!user || !test || submitting) return;
    apiRequest(`/api/sessions/${encodeURIComponent(test.id)}`, {
      method: 'PUT',
      body: {
        currentQuestionIndex: currentIdxRef.current,
        remainingSec: remainingRef.current,
        state: answersRef.current,
      },
    }).catch(() => {});
  }, [user, test, submitting]);

  // Submit examination to server for authoritative GATE scoring
  const executeSubmit = useCallback(async () => {
    if (!test || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    const durationSec = test.durationMinutes * 60;
    const elapsedSec = Math.max(1, durationSec - remainingRef.current);

    try {
      const res = await apiRequest<{ attempt: AttemptDetail; persisted: boolean }>(
        `/api/tests/${encodeURIComponent(test.id)}/submit`,
        {
          method: 'POST',
          body: {
            answers: answersRef.current,
            timeTakenSec: elapsedSec,
          },
        }
      );
      setShowConfirmModal(false);
      onSubmitted(res.attempt, res.persisted);
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : 'Submission failed. Please retry.');
      setSubmitting(false);
    }
  }, [test, submitting, onSubmitted]);

  // Real-time countdown timer & per-question time tracker
  useEffect(() => {
    if (loading || !test || questions.length === 0) return;

    const timer = window.setInterval(() => {
      const now = Date.now();
      const delta = Math.max(1, Math.round((now - lastTickRef.current) / 1000));
      lastTickRef.current = now;

      const activeQ = questions[currentIdxRef.current];
      if (activeQ) {
        setAnswers((prev) => {
          const cur = prev[activeQ.id];
          if (!cur) return prev;
          return {
            ...prev,
            [activeQ.id]: {
              ...cur,
              timeSpentSec: (cur.timeSpentSec || 0) + delta,
            },
          };
        });
      }

      setRemainingSec((prev) => {
        if (prev <= 1) {
          if (!hasAutoSubmittedRef.current) {
            hasAutoSubmittedRef.current = true;
            window.setTimeout(() => {
              executeSubmit();
            }, 0);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [loading, test, questions, executeSubmit]);

  // Periodic background progress save every 20 seconds
  useEffect(() => {
    if (!user || !test) return;
    const id = window.setInterval(() => {
      persistProgress();
    }, 20000);
    return () => window.clearInterval(id);
  }, [user, test, persistProgress]);

  const currentQuestion = questions[currentIdx];
  const currentState = currentQuestion ? answers[currentQuestion.id] : undefined;

  // Navigate to target index while marking destination as visited
  const goToQuestion = useCallback(
    (targetIndex: number) => {
      if (targetIndex < 0 || targetIndex >= questions.length) return;
      const targetQ = questions[targetIndex];
      setAnswers((prev) => {
        const next = { ...prev };
        // Ensure current question status accurately reflects response if left without explicit save
        const curQ = questions[currentIdxRef.current];
        if (curQ && next[curQ.id]) {
          const cur = next[curQ.id];
          if (cur.status === 'not_visited') {
            next[curQ.id] = {
              ...cur,
              status: hasAnswerValue(curQ, cur) ? 'answered' : 'not_answered',
            };
          }
        }
        // Mark target question visited if it was not_visited
        if (next[targetQ.id] && next[targetQ.id].status === 'not_visited') {
          next[targetQ.id] = { ...next[targetQ.id], status: 'not_answered' };
        }
        return next;
      });
      setCurrentIdx(targetIndex);
      setMobilePaletteOpen(false);
      window.setTimeout(() => persistProgress(), 50);
    },
    [questions, persistProgress]
  );

  // Answer updates
  const handleSelectMcq = (optionId: string) => {
    if (!currentQuestion) return;
    setAnswers((prev) => {
      const cur = prev[currentQuestion.id] || {
        questionId: currentQuestion.id,
        status: 'not_answered' as PaletteStatus,
        timeSpentSec: 0,
      };
      const nextStatus: PaletteStatus =
        cur.status === 'marked_review' || cur.status === 'answered_marked'
          ? 'answered_marked'
          : 'answered';
      return {
        ...prev,
        [currentQuestion.id]: {
          ...cur,
          selectedOption: optionId,
          status: nextStatus,
        },
      };
    });
  };

  const handleToggleMsq = (optionId: string) => {
    if (!currentQuestion) return;
    setAnswers((prev) => {
      const cur = prev[currentQuestion.id] || {
        questionId: currentQuestion.id,
        status: 'not_answered' as PaletteStatus,
        timeSpentSec: 0,
      };
      const existing = cur.selectedOptions || [];
      const updated = existing.includes(optionId)
        ? existing.filter((o) => o !== optionId)
        : [...existing, optionId].sort();
      const hasAny = updated.length > 0;
      const isMarked = cur.status === 'marked_review' || cur.status === 'answered_marked';
      const nextStatus: PaletteStatus = hasAny
        ? isMarked
          ? 'answered_marked'
          : 'answered'
        : isMarked
        ? 'marked_review'
        : 'not_answered';
      return {
        ...prev,
        [currentQuestion.id]: {
          ...cur,
          selectedOptions: updated,
          status: nextStatus,
        },
      };
    });
  };

  const handleNatChange = (val: string) => {
    if (!currentQuestion) return;
    // Allow valid signed numeric characters only
    if (!/^-?\d*\.?\d*$/.test(val)) return;
    setAnswers((prev) => {
      const cur = prev[currentQuestion.id] || {
        questionId: currentQuestion.id,
        status: 'not_answered' as PaletteStatus,
        timeSpentSec: 0,
      };
      const hasVal = val.trim() !== '' && val !== '-' && val !== '.';
      const isMarked = cur.status === 'marked_review' || cur.status === 'answered_marked';
      const nextStatus: PaletteStatus = hasVal
        ? isMarked
          ? 'answered_marked'
          : 'answered'
        : isMarked
        ? 'marked_review'
        : 'not_answered';
      return {
        ...prev,
        [currentQuestion.id]: {
          ...cur,
          natValue: val,
          status: nextStatus,
        },
      };
    });
  };

  const handleSaveAndNext = () => {
    if (!currentQuestion) return;
    setAnswers((prev) => {
      const cur = prev[currentQuestion.id];
      const answered = hasAnswerValue(currentQuestion, cur);
      return {
        ...prev,
        [currentQuestion.id]: {
          ...cur,
          status: answered ? 'answered' : 'not_answered',
        },
      };
    });
    if (currentIdx < questions.length - 1) {
      goToQuestion(currentIdx + 1);
    } else {
      persistProgress();
    }
  };

  const handleMarkForReviewAndNext = () => {
    if (!currentQuestion) return;
    setAnswers((prev) => {
      const cur = prev[currentQuestion.id];
      const answered = hasAnswerValue(currentQuestion, cur);
      return {
        ...prev,
        [currentQuestion.id]: {
          ...cur,
          status: answered ? 'answered_marked' : 'marked_review',
        },
      };
    });
    if (currentIdx < questions.length - 1) {
      goToQuestion(currentIdx + 1);
    } else {
      persistProgress();
    }
  };

  const handleClearResponse = () => {
    if (!currentQuestion) return;
    setAnswers((prev) => {
      const cur = prev[currentQuestion.id];
      return {
        ...prev,
        [currentQuestion.id]: {
          ...cur,
          selectedOption: undefined,
          selectedOptions: [],
          natValue: '',
          status: 'not_answered',
        },
      };
    });
  };

  // Palette summary counts
  const paletteCounts = useMemo(() => {
    const counts = {
      answered: 0,
      not_answered: 0,
      marked_review: 0,
      answered_marked: 0,
      not_visited: 0,
    };
    questions.forEach((q) => {
      const st = answers[q.id]?.status || 'not_visited';
      counts[st] += 1;
    });
    return counts;
  }, [questions, answers]);

  const activeSection = useMemo(() => {
    if (!test) return null;
    return (
      test.sections.find(
        (sec) => currentIdx >= sec.startIndex && currentIdx <= sec.endIndex
      ) || test.sections[0]
    );
  }, [test, currentIdx]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white p-6 dark:bg-[#0C0C0E]">
        <div className="w-full max-w-md rounded-xl border border-[#E5E5E5] bg-white p-8 text-center dark:border-[#27272D] dark:bg-[#141418]">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[#E5E5E5] border-t-[#111111] dark:border-[#27272D] dark:border-t-[#D4AF37]" />
          <h2 className="mt-4 font-display text-lg font-bold text-[#111111] dark:text-white">
            Initializing GATE CBT Environment
          </h2>
          <p className="mt-1 text-xs text-[#525252] dark:text-[#A3A3A8]">
            Loading examination paper and synchronizing session timer...
          </p>
        </div>
      </div>
    );
  }

  if (loadError || !test || !currentQuestion) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white p-6 dark:bg-[#0C0C0E]">
        <div className="w-full max-w-md rounded-xl border border-[#E5E5E5] bg-white p-8 text-center dark:border-[#27272D] dark:bg-[#141418]">
          <AlertTriangle className="mx-auto h-8 w-8 text-red-600 dark:text-red-400" />
          <h2 className="mt-3 font-display text-lg font-bold text-[#111111] dark:text-white">
            Unable to Load Examination
          </h2>
          <p className="mt-1 text-xs text-[#525252] dark:text-[#A3A3A8]">
            {loadError || 'Paper unavailable.'}
          </p>
          <button
            type="button"
            onClick={onExit}
            className="mt-5 rounded-lg bg-[#111111] px-4 py-2 text-xs font-semibold text-white dark:bg-[#F5F5F5] dark:text-[#111111]"
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const isLowTime = remainingSec <= 300;
  const negText =
    currentQuestion.type === 'MCQ'
      ? `−${currentQuestion.marks === 1 ? '1/3' : '2/3'} Negative Marking`
      : 'No Negative Marking';

  const getPaletteButtonClass = (status: PaletteStatus, isCurrent: boolean) => {
    const ring = isCurrent
      ? 'ring-2 ring-[#111111] ring-offset-2 dark:ring-[#D4AF37] dark:ring-offset-[#141418]'
      : '';
    switch (status) {
      case 'answered':
        return `bg-[#16A34A] text-white border-[#16A34A] ${ring}`;
      case 'not_answered':
        return `bg-[#DC2626] text-white border-[#DC2626] ${ring}`;
      case 'marked_review':
        return `bg-[#7C3AED] text-white border-[#7C3AED] ${ring}`;
      case 'answered_marked':
        return `bg-[#7C3AED] text-white border-[#7C3AED] relative ${ring}`;
      default:
        return `bg-[#E5E5E5] text-[#111111] border-[#D4D4D4] dark:bg-[#222229] dark:text-[#D4D4D8] dark:border-[#32323D] ${ring}`;
    }
  };

  const renderPaletteContent = () => (
    <div className="flex h-full flex-col">
      {/* Legend */}
      <div className="border-b border-[#E5E5E5] bg-[#F5F5F5]/70 p-4 dark:border-[#27272D] dark:bg-[#18181D]">
        <p className="text-xs font-bold text-[#111111] dark:text-white">Question Palette Status</p>
        <div className="mt-3 grid grid-cols-2 gap-2.5 text-[11px] text-[#525252] dark:text-[#A3A3A8]">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#16A34A] font-mono text-[11px] font-bold text-white tabular-nums">
              {paletteCounts.answered}
            </span>
            <span>Answered</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#DC2626] font-mono text-[11px] font-bold text-white tabular-nums">
              {paletteCounts.not_answered}
            </span>
            <span>Not Answered</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#E5E5E5] font-mono text-[11px] font-bold text-[#111111] tabular-nums dark:bg-[#222229] dark:text-[#E4E4E7]">
              {paletteCounts.not_visited}
            </span>
            <span>Not Visited</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#7C3AED] font-mono text-[11px] font-bold text-white tabular-nums">
              {paletteCounts.marked_review}
            </span>
            <span>Marked</span>
          </div>
          <div className="col-span-2 flex items-center gap-2">
            <span className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#7C3AED] font-mono text-[11px] font-bold text-white tabular-nums">
              {paletteCounts.answered_marked}
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-white bg-[#16A34A]" />
            </span>
            <span>Answered & Marked for Review (Evaluated)</span>
          </div>
        </div>
      </div>

      {/* Section Title */}
      <div className="border-b border-[#E5E5E5] px-4 py-2.5 dark:border-[#27272D]">
        <p className="text-xs font-semibold text-[#111111] dark:text-white">
          {activeSection?.name || test.subject}
        </p>
        <p className="text-[11px] text-[#737373] dark:text-[#A3A3A8]">
          Click any question number to jump directly
        </p>
      </div>

      {/* Grid of Questions */}
      <div className="flex-1 overflow-y-auto p-4">
        <div className="grid grid-cols-5 gap-2" data-testid="cbt-question-palette">
          {questions.map((q, idx) => {
            if (
              test.sections.length > 1 &&
              activeSection &&
              (idx < activeSection.startIndex || idx > activeSection.endIndex)
            ) {
              return null;
            }
            const st = answers[q.id]?.status || 'not_visited';
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => goToQuestion(idx)}
                aria-label={`Question ${idx + 1}, status ${st.replace('_', ' ')}`}
                aria-current={idx === currentIdx ? 'step' : undefined}
                className={`flex h-9 w-full items-center justify-center rounded-md border font-mono text-xs font-bold transition-transform active:scale-95 tabular-nums ${getPaletteButtonClass(
                  st,
                  idx === currentIdx
                )}`}
              >
                {idx + 1}
                {st === 'answered_marked' && (
                  <span
                    className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-white bg-[#16A34A]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Sidebar Bottom Submit */}
      <div className="border-t border-[#E5E5E5] bg-[#F5F5F5]/60 p-4 dark:border-[#27272D] dark:bg-[#18181D]">
        <button
          type="button"
          onClick={() => {
            setMobilePaletteOpen(false);
            setShowConfirmModal(true);
          }}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#111111] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#262626] dark:bg-[#F5F5F5] dark:text-[#111111] dark:hover:bg-white"
        >
          <Send className="h-3.5 w-3.5 text-[#D4AF37] dark:text-[#8A6D14]" />
          Submit Examination
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-white text-[#111111] dark:bg-[#0C0C0E] dark:text-[#F5F5F5]">
      {/* TOP CBT HEADER */}
      <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[#E5E5E5] bg-[#111111] px-4 text-white dark:border-[#27272D] sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => setShowExitModal(true)}
            aria-label="Exit exam"
            className="flex items-center gap-2 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-white/10 whitespace-nowrap"
          >
            <span className="font-display font-extrabold text-[#D4AF37]">GA</span>
            <span className="hidden sm:inline">GateArena</span>
          </button>
          <div className="min-w-0">
            <h1 className="truncate font-display text-sm font-bold text-white sm:text-base">
              {test.title}
            </h1>
            <p className="truncate text-[11px] text-[#D4D4D4]">
              {test.subject} · {test.difficulty} · {test.totalQuestions} Qs · {test.maxMarks} Marks
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center justify-center rounded-lg border border-white/20 p-2 text-white transition-colors hover:bg-white/10"
          >
            {isDark ? (
              <Sun className="h-4 w-4 text-[#D4AF37]" />
            ) : (
              <Moon className="h-4 w-4 text-[#D4D4D4]" />
            )}
          </button>

          <div
            data-testid="cbt-timer"
            className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 font-mono text-sm font-bold tabular-nums ${
              isLowTime
                ? 'border-red-400 bg-red-950/70 text-red-200'
                : 'border-white/20 bg-white/10 text-white'
            }`}
          >
            <Clock className={`h-4 w-4 ${isLowTime ? 'text-red-300' : 'text-[#D4AF37]'}`} />
            <span>{formatDuration(remainingSec)}</span>
          </div>

          <button
            type="button"
            onClick={() => setMobilePaletteOpen(true)}
            aria-label="Open question palette"
            className="flex items-center gap-1.5 rounded-lg border border-white/20 px-2.5 py-1.5 text-xs font-semibold text-white lg:hidden"
          >
            <Grid3X3 className="h-4 w-4 text-[#D4AF37]" />
            <span className="font-mono tabular-nums">
              {paletteCounts.answered + paletteCounts.answered_marked}/{questions.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowConfirmModal(true)}
            className="rounded-lg bg-[#D4AF37] px-3.5 py-2 text-xs font-bold text-[#111111] transition-colors hover:bg-[#c5a02e] whitespace-nowrap sm:px-4"
          >
            Submit Test
          </button>
        </div>
      </header>

      {/* SECTION TABS BAR (Full-Length & PYQ Full Papers) */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#E5E5E5] bg-[#F5F5F5] px-4 py-2 dark:border-[#27272D] dark:bg-[#141418] sm:px-6">
        <div className="flex items-center gap-2 overflow-x-auto" role="tablist" aria-label="Exam sections">
          {test.sections.map((sec) => {
            const isCurrentSec = activeSection?.name === sec.name;
            return (
              <button
                key={sec.name}
                type="button"
                role="tab"
                aria-selected={isCurrentSec}
                onClick={() => goToQuestion(sec.startIndex)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  isCurrentSec
                    ? 'bg-[#111111] text-white dark:bg-[#D4AF37] dark:text-[#111111]'
                    : 'border border-[#E5E5E5] bg-white text-[#525252] hover:text-[#111111] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-[#A3A3A8] dark:hover:text-white'
                }`}
              >
                {sec.name} ({sec.questionCount} Qs · {sec.maxMarks} Marks)
              </button>
            );
          })}
        </div>

        <div className="hidden items-center gap-3 text-xs text-[#525252] dark:text-[#A3A3A8] sm:flex">
          {resumedNotice && (
            <span className="font-medium text-[#8A6D14] dark:text-[#E5C158]">
              Saved progress restored
            </span>
          )}
          <span className="font-mono tabular-nums">
            Answered: {paletteCounts.answered + paletteCounts.answered_marked} / {questions.length}
          </span>
        </div>
      </div>

      {/* MAIN CBT WORKSPACE (LEFT QUESTION PANEL + RIGHT PALETTE SIDEBAR) */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* LEFT / MAIN QUESTION PANEL */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Question Header Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E5E5] bg-white px-4 py-3 dark:border-[#27272D] dark:bg-[#111114] sm:px-8">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-display text-base font-bold text-[#111111] dark:text-white">
                Question {currentIdx + 1} of {questions.length}
              </span>
              <span className="text-xs text-[#737373]">·</span>
              <span className="font-mono text-xs font-semibold text-[#111111] dark:text-[#D4AF37]">
                {currentQuestion.type}
              </span>
              <span className="text-xs text-[#737373]">·</span>
              <span className="text-xs text-[#525252] dark:text-[#A3A3A8]">
                {currentQuestion.subject} — {currentQuestion.topic}
              </span>
            </div>

            <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
              <span className="font-semibold text-[#16A34A] dark:text-emerald-400">
                +{currentQuestion.marks} {currentQuestion.marks === 1 ? 'Mark' : 'Marks'}
              </span>
              <span className="text-[#D4D4D4] dark:text-[#3F3F46]">|</span>
              <span
                className={
                  currentQuestion.type === 'MCQ'
                    ? 'font-semibold text-[#DC2626] dark:text-red-400'
                    : 'text-[#525252] dark:text-[#A3A3A8]'
                }
              >
                {negText}
              </span>
            </div>
          </div>

          {/* Scrollable Question Body with Transparent Light GateArena Branding Watermark */}
          <div
            data-testid="cbt-question-canvas"
            className="cbt-question-watermark relative flex-1 overflow-y-auto px-4 py-6 sm:px-8 sm:py-8"
          >
            <div className="mx-auto max-w-3xl">
              <p className="text-xs font-medium text-[#737373] dark:text-[#A3A3A8]">
                {currentQuestion.sourceLabel}
              </p>

              <div className="mt-3 text-[15px] leading-7 text-[#111111] dark:text-[#F5F5F5] sm:text-base">
                {currentQuestion.prompt}
              </div>

              {currentQuestion.codeBlock && (
                <pre className="mt-4 overflow-x-auto rounded-lg border border-[#E5E5E5] bg-[#F5F5F5]/95 p-4 font-mono text-xs leading-relaxed text-[#111111] dark:border-[#27272D] dark:bg-[#141418]/95 dark:text-[#F5F5F5] sm:text-sm">
                  <code>{currentQuestion.codeBlock}</code>
                </pre>
              )}

              {/* ANSWER SELECTION AREA */}
              <div className="mt-6">
                {currentQuestion.type === 'MCQ' && currentQuestion.options && (
                  <fieldset className="space-y-3">
                    <legend className="mb-2 text-xs font-semibold text-[#525252] dark:text-[#A3A3A8]">
                      Select ONE correct option:
                    </legend>
                    {currentQuestion.options.map((opt) => {
                      const checked = currentState?.selectedOption === opt.id;
                      return (
                        <label
                          key={opt.id}
                          className={`flex cursor-pointer items-start gap-3.5 rounded-lg border p-3.5 transition-colors ${
                            checked
                              ? 'border-[#111111] bg-[#FAF6E8]/85 dark:border-[#D4AF37] dark:bg-[#231F12]/90'
                              : 'border-[#E5E5E5] bg-white/95 hover:border-[#111111]/40 dark:border-[#27272D] dark:bg-[#141418]/95 dark:hover:border-[#D4AF37]/50'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`mcq-${currentQuestion.id}`}
                            value={opt.id}
                            checked={checked}
                            onChange={() => handleSelectMcq(opt.id)}
                            className="mt-1 h-4 w-4 accent-[#111111] dark:accent-[#D4AF37]"
                          />
                          <div className="flex min-w-0 flex-1 gap-2.5 text-sm leading-relaxed text-[#111111] dark:text-[#F5F5F5]">
                            <span className="font-mono font-bold text-[#525252] dark:text-[#A3A3A8]">
                              ({opt.id})
                            </span>
                            <span>{opt.text}</span>
                          </div>
                        </label>
                      );
                    })}
                  </fieldset>
                )}

                {currentQuestion.type === 'MSQ' && currentQuestion.options && (
                  <fieldset className="space-y-3">
                    <legend className="mb-2 text-xs font-semibold text-[#525252] dark:text-[#A3A3A8]">
                      Multiple Select Question (MSQ) — Select ALL correct options (No negative
                      marking, no partial credit):
                    </legend>
                    {currentQuestion.options.map((opt) => {
                      const checked = Boolean(currentState?.selectedOptions?.includes(opt.id));
                      return (
                        <label
                          key={opt.id}
                          className={`flex cursor-pointer items-start gap-3.5 rounded-lg border p-3.5 transition-colors ${
                            checked
                              ? 'border-[#111111] bg-[#FAF6E8]/85 dark:border-[#D4AF37] dark:bg-[#231F12]/90'
                              : 'border-[#E5E5E5] bg-white/95 hover:border-[#111111]/40 dark:border-[#27272D] dark:bg-[#141418]/95 dark:hover:border-[#D4AF37]/50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleMsq(opt.id)}
                            className="mt-1 h-4 w-4 rounded accent-[#111111] dark:accent-[#D4AF37]"
                          />
                          <div className="flex min-w-0 flex-1 gap-2.5 text-sm leading-relaxed text-[#111111] dark:text-[#F5F5F5]">
                            <span className="font-mono font-bold text-[#525252] dark:text-[#A3A3A8]">
                              ({opt.id})
                            </span>
                            <span>{opt.text}</span>
                          </div>
                        </label>
                      );
                    })}
                  </fieldset>
                )}

                {currentQuestion.type === 'NAT' && (
                  <div className="max-w-sm rounded-xl border border-[#E5E5E5] bg-white/95 p-5 dark:border-[#27272D] dark:bg-[#141418]/95">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="nat-answer-input"
                        className="text-xs font-semibold text-[#111111] dark:text-white"
                      >
                        Numerical Answer Type (NAT)
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowNumpad((v) => !v)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#8A6D14] hover:underline dark:text-[#E5C158]"
                      >
                        <Calculator className="h-3.5 w-3.5" />
                        {showNumpad ? 'Hide Keypad' : 'Show Keypad'}
                      </button>
                    </div>
                    <input
                      id="nat-answer-input"
                      type="text"
                      inputMode="decimal"
                      value={currentState?.natValue || ''}
                      onChange={(e) => handleNatChange(e.target.value)}
                      placeholder="Enter numerical value"
                      className="mt-2.5 w-full rounded-lg border border-[#111111] bg-white px-3.5 py-2.5 font-mono text-base font-semibold text-[#111111] tabular-nums dark:border-[#D4AF37]/70 dark:bg-[#1C1C22] dark:text-white dark:placeholder:text-[#737373]"
                    />
                    <p className="mt-1.5 text-[11px] text-[#737373] dark:text-[#A3A3A8]">
                      Use digits, decimal point (.), and optional leading minus sign (−).
                    </p>

                    {showNumpad && (
                      <div className="mt-3 grid grid-cols-3 gap-1.5">
                        {['7', '8', '9', '4', '5', '6', '1', '2', '3', '-', '0', '.'].map((key) => (
                          <button
                            key={key}
                            type="button"
                            onClick={() => {
                              const cur = currentState?.natValue || '';
                              if (key === '-') {
                                handleNatChange(cur.startsWith('-') ? cur.slice(1) : `-${cur}`);
                              } else {
                                handleNatChange(`${cur}${key}`);
                              }
                            }}
                            className="rounded-md border border-[#E5E5E5] bg-[#F5F5F5] py-2 font-mono text-sm font-semibold text-[#111111] hover:bg-[#E5E5E5] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-white dark:hover:bg-[#272730]"
                          >
                            {key}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            const cur = currentState?.natValue || '';
                            handleNatChange(cur.slice(0, -1));
                          }}
                          className="col-span-2 rounded-md border border-[#E5E5E5] bg-white py-2 text-xs font-semibold text-[#111111] hover:bg-[#F5F5F5] dark:border-[#27272D] dark:bg-[#18181D] dark:text-[#F5F5F5] dark:hover:bg-[#24242C]"
                        >
                          Backspace
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNatChange('')}
                          className="rounded-md border border-[#E5E5E5] bg-white py-2 text-xs font-semibold text-[#DC2626] hover:bg-red-50 dark:border-[#27272D] dark:bg-[#18181D] dark:text-red-400 dark:hover:bg-red-950/40"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* BOTTOM ACTION BAR */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#E5E5E5] bg-[#F5F5F5] px-4 py-3 dark:border-[#27272D] dark:bg-[#141418] sm:px-8">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleMarkForReviewAndNext}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#7C3AED] bg-white px-3.5 py-2 text-xs font-semibold text-[#7C3AED] transition-colors hover:bg-[#7C3AED] hover:text-white whitespace-nowrap dark:bg-[#1C1C22] dark:text-purple-300 dark:hover:bg-[#7C3AED] dark:hover:text-white"
              >
                <BookmarkCheck className="h-3.5 w-3.5" />
                Mark for Review & Next
              </button>
              <button
                type="button"
                onClick={handleClearResponse}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E5E5] bg-white px-3.5 py-2 text-xs font-semibold text-[#525252] transition-colors hover:border-[#111111] hover:text-[#111111] whitespace-nowrap dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-[#A3A3A8] dark:hover:border-[#D4AF37] dark:hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Clear Response
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => goToQuestion(currentIdx - 1)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E5E5] bg-white px-3.5 py-2 text-xs font-semibold text-[#111111] transition-colors hover:bg-[#E5E5E5]/60 disabled:opacity-40 whitespace-nowrap dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-[#F5F5F5] dark:hover:bg-[#272730]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Previous
              </button>
              <button
                type="button"
                onClick={handleSaveAndNext}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#111111] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#262626] whitespace-nowrap dark:bg-[#F5F5F5] dark:text-[#111111] dark:hover:bg-white"
              >
                {currentIdx === questions.length - 1 ? 'Save Response' : 'Save & Next'}
                <ArrowRight className="h-3.5 w-3.5 text-[#D4AF37] dark:text-[#8A6D14]" />
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT SIDEBAR — QUESTION PALETTE (DESKTOP) */}
        <aside className="hidden w-80 shrink-0 border-l border-[#E5E5E5] bg-white dark:border-[#27272D] dark:bg-[#141418] lg:block">
          {renderPaletteContent()}
        </aside>
      </div>

      {/* MOBILE QUESTION PALETTE DRAWER */}
      {mobilePaletteOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobilePaletteOpen(false)}
            aria-hidden="true"
          />
          <div className="fixed inset-y-0 right-0 flex w-80 max-w-[90vw] flex-col bg-white shadow-2xl dark:border-l dark:border-[#27272D] dark:bg-[#141418]">
            <div className="flex items-center justify-between border-b border-[#E5E5E5] px-4 py-3 dark:border-[#27272D]">
              <span className="font-display text-sm font-bold text-[#111111] dark:text-white">
                Question Palette
              </span>
              <button
                type="button"
                onClick={() => setMobilePaletteOpen(false)}
                aria-label="Close question palette"
                className="rounded-lg p-1.5 text-[#525252] hover:bg-[#F5F5F5] dark:text-[#A3A3A8] dark:hover:bg-[#1C1C22]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="min-h-0 flex-1">{renderPaletteContent()}</div>
          </div>
        </div>
      )}

      {/* MANUAL SUBMISSION CONFIRMATION MODAL */}
      {showConfirmModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="submit-confirm-title"
        >
          <div className="w-full max-w-md rounded-xl border border-[#E5E5E5] bg-white p-6 shadow-2xl dark:border-[#27272D] dark:bg-[#141418]">
            <h2
              id="submit-confirm-title"
              className="font-display text-lg font-bold text-[#111111] dark:text-white"
            >
              Confirm Examination Submission
            </h2>
            <p className="mt-1 text-xs text-[#525252] dark:text-[#A3A3A8]">
              Once submitted, your answers will be evaluated on the server using the official GATE
              marking scheme.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-[#E5E5E5] bg-[#F5F5F5]/70 p-4 text-xs dark:border-[#27272D] dark:bg-[#1C1C22]">
              <div>
                <p className="text-[#737373] dark:text-[#A3A3A8]">Answered</p>
                <p className="mt-0.5 font-mono text-base font-bold text-[#16A34A] tabular-nums dark:text-emerald-400">
                  {paletteCounts.answered}
                </p>
              </div>
              <div>
                <p className="text-[#737373] dark:text-[#A3A3A8]">Answered & Marked</p>
                <p className="mt-0.5 font-mono text-base font-bold text-[#7C3AED] tabular-nums dark:text-purple-400">
                  {paletteCounts.answered_marked}
                </p>
              </div>
              <div>
                <p className="text-[#737373] dark:text-[#A3A3A8]">Not Answered</p>
                <p className="mt-0.5 font-mono text-base font-bold text-[#DC2626] tabular-nums dark:text-red-400">
                  {paletteCounts.not_answered}
                </p>
              </div>
              <div>
                <p className="text-[#737373] dark:text-[#A3A3A8]">Not Visited / Marked Only</p>
                <p className="mt-0.5 font-mono text-base font-bold text-[#525252] tabular-nums dark:text-[#D4D4D8]">
                  {paletteCounts.not_visited + paletteCounts.marked_review}
                </p>
              </div>
            </div>

            <p className="mt-3 text-xs text-[#525252] dark:text-[#A3A3A8]">
              Time Remaining:{' '}
              <span className="font-mono font-bold text-[#111111] tabular-nums dark:text-white">
                {formatDuration(remainingSec)}
              </span>
            </p>

            {submitError && (
              <div
                role="alert"
                className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
              >
                {submitError}
              </div>
            )}

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowConfirmModal(false)}
                className="rounded-lg border border-[#E5E5E5] bg-white px-4 py-2 text-xs font-semibold text-[#111111] hover:bg-[#F5F5F5] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-[#F5F5F5] dark:hover:bg-[#24242C]"
              >
                Continue Test
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={executeSubmit}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#111111] px-5 py-2 text-xs font-bold text-white hover:bg-[#262626] disabled:opacity-50 dark:bg-[#D4AF37] dark:text-[#111111] dark:hover:bg-[#c5a02e]"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-[#D4AF37] dark:text-[#111111]" />
                {submitting ? 'Evaluating...' : 'Confirm & Submit'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EXIT CONFIRMATION MODAL */}
      {showExitModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="exit-confirm-title"
        >
          <div className="w-full max-w-sm rounded-xl border border-[#E5E5E5] bg-white p-6 shadow-2xl dark:border-[#27272D] dark:bg-[#141418]">
            <h2
              id="exit-confirm-title"
              className="font-display text-lg font-bold text-[#111111] dark:text-white"
            >
              Leave Examination?
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#525252] dark:text-[#A3A3A8]">
              {user
                ? 'Your current responses and remaining timer are saved so you can resume this test later.'
                : 'Sign in next time to save in-progress examinations. Leaving now will discard unsubmitted guest responses.'}
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowExitModal(false)}
                className="rounded-lg border border-[#E5E5E5] px-4 py-2 text-xs font-semibold text-[#111111] dark:border-[#27272D] dark:text-[#F5F5F5]"
              >
                Stay in Exam
              </button>
              <button
                type="button"
                onClick={() => {
                  persistProgress();
                  onExit();
                }}
                className="rounded-lg bg-[#111111] px-4 py-2 text-xs font-semibold text-white dark:bg-[#F5F5F5] dark:text-[#111111]"
              >
                Save & Exit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
