import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRankEstimation,
  estimateGateAirStatistical,
  evaluateExamAttempt,
  getNegativeMarks,
  isResponseCorrect,
} from './scoring';
import {
  createGeneratedTestConfig,
  getTestConfigById,
  TEST_CATALOG,
} from './testCatalog';
import {
  getPyqPracticeBank,
  getQuestionBankManifest,
  getQuestionFilePathForTest,
  getQuestionsRootDir,
  getTestQuestions,
} from '../server/questionStore';
import type { Question, UserAnswerState } from './types';

test('GATE negative marking rules match official specification', () => {
  assert.equal(getNegativeMarks('MCQ', 1), 1 / 3);
  assert.equal(getNegativeMarks('MCQ', 2), 2 / 3);
  assert.equal(getNegativeMarks('MSQ', 1), 0);
  assert.equal(getNegativeMarks('MSQ', 2), 0);
  assert.equal(getNegativeMarks('NAT', 1), 0);
  assert.equal(getNegativeMarks('NAT', 2), 0);
});

test('MCQ, MSQ exact-set, and NAT numeric range evaluation work accurately', () => {
  const sampleQs: Question[] = [
    {
      id: 'q1',
      subject: 'Algorithms',
      topic: 'Sorting',
      type: 'MCQ',
      marks: 1,
      negativeMarks: 1 / 3,
      difficulty: 'GATE Level',
      sourceCategory: 'Original GATE-Level Mock',
      sourceLabel: 'Test',
      prompt: 'Q1',
      correctAnswer: 'B',
      solution: '',
      steps: [],
      keyConcept: '',
    },
    {
      id: 'q2',
      subject: 'Operating Systems',
      topic: 'Deadlocks',
      type: 'MSQ',
      marks: 2,
      negativeMarks: 0,
      difficulty: 'GATE Level',
      sourceCategory: 'Original GATE-Level Mock',
      sourceLabel: 'Test',
      prompt: 'Q2',
      correctAnswer: ['A', 'C', 'D'],
      solution: '',
      steps: [],
      keyConcept: '',
    },
    {
      id: 'q3',
      subject: 'Computer Networks',
      topic: 'Subnetting',
      type: 'NAT',
      marks: 2,
      negativeMarks: 0,
      difficulty: 'GATE Level',
      sourceCategory: 'Original GATE-Level Mock',
      sourceLabel: 'Test',
      prompt: 'Q3',
      correctAnswer: { min: 4.1, max: 4.13, exact: 4.12 },
      solution: '',
      steps: [],
      keyConcept: '',
    },
    {
      id: 'q4',
      subject: 'Databases / DBMS',
      topic: 'Normalization',
      type: 'MCQ',
      marks: 2,
      negativeMarks: 2 / 3,
      difficulty: 'GATE Level',
      sourceCategory: 'Original GATE-Level Mock',
      sourceLabel: 'Test',
      prompt: 'Q4',
      correctAnswer: 'C',
      solution: '',
      steps: [],
      keyConcept: '',
    },
  ];

  // Partial MSQ is incorrect with 0 negative marks
  assert.equal(isResponseCorrect(sampleQs[1], ['A', 'C']), false);
  assert.equal(isResponseCorrect(sampleQs[1], ['D', 'A', 'C']), true);
  // NAT tolerance check
  assert.equal(isResponseCorrect(sampleQs[2], '4.12'), true);
  assert.equal(isResponseCorrect(sampleQs[2], '4.10'), true);
  assert.equal(isResponseCorrect(sampleQs[2], '4.20'), false);

  const answers: Record<string, UserAnswerState> = {
    q1: { questionId: 'q1', selectedOption: 'A', status: 'answered', timeSpentSec: 30 }, // wrong 1m MCQ (-1/3)
    q2: { questionId: 'q2', selectedOptions: ['C', 'A', 'D'], status: 'answered', timeSpentSec: 60 }, // right 2m MSQ (+2)
    q3: { questionId: 'q3', natValue: '4.11', status: 'answered', timeSpentSec: 45 }, // right 2m NAT (+2)
    q4: { questionId: 'q4', selectedOption: 'B', status: 'answered', timeSpentSec: 50 }, // wrong 2m MCQ (-2/3)
  };

  const result = evaluateExamAttempt(sampleQs, answers);
  assert.equal(result.maxMarks, 7);
  // 2 + 2 - 1/3 - 2/3 = 3.00 exact!
  assert.equal(result.marksObtained, 3);
  assert.equal(result.correctCount, 2);
  assert.equal(result.incorrectCount, 2);
  assert.equal(result.unattemptedCount, 0);
  assert.equal(result.accuracy, 50);
});

test('Full-length mocks & PYQ papers have exactly 65 questions and 100 marks with zero duplicates', () => {
  const fullTests = TEST_CATALOG.filter(
    (t) => t.category === 'mock_full' || t.category === 'pyq_full'
  );
  assert.ok(fullTests.length >= 12);

  for (const t of fullTests) {
    assert.equal(t.totalQuestions, 65, `${t.id} config totalQuestions`);
    assert.equal(t.maxMarks, 100, `${t.id} config maxMarks`);
    const qs = getTestQuestions(t.id);
    assert.equal(qs.length, 65, `${t.id} generated question count`);
    const totalMarks = qs.reduce((acc, q) => acc + q.marks, 0);
    assert.equal(totalMarks, 100, `${t.id} generated total marks`);
    const prompts = new Set(qs.map((q) => q.prompt));
    assert.equal(prompts.size, 65, `${t.id} must have zero duplicate prompts`);
    const gaCount = qs.filter((q) => q.section === 'General Aptitude').length;
    assert.equal(gaCount, 10, `${t.id} General Aptitude section count`);
  }
});

test('Subject-wise mocks have exactly 25 questions and 30 marks with zero duplicates', () => {
  const subTests = TEST_CATALOG.filter((t) => t.category === 'mock_subject');
  // 11 subjects x 3 difficulty levels = 33 subject tests
  assert.equal(subTests.length, 33);

  for (const t of subTests) {
    assert.equal(t.totalQuestions, 25, `${t.id} config totalQuestions`);
    assert.equal(t.maxMarks, 30, `${t.id} config maxMarks`);
    const qs = getTestQuestions(t.id);
    assert.equal(qs.length, 25, `${t.id} generated question count`);
    const totalMarks = qs.reduce((acc, q) => acc + q.marks, 0);
    assert.equal(totalMarks, 30, `${t.id} generated total marks`);
    const prompts = new Set(qs.map((q) => q.prompt));
    assert.equal(prompts.size, 25, `${t.id} must have zero duplicate prompts`);
  }
});

test('PYQ practice bank covers all 11 subjects and multiple years without duplicate prompts', () => {
  const bank = getPyqPracticeBank();
  assert.ok(bank.length >= 100);
  const subjects = new Set(bank.map((q) => q.subject));
  assert.equal(subjects.size, 11);
  const prompts = new Set(bank.map((q) => q.prompt));
  assert.equal(prompts.size, bank.length);
});

test('Statistical GATE AIR model is monotonic and platform rank calculation is accurate', () => {
  const high = estimateGateAirStatistical(78);
  const mid = estimateGateAirStatistical(52);
  const low = estimateGateAirStatistical(25);
  assert.ok(high.projectedAir < mid.projectedAir);
  assert.ok(mid.projectedAir < low.projectedAir);
  assert.ok(high.projectedPercentile > mid.projectedPercentile);

  const est = buildRankEstimation(62, 100, 'mock_full', [80, 70, 62, 50, 40]);
  assert.equal(est.platformRank, 3);
  assert.equal(est.platformTotalParticipants, 5);
  assert.equal(est.platformPercentile, 50);
  assert.ok(est.projectedGateAir !== null && est.projectedGateAir > 0);
});

test('GATE Level & Extremely Hard mocks include high-rigor 2007–2026 questions with rising toughness', () => {
  const gateFull = getTestQuestions('mock-gate-full-1');
  const extremeFull = getTestQuestions('mock-hard-full-1');
  const gateHighRigor = gateFull.filter((q) => q.sourceLabel.includes('High-Rigor')).length;
  const extremeHighRigor = extremeFull.filter((q) => q.sourceLabel.includes('High-Rigor')).length;

  assert.ok(gateHighRigor >= 12, `Expected >=12 high-rigor questions in GATE Level full mock, got ${gateHighRigor}`);
  assert.ok(
    extremeHighRigor > gateHighRigor,
    `Expected Extremely Hard (${extremeHighRigor}) to exceed GATE Level (${gateHighRigor}) high-rigor count`
  );
});

test('Custom generated full-length and subject-wise mocks resolve deterministically with zero duplicates', () => {
  const fullA = createGeneratedTestConfig({ mode: 'full', difficulty: 'GATE Level', seed: 'ab12cd34' });
  const fullB = createGeneratedTestConfig({ mode: 'full', difficulty: 'Extremely Hard', seed: 'ef56gh78' });
  const sub = createGeneratedTestConfig({
    mode: 'subject',
    difficulty: 'Extremely Hard',
    subject: 'Operating Systems',
    seed: '99aa88bb',
  });

  assert.equal(getTestConfigById(fullA.id)?.id, fullA.id);
  assert.equal(getTestConfigById(fullB.id)?.id, fullB.id);
  assert.equal(getTestConfigById(sub.id)?.id, sub.id);

  const qsFullA = getTestQuestions(fullA.id);
  const qsFullB = getTestQuestions(fullB.id);
  const qsSub = getTestQuestions(sub.id);

  assert.equal(qsFullA.length, 65);
  assert.equal(qsFullA.reduce((s, q) => s + q.marks, 0), 100);
  assert.equal(new Set(qsFullA.map((q) => q.prompt)).size, 65);

  assert.equal(qsFullB.length, 65);
  assert.equal(qsFullB.reduce((s, q) => s + q.marks, 0), 100);
  assert.equal(new Set(qsFullB.map((q) => q.prompt)).size, 65);
  assert.notEqual(qsFullA[15].prompt, qsFullB[15].prompt);

  assert.equal(qsSub.length, 25);
  assert.equal(qsSub.reduce((s, q) => s + q.marks, 0), 30);
  assert.equal(new Set(qsSub.map((q) => q.prompt)).size, 25);
});

test('Every catalog Mock Test, Full PYQ Paper, and PYQ Practice subject is stored in its own structured JSON file', () => {
  const manifest = getQuestionBankManifest();
  const rootDir = getQuestionsRootDir();

  assert.equal(manifest.tests.length, TEST_CATALOG.length);
  assert.equal(manifest.stats.mockTestsCount, 40);
  assert.equal(manifest.stats.pyqFullPapersCount, 5);
  assert.equal(manifest.pyqPractice.length, 11);

  for (const cfg of TEST_CATALOG) {
    const absPath = getQuestionFilePathForTest(cfg.id);
    assert.ok(absPath && fs.existsSync(absPath), `Missing JSON file for test ${cfg.id}`);
    const parsed = JSON.parse(fs.readFileSync(absPath, 'utf-8'));
    assert.equal(parsed.test.id, cfg.id);
    assert.equal(parsed.questions.length, cfg.totalQuestions);
  }

  for (const entry of manifest.pyqPractice) {
    const absPath = path.join(rootDir, entry.file);
    assert.ok(fs.existsSync(absPath), `Missing PYQ practice JSON file for ${entry.subject}`);
    const parsed = JSON.parse(fs.readFileSync(absPath, 'utf-8'));
    assert.equal(parsed.subject, entry.subject);
    assert.equal(parsed.questions.length, entry.totalQuestions);
    assert.ok(parsed.questions.length > 0);
  }
});
