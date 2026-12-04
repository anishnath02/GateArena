import {
  GATE_SUBJECTS,
  type MockDifficulty,
  type PublicQuestion,
  type Question,
  type SubjectName,
  type TestConfig,
} from './types.ts';
import { buildAllPyqPracticeBank, generateQuestionSetForTest } from './questionGenerator.ts';

function slugifySubject(subject: SubjectName): string {
  return subject
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

const FULL_SECTIONS = [
  {
    name: 'General Aptitude' as const,
    questionCount: 10,
    maxMarks: 15,
    startIndex: 0,
    endIndex: 9,
  },
  {
    name: 'Computer Science & IT' as const,
    questionCount: 55,
    maxMarks: 85,
    startIndex: 10,
    endIndex: 64,
  },
];

function buildCatalog(): TestConfig[] {
  const tests: TestConfig[] = [];

  const difficultyMeta: Record<
    MockDifficulty,
    { slug: string; fullCount: number; recommended?: boolean; fullDesc: string; subDesc: string }
  > = {
    Beginner: {
      slug: 'beginner',
      fullCount: 2,
      fullDesc:
        'Foundational full-length GATE CS simulation focused on conceptual clarity, core definitions, and formula confidence.',
      subDesc:
        'Introductory 25-question subject drill designed to establish core GATE fundamentals without heavy multi-topic traps.',
    },
    'GATE Level': {
      slug: 'gate',
      fullCount: 3,
      recommended: true,
      fullDesc:
        'Exam-standard 65-question, 100-mark GATE CS & IT mock modeled on IIT question complexity, marking scheme, and section pacing.',
      subDesc:
        'Exam-standard 25-question, 30-mark GATE CS subject assessment featuring balanced MCQ, MSQ, and NAT problems.',
    },
    'Extremely Hard': {
      slug: 'hard',
      fullCount: 2,
      fullDesc:
        'High-rigor rank-booster full mock with multi-concept numerical problems and edge-case traps beyond standard GATE difficulty.',
      subDesc:
        'Advanced 25-question subject gauntlet engineered to stress-test conceptual depth and speed under pressure.',
    },
  };

  (['Beginner', 'GATE Level', 'Extremely Hard'] as MockDifficulty[]).forEach((diff) => {
    const meta = difficultyMeta[diff];
    // Full-Length Mock Tests (65 Qs, 100 Marks, 180 min)
    for (let i = 1; i <= meta.fullCount; i++) {
      tests.push({
        id: `mock-${meta.slug}-full-${i}`,
        title: `${diff} Full-Length Mock Test ${i}`,
        shortTitle: `${diff} Full Mock ${i}`,
        category: 'mock_full',
        difficulty: diff,
        subject: 'All Subjects',
        totalQuestions: 65,
        maxMarks: 100,
        durationMinutes: 180,
        recommended: meta.recommended && i === 1,
        description: meta.fullDesc,
        sections: FULL_SECTIONS,
      });
    }

    // Subject-wise Mock Tests (25 Qs, 30 Marks, 60 min) for all 11 GATE CS & IT subjects
    GATE_SUBJECTS.forEach((subject) => {
      const slug = slugifySubject(subject);
      const secName = subject === 'General Aptitude' ? 'General Aptitude' : 'Computer Science & IT';
      tests.push({
        id: `mock-${meta.slug}-sub-${slug}`,
        title: `${subject} — ${diff} Subject Test`,
        shortTitle: `${subject} (${diff})`,
        category: 'mock_subject',
        difficulty: diff,
        subject,
        totalQuestions: 25,
        maxMarks: 30,
        durationMinutes: 60,
        recommended: meta.recommended && subject === 'Operating Systems',
        description: meta.subDesc,
        sections: [
          {
            name: secName,
            questionCount: 25,
            maxMarks: 30,
            startIndex: 0,
            endIndex: 24,
          },
        ],
      });
    });
  });

  // Full Previous Year Papers (GATE 2026 down to GATE 2022) — 65 Qs, 100 Marks, 180 min
  const pyqYears = [
    { year: 2026, subtitle: 'CS & IT Set 1 · Official Pattern & Reference Solutions' },
    { year: 2025, subtitle: 'CS & IT Set 1 · Official Pattern & Reference Solutions' },
    { year: 2024, subtitle: 'CS & IT Set 1 · Official Pattern & Reference Solutions' },
    { year: 2023, subtitle: 'CS & IT Complete Paper · Official Pattern' },
    { year: 2022, subtitle: 'CS & IT Complete Paper · Official Pattern' },
  ];

  pyqYears.forEach(({ year, subtitle }) => {
    tests.push({
      id: `pyq-full-${year}`,
      title: `GATE ${year} Computer Science & IT Paper`,
      shortTitle: `GATE ${year} CS`,
      category: 'pyq_full',
      difficulty: 'Official PYQ',
      subject: 'All Subjects',
      year,
      totalQuestions: 65,
      maxMarks: 100,
      durationMinutes: 180,
      recommended: year === 2026,
      description: `${subtitle}. Timed 3-hour CBT simulation with 10 General Aptitude and 55 Technical CS questions.`,
      sections: FULL_SECTIONS,
    });
  });

  return tests;
}

export const TEST_CATALOG: TestConfig[] = buildCatalog();

const SLUG_TO_DIFFICULTY: Record<string, MockDifficulty> = {
  beginner: 'Beginner',
  gate: 'GATE Level',
  hard: 'Extremely Hard',
};

const DIFFICULTY_TO_SLUG: Record<MockDifficulty, string> = {
  Beginner: 'beginner',
  'GATE Level': 'gate',
  'Extremely Hard': 'hard',
};

export function createGeneratedTestConfig(params: {
  mode: 'full' | 'subject';
  difficulty: MockDifficulty;
  subject?: SubjectName;
  seed: string;
}): TestConfig {
  const cleanSeed = params.seed.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) || 'a1b2c3d4';
  const diffSlug = DIFFICULTY_TO_SLUG[params.difficulty];
  const shortTag = cleanSeed.slice(0, 4).toUpperCase();

  if (params.mode === 'full') {
    return {
      id: `gen-${diffSlug}-full-${cleanSeed}`,
      title: `Custom ${params.difficulty} Full-Length Mock #${shortTag}`,
      shortTitle: `Custom ${params.difficulty} #${shortTag}`,
      category: 'mock_full',
      difficulty: params.difficulty,
      subject: 'All Subjects',
      totalQuestions: 65,
      maxMarks: 100,
      durationMinutes: 180,
      description: `On-demand freshly generated 65-question, 100-mark ${params.difficulty} GATE CS & IT simulation with exact negative marking.`,
      sections: FULL_SECTIONS,
    };
  }

  const subject: SubjectName =
    params.subject && GATE_SUBJECTS.includes(params.subject)
      ? params.subject
      : 'Operating Systems';
  const subSlug = slugifySubject(subject);
  const secName = subject === 'General Aptitude' ? 'General Aptitude' : 'Computer Science & IT';

  return {
    id: `gen-${diffSlug}-sub-${subSlug}-${cleanSeed}`,
    title: `Custom ${subject} — ${params.difficulty} #${shortTag}`,
    shortTitle: `${subject} #${shortTag}`,
    category: 'mock_subject',
    difficulty: params.difficulty,
    subject,
    totalQuestions: 25,
    maxMarks: 30,
    durationMinutes: 60,
    description: `On-demand freshly generated 25-question, 30-mark ${params.difficulty} subject test for ${subject}.`,
    sections: [
      {
        name: secName,
        questionCount: 25,
        maxMarks: 30,
        startIndex: 0,
        endIndex: 24,
      },
    ],
  };
}

function parseGeneratedTestId(testId: string): TestConfig | undefined {
  const fullMatch = /^gen-(beginner|gate|hard)-full-([a-z0-9]{4,16})$/.exec(testId);
  if (fullMatch) {
    const diff = SLUG_TO_DIFFICULTY[fullMatch[1]];
    if (!diff) return undefined;
    return createGeneratedTestConfig({ mode: 'full', difficulty: diff, seed: fullMatch[2] });
  }

  const subMatch = /^gen-(beginner|gate|hard)-sub-([a-z0-9-]+)-([a-z0-9]{4,16})$/.exec(testId);
  if (subMatch) {
    const diff = SLUG_TO_DIFFICULTY[subMatch[1]];
    const subSlug = subMatch[2];
    const seed = subMatch[3];
    const subject = GATE_SUBJECTS.find((s) => slugifySubject(s) === subSlug);
    if (!diff || !subject) return undefined;
    return createGeneratedTestConfig({
      mode: 'subject',
      difficulty: diff,
      subject,
      seed,
    });
  }

  return undefined;
}

const questionCache = new Map<string, Question[]>();
let pyqBankCache: Question[] | null = null;

export function getTestConfigById(testId: string): TestConfig | undefined {
  return TEST_CATALOG.find((t) => t.id === testId) || parseGeneratedTestId(testId);
}

export function getTestQuestions(testId: string): Question[] {
  const cached = questionCache.get(testId);
  if (cached) return cached;

  const config = getTestConfigById(testId);
  if (!config) return [];

  const questions = generateQuestionSetForTest({
    testId: config.id,
    category: config.category,
    difficulty: config.difficulty,
    subject: config.subject,
    year: config.year,
  });

  if (questionCache.size > 200) {
    const firstKey = questionCache.keys().next().value;
    if (firstKey) questionCache.delete(firstKey);
  }
  questionCache.set(testId, questions);
  return questions;
}

export function stripAnswerKeys(questions: Question[]): PublicQuestion[] {
  return questions.map((q) => {
    const {
      correctAnswer: _ca,
      solution: _sol,
      steps: _st,
      keyConcept: _kc,
      optionExplanations: _oe,
      ...publicPart
    } = q;
    return publicPart;
  });
}

export function getPyqPracticeBank(): Question[] {
  if (!pyqBankCache) {
    pyqBankCache = buildAllPyqPracticeBank();
  }
  return pyqBankCache;
}

export function findQuestionByIdGlobal(questionId: string): Question | undefined {
  // Check PYQ bank first
  const fromPyq = getPyqPracticeBank().find((q) => q.id === questionId);
  if (fromPyq) return fromPyq;

  // Check if it's a test question id formatted as "<testId>::q<num>"
  const sep = questionId.indexOf('::');
  if (sep > 0) {
    const testId = questionId.slice(0, sep);
    const qs = getTestQuestions(testId);
    return qs.find((q) => q.id === questionId);
  }
  return undefined;
}
