import { and, desc, eq, gte } from 'drizzle-orm';
import { db } from './index.ts';
import {
  attempts,
  bookmarks,
  inProgressSessions,
  pyqProgress,
  users,
} from './schema.ts';
import type {
  EvaluatedQuestionResult,
  LeaderboardEntry,
  SubjectPerformance,
  UserProfile,
} from '../shared/types.ts';
import { roundScore } from '../shared/scoring.ts';

function sanitizeUser(row: typeof users.$inferSelect): UserProfile {
  return {
    id: row.id,
    uid: row.uid,
    email: row.email,
    fullName: row.fullName,
    username: row.username,
    targetYear: row.targetYear,
    college: row.college,
    authProvider: row.authProvider,
    createdAt: row.createdAt.toISOString(),
  };
}

function makeUsernameFromEmail(email: string, fullName?: string): string {
  const base = (fullName || email.split('@')[0] || 'aspirant')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 18);
  return base || 'aspirant';
}

export async function getOrCreateGoogleUser(
  uid: string,
  email: string,
  displayName?: string
): Promise<UserProfile> {
  try {
    const cleanEmail = email.trim().toLowerCase();
    const fallbackName = displayName?.trim() || cleanEmail.split('@')[0] || 'GATE Aspirant';
    const existingByUid = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existingByUid.length > 0) {
      return sanitizeUser(existingByUid[0]);
    }

    const existingByEmail = await db
      .select()
      .from(users)
      .where(eq(users.email, cleanEmail))
      .limit(1);
    if (existingByEmail.length > 0) {
      const updated = await db
        .update(users)
        .set({ uid, authProvider: 'google' })
        .where(eq(users.id, existingByEmail[0].id))
        .returning();
      return sanitizeUser(updated[0]);
    }

    const inserted = await db
      .insert(users)
      .values({
        uid,
        email: cleanEmail,
        fullName: fallbackName,
        username: makeUsernameFromEmail(cleanEmail, fallbackName),
        authProvider: 'google',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: cleanEmail },
      })
      .returning();

    return sanitizeUser(inserted[0]);
  } catch (error) {
    console.error('getOrCreateGoogleUser failed:', error);
    throw new Error('Unable to sync user account. Please try again.', { cause: error });
  }
}

export async function findUserByUid(uid: string): Promise<UserProfile | null> {
  try {
    const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    return rows.length > 0 ? sanitizeUser(rows[0]) : null;
  } catch (error) {
    console.error('findUserByUid failed:', error);
    throw new Error('Failed to load user profile.', { cause: error });
  }
}

export async function findRawUserByEmail(email: string) {
  try {
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.email, email.trim().toLowerCase()))
      .limit(1);
    return rows[0] || null;
  } catch (error) {
    console.error('findRawUserByEmail failed:', error);
    throw new Error('Authentication lookup failed.', { cause: error });
  }
}

export async function createPasswordUser(input: {
  uid: string;
  email: string;
  fullName: string;
  passwordHash: string;
  college?: string;
  targetYear?: number;
}): Promise<UserProfile> {
  try {
    const cleanEmail = input.email.trim().toLowerCase();
    const inserted = await db
      .insert(users)
      .values({
        uid: input.uid,
        email: cleanEmail,
        fullName: input.fullName.trim(),
        username: makeUsernameFromEmail(cleanEmail, input.fullName),
        passwordHash: input.passwordHash,
        college: (input.college || '').trim(),
        targetYear: input.targetYear || 2027,
        authProvider: 'password',
      })
      .returning();
    return sanitizeUser(inserted[0]);
  } catch (error) {
    console.error('createPasswordUser failed:', error);
    throw new Error('Could not register student account.', { cause: error });
  }
}

export async function updateUserProfile(
  userId: number,
  updates: { fullName?: string; username?: string; college?: string; targetYear?: number }
): Promise<UserProfile> {
  try {
    const patch: Partial<typeof users.$inferInsert> = {};
    if (updates.fullName && updates.fullName.trim()) patch.fullName = updates.fullName.trim();
    if (updates.username && updates.username.trim()) {
      patch.username = updates.username
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_.-]+/g, '')
        .slice(0, 24);
    }
    if (typeof updates.college === 'string') patch.college = updates.college.trim().slice(0, 120);
    if (typeof updates.targetYear === 'number' && updates.targetYear >= 2026 && updates.targetYear <= 2032) {
      patch.targetYear = updates.targetYear;
    }

    const updated = await db
      .update(users)
      .set(patch)
      .where(eq(users.id, userId))
      .returning();

    if (!updated.length) {
      throw new Error('User not found.');
    }
    return sanitizeUser(updated[0]);
  } catch (error) {
    console.error('updateUserProfile failed:', error);
    throw new Error('Could not update profile settings.', { cause: error });
  }
}

export async function saveExamAttempt(data: {
  userId: number;
  testId: string;
  testTitle: string;
  testCategory: string;
  difficulty: string;
  subject: string;
  totalQuestions: number;
  maxMarks: number;
  marksObtained: number;
  correctCount: number;
  incorrectCount: number;
  unattemptedCount: number;
  accuracy: number;
  timeTakenSec: number;
  durationSec: number;
  estimatedRank: number | null;
  estimatedPercentile: number | null;
  responsesJson: EvaluatedQuestionResult[];
  subjectBreakdownJson: SubjectPerformance[];
}) {
  try {
    const inserted = await db
      .insert(attempts)
      .values({
        userId: data.userId,
        testId: data.testId,
        testTitle: data.testTitle,
        testCategory: data.testCategory,
        difficulty: data.difficulty,
        subject: data.subject,
        totalQuestions: data.totalQuestions,
        maxMarks: data.maxMarks,
        marksObtained: data.marksObtained,
        correctCount: data.correctCount,
        incorrectCount: data.incorrectCount,
        unattemptedCount: data.unattemptedCount,
        accuracy: data.accuracy,
        timeTakenSec: data.timeTakenSec,
        durationSec: data.durationSec,
        estimatedRank: data.estimatedRank,
        estimatedPercentile: data.estimatedPercentile,
        responsesJson: data.responsesJson,
        subjectBreakdownJson: data.subjectBreakdownJson,
        status: 'submitted',
      })
      .returning();

    // Clear saved in-progress session for this test
    await db
      .delete(inProgressSessions)
      .where(and(eq(inProgressSessions.userId, data.userId), eq(inProgressSessions.testId, data.testId)));

    return inserted[0];
  } catch (error) {
    console.error('saveExamAttempt failed:', error);
    throw new Error('Failed to save examination attempt.', { cause: error });
  }
}

export async function getCohortScoresForTest(testId: string): Promise<number[]> {
  try {
    const rows = await db
      .select({ marksObtained: attempts.marksObtained })
      .from(attempts)
      .where(and(eq(attempts.testId, testId), eq(attempts.status, 'submitted')));
    return rows.map((r) => r.marksObtained);
  } catch (error) {
    console.error('getCohortScoresForTest failed:', error);
    return [];
  }
}

export async function getUserAttempts(userId: number) {
  try {
    return await db
      .select()
      .from(attempts)
      .where(eq(attempts.userId, userId))
      .orderBy(desc(attempts.submittedAt));
  } catch (error) {
    console.error('getUserAttempts failed:', error);
    throw new Error('Failed to retrieve test history.', { cause: error });
  }
}

export async function getAttemptByIdForUser(attemptId: number, userId: number) {
  try {
    const rows = await db
      .select()
      .from(attempts)
      .where(and(eq(attempts.id, attemptId), eq(attempts.userId, userId)))
      .limit(1);
    return rows[0] || null;
  } catch (error) {
    console.error('getAttemptByIdForUser failed:', error);
    throw new Error('Failed to retrieve attempt report.', { cause: error });
  }
}

export async function upsertInProgressSession(
  userId: number,
  testId: string,
  currentQuestionIndex: number,
  remainingSec: number,
  stateJson: unknown
) {
  try {
    const result = await db
      .insert(inProgressSessions)
      .values({
        userId,
        testId,
        currentQuestionIndex,
        remainingSec,
        stateJson,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [inProgressSessions.userId, inProgressSessions.testId],
        set: {
          currentQuestionIndex,
          remainingSec,
          stateJson,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('upsertInProgressSession failed:', error);
    throw new Error('Could not persist exam progress.', { cause: error });
  }
}

export async function getInProgressSession(userId: number, testId: string) {
  try {
    const rows = await db
      .select()
      .from(inProgressSessions)
      .where(and(eq(inProgressSessions.userId, userId), eq(inProgressSessions.testId, testId)))
      .limit(1);
    return rows[0] || null;
  } catch (error) {
    console.error('getInProgressSession failed:', error);
    return null;
  }
}

export async function deleteInProgressSession(userId: number, testId: string) {
  try {
    await db
      .delete(inProgressSessions)
      .where(and(eq(inProgressSessions.userId, userId), eq(inProgressSessions.testId, testId)));
  } catch (error) {
    console.error('deleteInProgressSession failed:', error);
  }
}

export async function getUserBookmarks(userId: number) {
  try {
    return await db
      .select()
      .from(bookmarks)
      .where(eq(bookmarks.userId, userId))
      .orderBy(desc(bookmarks.createdAt));
  } catch (error) {
    console.error('getUserBookmarks failed:', error);
    throw new Error('Failed to load bookmarks.', { cause: error });
  }
}

export async function upsertBookmark(input: {
  userId: number;
  questionId: string;
  subject: string;
  topic: string;
  sourceLabel: string;
  note?: string;
}) {
  try {
    const res = await db
      .insert(bookmarks)
      .values({
        userId: input.userId,
        questionId: input.questionId,
        subject: input.subject,
        topic: input.topic,
        sourceLabel: input.sourceLabel,
        note: (input.note || '').slice(0, 500),
      })
      .onConflictDoUpdate({
        target: [bookmarks.userId, bookmarks.questionId],
        set: { note: (input.note || '').slice(0, 500) },
      })
      .returning();
    return res[0];
  } catch (error) {
    console.error('upsertBookmark failed:', error);
    throw new Error('Failed to save bookmark.', { cause: error });
  }
}

export async function removeBookmark(userId: number, questionId: string) {
  try {
    await db
      .delete(bookmarks)
      .where(and(eq(bookmarks.userId, userId), eq(bookmarks.questionId, questionId)));
  } catch (error) {
    console.error('removeBookmark failed:', error);
    throw new Error('Failed to remove bookmark.', { cause: error });
  }
}

export async function getUserPyqProgress(userId: number) {
  try {
    return await db.select().from(pyqProgress).where(eq(pyqProgress.userId, userId));
  } catch (error) {
    console.error('getUserPyqProgress failed:', error);
    return [];
  }
}

export async function upsertPyqProgress(input: {
  userId: number;
  questionId: string;
  selectedAnswerJson: unknown;
  isCorrect: boolean;
  markedForReview: boolean;
}) {
  try {
    const res = await db
      .insert(pyqProgress)
      .values({
        userId: input.userId,
        questionId: input.questionId,
        selectedAnswerJson: input.selectedAnswerJson,
        isCorrect: input.isCorrect,
        markedForReview: input.markedForReview,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [pyqProgress.userId, pyqProgress.questionId],
        set: {
          selectedAnswerJson: input.selectedAnswerJson,
          isCorrect: input.isCorrect,
          markedForReview: input.markedForReview,
          updatedAt: new Date(),
        },
      })
      .returning();
    return res[0];
  } catch (error) {
    console.error('upsertPyqProgress failed:', error);
    throw new Error('Failed to save PYQ practice progress.', { cause: error });
  }
}

export async function queryLeaderboard(filters: {
  scope: 'overall' | 'subject' | 'test';
  subject?: string;
  testId?: string;
  timeframe: 'all' | 'weekly' | 'monthly';
  currentUserId?: number;
}): Promise<LeaderboardEntry[]> {
  try {
    const conditions = [eq(attempts.status, 'submitted')];

    if (filters.scope === 'subject' && filters.subject && filters.subject !== 'All Subjects') {
      conditions.push(eq(attempts.subject, filters.subject));
    }
    if (filters.scope === 'test' && filters.testId) {
      conditions.push(eq(attempts.testId, filters.testId));
    }
    if (filters.timeframe === 'weekly') {
      const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      conditions.push(gte(attempts.submittedAt, weekAgo));
    } else if (filters.timeframe === 'monthly') {
      const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      conditions.push(gte(attempts.submittedAt, monthAgo));
    }

    const rows = await db
      .select({
        attemptId: attempts.id,
        userId: users.id,
        fullName: users.fullName,
        username: users.username,
        college: users.college,
        marksObtained: attempts.marksObtained,
        maxMarks: attempts.maxMarks,
        accuracy: attempts.accuracy,
        submittedAt: attempts.submittedAt,
      })
      .from(attempts)
      .innerJoin(users, eq(attempts.userId, users.id))
      .where(and(...conditions))
      .orderBy(desc(attempts.submittedAt));

    if (rows.length === 0) return [];

    // Aggregate per user from genuine submitted attempts only
    const byUser = new Map<
      number,
      {
        userId: number;
        fullName: string;
        username: string;
        college: string;
        scoresPct: number[];
        rawScores: number[];
        maxMarks: number;
        accuracies: number[];
        lastActiveAt: Date;
      }
    >();

    for (const r of rows) {
      const pct = r.maxMarks > 0 ? (r.marksObtained / r.maxMarks) * 100 : 0;
      const entry = byUser.get(r.userId);
      if (!entry) {
        byUser.set(r.userId, {
          userId: r.userId,
          fullName: r.fullName,
          username: r.username,
          college: r.college,
          scoresPct: [pct],
          rawScores: [r.marksObtained],
          maxMarks: r.maxMarks,
          accuracies: [r.accuracy],
          lastActiveAt: r.submittedAt,
        });
      } else {
        entry.scoresPct.push(pct);
        entry.rawScores.push(r.marksObtained);
        entry.accuracies.push(r.accuracy);
        if (r.submittedAt > entry.lastActiveAt) {
          entry.lastActiveAt = r.submittedAt;
        }
      }
    }

    const aggregated = Array.from(byUser.values()).map((u) => {
      const bestRaw = Math.max(...u.rawScores);
      const avgRaw = u.rawScores.reduce((a, b) => a + b, 0) / u.rawScores.length;
      const avgPct = u.scoresPct.reduce((a, b) => a + b, 0) / u.scoresPct.length;
      const avgAcc = u.accuracies.reduce((a, b) => a + b, 0) / u.accuracies.length;
      // Rank delta based on latest attempt vs historical average (genuine trend signal)
      const latestPct = u.scoresPct[0];
      const delta = u.scoresPct.length > 1 ? Math.round((latestPct - avgPct) / 5) : 0;
      return {
        ...u,
        bestScore: roundScore(bestRaw),
        avgScore: roundScore(avgRaw),
        sortMetric: filters.scope === 'test' ? bestRaw : avgPct,
        accuracy: roundScore(avgAcc),
        testsAttempted: u.rawScores.length,
        rankDelta: delta,
      };
    });

    aggregated.sort((a, b) => b.sortMetric - a.sortMetric || b.accuracy - a.accuracy);

    const total = aggregated.length;
    return aggregated.map((u, idx) => {
      const rank = idx + 1;
      const percentile =
        total === 1 ? 100 : roundScore(((total - rank) / (total - 1)) * 100);
      return {
        rank,
        userId: u.userId,
        fullName: u.fullName,
        username: u.username,
        college: u.college,
        bestScore: u.bestScore,
        avgScore: u.avgScore,
        maxMarks: u.maxMarks,
        accuracy: u.accuracy,
        testsAttempted: u.testsAttempted,
        percentile,
        rankDelta: u.rankDelta,
        lastActiveAt: u.lastActiveAt.toISOString(),
        isCurrentUser: filters.currentUserId === u.userId,
      };
    });
  } catch (error) {
    console.error('queryLeaderboard failed:', error);
    throw new Error('Failed to load leaderboard rankings.', { cause: error });
  }
}
