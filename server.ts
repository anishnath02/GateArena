import crypto from 'node:crypto';
import path from 'node:path';
import express from 'express';
import * as dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { optionalAuth, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { hashPassword, signSessionToken, verifyPassword } from './src/lib/auth-crypto.ts';
import {
  createPasswordUser,
  deleteInProgressSession,
  findRawUserByEmail,
  getAttemptByIdForUser,
  getCohortScoresForTest,
  getInProgressSession,
  getUserAttempts,
  getUserBookmarks,
  getUserPyqProgress,
  queryLeaderboard,
  removeBookmark,
  saveExamAttempt,
  updateUserProfile,
  upsertBookmark,
  upsertInProgressSession,
  upsertPyqProgress,
} from './src/db/repository.ts';
import {
  createGeneratedTestConfig,
  getTestConfigById,
  stripAnswerKeys,
  TEST_CATALOG,
} from './src/shared/testCatalog.ts';
import {
  findQuestionByIdGlobal,
  getPyqPracticeBank,
  getTestQuestions,
} from './src/server/questionStore.ts';
import {
  buildRankEstimation,
  evaluateExamAttempt,
  isResponseCorrect,
  roundScore,
} from './src/shared/scoring.ts';
import {
  GATE_SUBJECTS,
  type AttemptDetail,
  type EvaluatedQuestionResult,
  type MockDifficulty,
  type SubjectName,
  type SubjectPerformance,
  type TestCategory,
  type UserAnswerState,
} from './src/shared/types.ts';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '2mb' }));

// ============================================================================
// AUTHENTICATION & USER PROFILE ROUTES
// ============================================================================

app.post('/api/auth/register', async (req, res) => {
  try {
    const { fullName, email, password, college, targetYear } = req.body || {};
    if (typeof fullName !== 'string' || fullName.trim().length < 2) {
      return res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
    }
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    const existing = await findRawUserByEmail(email);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
    }

    const uid = `local:${crypto.randomUUID()}`;
    const passwordHash = hashPassword(password);
    const parsedYear = Number(targetYear);
    const user = await createPasswordUser({
      uid,
      email,
      fullName,
      passwordHash,
      college: typeof college === 'string' ? college : '',
      targetYear: Number.isFinite(parsedYear) && parsedYear >= 2026 && parsedYear <= 2032 ? parsedYear : 2027,
    });

    const token = signSessionToken(user.uid, user.email);
    return res.status(201).json({ user, token });
  } catch (error: unknown) {
    console.error('Register error:', error);
    const message = error instanceof Error ? error.message : 'Registration failed.';
    return res.status(500).json({ error: message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const rawUser = await findRawUserByEmail(email);
    if (!rawUser || !rawUser.passwordHash) {
      return res.status(401).json({
        error: 'Invalid email or password. If you registered with Google, use Sign in with Google.',
      });
    }

    const valid = verifyPassword(password, rawUser.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signSessionToken(rawUser.uid, rawUser.email);
    return res.json({
      user: {
        id: rawUser.id,
        uid: rawUser.uid,
        email: rawUser.email,
        fullName: rawUser.fullName,
        username: rawUser.username,
        targetYear: rawUser.targetYear,
        college: rawUser.college,
        authProvider: rawUser.authProvider,
        createdAt: rawUser.createdAt.toISOString(),
      },
      token,
    });
  } catch (error: unknown) {
    console.error('Login error:', error);
    return res.status(500).json({ error: 'Sign in failed. Please try again.' });
  }
});

app.post('/api/auth/forgot-password', async (req, res) => {
  const { email } = req.body || {};
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return res.status(400).json({ error: 'Please provide a valid email address.' });
  }
  return res.json({
    message:
      'If a GateArena student account is registered under this email, password recovery instructions have been queued. Google Sign-In users should manage passwords through Google Account security.',
  });
});

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  return res.json({ user: req.dbUser });
});

app.patch('/api/auth/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { fullName, username, college, targetYear } = req.body || {};
    const updated = await updateUserProfile(req.dbUser!.id, {
      fullName,
      username,
      college,
      targetYear: targetYear !== undefined ? Number(targetYear) : undefined,
    });
    return res.json({ user: updated });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update profile.';
    return res.status(500).json({ error: message });
  }
});

// ============================================================================
// TEST CATALOG, CBT START, PROGRESS SAVE & SERVER-SIDE SCORING
// ============================================================================

app.get('/api/tests', (req, res) => {
  const { category, difficulty, subject } = req.query;
  let filtered = TEST_CATALOG;
  if (typeof category === 'string' && category) {
    filtered = filtered.filter((t) => t.category === category);
  }
  if (typeof difficulty === 'string' && difficulty) {
    filtered = filtered.filter((t) => t.difficulty === difficulty);
  }
  if (typeof subject === 'string' && subject) {
    filtered = filtered.filter((t) => t.subject === subject);
  }
  return res.json({ tests: filtered });
});

app.post('/api/tests/generate', requireAuth, (req: AuthRequest, res) => {
  const { mode, difficulty, subject } = req.body || {};
  const validModes = ['full', 'subject'] as const;
  const validDifficulties: MockDifficulty[] = ['Beginner', 'GATE Level', 'Extremely Hard'];

  if (typeof mode !== 'string' || !validModes.includes(mode as 'full' | 'subject')) {
    return res.status(400).json({ error: 'Invalid test mode. Choose full or subject.' });
  }
  if (
    typeof difficulty !== 'string' ||
    !validDifficulties.includes(difficulty as MockDifficulty)
  ) {
    return res
      .status(400)
      .json({ error: 'Invalid difficulty level. Choose Beginner, GATE Level, or Extremely Hard.' });
  }

  let validatedSubject: SubjectName | undefined;
  if (mode === 'subject') {
    if (typeof subject !== 'string' || !GATE_SUBJECTS.includes(subject as SubjectName)) {
      return res.status(400).json({ error: 'Please select a valid GATE CS & IT subject.' });
    }
    validatedSubject = subject as SubjectName;
  }

  const seed = crypto.randomBytes(4).toString('hex');
  const test = createGeneratedTestConfig({
    mode: mode as 'full' | 'subject',
    difficulty: difficulty as MockDifficulty,
    subject: validatedSubject,
    seed,
  });

  // Pre-warm question generation to guarantee paper integrity before returning
  getTestQuestions(test.id);
  return res.status(201).json({ test });
});

app.get('/api/tests/:testId/start', optionalAuth, async (req: AuthRequest, res) => {
  const testId = String(req.params.testId);
  const test = getTestConfigById(testId);
  if (!test) {
    return res.status(404).json({ error: 'Examination paper not found.' });
  }

  const fullQuestions = getTestQuestions(testId);
  const publicQuestions = stripAnswerKeys(fullQuestions);

  let savedSession = null;
  if (req.dbUser) {
    const sessionRow = await getInProgressSession(req.dbUser.id, testId);
    if (sessionRow) {
      savedSession = {
        currentQuestionIndex: sessionRow.currentQuestionIndex,
        remainingSec: sessionRow.remainingSec,
        state: sessionRow.stateJson,
        updatedAt: sessionRow.updatedAt.toISOString(),
      };
    }
  }

  return res.json({
    test,
    questions: publicQuestions,
    savedSession,
  });
});

app.put('/api/sessions/:testId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const testId = String(req.params.testId);
    if (!getTestConfigById(testId)) {
      return res.status(404).json({ error: 'Invalid test ID.' });
    }
    const { currentQuestionIndex, remainingSec, state } = req.body || {};
    await upsertInProgressSession(
      req.dbUser!.id,
      testId,
      Math.max(0, Number(currentQuestionIndex) || 0),
      Math.max(0, Number(remainingSec) || 0),
      state || {}
    );
    return res.json({ saved: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to save progress.';
    return res.status(500).json({ error: msg });
  }
});

app.delete('/api/sessions/:testId', requireAuth, async (req: AuthRequest, res) => {
  const testId = String(req.params.testId);
  await deleteInProgressSession(req.dbUser!.id, testId);
  return res.json({ cleared: true });
});

app.post('/api/tests/:testId/submit', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const testId = String(req.params.testId);
    const test = getTestConfigById(testId);
    if (!test) {
      return res.status(404).json({ error: 'Examination paper not found.' });
    }

    const { answers, timeTakenSec } = req.body || {};
    const answerMap: Record<string, UserAnswerState> =
      answers && typeof answers === 'object' ? answers : {};
    const durationSec = test.durationMinutes * 60;
    const clampedTimeSec = Math.max(1, Math.min(durationSec, Math.round(Number(timeTakenSec) || 1)));

    // Authoritative server-side scoring against full answer key
    const questions = getTestQuestions(testId);
    const evaluation = evaluateExamAttempt(questions, answerMap);

    // Fetch genuine submitted cohort scores for this test
    const existingScores = await getCohortScoresForTest(testId);
    const cohortWithCurrent = [...existingScores, evaluation.marksObtained];
    const rankEstimation = buildRankEstimation(
      evaluation.marksObtained,
      evaluation.maxMarks,
      test.category,
      cohortWithCurrent
    );

    let persistedId = 0;
    let submittedAt = new Date().toISOString();

    if (req.dbUser) {
      const saved = await saveExamAttempt({
        userId: req.dbUser.id,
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
        timeTakenSec: clampedTimeSec,
        durationSec,
        estimatedRank: rankEstimation.projectedGateAir ?? rankEstimation.platformRank,
        estimatedPercentile: rankEstimation.projectedGatePercentile ?? rankEstimation.platformPercentile,
        responsesJson: evaluation.responses,
        subjectBreakdownJson: evaluation.subjectBreakdown,
      });
      persistedId = saved.id;
      submittedAt = saved.submittedAt.toISOString();
    }

    const detail: AttemptDetail = {
      id: persistedId,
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
      timeTakenSec: clampedTimeSec,
      durationSec,
      estimatedRank: rankEstimation.projectedGateAir ?? rankEstimation.platformRank,
      estimatedPercentile: rankEstimation.projectedGatePercentile ?? rankEstimation.platformPercentile,
      submittedAt,
      studentName: req.dbUser?.fullName || 'Guest Aspirant',
      studentUsername: req.dbUser?.username || 'guest',
      subjectBreakdown: evaluation.subjectBreakdown,
      responses: evaluation.responses,
      topicBreakdown: evaluation.topicBreakdown,
      rankEstimation,
      strengths: evaluation.strengths,
      weaknesses: evaluation.weaknesses,
      feedbackSummary: evaluation.feedbackSummary,
    };

    return res.status(201).json({
      attempt: detail,
      persisted: Boolean(req.dbUser),
    });
  } catch (error: unknown) {
    console.error('Exam submit error:', error);
    const msg = error instanceof Error ? error.message : 'Failed to submit examination.';
    return res.status(500).json({ error: msg });
  }
});

// ============================================================================
// ATTEMPTS & GLOBAL PERFORMANCE ANALYTICS
// ============================================================================

app.get('/api/attempts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await getUserAttempts(req.dbUser!.id);
    const attemptsList = rows.map((r) => ({
      id: r.id,
      testId: r.testId,
      testTitle: r.testTitle,
      testCategory: r.testCategory as TestCategory,
      difficulty: r.difficulty,
      subject: r.subject,
      totalQuestions: r.totalQuestions,
      maxMarks: r.maxMarks,
      marksObtained: r.marksObtained,
      correctCount: r.correctCount,
      incorrectCount: r.incorrectCount,
      unattemptedCount: r.unattemptedCount,
      accuracy: r.accuracy,
      timeTakenSec: r.timeTakenSec,
      durationSec: r.durationSec,
      estimatedRank: r.estimatedRank,
      estimatedPercentile: r.estimatedPercentile,
      submittedAt: r.submittedAt.toISOString(),
      subjectBreakdown: (r.subjectBreakdownJson as SubjectPerformance[]) || [],
    }));
    return res.json({ attempts: attemptsList });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to fetch attempts.';
    return res.status(500).json({ error: msg });
  }
});

app.get('/api/attempts/:attemptId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const attemptId = Number(req.params.attemptId);
    if (!Number.isInteger(attemptId) || attemptId <= 0) {
      return res.status(400).json({ error: 'Invalid attempt ID.' });
    }
    const row = await getAttemptByIdForUser(attemptId, req.dbUser!.id);
    if (!row) {
      return res.status(404).json({ error: 'Attempt not found.' });
    }

    const responses = (row.responsesJson as EvaluatedQuestionResult[]) || [];
    const subjectBreakdown = (row.subjectBreakdownJson as SubjectPerformance[]) || [];
    const cohort = await getCohortScoresForTest(row.testId);
    const rankEstimation = buildRankEstimation(
      row.marksObtained,
      row.maxMarks,
      row.testCategory as TestCategory,
      cohort.length ? cohort : [row.marksObtained]
    );

    // Rebuild topic breakdown & strengths/weaknesses from stored responses
    const topicMap = new Map<
      string,
      { subject: SubjectName; topic: string; total: number; correct: number; incorrect: number; unattempted: number }
    >();
    for (const r of responses) {
      const key = `${r.subject}::${r.topic}`;
      const cur = topicMap.get(key) || {
        subject: r.subject,
        topic: r.topic,
        total: 0,
        correct: 0,
        incorrect: 0,
        unattempted: 0,
      };
      cur.total += 1;
      if (r.outcome === 'correct') cur.correct += 1;
      else if (r.outcome === 'incorrect') cur.incorrect += 1;
      else cur.unattempted += 1;
      topicMap.set(key, cur);
    }

    const topicBreakdown = Array.from(topicMap.values()).map((t) => {
      const att = t.correct + t.incorrect;
      return {
        subject: t.subject,
        topic: t.topic,
        totalQuestions: t.total,
        correct: t.correct,
        incorrect: t.incorrect,
        unattempted: t.unattempted,
        accuracy: att > 0 ? roundScore((t.correct / att) * 100) : 0,
      };
    });

    const sortedSub = [...subjectBreakdown].sort(
      (a, b) => b.marksObtained / Math.max(1, b.maxMarks) - a.marksObtained / Math.max(1, a.maxMarks)
    );
    const strengths = sortedSub
      .filter((s) => s.correct > 0 && s.marksObtained / Math.max(1, s.maxMarks) >= 0.5)
      .slice(0, 3)
      .map((s) => s.subject);
    const weaknesses = [...sortedSub]
      .reverse()
      .filter((s) => s.marksObtained / Math.max(1, s.maxMarks) < 0.5)
      .slice(0, 3)
      .map((s) => s.subject);

    const detail: AttemptDetail = {
      id: row.id,
      testId: row.testId,
      testTitle: row.testTitle,
      testCategory: row.testCategory as TestCategory,
      difficulty: row.difficulty as AttemptDetail['difficulty'],
      subject: row.subject,
      totalQuestions: row.totalQuestions,
      maxMarks: row.maxMarks,
      marksObtained: row.marksObtained,
      correctCount: row.correctCount,
      incorrectCount: row.incorrectCount,
      unattemptedCount: row.unattemptedCount,
      accuracy: row.accuracy,
      timeTakenSec: row.timeTakenSec,
      durationSec: row.durationSec,
      estimatedRank: row.estimatedRank,
      estimatedPercentile: row.estimatedPercentile,
      submittedAt: row.submittedAt.toISOString(),
      studentName: req.dbUser!.fullName,
      studentUsername: req.dbUser!.username,
      subjectBreakdown,
      responses,
      topicBreakdown,
      rankEstimation,
      strengths,
      weaknesses,
      feedbackSummary: `Obtained ${row.marksObtained}/${row.maxMarks} marks with ${row.accuracy}% accuracy across ${row.correctCount + row.incorrectCount} attempted questions.`,
    };

    return res.json({ attempt: detail });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to load attempt report.';
    return res.status(500).json({ error: msg });
  }
});

app.get('/api/analytics/overview', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await getUserAttempts(req.dbUser!.id);
    const totalTests = rows.length;
    if (totalTests === 0) {
      return res.json({
        totalTests: 0,
        avgScorePct: 0,
        bestScorePct: 0,
        overallAccuracy: 0,
        totalQuestionsSolved: 0,
        subjectStats: [],
        difficultyStats: [],
        trend: [],
        recommendedTest: TEST_CATALOG.find((t) => t.id === 'mock-gate-full-1') || TEST_CATALOG[0],
      });
    }

    const scorePcts = rows.map((r) => (r.maxMarks > 0 ? (r.marksObtained / r.maxMarks) * 100 : 0));
    const avgScorePct = roundScore(scorePcts.reduce((a, b) => a + b, 0) / totalTests);
    const bestScorePct = roundScore(Math.max(...scorePcts));
    const totalCorrect = rows.reduce((a, r) => a + r.correctCount, 0);
    const totalIncorrect = rows.reduce((a, r) => a + r.incorrectCount, 0);
    const totalAttempted = totalCorrect + totalIncorrect;
    const overallAccuracy = totalAttempted > 0 ? roundScore((totalCorrect / totalAttempted) * 100) : 0;

    // Aggregate per subject
    const subAgg = new Map<
      string,
      { marks: number; maxMarks: number; correct: number; incorrect: number; unattempted: number; totalQ: number }
    >();
    const diffAgg = new Map<string, { attempts: number; sumPct: number; sumAcc: number }>();

    for (const r of rows) {
      const pct = r.maxMarks > 0 ? (r.marksObtained / r.maxMarks) * 100 : 0;
      const dEntry = diffAgg.get(r.difficulty) || { attempts: 0, sumPct: 0, sumAcc: 0 };
      dEntry.attempts += 1;
      dEntry.sumPct += pct;
      dEntry.sumAcc += r.accuracy;
      diffAgg.set(r.difficulty, dEntry);

      const subs = (r.subjectBreakdownJson as SubjectPerformance[]) || [];
      for (const s of subs) {
        const cur = subAgg.get(s.subject) || {
          marks: 0,
          maxMarks: 0,
          correct: 0,
          incorrect: 0,
          unattempted: 0,
          totalQ: 0,
        };
        cur.marks += s.marksObtained;
        cur.maxMarks += s.maxMarks;
        cur.correct += s.correct;
        cur.incorrect += s.incorrect;
        cur.unattempted += s.unattempted;
        cur.totalQ += s.totalQuestions;
        subAgg.set(s.subject, cur);
      }
    }

    const subjectStats = GATE_SUBJECTS.map((subj) => {
      const data = subAgg.get(subj);
      if (!data) {
        return {
          subject: subj,
          scorePct: 0,
          accuracy: 0,
          questionsPracticed: 0,
          attempted: false,
        };
      }
      const att = data.correct + data.incorrect;
      return {
        subject: subj,
        scorePct: data.maxMarks > 0 ? roundScore((data.marks / data.maxMarks) * 100) : 0,
        accuracy: att > 0 ? roundScore((data.correct / att) * 100) : 0,
        questionsPracticed: data.totalQ,
        attempted: true,
      };
    });

    const difficultyStats = Array.from(diffAgg.entries()).map(([difficulty, d]) => ({
      difficulty,
      attempts: d.attempts,
      avgScorePct: roundScore(d.sumPct / d.attempts),
      avgAccuracy: roundScore(d.sumAcc / d.attempts),
    }));

    const trend = [...rows]
      .reverse()
      .slice(-10)
      .map((r, i) => ({
        label: `#${i + 1}`,
        testTitle: r.testTitle,
        scorePct: r.maxMarks > 0 ? roundScore((r.marksObtained / r.maxMarks) * 100) : 0,
        accuracy: r.accuracy,
        date: r.submittedAt.toISOString(),
      }));

    // Smart next recommendation: weakest attempted subject's GATE-level test, or unattempted Full Mock
    const attemptedTestIds = new Set(rows.map((r) => r.testId));
    const weakSub = subjectStats
      .filter((s) => s.attempted)
      .sort((a, b) => a.scorePct - b.scorePct)[0];

    let recommendedTest =
      (weakSub &&
        TEST_CATALOG.find(
          (t) =>
            t.category === 'mock_subject' &&
            t.difficulty === 'GATE Level' &&
            t.subject === weakSub.subject &&
            !attemptedTestIds.has(t.id)
        )) ||
      TEST_CATALOG.find((t) => t.category === 'mock_full' && t.difficulty === 'GATE Level' && !attemptedTestIds.has(t.id)) ||
      TEST_CATALOG[0];

    return res.json({
      totalTests,
      avgScorePct,
      bestScorePct,
      overallAccuracy,
      totalQuestionsSolved: totalAttempted,
      subjectStats,
      difficultyStats,
      trend,
      recommendedTest,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to load analytics.';
    return res.status(500).json({ error: msg });
  }
});

// ============================================================================
// ALL-INDIA LEADERBOARD (GENUINE SUBMITTED ATTEMPTS ONLY)
// ============================================================================

app.get('/api/leaderboard', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const scopeRaw = String(req.query.scope || 'overall');
    const scope = (['overall', 'subject', 'test'].includes(scopeRaw) ? scopeRaw : 'overall') as
      | 'overall'
      | 'subject'
      | 'test';
    const timeframeRaw = String(req.query.timeframe || 'all');
    const timeframe = (['all', 'weekly', 'monthly'].includes(timeframeRaw) ? timeframeRaw : 'all') as
      | 'all'
      | 'weekly'
      | 'monthly';
    const subject = typeof req.query.subject === 'string' ? req.query.subject : undefined;
    const testId = typeof req.query.testId === 'string' ? req.query.testId : undefined;

    const entries = await queryLeaderboard({
      scope,
      subject,
      testId,
      timeframe,
      currentUserId: req.dbUser?.id,
    });

    return res.json({ entries });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to load leaderboard.';
    return res.status(500).json({ error: msg });
  }
});

// ============================================================================
// PREVIOUS YEAR QUESTION (PYQ) PRACTICE & BOOKMARKS
// ============================================================================

app.get('/api/pyq', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const { subject, topic, year, marks, type, difficulty, search } = req.query;
    let items = getPyqPracticeBank();

    if (typeof subject === 'string' && subject && subject !== 'All') {
      items = items.filter((q) => q.subject === subject);
    }
    if (typeof topic === 'string' && topic && topic !== 'All') {
      items = items.filter((q) => q.topic === topic);
    }
    if (typeof year === 'string' && year && year !== 'All') {
      const yr = Number(year);
      if (Number.isFinite(yr)) items = items.filter((q) => q.year === yr);
    }
    if (typeof marks === 'string' && marks && marks !== 'All') {
      const m = Number(marks);
      if (m === 1 || m === 2) items = items.filter((q) => q.marks === m);
    }
    if (typeof type === 'string' && type && type !== 'All') {
      items = items.filter((q) => q.type === type);
    }
    if (typeof difficulty === 'string' && difficulty && difficulty !== 'All') {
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
    if (typeof search === 'string' && search.trim()) {
      const needle = search.trim().toLowerCase();
      items = items.filter(
        (q) =>
          q.prompt.toLowerCase().includes(needle) ||
          q.topic.toLowerCase().includes(needle) ||
          q.subject.toLowerCase().includes(needle) ||
          q.sourceLabel.toLowerCase().includes(needle)
      );
    }

    let progressMap: Record<string, { isCorrect: boolean; markedForReview: boolean; selectedAnswer: unknown }> = {};
    let bookmarkedIds: string[] = [];

    if (req.dbUser) {
      const [progRows, bmRows] = await Promise.all([
        getUserPyqProgress(req.dbUser.id),
        getUserBookmarks(req.dbUser.id),
      ]);
      for (const p of progRows) {
        progressMap[p.questionId] = {
          isCorrect: p.isCorrect,
          markedForReview: p.markedForReview,
          selectedAnswer: p.selectedAnswerJson,
        };
      }
      bookmarkedIds = bmRows.map((b) => b.questionId);
    }

    // Collect available metadata facets for UI filters
    const fullBank = getPyqPracticeBank();
    const topicsBySubject: Record<string, string[]> = {};
    for (const q of fullBank) {
      if (!topicsBySubject[q.subject]) topicsBySubject[q.subject] = [];
      if (!topicsBySubject[q.subject].includes(q.topic)) {
        topicsBySubject[q.subject].push(q.topic);
      }
    }

    return res.json({
      questions: items,
      totalCount: items.length,
      years: [2026, 2025, 2024, 2023, 2022],
      topicsBySubject,
      progressMap,
      bookmarkedIds,
    });
  } catch (error: unknown) {
    console.error('PYQ fetch error:', error);
    return res.status(500).json({ error: 'Failed to load previous year questions.' });
  }
});

app.post('/api/pyq/:questionId/practice', requireAuth, async (req: AuthRequest, res) => {
  try {
    const questionId = String(req.params.questionId);
    const question = findQuestionByIdGlobal(questionId);
    if (!question) {
      return res.status(404).json({ error: 'Question not found.' });
    }
    const { selectedAnswer, markedForReview } = req.body || {};
    const isCorrect = isResponseCorrect(question, selectedAnswer ?? null);
    await upsertPyqProgress({
      userId: req.dbUser!.id,
      questionId,
      selectedAnswerJson: selectedAnswer ?? null,
      isCorrect,
      markedForReview: Boolean(markedForReview),
    });
    return res.json({ saved: true, isCorrect });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to save practice state.';
    return res.status(500).json({ error: msg });
  }
});

app.get('/api/bookmarks', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await getUserBookmarks(req.dbUser!.id);
    const hydrated = rows.map((r) => ({
      id: r.id,
      questionId: r.questionId,
      subject: r.subject,
      topic: r.topic,
      sourceLabel: r.sourceLabel,
      note: r.note,
      createdAt: r.createdAt.toISOString(),
      question: findQuestionByIdGlobal(r.questionId),
    }));
    return res.json({ bookmarks: hydrated });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to load bookmarks.';
    return res.status(500).json({ error: msg });
  }
});

app.post('/api/bookmarks', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { questionId, note } = req.body || {};
    if (typeof questionId !== 'string' || !questionId.trim()) {
      return res.status(400).json({ error: 'questionId is required.' });
    }
    const q = findQuestionByIdGlobal(questionId);
    if (!q) {
      return res.status(404).json({ error: 'Question not found.' });
    }
    const saved = await upsertBookmark({
      userId: req.dbUser!.id,
      questionId: q.id,
      subject: q.subject,
      topic: q.topic,
      sourceLabel: q.sourceLabel,
      note: typeof note === 'string' ? note : '',
    });
    return res.status(201).json({ bookmark: saved });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to bookmark question.';
    return res.status(500).json({ error: msg });
  }
});

app.delete('/api/bookmarks/:questionId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const questionId = decodeURIComponent(String(req.params.questionId));
    await removeBookmark(req.dbUser!.id, questionId);
    return res.json({ removed: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to remove bookmark.';
    return res.status(500).json({ error: msg });
  }
});

// ============================================================================
// VITE DEV MIDDLEWARE / PRODUCTION STATIC SERVING
// ============================================================================

async function startServer() {
  app.use('/data/questions', express.static(path.resolve(process.cwd(), 'data/questions')));

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GateArena server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start GateArena server:', err);
  process.exit(1);
});
