import { auth } from './firebase';
import {
  createGeneratedTestConfig,
  getTestConfigById,
  stripAnswerKeys,
  TEST_CATALOG,
} from '../shared/testCatalog';
import {
  buildRankEstimation,
  evaluateExamAttempt,
  isResponseCorrect,
  roundScore,
} from '../shared/scoring';
import {
  GATE_SUBJECTS,
  TECHNICAL_SUBJECTS,
  type AttemptDetail,
  type AttemptSummary,
  type BookmarkRecord,
  type DifficultyLevel,
  type LeaderboardEntry,
  type MockDifficulty,
  type Question,
  type SubjectName,
  type TestConfig,
  type UserAnswerState,
  type UserProfile,
} from '../shared/types';

interface ManifestTestEntry {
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

interface ManifestPyqEntry {
  subject: SubjectName;
  slug: string;
  totalQuestions: number;
  years: number[];
  file: string;
}

interface StaticManifest {
  tests: ManifestTestEntry[];
  pyqPractice: ManifestPyqEntry[];
}

interface StoredTestJson {
  test: TestConfig;
  questions: Question[];
}

interface StoredPyqJson {
  subject: SubjectName;
  questions: Question[];
}

interface LocalAccountRecord {
  user: UserProfile;
  password: string;
}

interface LocalSessionRecord {
  currentQuestionIndex: number;
  remainingSec: number;
  state: Record<string, UserAnswerState>;
  updatedAt: string;
}

interface LocalPyqProgressRecord {
  isCorrect: boolean;
  markedForReview: boolean;
  selectedAnswer: unknown;
}

const STORAGE_KEYS = {
  accounts: 'gatearena_static_accounts_v1',
  activeToken: 'gatearena_static_active_token_v1',
  attempts: 'gatearena_static_attempts_v1',
  sessions: 'gatearena_static_sessions_v1',
  bookmarks: 'gatearena_static_bookmarks_v1',
  pyqProgress: 'gatearena_static_pyq_progress_v1',
};

let manifestPromise: Promise<StaticManifest> | null = null;
const testFileCache = new Map<string, Question[]>();
let pyqBankPromise: Promise<Question[]> | null = null;
let fullPoolPromise: Promise<Question[]> | null = null;

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to load question file (${res.status}): ${url}`);
  }
  return (await res.json()) as T;
}

async function loadStaticManifest(): Promise<StaticManifest> {
  if (!manifestPromise) {
    manifestPromise = fetchJson<StaticManifest>('/data/questions/manifest.json').catch((err) => {
      manifestPromise = null;
      throw err;
    });
  }
  return manifestPromise;
}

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

function difficultyPriorityOrder(target: DifficultyLevel): DifficultyLevel[] {
  if (target === 'Extremely Hard') {
    return ['Extremely Hard', 'GATE Level', 'Official PYQ', 'Beginner'];
  }
  if (target === 'GATE Level') {
    return ['GATE Level', 'Official PYQ', 'Extremely Hard', 'Beginner'];
  }
  return ['Beginner', 'GATE Level', 'Official PYQ', 'Extremely Hard'];
}

async function loadStaticPyqPracticeBank(): Promise<Question[]> {
  if (!pyqBankPromise) {
    pyqBankPromise = (async () => {
      const manifest = await loadStaticManifest();
      const files = await Promise.all(
        manifest.pyqPractice.map((entry) =>
          fetchJson<StoredPyqJson>(`/data/questions/${entry.file}`)
        )
      );
      return files.flatMap((f) => f.questions);
    })().catch((err) => {
      pyqBankPromise = null;
      throw err;
    });
  }
  return pyqBankPromise;
}

async function loadStaticPoolForGenerator(subject?: SubjectName): Promise<Question[]> {
  const manifest = await loadStaticManifest();
  if (subject) {
    // Load only JSON files relevant to that subject for fast custom subject mock generation
    const subEntries = manifest.tests.filter(
      (t) => t.subject === subject || t.category === 'mock_full'
    );
    const pyqEntry = manifest.pyqPractice.find((p) => p.subject === subject);
    const [testFiles, pyqFile] = await Promise.all([
      Promise.all(
        subEntries.slice(0, 8).map((e) => fetchJson<StoredTestJson>(`/data/questions/${e.file}`))
      ),
      pyqEntry
        ? fetchJson<StoredPyqJson>(`/data/questions/${pyqEntry.file}`)
        : Promise.resolve({ subject, questions: [] as Question[] }),
    ]);
    const seen = new Set<string>();
    const pool: Question[] = [];
    for (const q of [...testFiles.flatMap((f) => f.questions), ...pyqFile.questions]) {
      if (q.subject === subject && !seen.has(q.prompt)) {
        seen.add(q.prompt);
        pool.push(q);
      }
    }
    return pool;
  }

  if (!fullPoolPromise) {
    fullPoolPromise = (async () => {
      // Load all 7 full mock JSON files + 5 full PYQ papers (780+ questions across all 11 subjects)
      const fullEntries = manifest.tests.filter(
        (t) => t.category === 'mock_full' || t.category === 'pyq_full'
      );
      const files = await Promise.all(
        fullEntries.map((e) => fetchJson<StoredTestJson>(`/data/questions/${e.file}`))
      );
      const seen = new Set<string>();
      const pool: Question[] = [];
      for (const q of files.flatMap((f) => f.questions)) {
        if (!seen.has(q.prompt)) {
          seen.add(q.prompt);
          pool.push(q);
        }
      }
      return pool;
    })().catch((err) => {
      fullPoolPromise = null;
      throw err;
    });
  }
  return fullPoolPromise;
}

function pickFromPool(params: {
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

  const matches = (q: Question) => {
    if (q.marks !== marks) return false;
    if (usedPrompts.has(q.prompt)) return false;
    if (subject && q.subject !== subject) return false;
    if (excludeGeneralAptitude && q.subject === 'General Aptitude') return false;
    return true;
  };

  const selected: Question[] = [];
  if (preferHighRigor) {
    const hi = deterministicShuffle(
      pool.filter((q) => matches(q) && q.sourceLabel.includes('High-Rigor')),
      rng
    );
    const target = difficulty === 'Extremely Hard' ? Math.ceil(count * 0.65) : Math.ceil(count * 0.4);
    for (const q of hi) {
      if (selected.length >= Math.min(count, target)) break;
      usedPrompts.add(q.prompt);
      selected.push(q);
    }
  }

  for (const tier of difficultyPriorityOrder(difficulty)) {
    if (selected.length >= count) break;
    const candidates = deterministicShuffle(
      pool.filter((q) => matches(q) && q.difficulty === tier),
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

async function loadStaticTestQuestions(testId: string): Promise<Question[]> {
  const cached = testFileCache.get(testId);
  if (cached) return cached;

  const manifest = await loadStaticManifest();
  const entry = manifest.tests.find((t) => t.id === testId);
  if (entry) {
    const parsed = await fetchJson<StoredTestJson>(`/data/questions/${entry.file}`);
    testFileCache.set(testId, parsed.questions);
    return parsed.questions;
  }

  const config = getTestConfigById(testId);
  if (!config) return [];

  const difficulty = (config.difficulty === 'Official PYQ' ? 'GATE Level' : config.difficulty) as MockDifficulty;
  const preferHighRigor = difficulty === 'GATE Level' || difficulty === 'Extremely Hard';
  const rng = createRng(config.id);
  const usedPrompts = new Set<string>();
  const assembled: Question[] = [];

  if (config.category === 'mock_full') {
    const pool = await loadStaticPoolForGenerator();
    const ga1 = pickFromPool({ pool, rng, usedPrompts, count: 5, marks: 1, difficulty, subject: 'General Aptitude' });
    const ga2 = pickFromPool({ pool, rng, usedPrompts, count: 5, marks: 2, difficulty, subject: 'General Aptitude' });
    const cs1: Question[] = [];
    const cs2: Question[] = [];

    for (const subj of deterministicShuffle(TECHNICAL_SUBJECTS, rng)) {
      cs1.push(...pickFromPool({ pool, rng, usedPrompts, count: 2, marks: 1, difficulty, subject: subj }));
      cs2.push(...pickFromPool({ pool, rng, usedPrompts, count: 3, marks: 2, difficulty, subject: subj, preferHighRigor }));
    }
    if (cs1.length < 25) {
      cs1.push(...pickFromPool({ pool, rng, usedPrompts, count: 25 - cs1.length, marks: 1, difficulty, excludeGeneralAptitude: true }));
    }
    if (cs2.length < 30) {
      cs2.push(...pickFromPool({ pool, rng, usedPrompts, count: 30 - cs2.length, marks: 2, difficulty, excludeGeneralAptitude: true, preferHighRigor }));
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
    const targetSubject = (config.subject === 'All Subjects' ? 'Operating Systems' : config.subject) as SubjectName;
    const secName = targetSubject === 'General Aptitude' ? 'General Aptitude' : 'Computer Science & IT';
    const pool = await loadStaticPoolForGenerator(targetSubject);
    const q1 = pickFromPool({ pool, rng, usedPrompts, count: 20, marks: 1, difficulty, subject: targetSubject });
    const q2 = pickFromPool({ pool, rng, usedPrompts, count: 5, marks: 2, difficulty, subject: targetSubject, preferHighRigor });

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

  testFileCache.set(testId, assembled);
  return assembled;
}

function getCurrentStaticUser(tokenOverride?: string | null): UserProfile | null {
  // Check Firebase signed-in Google user first
  const fbUser = auth.currentUser;
  if (fbUser && tokenOverride !== null) {
    const accounts = readStorage<Record<string, LocalAccountRecord>>(STORAGE_KEYS.accounts, {});
    const emailKey = (fbUser.email || fbUser.uid).toLowerCase();
    const existing = accounts[emailKey]?.user;
    if (existing) return existing;
    const displayName = fbUser.displayName || emailKey.split('@')[0] || 'GATE Aspirant';
    const created: UserProfile = {
      id: Math.max(1, hashString(fbUser.uid) % 1000000),
      uid: fbUser.uid,
      email: fbUser.email || `${fbUser.uid}@gatearena.local`,
      fullName: displayName,
      username: displayName.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 20) || 'aspirant',
      targetYear: 2027,
      college: '',
      authProvider: 'google',
      createdAt: new Date().toISOString(),
    };
    accounts[emailKey] = { user: created, password: '' };
    writeStorage(STORAGE_KEYS.accounts, accounts);
    return created;
  }

  const token = tokenOverride ?? readStorage<string | null>(STORAGE_KEYS.activeToken, null);
  if (!token || !token.startsWith('static:')) return null;
  const emailKey = token.slice('static:'.length).toLowerCase();
  const accounts = readStorage<Record<string, LocalAccountRecord>>(STORAGE_KEYS.accounts, {});
  return accounts[emailKey]?.user ?? null;
}

function createError(message: string, status: number): Error & { status: number } {
  const err = new Error(message) as Error & { status: number };
  err.status = status;
  return err;
}

function randomHexSeed(): string {
  const bytes = new Uint8Array(4);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 4; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function handleStaticApiRequest<T>(
  rawPath: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    tokenOverride?: string | null;
  } = {}
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const url = new URL(rawPath, 'https://gatearena.local');
  const pathname = url.pathname;
  const body = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<string, unknown>;

  // --------------------------------------------------------------------------
  // AUTH ROUTES (Static Fallback)
  // --------------------------------------------------------------------------
  if (pathname === '/api/auth/me' && method === 'GET') {
    const user = getCurrentStaticUser(options.tokenOverride);
    if (!user) throw createError('Authentication required.', 401);
    return { user } as T;
  }

  if (pathname === '/api/auth/register' && method === 'POST') {
    const fullName = String(body.fullName || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const college = typeof body.college === 'string' ? body.college.trim() : '';
    const parsedYear = Number(body.targetYear);

    if (fullName.length < 2) throw createError('Please enter your full name (at least 2 characters).', 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw createError('Please enter a valid email address.', 400);
    if (password.length < 6) throw createError('Password must be at least 6 characters long.', 400);

    const accounts = readStorage<Record<string, LocalAccountRecord>>(STORAGE_KEYS.accounts, {});
    if (accounts[email]) {
      throw createError('An account with this email already exists. Please sign in.', 409);
    }

    const user: UserProfile = {
      id: Math.max(1, Object.keys(accounts).length + 1),
      uid: `static:${email}`,
      email,
      fullName,
      username: email.split('@')[0].replace(/[^a-z0-9_]/gi, '_').slice(0, 20),
      targetYear: Number.isFinite(parsedYear) && parsedYear >= 2026 && parsedYear <= 2032 ? parsedYear : 2027,
      college,
      authProvider: 'password',
      createdAt: new Date().toISOString(),
    };
    const token = `static:${email}`;
    accounts[email] = { user, password };
    writeStorage(STORAGE_KEYS.accounts, accounts);
    writeStorage(STORAGE_KEYS.activeToken, token);
    return { user, token } as T;
  }

  if (pathname === '/api/auth/login' && method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const accounts = readStorage<Record<string, LocalAccountRecord>>(STORAGE_KEYS.accounts, {});
    const record = accounts[email];
    if (!record || record.password !== password) {
      throw createError('Invalid email or password. Register a student account first or Continue with Google.', 401);
    }
    const token = `static:${email}`;
    writeStorage(STORAGE_KEYS.activeToken, token);
    return { user: record.user, token } as T;
  }

  if (pathname === '/api/auth/forgot-password' && method === 'POST') {
    return {
      message: 'Password recovery is managed via your Google Account or by registering a fresh student profile in browser mode.',
    } as T;
  }

  if (pathname === '/api/auth/profile' && method === 'PATCH') {
    const user = getCurrentStaticUser(options.tokenOverride);
    if (!user) throw createError('Authentication required.', 401);
    const updated: UserProfile = {
      ...user,
      fullName: typeof body.fullName === 'string' && body.fullName.trim() ? body.fullName.trim() : user.fullName,
      username: typeof body.username === 'string' && body.username.trim() ? body.username.trim() : user.username,
      college: typeof body.college === 'string' ? body.college.trim() : user.college,
      targetYear:
        body.targetYear !== undefined && Number.isFinite(Number(body.targetYear))
          ? Number(body.targetYear)
          : user.targetYear,
    };
    const accounts = readStorage<Record<string, LocalAccountRecord>>(STORAGE_KEYS.accounts, {});
    const key = user.email.toLowerCase();
    accounts[key] = { user: updated, password: accounts[key]?.password ?? '' };
    writeStorage(STORAGE_KEYS.accounts, accounts);
    return { user: updated } as T;
  }

  // --------------------------------------------------------------------------
  // TEST CATALOG, START, SESSION SAVE, SUBMIT, & GENERATOR
  // --------------------------------------------------------------------------
  if (pathname === '/api/tests' && method === 'GET') {
    const category = url.searchParams.get('category');
    const difficulty = url.searchParams.get('difficulty');
    const subject = url.searchParams.get('subject');
    let filtered = TEST_CATALOG;
    if (category) filtered = filtered.filter((t) => t.category === category);
    if (difficulty) filtered = filtered.filter((t) => t.difficulty === difficulty);
    if (subject) filtered = filtered.filter((t) => t.subject === subject);
    return { tests: filtered } as T;
  }

  if (pathname === '/api/tests/generate' && method === 'POST') {
    const user = getCurrentStaticUser(options.tokenOverride);
    if (!user) throw createError('Please sign in to generate a free mock test.', 401);
    const mode = body.mode as 'full' | 'subject';
    const difficulty = body.difficulty as MockDifficulty;
    const subject = body.subject as SubjectName | undefined;
    const test = createGeneratedTestConfig({
      mode: mode === 'subject' ? 'subject' : 'full',
      difficulty:
        difficulty === 'Beginner' || difficulty === 'Extremely Hard' ? difficulty : 'GATE Level',
      subject,
      seed: randomHexSeed(),
    });
    await loadStaticTestQuestions(test.id);
    return { test } as T;
  }

  const startMatch = /^\/api\/tests\/([^/]+)\/start$/.exec(pathname);
  if (startMatch && method === 'GET') {
    const testId = decodeURIComponent(startMatch[1]);
    const test = getTestConfigById(testId);
    if (!test) throw createError('Examination paper not found.', 404);
    const fullQuestions = await loadStaticTestQuestions(testId);
    if (fullQuestions.length === 0) {
      throw createError('Unable to load questions for this examination paper.', 404);
    }
    const sessions = readStorage<Record<string, LocalSessionRecord>>(STORAGE_KEYS.sessions, {});
    const savedSession = sessions[testId] || null;
    return {
      test,
      questions: stripAnswerKeys(fullQuestions),
      savedSession,
    } as T;
  }

  const sessionMatch = /^\/api\/sessions\/([^/]+)$/.exec(pathname);
  if (sessionMatch) {
    const testId = decodeURIComponent(sessionMatch[1]);
    const sessions = readStorage<Record<string, LocalSessionRecord>>(STORAGE_KEYS.sessions, {});
    if (method === 'PUT') {
      sessions[testId] = {
        currentQuestionIndex: Math.max(0, Number(body.currentQuestionIndex) || 0),
        remainingSec: Math.max(0, Number(body.remainingSec) || 0),
        state: (body.state as Record<string, UserAnswerState>) || {},
        updatedAt: new Date().toISOString(),
      };
      writeStorage(STORAGE_KEYS.sessions, sessions);
      return { saved: true } as T;
    }
    if (method === 'DELETE') {
      delete sessions[testId];
      writeStorage(STORAGE_KEYS.sessions, sessions);
      return { cleared: true } as T;
    }
  }

  const submitMatch = /^\/api\/tests\/([^/]+)\/submit$/.exec(pathname);
  if (submitMatch && method === 'POST') {
    const testId = decodeURIComponent(submitMatch[1]);
    const test = getTestConfigById(testId);
    if (!test) throw createError('Examination paper not found.', 404);
    const questions = await loadStaticTestQuestions(testId);
    const answers = (body.answers && typeof body.answers === 'object'
      ? body.answers
      : {}) as Record<string, UserAnswerState>;
    const durationSec = test.durationMinutes * 60;
    const timeTakenSec = Math.max(1, Math.min(durationSec, Math.round(Number(body.timeTakenSec) || 1)));

    const evaluation = evaluateExamAttempt(questions, answers);
    const existingAttempts = readStorage<AttemptDetail[]>(STORAGE_KEYS.attempts, []);
    const cohort = [
      ...existingAttempts.filter((a) => a.testId === testId).map((a) => a.marksObtained),
      evaluation.marksObtained,
    ];
    const rankEstimation = buildRankEstimation(
      evaluation.marksObtained,
      evaluation.maxMarks,
      test.category,
      cohort
    );

    const user = getCurrentStaticUser(options.tokenOverride);
    const nextId = existingAttempts.reduce((m, a) => Math.max(m, a.id), 0) + 1;
    const submittedAt = new Date().toISOString();

    const attempt: AttemptDetail = {
      id: user ? nextId : 0,
      testId: test.id,
      testTitle: test.title,
      testCategory: test.category,
      difficulty: test.difficulty,
      subject: test.subject,
      totalQuestions: test.totalQuestions,
      maxMarks: evaluation.maxMarks,
      marksObtained: evaluation.marksObtained,
      correctCount: evaluation.correctCount,
      incorrectCount: evaluation.incorrectCount,
      unattemptedCount: evaluation.unattemptedCount,
      accuracy: evaluation.accuracy,
      timeTakenSec,
      durationSec,
      estimatedRank: rankEstimation.projectedGateAir ?? rankEstimation.platformRank,
      estimatedPercentile: rankEstimation.projectedGatePercentile ?? rankEstimation.platformPercentile,
      submittedAt,
      subjectBreakdown: evaluation.subjectBreakdown,
      studentName: user?.fullName || 'Guest Aspirant',
      studentUsername: user?.username || 'guest',
      responses: evaluation.responses,
      topicBreakdown: evaluation.topicBreakdown,
      rankEstimation,
      strengths: evaluation.strengths,
      weaknesses: evaluation.weaknesses,
      feedbackSummary: evaluation.feedbackSummary,
    };

    if (user) {
      writeStorage(STORAGE_KEYS.attempts, [attempt, ...existingAttempts.slice(0, 49)]);
    }
    const sessions = readStorage<Record<string, LocalSessionRecord>>(STORAGE_KEYS.sessions, {});
    delete sessions[testId];
    writeStorage(STORAGE_KEYS.sessions, sessions);

    return { attempt, persisted: Boolean(user) } as T;
  }

  // --------------------------------------------------------------------------
  // PYQ PRACTICE & BOOKMARKS
  // --------------------------------------------------------------------------
  if (pathname === '/api/pyq' && method === 'GET') {
    const fullBank = await loadStaticPyqPracticeBank();
    let items = fullBank;

    const subject = url.searchParams.get('subject');
    const topic = url.searchParams.get('topic');
    const year = url.searchParams.get('year');
    const marks = url.searchParams.get('marks');
    const type = url.searchParams.get('type');
    const difficulty = url.searchParams.get('difficulty');
    const search = url.searchParams.get('search');

    if (subject && subject !== 'All') items = items.filter((q) => q.subject === subject);
    if (topic && topic !== 'All') items = items.filter((q) => q.topic === topic);
    if (year && year !== 'All') {
      const yr = Number(year);
      if (Number.isFinite(yr)) items = items.filter((q) => q.year === yr);
    }
    if (marks && marks !== 'All') {
      const m = Number(marks);
      if (m === 1 || m === 2) items = items.filter((q) => q.marks === m);
    }
    if (type && type !== 'All') items = items.filter((q) => q.type === type);
    if (difficulty && difficulty !== 'All') {
      items = items.filter((q) => {
        const tier =
          q.marks === 1 && q.type === 'MCQ'
            ? 'Easy'
            : q.marks === 2 && (q.type === 'MSQ' || q.type === 'NAT')
              ? 'Hard'
              : 'Moderate';
        return tier === difficulty;
      });
    }
    if (search && search.trim()) {
      const needle = search.trim().toLowerCase();
      items = items.filter(
        (q) =>
          q.prompt.toLowerCase().includes(needle) ||
          q.topic.toLowerCase().includes(needle) ||
          q.subject.toLowerCase().includes(needle) ||
          q.sourceLabel.toLowerCase().includes(needle)
      );
    }

    const topicsBySubject: Record<string, string[]> = {};
    for (const q of fullBank) {
      if (!topicsBySubject[q.subject]) topicsBySubject[q.subject] = [];
      if (!topicsBySubject[q.subject].includes(q.topic)) {
        topicsBySubject[q.subject].push(q.topic);
      }
    }

    const progressMap = readStorage<Record<string, LocalPyqProgressRecord>>(STORAGE_KEYS.pyqProgress, {});
    const bookmarks = readStorage<BookmarkRecord[]>(STORAGE_KEYS.bookmarks, []);

    return {
      questions: items,
      totalCount: items.length,
      years: [2026, 2025, 2024, 2023, 2022],
      topicsBySubject,
      progressMap,
      bookmarkedIds: bookmarks.map((b) => b.questionId),
    } as T;
  }

  const pyqPracticeMatch = /^\/api\/pyq\/([^/]+)\/practice$/.exec(pathname);
  if (pyqPracticeMatch && method === 'POST') {
    const questionId = decodeURIComponent(pyqPracticeMatch[1]);
    const bank = await loadStaticPyqPracticeBank();
    const q = bank.find((item) => item.id === questionId);
    const progress = readStorage<Record<string, LocalPyqProgressRecord>>(STORAGE_KEYS.pyqProgress, {});
    const isCorrect = q ? isResponseCorrect(q, body.selectedAnswer as string | string[] | null) : false;
    progress[questionId] = {
      isCorrect,
      markedForReview: Boolean(body.markedForReview),
      selectedAnswer: body.selectedAnswer ?? null,
    };
    writeStorage(STORAGE_KEYS.pyqProgress, progress);
    return { saved: true, isCorrect } as T;
  }

  if (pathname === '/api/bookmarks' && method === 'GET') {
    const bookmarks = readStorage<BookmarkRecord[]>(STORAGE_KEYS.bookmarks, []);
    return { bookmarks } as T;
  }

  if (pathname === '/api/bookmarks' && method === 'POST') {
    const questionId = String(body.questionId || '');
    const note = typeof body.note === 'string' ? body.note : '';
    const bank = await loadStaticPyqPracticeBank();
    let question = bank.find((q) => q.id === questionId);
    if (!question && questionId.includes('::')) {
      const testId = questionId.slice(0, questionId.indexOf('::'));
      const qs = await loadStaticTestQuestions(testId);
      question = qs.find((q) => q.id === questionId);
    }
    const bookmarks = readStorage<BookmarkRecord[]>(STORAGE_KEYS.bookmarks, []);
    const filtered = bookmarks.filter((b) => b.questionId !== questionId);
    const next: BookmarkRecord = {
      id: Date.now(),
      questionId,
      subject: question?.subject || 'Algorithms',
      topic: question?.topic || 'General',
      sourceLabel: question?.sourceLabel || 'GateArena',
      note,
      createdAt: new Date().toISOString(),
      question,
    };
    writeStorage(STORAGE_KEYS.bookmarks, [next, ...filtered]);
    return { bookmark: next } as T;
  }

  const delBmMatch = /^\/api\/bookmarks\/([^/]+)$/.exec(pathname);
  if (delBmMatch && method === 'DELETE') {
    const questionId = decodeURIComponent(delBmMatch[1]);
    const bookmarks = readStorage<BookmarkRecord[]>(STORAGE_KEYS.bookmarks, []);
    writeStorage(
      STORAGE_KEYS.bookmarks,
      bookmarks.filter((b) => b.questionId !== questionId)
    );
    return { removed: true } as T;
  }

  // --------------------------------------------------------------------------
  // ATTEMPTS, ANALYTICS & LEADERBOARD
  // --------------------------------------------------------------------------
  if (pathname === '/api/attempts' && method === 'GET') {
    const attempts = readStorage<AttemptDetail[]>(STORAGE_KEYS.attempts, []);
    const summaries: AttemptSummary[] = attempts.map((a) => ({
      id: a.id,
      testId: a.testId,
      testTitle: a.testTitle,
      testCategory: a.testCategory,
      difficulty: a.difficulty,
      subject: a.subject,
      totalQuestions: a.totalQuestions,
      maxMarks: a.maxMarks,
      marksObtained: a.marksObtained,
      correctCount: a.correctCount,
      incorrectCount: a.incorrectCount,
      unattemptedCount: a.unattemptedCount,
      accuracy: a.accuracy,
      timeTakenSec: a.timeTakenSec,
      durationSec: a.durationSec,
      estimatedRank: a.estimatedRank,
      estimatedPercentile: a.estimatedPercentile,
      submittedAt: a.submittedAt,
      subjectBreakdown: a.subjectBreakdown,
    }));
    return { attempts: summaries } as T;
  }

  const attemptByIdMatch = /^\/api\/attempts\/(\d+)$/.exec(pathname);
  if (attemptByIdMatch && method === 'GET') {
    const id = Number(attemptByIdMatch[1]);
    const attempts = readStorage<AttemptDetail[]>(STORAGE_KEYS.attempts, []);
    const found = attempts.find((a) => a.id === id);
    if (!found) throw createError('Attempt not found.', 404);
    return { attempt: found } as T;
  }

  if (pathname === '/api/analytics/overview' && method === 'GET') {
    const attempts = readStorage<AttemptDetail[]>(STORAGE_KEYS.attempts, []);
    const totalTests = attempts.length;
    const scorePcts = attempts.map((a) => (a.maxMarks > 0 ? (a.marksObtained / a.maxMarks) * 100 : 0));
    const avgScorePct = totalTests > 0 ? roundScore(scorePcts.reduce((s, v) => s + v, 0) / totalTests) : 0;
    const bestScorePct = totalTests > 0 ? roundScore(Math.max(...scorePcts)) : 0;
    const totalCorrect = attempts.reduce((s, a) => s + a.correctCount, 0);
    const totalIncorrect = attempts.reduce((s, a) => s + a.incorrectCount, 0);
    const totalQuestionsSolved = totalCorrect + totalIncorrect;
    const overallAccuracy = totalQuestionsSolved > 0 ? roundScore((totalCorrect / totalQuestionsSolved) * 100) : 0;

    const subjectStats = GATE_SUBJECTS.map((subj) => {
      let obtained = 0;
      let max = 0;
      let corr = 0;
      let inc = 0;
      for (const a of attempts) {
        for (const sb of a.subjectBreakdown || []) {
          if (sb.subject === subj) {
            obtained += sb.marksObtained;
            max += sb.maxMarks;
            corr += sb.correct;
            inc += sb.incorrect;
          }
        }
      }
      const practiced = corr + inc;
      return {
        subject: subj,
        scorePct: max > 0 ? roundScore((obtained / max) * 100) : 0,
        accuracy: practiced > 0 ? roundScore((corr / practiced) * 100) : 0,
        questionsPracticed: practiced,
        attempted: practiced > 0,
      };
    });

    const difficultyMap = new Map<string, { attempts: number; sumPct: number; sumAcc: number }>();
    for (const a of attempts) {
      const cur = difficultyMap.get(a.difficulty) || { attempts: 0, sumPct: 0, sumAcc: 0 };
      cur.attempts += 1;
      cur.sumPct += a.maxMarks > 0 ? (a.marksObtained / a.maxMarks) * 100 : 0;
      cur.sumAcc += a.accuracy;
      difficultyMap.set(a.difficulty, cur);
    }

    const difficultyStats = Array.from(difficultyMap.entries()).map(([difficulty, v]) => ({
      difficulty,
      attempts: v.attempts,
      avgScorePct: roundScore(v.sumPct / v.attempts),
      avgAccuracy: roundScore(v.sumAcc / v.attempts),
    }));

    const trend = [...attempts]
      .reverse()
      .slice(-10)
      .map((a, idx) => ({
        label: `T${idx + 1}`,
        testTitle: a.testTitle,
        scorePct: a.maxMarks > 0 ? roundScore((a.marksObtained / a.maxMarks) * 100) : 0,
        accuracy: a.accuracy,
        date: a.submittedAt,
      }));

    const attemptedIds = new Set(attempts.map((a) => a.testId));
    const recommendedTest =
      TEST_CATALOG.find((t) => t.category === 'mock_full' && t.difficulty === 'GATE Level' && !attemptedIds.has(t.id)) ||
      TEST_CATALOG.find((t) => t.id === 'mock-gate-full-1') ||
      TEST_CATALOG[0];

    return {
      totalTests,
      avgScorePct,
      bestScorePct,
      overallAccuracy,
      totalQuestionsSolved,
      subjectStats,
      difficultyStats,
      trend,
      recommendedTest,
    } as T;
  }

  if (pathname === '/api/leaderboard' && method === 'GET') {
    const user = getCurrentStaticUser(options.tokenOverride);
    const attempts = readStorage<AttemptDetail[]>(STORAGE_KEYS.attempts, []);
    const testIdFilter = url.searchParams.get('testId');
    const difficultyFilter = url.searchParams.get('difficulty');

    let filtered = attempts;
    if (testIdFilter && testIdFilter !== 'all') {
      filtered = filtered.filter((a) => a.testId === testIdFilter);
    }
    if (difficultyFilter && difficultyFilter !== 'all') {
      filtered = filtered.filter((a) => a.difficulty === difficultyFilter);
    }

    const entries: LeaderboardEntry[] = [];
    if (user && filtered.length > 0) {
      const best = Math.max(...filtered.map((a) => a.marksObtained));
      const avg = roundScore(filtered.reduce((s, a) => s + a.marksObtained, 0) / filtered.length);
      const maxM = filtered[0].maxMarks;
      const avgAcc = roundScore(filtered.reduce((s, a) => s + a.accuracy, 0) / filtered.length);
      entries.push({
        rank: 1,
        userId: user.id,
        fullName: user.fullName,
        username: user.username,
        college: user.college || 'Independent Aspirant',
        bestScore: best,
        avgScore: avg,
        maxMarks: maxM,
        accuracy: avgAcc,
        testsAttempted: filtered.length,
        percentile: 100,
        rankDelta: 0,
        lastActiveAt: filtered[0].submittedAt,
        isCurrentUser: true,
      });
    }
    return { entries } as T;
  }

  throw createError(`Unsupported static route: ${pathname}`, 404);
}
