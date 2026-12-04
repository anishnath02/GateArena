import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  FileText,
  Layers,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { getTestConfigById } from '../shared/testCatalog';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';

interface ExamInstructionsViewProps {
  testId: string;
  onCancel: () => void;
  onProceed: () => void;
}

export function ExamInstructionsView({
  testId,
  onCancel,
  onProceed,
}: ExamInstructionsViewProps) {
  const [agreed, setAgreed] = useState(false);
  const { isDark, toggleTheme } = useTheme();
  const { user } = useAuth();

  const test = getTestConfigById(testId);

  if (!test) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-white p-6 text-center dark:bg-[#0C0C0E]">
        <p className="text-base font-semibold text-[#111111] dark:text-white">
          Examination paper not found.
        </p>
        <button
          type="button"
          onClick={onCancel}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#111111] px-4 py-2 text-xs font-semibold text-white dark:bg-[#F5F5F5] dark:text-[#111111]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Return to Mock Tests
        </button>
      </div>
    );
  }

  const isFullLength = test.category === 'mock_full' || test.category === 'pyq_full';

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#111111] dark:bg-[#0C0C0E] dark:text-[#F5F5F5]">
      {/* Top Official CBT Instructions Header */}
      <header className="sticky top-0 z-20 border-b border-[#E5E5E5] bg-white/95 backdrop-blur-sm dark:border-[#27272D] dark:bg-[#111114]/95">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#111111] font-display text-sm font-extrabold text-[#D4AF37] dark:border dark:border-[#D4AF37]/40 dark:bg-[#1C1C22]">
              GA
            </span>
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-bold text-[#111111] dark:text-white sm:text-base">
                GATE CS &amp; IT Examination Instructions
              </p>
              <p className="truncate text-xs text-[#737373] dark:text-[#A3A3A8]">
                {test.title}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5E5E5] bg-white px-2.5 text-xs font-medium text-[#111111] transition-colors hover:bg-[#F5F5F5] dark:border-[#27272D] dark:bg-[#141418] dark:text-[#F5F5F5] dark:hover:bg-[#1C1C22]"
            >
              {isDark ? (
                <Sun className="h-3.5 w-3.5 text-[#D4AF37]" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-[#525252]" />
              )}
              <span className="hidden sm:inline">{isDark ? 'Light' : 'Dark'}</span>
            </button>

            <button
              type="button"
              onClick={onCancel}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5E5E5] bg-white px-3 text-xs font-semibold text-[#111111] transition-colors hover:bg-[#F5F5F5] dark:border-[#27272D] dark:bg-[#141418] dark:text-[#F5F5F5] dark:hover:bg-[#1C1C22]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>
          </div>
        </div>
      </header>

      {/* Main Instructions Content */}
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        {/* Paper Overview Banner */}
        <section className="rounded-xl border border-[#E5E5E5] bg-white p-6 dark:border-[#27272D] dark:bg-[#141418]">
          <div className="flex flex-col justify-between gap-4 border-b border-[#E5E5E5] pb-5 dark:border-[#27272D] md:flex-row md:items-center">
            <div>
              <p className="text-xs font-semibold text-[#8A6D14] dark:text-[#E5C158]">
                {test.difficulty} · {test.subject}
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold text-[#111111] dark:text-white">
                {test.title}
              </h1>
              <p className="mt-1 text-xs text-[#525252] dark:text-[#A3A3A8]">
                Candidate: <strong className="text-[#111111] dark:text-white">{user ? user.fullName : 'Guest Aspirant'}</strong>
                {!user && ' (Sign in later or now to persist results to your history)'}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-4 rounded-lg border border-[#E5E5E5] bg-[#FAFAFA] px-4 py-3 text-center dark:border-[#27272D] dark:bg-[#1C1C22]">
              <div>
                <p className="inline-flex items-center justify-center gap-1 font-mono text-base font-bold text-[#111111] tabular-nums dark:text-white">
                  <FileText className="h-3.5 w-3.5 text-[#8A6D14] dark:text-[#D4AF37]" />
                  {test.totalQuestions}
                </p>
                <p className="text-[11px] text-[#737373] dark:text-[#A3A3A8]">Questions</p>
              </div>
              <div>
                <p className="inline-flex items-center justify-center gap-1 font-mono text-base font-bold text-[#111111] tabular-nums dark:text-white">
                  <Layers className="h-3.5 w-3.5 text-[#8A6D14] dark:text-[#D4AF37]" />
                  {test.maxMarks}
                </p>
                <p className="text-[11px] text-[#737373] dark:text-[#A3A3A8]">Max Marks</p>
              </div>
              <div>
                <p className="inline-flex items-center justify-center gap-1 font-mono text-base font-bold text-[#111111] tabular-nums dark:text-white">
                  <Clock className="h-3.5 w-3.5 text-[#8A6D14] dark:text-[#D4AF37]" />
                  {test.durationMinutes}m
                </p>
                <p className="text-[11px] text-[#737373] dark:text-[#A3A3A8]">Duration</p>
              </div>
            </div>
          </div>

          {/* Section Breakdown & Marking Scheme */}
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <div>
              <h2 className="font-display text-base font-bold text-[#111111] dark:text-white">
                1. Question Paper Structure &amp; Marking Scheme
              </h2>
              <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-[#404040] dark:text-[#C4C4CC]">
                {isFullLength ? (
                  <>
                    <li>
                      • <strong>Section 1 — General Aptitude (GA):</strong> 10 questions carrying 15
                      marks (5 × 1-mark and 5 × 2-mark questions).
                    </li>
                    <li>
                      • <strong>Section 2 — Computer Science &amp; IT:</strong> 55 questions
                      carrying 85 marks (25 × 1-mark and 30 × 2-mark questions).
                    </li>
                  </>
                ) : (
                  <li>
                    • <strong>Subject Focus ({test.subject}):</strong> 25 questions carrying 30
                    marks (20 × 1-mark and 5 × 2-mark questions) in 60 minutes.
                  </li>
                )}
                <li>
                  • <strong>MCQ (Multiple Choice Question):</strong> Exactly one correct option.
                  Wrong answers incur negative marking of <strong>−1/3 mark</strong> (for 1-mark
                  MCQs) and <strong>−2/3 mark</strong> (for 2-mark MCQs).
                </li>
                <li>
                  • <strong>MSQ (Multiple Select Question):</strong> One or more options are
                  correct. Full marks are awarded ONLY if all correct options and no wrong options
                  are selected. <strong>Zero negative marking</strong> and no partial credit.
                </li>
                <li>
                  • <strong>NAT (Numerical Answer Type):</strong> Enter a real number using the
                  keyboard or on-screen virtual keypad. <strong>Zero negative marking</strong>.
                </li>
              </ul>
            </div>

            <div>
              <h2 className="font-display text-base font-bold text-[#111111] dark:text-white">
                2. Question Palette Status Legend
              </h2>
              <p className="mt-2 text-xs text-[#525252] dark:text-[#A3A3A8]">
                The Question Palette on the right side of the exam screen tracks each question using
                official GATE CBT status indicators:
              </p>
              <div className="mt-3 space-y-2.5 rounded-lg border border-[#E5E5E5] bg-[#FAFAFA] p-4 text-xs dark:border-[#27272D] dark:bg-[#1C1C22]">
                <div className="flex items-center gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[#D4D4D4] bg-white font-mono font-bold text-[#525252] dark:border-[#3F3F46] dark:bg-[#141418] dark:text-[#A3A3A8]">
                    1
                  </span>
                  <span className="text-[#404040] dark:text-[#D4D4D8]">
                    <strong>Not Visited</strong> — You have not viewed this question yet.
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-[#DC2626] font-mono font-bold text-white">
                    2
                  </span>
                  <span className="text-[#404040] dark:text-[#D4D4D8]">
                    <strong>Not Answered</strong> — Visited, but no answer has been saved.
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-[#16A34A] font-mono font-bold text-white">
                    3
                  </span>
                  <span className="text-[#404040] dark:text-[#D4D4D8]">
                    <strong>Answered</strong> — Your response is saved and will be evaluated.
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-[#7C3AED] font-mono font-bold text-white">
                    4
                  </span>
                  <span className="text-[#404040] dark:text-[#D4D4D8]">
                    <strong>Marked for Review</strong> — Flagged for later review without an answer
                    (not evaluated).
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded bg-[#7C3AED] font-mono font-bold text-white">
                    5
                    <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-white bg-[#16A34A]" />
                  </span>
                  <span className="text-[#404040] dark:text-[#D4D4D8]">
                    <strong>Answered &amp; Marked for Review</strong> — Flagged for review with a
                    saved answer (WILL be evaluated on submission).
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* General Rules */}
          <div className="mt-6 border-t border-[#E5E5E5] pt-5 dark:border-[#27272D]">
            <h2 className="font-display text-base font-bold text-[#111111] dark:text-white">
              3. General Examination Rules
            </h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-[#404040] dark:text-[#C4C4CC]">
              <li>
                The countdown timer starts immediately once you click <strong>Start Mock Test</strong>{' '}
                and runs continuously for <strong>{test.durationMinutes} minutes</strong>.
              </li>
              <li>
                When the timer reaches <code>00:00:00</code>, your examination will be submitted
                automatically and evaluated on the server against the official answer key.
              </li>
              <li>
                Always click <strong>Save &amp; Next</strong> or{' '}
                <strong>Mark for Review &amp; Next</strong> to confirm your response before moving
                to another question. You may switch freely between sections and questions at any
                time.
              </li>
              <li>
                Avoid refreshing or closing the browser window during the test. Signed-in accounts
                auto-save progress periodically.
              </li>
            </ol>
          </div>
        </section>

        {/* Mandatory Declaration & Launch Bar */}
        <section className="rounded-xl border border-[#E5E5E5] bg-white p-6 dark:border-[#27272D] dark:bg-[#141418]">
          <label
            htmlFor="exam-instructions-checkbox"
            className="flex cursor-pointer items-start gap-3.5 select-none"
          >
            <input
              id="exam-instructions-checkbox"
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded border-[#D4D4D4] accent-[#111111] dark:accent-[#D4AF37]"
            />
            <span className="text-sm leading-relaxed text-[#111111] dark:text-[#F5F5F5]">
              I have read and understood all the examination instructions, the GATE CS &amp; IT
              negative marking scheme, and the question palette rules. I am ready to begin the timed
              mock test.
            </span>
          </label>

          <div className="mt-6 flex flex-col items-stretch justify-between gap-3 border-t border-[#E5E5E5] pt-5 dark:border-[#27272D] sm:flex-row sm:items-center">
            <div className="flex items-center gap-2 text-xs text-[#737373] dark:text-[#A3A3A8]">
              <ShieldCheck className="h-4 w-4 text-[#8A6D14] dark:text-[#D4AF37]" />
              <span>
                {agreed
                  ? 'Declaration confirmed. You may begin the examination.'
                  : 'Tick the declaration checkbox above to enable starting the examination.'}
              </span>
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onCancel}
                className="rounded-lg border border-[#E5E5E5] bg-white px-4 py-2.5 text-xs font-semibold text-[#111111] transition-colors hover:bg-[#F5F5F5] whitespace-nowrap dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-[#F5F5F5] dark:hover:bg-[#24242C]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!agreed}
                onClick={onProceed}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#111111] px-6 py-2.5 text-sm font-bold text-white transition-all hover:bg-[#262626] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap dark:bg-[#D4AF37] dark:text-[#111111] dark:hover:bg-[#E5C158]"
              >
                Start Mock Test
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
