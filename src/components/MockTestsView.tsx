import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  FileText,
  Info,
  Layers,
  Lock,
  ShieldCheck,
  Shuffle,
  X,
} from 'lucide-react';
import { TEST_CATALOG } from '../shared/testCatalog';
import { GATE_SUBJECTS, type MockDifficulty, type SubjectName, type TestConfig } from '../shared/types';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';

interface MockTestsViewProps {
  selectedDifficulty: MockDifficulty | null;
  onSelectDifficulty: (diff: MockDifficulty | null) => void;
  modeFilter: 'all' | 'full' | 'subject';
  onChangeModeFilter: (mode: 'all' | 'full' | 'subject') => void;
  onStartTest: (testId: string) => void;
}

const DIFFICULTY_INFO: Record<
  MockDifficulty,
  {
    subtitle: string;
    detail: string;
    recommended?: boolean;
    fullCount: number;
    subjectCount: number;
  }
> = {
  Beginner: {
    subtitle: 'Foundational Conceptual Clarity',
    detail:
      'Designed for students starting GATE preparation. Focuses on core definitions, direct formula application, and confidence building.',
    fullCount: 2,
    subjectCount: 11,
  },
  'GATE Level': {
    subtitle: 'Actual IIT GATE Examination Standard',
    detail:
      'Primary recommended tier for serious GATE CS & IT aspirants. Calibrated to exact GATE question complexity, multi-step numericals, and negative marking.',
    recommended: true,
    fullCount: 3,
    subjectCount: 11,
  },
  'Extremely Hard': {
    subtitle: 'Advanced Rank-Booster Challenge',
    detail:
      'Pushes beyond standard GATE difficulty with multi-topic synthesis, tricky MSQ statements, and rigorous edge-case numericals.',
    fullCount: 2,
    subjectCount: 11,
  },
};

const TIERS: MockDifficulty[] = ['Beginner', 'GATE Level', 'Extremely Hard'];

interface FreeMockGeneratorCardProps {
  defaultDifficulty: MockDifficulty;
  defaultMode: 'full' | 'subject';
  onStartTest: (testId: string) => void;
}

function FreeMockGeneratorCard({
  defaultDifficulty,
  defaultMode,
  onStartTest,
}: FreeMockGeneratorCardProps) {
  const { user, openAuthModal } = useAuth();
  const [genMode, setGenMode] = useState<'full' | 'subject'>(defaultMode);
  const [genDifficulty, setGenDifficulty] = useState<MockDifficulty>(defaultDifficulty);
  const [genSubject, setGenSubject] = useState<SubjectName>('Operating Systems');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingAfterSignIn, setPendingAfterSignIn] = useState(false);
  const [generatedList, setGeneratedList] = useState<TestConfig[]>([]);

  useEffect(() => {
    setGenDifficulty(defaultDifficulty);
  }, [defaultDifficulty]);

  useEffect(() => {
    setGenMode(defaultMode);
  }, [defaultMode]);

  const executeGeneration = async () => {
    setError(null);
    setGenerating(true);
    try {
      const res = await apiRequest<{ test: TestConfig }>('/api/tests/generate', {
        method: 'POST',
        body: {
          mode: genMode,
          difficulty: genDifficulty,
          subject: genMode === 'subject' ? genSubject : undefined,
        },
      });
      setGeneratedList((prev) => [res.test, ...prev.slice(0, 5)]);
      onStartTest(res.test.id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to generate custom mock test.');
    } finally {
      setGenerating(false);
    }
  };

  // Auto-complete generation immediately after the user signs in from the redirect modal
  useEffect(() => {
    if (user && pendingAfterSignIn) {
      setPendingAfterSignIn(false);
      void executeGeneration();
    }
  }, [user, pendingAfterSignIn]);

  const handleGenerateClick = () => {
    setError(null);
    if (!user) {
      setPendingAfterSignIn(true);
      openAuthModal(
        'login',
        'Sign in is required to use the Free Mock Test Generator. Once you sign in, your freshly generated mock test will open immediately.'
      );
      return;
    }
    void executeGeneration();
  };

  return (
    <section
      aria-labelledby="free-mock-generator-heading"
      className="rounded-xl border border-[#D4AF37]/50 bg-[#FAFAFA] p-6 dark:border-[#D4AF37]/40 dark:bg-[#141418]"
    >
      <div className="flex flex-col justify-between gap-4 border-b border-[#E5E5E5] pb-5 dark:border-[#27272D] md:flex-row md:items-end">
        <div>
          <p className="text-xs font-semibold text-[#8A6D14] dark:text-[#E5C158]">
            Free On-Demand Paper Builder · Unlimited Unique Sets
          </p>
          <h2
            id="free-mock-generator-heading"
            className="mt-1 font-display text-xl font-bold text-[#111111] dark:text-white"
          >
            Free Mock Test Generator
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#525252] dark:text-[#A3A3A8]">
            Already finished the provided mock tests? Generate a brand-new, freshly shuffled GATE CS
            &amp; IT mock paper on demand for either Full-Length (65Q / 100M) or Subject-wise (25Q /
            30M) practice.
          </p>
        </div>

        <div className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-[#525252] dark:text-[#A3A3A8]">
          {user ? (
            <>
              <ShieldCheck className="h-4 w-4 text-[#8A6D14] dark:text-[#D4AF37]" />
              <span>Signed in as {user.fullName}</span>
            </>
          ) : (
            <>
              <Lock className="h-3.5 w-3.5 text-[#8A6D14] dark:text-[#D4AF37]" />
              <span>Sign-in required to generate</span>
            </>
          )}
        </div>
      </div>

      {/* Controls Grid */}
      <div className="mt-5 grid gap-4 md:grid-cols-12 md:items-end">
        {/* Section / Mode Selector */}
        <div className="md:col-span-4">
          <label className="block text-xs font-semibold text-[#525252] dark:text-[#A3A3A8]">
            Test Section / Format
          </label>
          <div
            className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg bg-[#EFEFEF] p-1 dark:bg-[#1C1C22]"
            role="group"
            aria-label="Generated mock test format"
          >
            <button
              type="button"
              onClick={() => setGenMode('full')}
              aria-pressed={genMode === 'full'}
              className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                genMode === 'full'
                  ? 'bg-white text-[#111111] shadow-xs dark:bg-[#2A2A33] dark:text-white'
                  : 'text-[#525252] hover:text-[#111111] dark:text-[#A3A3A8] dark:hover:text-white'
              }`}
            >
              Full-Length (65Q)
            </button>
            <button
              type="button"
              onClick={() => setGenMode('subject')}
              aria-pressed={genMode === 'subject'}
              className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                genMode === 'subject'
                  ? 'bg-white text-[#111111] shadow-xs dark:bg-[#2A2A33] dark:text-white'
                  : 'text-[#525252] hover:text-[#111111] dark:text-[#A3A3A8] dark:hover:text-white'
              }`}
            >
              Subject-wise (25Q)
            </button>
          </div>
        </div>

        {/* Difficulty Selector */}
        <div className={genMode === 'subject' ? 'md:col-span-3' : 'md:col-span-4'}>
          <label
            htmlFor="gen-difficulty"
            className="block text-xs font-semibold text-[#525252] dark:text-[#A3A3A8]"
          >
            Difficulty Tier
          </label>
          <select
            id="gen-difficulty"
            value={genDifficulty}
            onChange={(e) => setGenDifficulty(e.target.value as MockDifficulty)}
            className="mt-1.5 w-full rounded-lg border border-[#E5E5E5] bg-white px-3 py-2.5 text-xs font-medium text-[#111111] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-white"
          >
            <option value="Beginner">Beginner</option>
            <option value="GATE Level">GATE Level (Recommended)</option>
            <option value="Extremely Hard">Extremely Hard</option>
          </select>
        </div>

        {/* Subject Dropdown (only for Subject-wise mode) */}
        {genMode === 'subject' && (
          <div className="md:col-span-3">
            <label
              htmlFor="gen-subject"
              className="block text-xs font-semibold text-[#525252] dark:text-[#A3A3A8]"
            >
              GATE CS &amp; IT Subject
            </label>
            <select
              id="gen-subject"
              value={genSubject}
              onChange={(e) => setGenSubject(e.target.value as SubjectName)}
              className="mt-1.5 w-full rounded-lg border border-[#E5E5E5] bg-white px-3 py-2.5 text-xs font-medium text-[#111111] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-white"
            >
              {GATE_SUBJECTS.map((subj) => (
                <option key={subj} value={subj}>
                  {subj}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Action Button */}
        <div className={genMode === 'subject' ? 'md:col-span-2' : 'md:col-span-4'}>
          <button
            type="button"
            disabled={generating}
            onClick={handleGenerateClick}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#111111] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#262626] disabled:opacity-50 whitespace-nowrap dark:bg-[#D4AF37] dark:text-[#111111] dark:hover:bg-[#E5C158]"
          >
            <Shuffle className="h-3.5 w-3.5" />
            {generating ? 'Generating...' : 'Generate Free Mock'}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {generatedList.length > 0 && (
        <div className="mt-5 border-t border-[#E5E5E5] pt-4 dark:border-[#27272D]">
          <p className="text-xs font-semibold text-[#525252] dark:text-[#A3A3A8]">
            Recently Generated Custom Papers (Session)
          </p>
          <div className="mt-2.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {generatedList.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-[#E5E5E5] bg-white px-3.5 py-2.5 dark:border-[#27272D] dark:bg-[#1C1C22]"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-[#111111] dark:text-white">
                    {t.title}
                  </p>
                  <p className="font-mono text-[11px] text-[#737373] dark:text-[#A3A3A8]">
                    {t.totalQuestions}Q · {t.maxMarks}M · {t.durationMinutes}m
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onStartTest(t.id)}
                  className="shrink-0 rounded-md bg-[#111111] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#262626] dark:bg-[#F5F5F5] dark:text-[#111111]"
                >
                  Open
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

export function MockTestsView({
  selectedDifficulty,
  onSelectDifficulty,
  modeFilter,
  onChangeModeFilter,
  onStartTest,
}: MockTestsViewProps) {
  const [subjectSearch, setSubjectSearch] = useState('');
  const [openInfoTier, setOpenInfoTier] = useState<MockDifficulty | null>(null);

  useEffect(() => {
    if (!openInfoTier) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenInfoTier(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openInfoTier]);

  const fullLengthTests = useMemo(
    () =>
      selectedDifficulty
        ? TEST_CATALOG.filter(
            (t) => t.category === 'mock_full' && t.difficulty === selectedDifficulty
          )
        : [],
    [selectedDifficulty]
  );

  const subjectTests = useMemo(
    () =>
      selectedDifficulty
        ? TEST_CATALOG.filter(
            (t) =>
              t.category === 'mock_subject' &&
              t.difficulty === selectedDifficulty &&
              (!subjectSearch.trim() ||
                t.subject.toLowerCase().includes(subjectSearch.trim().toLowerCase()))
          )
        : [],
    [selectedDifficulty, subjectSearch]
  );

  // ============================================================================
  // STEP 1: LEVEL SELECTION HUB (Clicking any level leads directly to its tests)
  // ============================================================================
  if (!selectedDifficulty) {
    return (
      <div className="space-y-8">
        <div className="flex flex-col justify-between gap-4 border-b border-[#E5E5E5] pb-6 dark:border-[#27272D] md:flex-row md:items-end">
          <div>
            <p className="text-xs font-semibold text-[#8A6D14] dark:text-[#E5C158]">
              Original GATE CS & IT Syllabus Mock Series
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-[#111111] dark:text-white sm:text-3xl">
              Mock Tests
            </h1>
            <p className="mt-1.5 max-w-xl text-sm text-[#525252] dark:text-[#A3A3A8]">
              Pick a difficulty level below to explore Full-Length (65Q) and Subject-wise (25Q) mock
              tests.
            </p>
          </div>

          {/* Pre-select Mode Filter */}
          <div
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#F5F5F5] p-1 dark:bg-[#18181D]"
            role="tablist"
            aria-label="Test mode filter"
          >
            {(
              [
                { id: 'all', label: 'All Modes' },
                { id: 'full', label: 'Full-Length (65Q)' },
                { id: 'subject', label: 'Subject-wise (25Q)' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={modeFilter === tab.id}
                onClick={() => onChangeModeFilter(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  modeFilter === tab.id
                    ? 'bg-white text-[#111111] shadow-xs dark:bg-[#27272F] dark:text-white'
                    : 'text-[#525252] hover:text-[#111111] dark:text-[#A3A3A8] dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Step cue + Three Clean, Unmistakably Clickable Difficulty Level Options */}
        <section aria-label="Choose a difficulty level" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold tracking-wide text-[#525252] dark:text-[#A3A3A8]">
              Choose a difficulty level to view mock tests
            </p>
            <p className="hidden text-xs text-[#737373] dark:text-[#8E8E95] sm:block">
              Click <span className="font-semibold text-[#111111] dark:text-white">ⓘ</span> on any
              card for details
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {TIERS.map((tier, idx) => {
              const meta = DIFFICULTY_INFO[tier];
              const isRecommended = Boolean(meta.recommended);
              const isInfoOpen = openInfoTier === tier;
              const tierTag = isRecommended
                ? 'Recommended'
                : idx === 0
                ? 'Level 01 · Basics'
                : 'Level 03 · Advanced';
              const modeSuffix =
                modeFilter === 'full'
                  ? ' · Full-Length'
                  : modeFilter === 'subject'
                  ? ' · Subject-wise'
                  : '';

              return (
                <div
                  key={tier}
                  className={`group relative flex flex-col justify-between rounded-xl border p-6 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                    isRecommended
                      ? 'border-[#111111] bg-[#111111] text-white hover:border-[#D4AF37] dark:border-[#D4AF37]/70 dark:bg-[#17171C] dark:text-white dark:hover:border-[#D4AF37]'
                      : 'border-[#E5E5E5] bg-white text-[#111111] hover:border-[#111111] dark:border-[#27272D] dark:bg-[#141418] dark:text-[#F5F5F5] dark:hover:border-[#D4AF37]'
                  }`}
                >
                  {/* Top-right Info Icon Button (opens translucent popup without expanding card) */}
                  <button
                    type="button"
                    aria-label={`More info about ${tier} level`}
                    aria-expanded={isInfoOpen}
                    aria-haspopup="dialog"
                    title={`About ${tier}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenInfoTier((prev) => (prev === tier ? null : tier));
                    }}
                    className={`absolute top-5 right-5 z-20 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border transition-colors ${
                      isRecommended
                        ? isInfoOpen
                          ? 'border-[#D4AF37] bg-[#D4AF37] text-[#111111]'
                          : 'border-white/20 bg-white/5 text-[#D4D4D4] hover:border-[#D4AF37] hover:text-[#D4AF37]'
                        : isInfoOpen
                        ? 'border-[#111111] bg-[#111111] text-white dark:border-[#D4AF37] dark:bg-[#D4AF37] dark:text-[#111111]'
                        : 'border-[#E5E5E5] bg-[#FAFAFA] text-[#525252] hover:border-[#111111] hover:text-[#111111] dark:border-[#2C2C34] dark:bg-[#1C1C22] dark:text-[#A3A3A8] dark:hover:border-[#D4AF37] dark:hover:text-[#D4AF37]'
                    }`}
                  >
                    <Info className="h-4 w-4" />
                  </button>

                  {/* Clickable Card Header Area */}
                  <button
                    type="button"
                    onClick={() => {
                      setOpenInfoTier(null);
                      setSubjectSearch('');
                      onSelectDifficulty(tier);
                    }}
                    className="w-full cursor-pointer pr-10 text-left focus:outline-none"
                  >
                    <span
                      className={`text-xs font-semibold ${
                        isRecommended
                          ? 'text-[#D4AF37]'
                          : 'text-[#737373] dark:text-[#A3A3A8]'
                      }`}
                    >
                      {tierTag}
                    </span>

                    <h2
                      className={`mt-2 font-display text-2xl font-bold tracking-tight ${
                        isRecommended ? 'text-white' : 'text-[#111111] dark:text-white'
                      }`}
                    >
                      {tier}
                    </h2>

                    <p
                      className={`mt-3 font-mono text-xs tabular-nums ${
                        isRecommended
                          ? 'text-[#D4D4D4] dark:text-[#B4B4BC]'
                          : 'text-[#525252] dark:text-[#A3A3A8]'
                      }`}
                    >
                      {meta.fullCount} Full-Length · {meta.subjectCount} Subject-wise
                    </p>
                  </button>

                  {/* Unmistakable Primary Select Button */}
                  <button
                    type="button"
                    onClick={() => {
                      setOpenInfoTier(null);
                      setSubjectSearch('');
                      onSelectDifficulty(tier);
                    }}
                    className={`mt-6 flex w-full cursor-pointer items-center justify-between rounded-lg px-4 py-2.5 text-xs font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] ${
                      isRecommended
                        ? 'bg-[#D4AF37] text-[#111111] hover:bg-[#E5C158]'
                        : 'bg-[#111111] text-white hover:bg-[#262626] dark:bg-[#F5F5F5] dark:text-[#111111] dark:hover:bg-[#D4AF37]'
                    }`}
                  >
                    <span>
                      Select {tier}
                      {modeSuffix}
                    </span>
                    <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Translucent Floating Info Popup (click anywhere to dismiss) */}
          {openInfoTier && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`${openInfoTier} level details`}
              onClick={() => setOpenInfoTier(null)}
              className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-black/25 p-4 backdrop-blur-[2px]"
            >
              <div className="w-full max-w-md rounded-2xl border border-[#111111]/15 bg-white/80 p-6 text-[#111111] shadow-2xl backdrop-blur-md dark:border-[#D4AF37]/40 dark:bg-[#141418]/80 dark:text-white">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-[#8A6D14] dark:text-[#D4AF37]">
                      {DIFFICULTY_INFO[openInfoTier].subtitle}
                    </p>
                    <h3 className="mt-1 font-display text-xl font-bold text-[#111111] dark:text-white">
                      {openInfoTier}
                    </h3>
                  </div>
                  <span
                    aria-hidden="true"
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#111111]/15 bg-white/60 text-[#525252] dark:border-white/15 dark:bg-white/10 dark:text-[#D4D4D4]"
                  >
                    <X className="h-4 w-4" />
                  </span>
                </div>

                <p className="mt-3 text-sm leading-relaxed text-[#333333] dark:text-[#D4D4D8]">
                  {DIFFICULTY_INFO[openInfoTier].detail}
                </p>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#111111]/10 pt-3 font-mono text-xs text-[#525252] dark:border-white/15 dark:text-[#A3A3A8]">
                  <span>
                    {DIFFICULTY_INFO[openInfoTier].fullCount} Full-Length (65Q / 100M) ·{' '}
                    {DIFFICULTY_INFO[openInfoTier].subjectCount} Subject-wise (25Q / 30M)
                  </span>
                </div>

                <p className="mt-3 text-right text-[11px] font-medium text-[#737373] dark:text-[#9A9AA3]">
                  Click anywhere to close
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Official GATE Marking Notice */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E5E5E5] bg-[#F5F5F5]/70 px-4 py-3 text-xs text-[#525252] dark:border-[#27272D] dark:bg-[#141418] dark:text-[#A3A3A8]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#8A6D14] dark:text-[#D4AF37]" />
            <span>
              All mock tests follow the official{' '}
              <strong className="text-[#111111] dark:text-white">
                GATE CS & IT Marking Scheme
              </strong>{' '}
              (+1 / −0.33 & +2 / −0.67 for MCQs · Zero negative marking for MSQ & NAT).
            </span>
          </div>
          <span className="font-mono text-[#111111] dark:text-[#F5F5F5]">
            40 Mock Tests · 11 Subjects
          </span>
        </div>

        {/* Free On-Demand Mock Test Generator */}
        <FreeMockGeneratorCard
          defaultDifficulty="GATE Level"
          defaultMode={modeFilter === 'subject' ? 'subject' : 'full'}
          onStartTest={onStartTest}
        />
      </div>
    );
  }

  // ============================================================================
  // STEP 2: DEDICATED MOCK TEST SECTION FOR THE SELECTED LEVEL
  // ============================================================================
  const info = DIFFICULTY_INFO[selectedDifficulty];

  return (
    <div className="space-y-8">
      {/* Top Back + Level Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onSelectDifficulty(null)}
          className="inline-flex items-center gap-2 rounded-lg border border-[#E5E5E5] bg-white px-3.5 py-2 text-xs font-semibold text-[#111111] transition-colors hover:bg-[#F5F5F5] dark:border-[#27272D] dark:bg-[#141418] dark:text-[#F5F5F5] dark:hover:bg-[#1C1C22]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All Difficulty Levels
        </button>

        {/* Quick Level Switcher */}
        <div
          className="inline-flex items-center gap-1 rounded-lg bg-[#F5F5F5] p-1 dark:bg-[#18181D]"
          role="group"
          aria-label="Switch difficulty level"
        >
          {TIERS.map((tier) => {
            const active = selectedDifficulty === tier;
            return (
              <button
                key={tier}
                type="button"
                onClick={() => {
                  setSubjectSearch('');
                  onSelectDifficulty(tier);
                }}
                aria-pressed={active}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#111111] text-white dark:bg-[#D4AF37] dark:text-[#111111]'
                    : 'text-[#525252] hover:text-[#111111] dark:text-[#A3A3A8] dark:hover:text-white'
                }`}
              >
                {tier}
              </button>
            );
          })}
        </div>
      </div>

      {/* Dedicated Level Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E5E5E5] pb-6 dark:border-[#27272D] md:flex-row md:items-end">
        <div>
          <p className="text-xs font-semibold text-[#8A6D14] dark:text-[#E5C158]">
            {info.recommended ? 'Recommended Tier · ' : ''}
            {info.subtitle}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-[#111111] dark:text-white sm:text-3xl">
            {selectedDifficulty} Mock Tests
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#525252] dark:text-[#A3A3A8]">
            {info.detail}
          </p>
        </div>

        {/* Mode Segmented Filter */}
        <div
          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#F5F5F5] p-1 dark:bg-[#18181D]"
          role="tablist"
          aria-label="Test mode filter"
        >
          {(
            [
              { id: 'all', label: 'All Modes' },
              { id: 'full', label: 'Full-Length (65Q)' },
              { id: 'subject', label: 'Subject-wise (25Q)' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={modeFilter === tab.id}
              onClick={() => onChangeModeFilter(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                modeFilter === tab.id
                  ? 'bg-white text-[#111111] shadow-xs dark:bg-[#27272F] dark:text-white'
                  : 'text-[#525252] hover:text-[#111111] dark:text-[#A3A3A8] dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Active Tier Notice */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E5E5E5] bg-[#F5F5F5]/70 px-4 py-3 text-xs text-[#525252] dark:border-[#27272D] dark:bg-[#141418] dark:text-[#A3A3A8]">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#8A6D14] dark:text-[#D4AF37]" />
          <span>
            Showing{' '}
            <strong className="text-[#111111] dark:text-white">
              Original {selectedDifficulty} Mock Tests
            </strong>{' '}
            · GATE CS & IT Marking Scheme (+1 / −0.33 & +2 / −0.67 for MCQs · Zero negative for MSQ
            & NAT)
          </span>
        </div>
        <span className="font-mono text-[#111111] dark:text-[#D4AF37]">
          {info.fullCount} Full-Length · {info.subjectCount} Subject-wise
        </span>
      </div>

      {/* Mode 1: Full-Length Mock Tests */}
      {(modeFilter === 'all' || modeFilter === 'full') && (
        <section aria-labelledby="full-length-heading" className="space-y-4">
          <div className="flex items-baseline justify-between gap-4">
            <div>
              <h2
                id="full-length-heading"
                className="font-display text-xl font-bold text-[#111111] dark:text-white"
              >
                Full-Length Mock Tests — {selectedDifficulty}
              </h2>
              <p className="text-xs text-[#525252] dark:text-[#A3A3A8]">
                65 Questions · 100 Total Marks · 180 Minutes · Section 1: General Aptitude (10Q /
                15M) + Section 2: Technical CS & IT (55Q / 85M)
              </p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {fullLengthTests.map((test) => (
              <div
                key={test.id}
                className="flex flex-col justify-between rounded-xl border border-[#E5E5E5] bg-white p-5 transition-colors hover:border-[#111111]/40 dark:border-[#27272D] dark:bg-[#141418] dark:hover:border-[#D4AF37]/60"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#737373] dark:text-[#A3A3A8]">
                    <span>Full-Length Simulation</span>
                    {test.recommended && (
                      <span className="font-semibold text-[#8A6D14] dark:text-[#E5C158]">
                        Recommended
                      </span>
                    )}
                  </div>
                  <h3 className="mt-2 font-display text-base font-bold text-[#111111] dark:text-white">
                    {test.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#525252] dark:text-[#A3A3A8]">
                    {test.description}
                  </p>
                </div>

                <div className="mt-5 border-t border-[#E5E5E5] pt-4 dark:border-[#27272D]">
                  <div className="flex items-center justify-between font-mono text-xs text-[#525252] tabular-nums dark:text-[#A3A3A8]">
                    <span className="inline-flex items-center gap-1">
                      <FileText className="h-3.5 w-3.5 text-[#737373] dark:text-[#8E8E96]" />
                      {test.totalQuestions} Qs
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Layers className="h-3.5 w-3.5 text-[#737373] dark:text-[#8E8E96]" />
                      {test.maxMarks} Marks
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-[#737373] dark:text-[#8E8E96]" />
                      {test.durationMinutes} min
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onStartTest(test.id)}
                    className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-[#111111] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#262626] dark:bg-[#F5F5F5] dark:text-[#111111] dark:hover:bg-white"
                  >
                    Start Full Mock
                    <ArrowRight className="h-3.5 w-3.5 text-[#D4AF37] dark:text-[#8A6D14]" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Mode 2: Subject-wise Mock Tests (All 11 GATE CS & IT Subjects) */}
      {(modeFilter === 'all' || modeFilter === 'subject') && (
        <section aria-labelledby="subject-wise-heading" className="space-y-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <h2
                id="subject-wise-heading"
                className="font-display text-xl font-bold text-[#111111] dark:text-white"
              >
                Subject-wise Mock Tests — {selectedDifficulty}
              </h2>
              <p className="text-xs text-[#525252] dark:text-[#A3A3A8]">
                All {GATE_SUBJECTS.length} official GATE CS & IT subjects · 25 Questions · 30 Total
                Marks · 60 Minutes each
              </p>
            </div>
            <input
              type="search"
              value={subjectSearch}
              onChange={(e) => setSubjectSearch(e.target.value)}
              placeholder="Filter subjects..."
              aria-label="Filter subject-wise mock tests"
              className="w-full rounded-lg border border-[#E5E5E5] bg-white px-3.5 py-2 text-xs text-[#111111] placeholder:text-[#A3A3A3] dark:border-[#27272D] dark:bg-[#141418] dark:text-[#F5F5F5] dark:placeholder:text-[#737373] sm:w-64"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {subjectTests.map((test, idx) => (
              <div
                key={test.id}
                className="flex flex-col justify-between rounded-xl border border-[#E5E5E5] bg-white p-5 transition-colors hover:border-[#111111]/40 dark:border-[#27272D] dark:bg-[#141418] dark:hover:border-[#D4AF37]/60"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-[#737373] dark:text-[#A3A3A8]">
                    <span className="font-mono tabular-nums">
                      Subject {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span>{test.difficulty}</span>
                  </div>
                  <h3 className="mt-1.5 font-display text-base font-bold text-[#111111] dark:text-white">
                    {test.subject}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#525252] dark:text-[#A3A3A8]">
                    20 × 1-mark & 5 × 2-mark questions · MCQ, MSQ & NAT mix aligned to GATE CS
                    syllabus.
                  </p>
                </div>

                <div className="mt-4 border-t border-[#E5E5E5] pt-3.5 dark:border-[#27272D]">
                  <div className="flex items-center justify-between font-mono text-xs text-[#525252] tabular-nums dark:text-[#A3A3A8]">
                    <span>{test.totalQuestions} Questions</span>
                    <span>{test.maxMarks} Marks</span>
                    <span>{test.durationMinutes} min</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onStartTest(test.id)}
                    className="mt-3.5 flex w-full items-center justify-center gap-2 rounded-lg border border-[#111111] bg-white px-4 py-2 text-xs font-semibold text-[#111111] transition-colors hover:bg-[#111111] hover:text-white dark:border-[#3F3F46] dark:bg-[#1C1C22] dark:text-[#F5F5F5] dark:hover:border-[#D4AF37] dark:hover:bg-[#D4AF37] dark:hover:text-[#111111]"
                  >
                    Start Subject Test
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {subjectTests.length === 0 && (
            <div className="rounded-xl border border-[#E5E5E5] bg-[#F5F5F5]/50 py-10 text-center text-sm text-[#525252] dark:border-[#27272D] dark:bg-[#141418] dark:text-[#A3A3A8]">
              No GATE subjects match "{subjectSearch}".
            </div>
          )}
        </section>
      )}

      {/* Free On-Demand Mock Test Generator (below the provided mock tests) */}
      <FreeMockGeneratorCard
        defaultDifficulty={selectedDifficulty}
        defaultMode={modeFilter === 'subject' ? 'subject' : 'full'}
        onStartTest={onStartTest}
      />
    </div>
  );
}
