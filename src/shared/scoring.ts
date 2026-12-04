import type {
  EvaluatedQuestionResult,
  PaletteStatus,
  Question,
  RankEstimation,
  SubjectName,
  SubjectPerformance,
  TestCategory,
  TopicPerformance,
  UserAnswerState,
} from './types.ts';

export function getNegativeMarks(type: Question['type'], marks: 1 | 2): number {
  if (type !== 'MCQ') return 0;
  return marks === 1 ? 1 / 3 : 2 / 3;
}

export function roundScore(val: number): number {
  return Math.round(val * 100) / 100;
}

export function extractNormalizedResponse(
  q: Question,
  answerState?: UserAnswerState
): string | string[] | null {
  if (!answerState) return null;
  if (q.type === 'MCQ') {
    const opt = answerState.selectedOption?.trim();
    return opt ? opt : null;
  }
  if (q.type === 'MSQ') {
    const opts = (answerState.selectedOptions || [])
      .map((s) => s.trim())
      .filter(Boolean)
      .sort();
    return opts.length > 0 ? Array.from(new Set(opts)) : null;
  }
  // NAT
  const raw = answerState.natValue?.trim();
  if (!raw) return null;
  return raw;
}

export function isResponseCorrect(
  q: Question,
  response: string | string[] | null
): boolean {
  if (response === null) return false;

  if (q.type === 'MCQ') {
    return typeof response === 'string' && response === q.correctAnswer;
  }

  if (q.type === 'MSQ') {
    if (!Array.isArray(response) || !Array.isArray(q.correctAnswer)) return false;
    const expected = [...q.correctAnswer].sort();
    const given = [...response].sort();
    if (expected.length !== given.length) return false;
    return expected.every((val, idx) => val === given[idx]);
  }

  // NAT
  if (typeof response !== 'string') return false;
  const num = Number(response);
  if (!Number.isFinite(num)) return false;
  if (typeof q.correctAnswer === 'object' && !Array.isArray(q.correctAnswer)) {
    return num >= q.correctAnswer.min && num <= q.correctAnswer.max;
  }
  return false;
}

export function evaluateQuestion(
  q: Question,
  questionNumber: number,
  answerState?: UserAnswerState
): EvaluatedQuestionResult {
  const userResponse = extractNormalizedResponse(q, answerState);
  const status: PaletteStatus = answerState?.status || 'not_visited';
  const timeSpentSec = Math.max(0, Math.round(answerState?.timeSpentSec || 0));
  const negativeMarks = getNegativeMarks(q.type, q.marks);

  let outcome: 'correct' | 'incorrect' | 'unattempted' = 'unattempted';
  let marksAwarded = 0;

  if (userResponse !== null) {
    if (isResponseCorrect(q, userResponse)) {
      outcome = 'correct';
      marksAwarded = q.marks;
    } else {
      outcome = 'incorrect';
      marksAwarded = -negativeMarks;
    }
  }

  return {
    questionId: q.id,
    questionNumber,
    section: q.section || (q.subject === 'General Aptitude' ? 'General Aptitude' : 'Computer Science & IT'),
    subject: q.subject,
    topic: q.topic,
    type: q.type,
    marks: q.marks,
    negativeMarks: roundScore(negativeMarks),
    difficulty: q.difficulty,
    sourceCategory: q.sourceCategory,
    sourceLabel: q.sourceLabel,
    prompt: q.prompt,
    codeBlock: q.codeBlock,
    options: q.options,
    userResponse,
    correctAnswer: q.correctAnswer,
    status,
    outcome,
    marksAwarded: roundScore(marksAwarded),
    timeSpentSec,
    solution: q.solution,
    steps: q.steps,
    keyConcept: q.keyConcept,
    optionExplanations: q.optionExplanations,
  };
}

export interface FullEvaluationSummary {
  marksObtained: number;
  maxMarks: number;
  correctCount: number;
  incorrectCount: number;
  unattemptedCount: number;
  accuracy: number;
  responses: EvaluatedQuestionResult[];
  subjectBreakdown: SubjectPerformance[];
  topicBreakdown: TopicPerformance[];
  strengths: string[];
  weaknesses: string[];
  feedbackSummary: string;
}

export function evaluateExamAttempt(
  questions: Question[],
  answerMap: Record<string, UserAnswerState>
): FullEvaluationSummary {
  let rawMarks = 0;
  let maxMarks = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  let unattemptedCount = 0;

  const subjectAcc = new Map<
    SubjectName,
    {
      total: number;
      correct: number;
      incorrect: number;
      unattempted: number;
      marks: number;
      maxMarks: number;
      totalTime: number;
    }
  >();

  const topicAcc = new Map<
    string,
    {
      subject: SubjectName;
      topic: string;
      total: number;
      correct: number;
      incorrect: number;
      unattempted: number;
    }
  >();

  const responses: EvaluatedQuestionResult[] = questions.map((q, idx) => {
    const res = evaluateQuestion(q, idx + 1, answerMap[q.id]);
    maxMarks += q.marks;
    // Use unrounded negative mark during sum for exact GATE precision
    if (res.outcome === 'correct') {
      rawMarks += q.marks;
      correctCount += 1;
    } else if (res.outcome === 'incorrect') {
      rawMarks -= getNegativeMarks(q.type, q.marks);
      incorrectCount += 1;
    } else {
      unattemptedCount += 1;
    }

    const sEntry = subjectAcc.get(q.subject) || {
      total: 0,
      correct: 0,
      incorrect: 0,
      unattempted: 0,
      marks: 0,
      maxMarks: 0,
      totalTime: 0,
    };
    sEntry.total += 1;
    sEntry.maxMarks += q.marks;
    sEntry.totalTime += res.timeSpentSec;
    if (res.outcome === 'correct') {
      sEntry.correct += 1;
      sEntry.marks += q.marks;
    } else if (res.outcome === 'incorrect') {
      sEntry.incorrect += 1;
      sEntry.marks -= getNegativeMarks(q.type, q.marks);
    } else {
      sEntry.unattempted += 1;
    }
    subjectAcc.set(q.subject, sEntry);

    const tKey = `${q.subject}::${q.topic}`;
    const tEntry = topicAcc.get(tKey) || {
      subject: q.subject,
      topic: q.topic,
      total: 0,
      correct: 0,
      incorrect: 0,
      unattempted: 0,
    };
    tEntry.total += 1;
    if (res.outcome === 'correct') tEntry.correct += 1;
    else if (res.outcome === 'incorrect') tEntry.incorrect += 1;
    else tEntry.unattempted += 1;
    topicAcc.set(tKey, tEntry);

    return res;
  });

  const attempted = correctCount + incorrectCount;
  const accuracy = attempted > 0 ? roundScore((correctCount / attempted) * 100) : 0;
  const marksObtained = roundScore(rawMarks);

  const subjectBreakdown: SubjectPerformance[] = Array.from(subjectAcc.entries()).map(
    ([subject, data]) => {
      const subAttempted = data.correct + data.incorrect;
      return {
        subject,
        totalQuestions: data.total,
        correct: data.correct,
        incorrect: data.incorrect,
        unattempted: data.unattempted,
        marksObtained: roundScore(data.marks),
        maxMarks: roundScore(data.maxMarks),
        accuracy: subAttempted > 0 ? roundScore((data.correct / subAttempted) * 100) : 0,
        avgTimeSec: data.total > 0 ? Math.round(data.totalTime / data.total) : 0,
      };
    }
  );

  const topicBreakdown: TopicPerformance[] = Array.from(topicAcc.values()).map((t) => {
    const tAttempted = t.correct + t.incorrect;
    return {
      subject: t.subject,
      topic: t.topic,
      totalQuestions: t.total,
      correct: t.correct,
      incorrect: t.incorrect,
      unattempted: t.unattempted,
      accuracy: tAttempted > 0 ? roundScore((t.correct / tAttempted) * 100) : 0,
    };
  });

  const sortedByPerf = [...subjectBreakdown].sort(
    (a, b) => b.marksObtained / Math.max(1, b.maxMarks) - a.marksObtained / Math.max(1, a.maxMarks)
  );
  const strengths = sortedByPerf
    .filter((s) => s.correct > 0 && s.marksObtained / Math.max(1, s.maxMarks) >= 0.5)
    .slice(0, 3)
    .map((s) => s.subject);
  const weaknesses = [...sortedByPerf]
    .reverse()
    .filter((s) => s.marksObtained / Math.max(1, s.maxMarks) < 0.5)
    .slice(0, 3)
    .map((s) => s.subject);

  const pctScore = maxMarks > 0 ? (marksObtained / maxMarks) * 100 : 0;
  let feedbackSummary = '';
  if (attempted === 0) {
    feedbackSummary =
      'No questions were attempted in this submission. Review the syllabus topics and re-attempt under timed conditions.';
  } else if (pctScore >= 65 && accuracy >= 80) {
    feedbackSummary = `Strong examination command with ${marksObtained}/${maxMarks} marks and ${accuracy}% accuracy. Prioritize speed optimization on 2-mark NAT and MSQ problems to push into the top AIR bracket.`;
  } else if (pctScore >= 40) {
    feedbackSummary = `Solid conceptual foundation (${marksObtained}/${maxMarks} marks, ${accuracy}% accuracy). Reducing negative marks from incorrect MCQs (${incorrectCount} wrong) and strengthening ${weaknesses[0] || 'weak topics'} will yield immediate score gains.`;
  } else {
    feedbackSummary = `Foundational practice needed (${marksObtained}/${maxMarks} marks, ${accuracy}% accuracy). Focus on eliminating guesswork on negative-marking MCQs and revising core concepts in ${weaknesses.join(', ') || 'key syllabus units'}.`;
  }

  return {
    marksObtained,
    maxMarks: roundScore(maxMarks),
    correctCount,
    incorrectCount,
    unattemptedCount,
    accuracy,
    responses,
    subjectBreakdown,
    topicBreakdown,
    strengths,
    weaknesses,
    feedbackSummary,
  };
}

/**
 * Statistical GATE CS & IT All-India Rank Projection Model
 * Clearly disclosed statistical curve calibrated to historical IIT GATE CS & IT
 * score distributions (~120,000 appeared candidates, qualifying cutoff ~27.6-32.5 marks,
 * AIR 100 around ~74-78 marks, AIR 500 around ~64-67 marks, AIR 1000 around ~58-61 marks).
 */
export function estimateGateAirStatistical(
  marksOutOf100: number
): { projectedAir: number; projectedPercentile: number } {
  const totalCandidates = 120000;
  const clamped = Math.max(-10, Math.min(100, marksOutOf100));

  // Piecewise monotone interpolation anchored on historical GATE CS score->rank data
  const anchors: Array<[number, number]> = [
    [95, 1],
    [88, 12],
    [82, 45],
    [76, 120],
    [70, 290],
    [65, 550],
    [60, 1050],
    [55, 1900],
    [50, 3200],
    [45, 5400],
    [40, 8800],
    [35, 14500],
    [30, 23000],
    [25, 36000],
    [20, 52000],
    [15, 72000],
    [10, 90000],
    [0, 108000],
    [-10, 118500],
  ];

  let air = totalCandidates;
  if (clamped >= anchors[0][0]) {
    air = 1;
  } else if (clamped <= anchors[anchors.length - 1][0]) {
    air = anchors[anchors.length - 1][1];
  } else {
    for (let i = 0; i < anchors.length - 1; i++) {
      const [mHigh, rHigh] = anchors[i];
      const [mLow, rLow] = anchors[i + 1];
      if (clamped <= mHigh && clamped >= mLow) {
        const ratio = (mHigh - clamped) / (mHigh - mLow);
        // Log-linear interpolation gives realistic exponential rank density
        const logAir = Math.log(rHigh) + ratio * (Math.log(rLow) - Math.log(rHigh));
        air = Math.max(1, Math.round(Math.exp(logAir)));
        break;
      }
    }
  }

  const percentile = roundScore(Math.max(0.01, Math.min(99.99, ((totalCandidates - air) / totalCandidates) * 100)));
  return { projectedAir: air, projectedPercentile: percentile };
}

export function buildRankEstimation(
  marksObtained: number,
  maxMarks: number,
  testCategory: TestCategory,
  cohortScores: number[]
): RankEstimation {
  const allScores = [...cohortScores].sort((a, b) => b - a);
  const totalParticipants = Math.max(1, allScores.length);
  const higherCount = allScores.filter((s) => s > marksObtained).length;
  const platformRank = higherCount + 1;
  const platformPercentile =
    totalParticipants === 1
      ? 100
      : roundScore(((totalParticipants - platformRank) / (totalParticipants - 1)) * 100);

  if (testCategory === 'mock_full' || testCategory === 'pyq_full') {
    const normalized100 = maxMarks > 0 ? (marksObtained / maxMarks) * 100 : 0;
    const stat = estimateGateAirStatistical(normalized100);
    return {
      platformRank,
      platformTotalParticipants: totalParticipants,
      platformPercentile,
      projectedGateAir: stat.projectedAir,
      projectedGatePercentile: stat.projectedPercentile,
      methodologyNote:
        'Platform Standing reflects genuine submitted GateArena attempts. Projected GATE AIR uses a disclosed statistical regression model calibrated to historical IIT GATE CS & IT score distributions (~1,20,000 candidates) and is an estimate, not an official IIT rank.',
    };
  }

  return {
    platformRank,
    platformTotalParticipants: totalParticipants,
    platformPercentile,
    projectedGateAir: null,
    projectedGatePercentile: null,
    methodologyNote:
      'Platform Standing is calculated exclusively from genuine submitted GateArena attempts for this subject examination. All-India GATE AIR projection applies to 100-mark Full-Length and Full PYQ papers.',
  };
}

export function formatCorrectAnswer(
  ans: Question['correctAnswer']
): string {
  if (typeof ans === 'string') return `Option ${ans}`;
  if (Array.isArray(ans)) return ans.map((o) => `Option ${o}`).join(', ');
  if (ans.min === ans.max) return `${ans.exact}`;
  return `${ans.exact} (Accepted range: ${ans.min} to ${ans.max})`;
}

export function formatUserResponse(
  type: Question['type'],
  response: string | string[] | null
): string {
  if (response === null) return 'Not Attempted';
  if (type === 'MCQ' && typeof response === 'string') return `Option ${response}`;
  if (type === 'MSQ' && Array.isArray(response)) return response.map((o) => `Option ${o}`).join(', ');
  return String(response);
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
