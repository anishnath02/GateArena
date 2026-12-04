import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  TECHNICAL_SUBJECTS,
  type DifficultyLevel,
  type MockDifficulty,
  type Question,
  type SubjectName,
  type TestConfig,
} from '../shared/types.ts';
import { getTestConfigById } from '../shared/testCatalog.ts';

export interface QuestionManifestTestEntry {
  id: string;
  title: string;
  category: string;
  difficulty: string;
  subject: string;
  year?: number;
  totalQuestions: number;
  maxMarks: number;
  file: string;
}

export interface QuestionManifestPyqPracticeEntry {
  subject: SubjectName;
  slug: string;
  totalQuestions: number;
  years: number[];
  file: string;
}

export interface QuestionBankManifest {
  schemaVersion: string;
  description: string;
  stats: {
    mockTestsCount: number;
    pyqFullPapersCount: number;
    pyqPracticeSubjectsCount: number;
    totalMockQuestions: number;
    totalPyqPaperQuestions: number;
    totalPyqPracticeQuestions: number;
  };
  tests: QuestionManifestTestEntry[];
  pyqPractice: QuestionManifestPyqPracticeEntry[];
}

interface StoredTestJsonFile {
  schemaVersion: string;
  test: TestConfig;
  questions: Question[];
}

interface StoredPyqPracticeJsonFile {
  schemaVersion: string;
  subject: SubjectName;
  slug: string;
  totalQuestions: number;
  years: number[];
  questions: Question[];
}

function resolveQuestionsRootDir(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidateFromModule = path.resolve(here, '../../data/questions');
  if (fs.existsSync(path.join(candidateFromModule, 'manifest.json'))) {
    return candidateFromModule;
  }
  const candidateFromCwd = path.resolve(process.cwd(), 'data/questions');
  if (fs.existsSync(path.join(candidateFromCwd, 'manifest.json'))) {
    return candidateFromCwd;
  }
  throw new Error(
    `GateArena JSON question bank not found. Checked:\n- ${candidateFromModule}\n- ${candidateFromCwd}`
  );
}

let cachedRootDir: string | null = null;
let cachedManifest: QuestionBankManifest | null = null;
let cachedManifestById: Map<string, QuestionManifestTestEntry> | null = null;
let cachedPyqBank: Question[] | null = null;
let cachedJsonPool: Question[] | null = null;
const testQuestionCache = new Map<string, Question[]>();

export function getQuestionsRootDir(): string {
  if (!cachedRootDir) {
    cachedRootDir = resolveQuestionsRootDir();
  }
  return cachedRootDir;
}

export function clearQuestionStoreCache(): void {
  cachedRootDir = null;
  cachedManifest = null;
  cachedManifestById = null;
  cachedPyqBank = null;
  cachedJsonPool = null;
  testQuestionCache.clear();
}

export function getQuestionBankManifest(): QuestionBankManifest {
  if (!cachedManifest) {
    const manifestPath = path.join(getQuestionsRootDir(), 'manifest.json');
    const raw = fs.readFileSync(manifestPath, 'utf-8');
    cachedManifest = JSON.parse(raw) as QuestionBankManifest;
    cachedManifestById = new Map(cachedManifest.tests.map((entry) => [entry.id, entry]));
  }
  return cachedManifest;
}

export function getQuestionFilePathForTest(testId: string): string | null {
  getQuestionBankManifest();
  const entry = cachedManifestById?.get(testId);
  if (!entry) return null;
  return path.join(getQuestionsRootDir(), entry.file);
}

/**
 * Deterministic PRNG (Mulberry32) used ONLY when shuffling existing JSON
 * questions for on-demand Free Mock Test Generator IDs (`gen-*`).
 */
function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seedStr: string): () => number {
  let a = hashString(seedStr) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function deterministicShuffle<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Loads all questions from every static JSON file on disk into a deduplicated pool
 * used strictly to assemble on-demand custom generated tests (`gen-*`).
 */
function getAllJsonQuestionsPool(): Question[] {
  if (cachedJsonPool) return cachedJsonPool;
  const manifest = getQuestionBankManifest();
  const root = getQuestionsRootDir();
  const seenPrompts = new Set<string>();
  const pool: Question[] = [];

  const pushUnique = (qs: Question[]) => {
    for (const q of qs) {
      if (!seenPrompts.has(q.prompt)) {
        seenPrompts.add(q.prompt);
        pool.push(q);
      }
    }
  };

  for (const entry of manifest.tests) {
    const abs = path.join(root, entry.file);
    const parsed = JSON.parse(fs.readFileSync(abs, 'utf-8')) as StoredTestJsonFile;
    pushUnique(parsed.questions);
  }
  for (const entry of manifest.pyqPractice) {
    const abs = path.join(root, entry.file);
    const parsed = JSON.parse(fs.readFileSync(abs, 'utf-8')) as StoredPyqPracticeJsonFile;
    pushUnique(parsed.questions);
  }

  cachedJsonPool = pool;
  return pool;
}

function difficultyPriorityOrder(target: DifficultyLevel): DifficultyLevel[] {
  if (target === 'Extremely Hard') {
    return ['Extremely Hard', 'GATE Level', 'Official PYQ', 'Beginner'];
  }
  if (target === 'GATE Level') {
    return ['GATE Level', 'Official PYQ', 'Extremely Hard', 'Beginner'];
  }
  return ['Beginner', 'GATE Level', 'Official PYQ', 'Extremely Hard'];
}

function pickFromJsonPool(params: {
  pool: Question[];
  rng: () => number;
  usedPrompts: Set<string>;
  count: number;
  marks: 1 | 2;
  difficulty: MockDifficulty;
  subject?: SubjectName;
  excludeGeneralAptitude?: boolean;
  preferHighRigor?: boolean;
}): Question[] {
  const {
    pool,
    rng,
    usedPrompts,
    count,
    marks,
    difficulty,
    subject,
    excludeGeneralAptitude,
    preferHighRigor,
  } = params;

  const matchesScope = (q: Question) => {
    if (q.marks !== marks) return false;
    if (usedPrompts.has(q.prompt)) return false;
    if (subject && q.subject !== subject) return false;
    if (excludeGeneralAptitude && q.subject === 'General Aptitude') return false;
    return true;
  };

  const selected: Question[] = [];
  const priorities = difficultyPriorityOrder(difficulty);

  // Pass 1 (optional): prioritize High-Rigor questions for GATE Level & Extremely Hard
  if (preferHighRigor) {
    const highRigorCandidates = deterministicShuffle(
      pool.filter((q) => matchesScope(q) && q.sourceLabel.includes('High-Rigor')),
      rng
    );
    const targetHighRigor = difficulty === 'Extremely Hard' ? Math.ceil(count * 0.65) : Math.ceil(count * 0.4);
    for (const q of highRigorCandidates) {
      if (selected.length >= Math.min(count, targetHighRigor)) break;
      usedPrompts.add(q.prompt);
      selected.push(q);
    }
  }

  // Pass 2: walk difficulty priority tiers in order
  for (const tier of priorities) {
    if (selected.length >= count) break;
    const candidates = deterministicShuffle(
      pool.filter((q) => matchesScope(q) && q.difficulty === tier),
      rng
    );
    for (const q of candidates) {
      if (selected.length >= count) break;
      usedPrompts.add(q.prompt);
      selected.push(q);
    }
  }

  return selected;
}

/**
 * Assembles an on-demand custom mock test (`gen-*`) purely by sampling & shuffling
 * questions already stored in `data/questions/**\/*.json`.
 */
function assembleCustomMockFromJsonPool(config: TestConfig): Question[] {
  const pool = getAllJsonQuestionsPool();
  const rng = createRng(config.id);
  const usedPrompts = new Set<string>();
  const difficulty = (config.difficulty === 'Official PYQ' ? 'GATE Level' : config.difficulty) as MockDifficulty;
  const preferHighRigor = difficulty === 'GATE Level' || difficulty === 'Extremely Hard';

  const assembled: Question[] = [];

  if (config.category === 'mock_full') {
    // Section 1: General Aptitude (5 x 1M + 5 x 2M = 10 Qs, 15 Marks)
    const ga1 = pickFromJsonPool({
      pool,
      rng,
      usedPrompts,
      count: 5,
      marks: 1,
      difficulty,
      subject: 'General Aptitude',
    });
    const ga2 = pickFromJsonPool({
      pool,
      rng,
      usedPrompts,
      count: 5,
      marks: 2,
      difficulty,
      subject: 'General Aptitude',
    });

    // Section 2: Computer Science & IT (25 x 1M + 30 x 2M = 55 Qs, 85 Marks)
    // Pick balanced across all 10 technical subjects first, then top up from technical pool
    const cs1: Question[] = [];
    const cs2: Question[] = [];
    const shuffledTech = deterministicShuffle(TECHNICAL_SUBJECTS, rng);

    for (const subj of shuffledTech) {
      cs1.push(
        ...pickFromJsonPool({
          pool,
          rng,
          usedPrompts,
          count: 2,
          marks: 1,
          difficulty,
          subject: subj,
        })
      );
      cs2.push(
        ...pickFromJsonPool({
          pool,
          rng,
          usedPrompts,
          count: 3,
          marks: 2,
          difficulty,
          subject: subj,
          preferHighRigor,
        })
      );
    }

    if (cs1.length < 25) {
      cs1.push(
        ...pickFromJsonPool({
          pool,
          rng,
          usedPrompts,
          count: 25 - cs1.length,
          marks: 1,
          difficulty,
          excludeGeneralAptitude: true,
        })
      );
    }
    if (cs2.length < 30) {
      cs2.push(
        ...pickFromJsonPool({
          pool,
          rng,
          usedPrompts,
          count: 30 - cs2.length,
          marks: 2,
          difficulty,
          excludeGeneralAptitude: true,
          preferHighRigor,
        })
      );
    }

    const ordered = [
      ...ga1.map((q) => ({ ...q, section: 'General Aptitude' as const })),
      ...ga2.map((q) => ({ ...q, section: 'General Aptitude' as const })),
      ...deterministicShuffle(cs1, rng).map((q) => ({ ...q, section: 'Computer Science & IT' as const })),
      ...deterministicShuffle(cs2, rng).map((q) => ({ ...q, section: 'Computer Science & IT' as const })),
    ];

    ordered.forEach((q, idx) => {
      assembled.push({
        ...q,
        id: `${config.id}::q${idx + 1}`,
        questionNumber: idx + 1,
        difficulty,
      });
    });
  } else {
    // Subject-wise custom mock: 20 x 1M + 5 x 2M = 25 Qs, 30 Marks
    const targetSubject = (config.subject === 'All Subjects' ? 'Operating Systems' : config.subject) as SubjectName;
    const secName = targetSubject === 'General Aptitude' ? 'General Aptitude' : 'Computer Science & IT';

    const q1 = pickFromJsonPool({
      pool,
      rng,
      usedPrompts,
      count: 20,
      marks: 1,
      difficulty,
      subject: targetSubject,
    });
    const q2 = pickFromJsonPool({
      pool,
      rng,
      usedPrompts,
      count: 5,
      marks: 2,
      difficulty,
      subject: targetSubject,
      preferHighRigor,
    });

    [...q1, ...q2].forEach((q, idx) => {
      assembled.push({
        ...q,
        id: `${config.id}::q${idx + 1}`,
        questionNumber: idx + 1,
        section: secName,
        difficulty,
      });
    });
  }

  return assembled;
}

/**
 * Returns the questions for any Mock Test or Full PYQ Paper.
 * - All 40 provided mock tests & 5 full PYQ papers are loaded DIRECTLY from their
 *   dedicated JSON files under `data/questions/`.
 * - On-demand custom generated tests (`gen-*`) are assembled from the JSON question pool.
 */
export function getTestQuestions(testId: string): Question[] {
  const cached = testQuestionCache.get(testId);
  if (cached) return cached;

  const staticPath = getQuestionFilePathForTest(testId);
  let questions: Question[] = [];

  if (staticPath && fs.existsSync(staticPath)) {
    const parsed = JSON.parse(fs.readFileSync(staticPath, 'utf-8')) as StoredTestJsonFile;
    questions = parsed.questions;
  } else {
    const config = getTestConfigById(testId);
    if (!config) return [];
    questions = assembleCustomMockFromJsonPool(config);
  }

  if (testQuestionCache.size > 200) {
    const firstKey = testQuestionCache.keys().next().value;
    if (firstKey) testQuestionCache.delete(firstKey);
  }
  testQuestionCache.set(testId, questions);
  return questions;
}

/**
 * Loads all Subject-wise PYQ Practice questions from the 11 separate JSON files
 * under `data/questions/pyq/practice/*.json`.
 */
export function getPyqPracticeBank(): Question[] {
  if (cachedPyqBank) return cachedPyqBank;
  const manifest = getQuestionBankManifest();
  const root = getQuestionsRootDir();
  const all: Question[] = [];

  for (const entry of manifest.pyqPractice) {
    const absPath = path.join(root, entry.file);
    const parsed = JSON.parse(fs.readFileSync(absPath, 'utf-8')) as StoredPyqPracticeJsonFile;
    all.push(...parsed.questions);
  }

  cachedPyqBank = all;
  return all;
}

export function findQuestionByIdGlobal(questionId: string): Question | undefined {
  const fromPyq = getPyqPracticeBank().find((q) => q.id === questionId);
  if (fromPyq) return fromPyq;

  const sep = questionId.indexOf('::');
  if (sep > 0) {
    const testId = questionId.slice(0, sep);
    const qs = getTestQuestions(testId);
    return qs.find((q) => q.id === questionId);
  }
  return undefined;
}
