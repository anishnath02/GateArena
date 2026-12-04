import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  fullName: text('full_name').notNull(),
  username: text('username').notNull(),
  passwordHash: text('password_hash'),
  targetYear: integer('target_year').default(2027).notNull(),
  college: text('college').default('').notNull(),
  authProvider: text('auth_provider').default('google').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const attempts = pgTable('attempts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  testId: text('test_id').notNull(),
  testTitle: text('test_title').notNull(),
  testCategory: text('test_category').notNull(), // 'mock_full' | 'mock_subject' | 'pyq_full'
  difficulty: text('difficulty').notNull(), // 'Beginner' | 'GATE Level' | 'Extremely Hard' | 'Official PYQ'
  subject: text('subject').notNull(),
  totalQuestions: integer('total_questions').notNull(),
  maxMarks: doublePrecision('max_marks').notNull(),
  marksObtained: doublePrecision('marks_obtained').notNull(),
  correctCount: integer('correct_count').notNull(),
  incorrectCount: integer('incorrect_count').notNull(),
  unattemptedCount: integer('unattempted_count').notNull(),
  accuracy: doublePrecision('accuracy').notNull(),
  timeTakenSec: integer('time_taken_sec').notNull(),
  durationSec: integer('duration_sec').notNull(),
  estimatedRank: integer('estimated_rank'),
  estimatedPercentile: doublePrecision('estimated_percentile'),
  responsesJson: jsonb('responses_json').notNull(),
  subjectBreakdownJson: jsonb('subject_breakdown_json').notNull(),
  status: text('status').default('submitted').notNull(),
  startedAt: timestamp('started_at').defaultNow().notNull(),
  submittedAt: timestamp('submitted_at').defaultNow().notNull(),
});

export const bookmarks = pgTable(
  'bookmarks',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    questionId: text('question_id').notNull(),
    subject: text('subject').notNull(),
    topic: text('topic').notNull(),
    sourceLabel: text('source_label').notNull(),
    note: text('note').default('').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('bookmarks_user_question_idx').on(table.userId, table.questionId)]
);

export const pyqProgress = pgTable(
  'pyq_progress',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    questionId: text('question_id').notNull(),
    selectedAnswerJson: jsonb('selected_answer_json'),
    isCorrect: boolean('is_correct').notNull(),
    markedForReview: boolean('marked_for_review').default(false).notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('pyq_progress_user_question_idx').on(table.userId, table.questionId)]
);

export const inProgressSessions = pgTable(
  'in_progress_sessions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    testId: text('test_id').notNull(),
    currentQuestionIndex: integer('current_question_index').default(0).notNull(),
    remainingSec: integer('remaining_sec').notNull(),
    stateJson: jsonb('state_json').notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('sessions_user_test_idx').on(table.userId, table.testId)]
);

export const usersRelations = relations(users, ({ many }) => ({
  attempts: many(attempts),
  bookmarks: many(bookmarks),
  pyqProgress: many(pyqProgress),
  inProgressSessions: many(inProgressSessions),
}));

export const attemptsRelations = relations(attempts, ({ one }) => ({
  user: one(users, {
    fields: [attempts.userId],
    references: [users.id],
  }),
}));

export const bookmarksRelations = relations(bookmarks, ({ one }) => ({
  user: one(users, {
    fields: [bookmarks.userId],
    references: [users.id],
  }),
}));

export const pyqProgressRelations = relations(pyqProgress, ({ one }) => ({
  user: one(users, {
    fields: [pyqProgress.userId],
    references: [users.id],
  }),
}));

export const inProgressSessionsRelations = relations(inProgressSessions, ({ one }) => ({
  user: one(users, {
    fields: [inProgressSessions.userId],
    references: [users.id],
  }),
}));
