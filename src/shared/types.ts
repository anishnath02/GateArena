export type SubjectName =
  | 'Engineering Mathematics'
  | 'Digital Logic'
  | 'Computer Organization and Architecture'
  | 'Programming and Data Structures'
  | 'Algorithms'
  | 'Theory of Computation'
  | 'Compiler Design'
  | 'Operating Systems'
  | 'Databases / DBMS'
  | 'Computer Networks'
  | 'General Aptitude';

export const GATE_SUBJECTS: SubjectName[] = [
  'Engineering Mathematics',
  'Digital Logic',
  'Computer Organization and Architecture',
  'Programming and Data Structures',
  'Algorithms',
  'Theory of Computation',
  'Compiler Design',
  'Operating Systems',
  'Databases / DBMS',
  'Computer Networks',
  'General Aptitude',
];

export const TECHNICAL_SUBJECTS: SubjectName[] = GATE_SUBJECTS.filter(
  (s) => s !== 'General Aptitude'
);

export type DifficultyLevel = 'Beginner' | 'GATE Level' | 'Extremely Hard' | 'Official PYQ';
export type MockDifficulty = 'Beginner' | 'GATE Level' | 'Extremely Hard';
export type QuestionType = 'MCQ' | 'MSQ' | 'NAT';
export type QuestionSourceCategory =
  | 'Official PYQ'
  | 'Original Beginner Mock'
  | 'Original GATE-Level Mock'
  | 'Original Extremely Hard Mock';

export type TestCategory = 'mock_full' | 'mock_subject' | 'pyq_full';

export interface QuestionOption {
  id: 'A' | 'B' | 'C' | 'D';
  text: string;
}

export interface QuestionDiagram {
  type: 'svg';
  caption: string;
  markup: string; // Trusted static SVG primitives generated internally (never user HTML)
}

export interface Question {
  id: string;
  questionNumber?: number;
  section?: 'General Aptitude' | 'Computer Science & IT';
  subject: SubjectName;
  topic: string;
  type: QuestionType;
  marks: 1 | 2;
  negativeMarks: number; // 1/3 for 1-mark MCQ, 2/3 for 2-mark MCQ, 0 for MSQ/NAT
  difficulty: DifficultyLevel;
  sourceCategory: QuestionSourceCategory;
  sourceLabel: string; // e.g., "GATE CS 2025 · Q14" or "GateArena Original · GATE Level"
  year?: number;
  prompt: string;
  codeBlock?: string;
  options?: QuestionOption[];
  // Answer key fields (stripped from active CBT client payload when fetched via exam start)
  correctAnswer: string | string[] | { min: number; max: number; exact: number };
  solution: string;
  steps: string[];
  keyConcept: string;
  optionExplanations?: Record<string, string>;
}

export type PublicQuestion = Omit<
  Question,
  'correctAnswer' | 'solution' | 'steps' | 'keyConcept' | 'optionExplanations'
>;

export interface TestSectionConfig {
  name: 'General Aptitude' | 'Computer Science & IT';
  questionCount: number;
  maxMarks: number;
  startIndex: number;
  endIndex: number;
}

export interface TestConfig {
  id: string;
  title: string;
  shortTitle: string;
  category: TestCategory;
  difficulty: DifficultyLevel;
  subject: SubjectName | 'All Subjects';
  year?: number;
  totalQuestions: number;
  maxMarks: number;
  durationMinutes: number;
  recommended?: boolean;
  description: string;
  sections: TestSectionConfig[];
}

export type PaletteStatus =
  | 'not_visited'
  | 'not_answered'
  | 'answered'
  | 'marked_review'
  | 'answered_marked';

export interface UserAnswerState {
  questionId: string;
  selectedOption?: string; // MCQ: 'A' | 'B' | 'C' | 'D'
  selectedOptions?: string[]; // MSQ: ['A', 'C']
  natValue?: string; // NAT: numeric string
  status: PaletteStatus;
  timeSpentSec: number;
}

export interface EvaluatedQuestionResult {
  questionId: string;
  questionNumber: number;
  section: string;
  subject: SubjectName;
  topic: string;
  type: QuestionType;
  marks: 1 | 2;
  negativeMarks: number;
  difficulty: DifficultyLevel;
  sourceCategory: QuestionSourceCategory;
  sourceLabel: string;
  prompt: string;
  codeBlock?: string;
  options?: QuestionOption[];
  userResponse: string | string[] | null;
  correctAnswer: string | string[] | { min: number; max: number; exact: number };
  status: PaletteStatus;
  outcome: 'correct' | 'incorrect' | 'unattempted';
  marksAwarded: number;
  timeSpentSec: number;
  solution: string;
  steps: string[];
  keyConcept: string;
  optionExplanations?: Record<string, string>;
}

export interface SubjectPerformance {
  subject: SubjectName;
  totalQuestions: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  marksObtained: number;
  maxMarks: number;
  accuracy: number;
  avgTimeSec: number;
}

export interface TopicPerformance {
  subject: SubjectName;
  topic: string;
  totalQuestions: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  accuracy: number;
}

export interface RankEstimation {
  platformRank: number;
  platformTotalParticipants: number;
  platformPercentile: number;
  projectedGateAir: number | null;
  projectedGatePercentile: number | null;
  methodologyNote: string;
}

export interface AttemptSummary {
  id: number;
  testId: string;
  testTitle: string;
  testCategory: TestCategory;
  difficulty: DifficultyLevel;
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
  submittedAt: string;
  subjectBreakdown: SubjectPerformance[];
}

export interface AttemptDetail extends AttemptSummary {
  studentName: string;
  studentUsername: string;
  responses: EvaluatedQuestionResult[];
  topicBreakdown: TopicPerformance[];
  rankEstimation: RankEstimation;
  strengths: string[];
  weaknesses: string[];
  feedbackSummary: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: number;
  fullName: string;
  username: string;
  college: string;
  bestScore: number;
  avgScore: number;
  maxMarks: number;
  accuracy: number;
  testsAttempted: number;
  percentile: number;
  rankDelta: number; // Positive = improved, 0 = steady, negative = dropped
  lastActiveAt: string;
  isCurrentUser?: boolean;
}

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  username: string;
  targetYear: number;
  college: string;
  authProvider: string;
  createdAt: string;
}

export interface BookmarkRecord {
  id: number;
  questionId: string;
  subject: SubjectName;
  topic: string;
  sourceLabel: string;
  note: string;
  createdAt: string;
  question?: Question;
}
