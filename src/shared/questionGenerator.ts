import type {
  DifficultyLevel,
  Question,
  QuestionOption,
  QuestionSourceCategory,
  QuestionType,
  SubjectName,
} from './types.ts';
import { getNegativeMarks } from './scoring.ts';
import { CURATED_PYQ_QUESTIONS } from './pyqBank.ts';
import { instantiateToughQuestion, TOUGH_GATE_QUESTIONS } from './toughQuestionBank.ts';

/**
 * Deterministic PRNG (Mulberry32) so every test ID produces a consistent,
 * reproducible, zero-duplicate question paper across requests and server restarts.
 */
function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seedStr: string) {
  let a = hashString(seedStr) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

function pickFrom<T>(rng: () => number, arr: readonly T[]): T {
  return arr[Math.floor(rng() * arr.length)];
}

function makeMcqOptions(
  rng: () => number,
  correctText: string,
  correctReason: string,
  distractors: Array<{ text: string; reason: string }>
): {
  options: QuestionOption[];
  correctAnswer: 'A' | 'B' | 'C' | 'D';
  optionExplanations: Record<string, string>;
} {
  // Deduplicate distractor texts against correctText
  const uniqueDistractors: Array<{ text: string; reason: string }> = [];
  const seen = new Set<string>([correctText]);
  for (const d of distractors) {
    if (!seen.has(d.text)) {
      seen.add(d.text);
      uniqueDistractors.push(d);
    }
    if (uniqueDistractors.length === 3) break;
  }
  let padIdx = 1;
  while (uniqueDistractors.length < 3) {
    const candidate = `None of the above (${padIdx++})`;
    if (!seen.has(candidate)) {
      seen.add(candidate);
      uniqueDistractors.push({ text: candidate, reason: 'Incorrect: Exact computed value appears among the options.' });
    }
  }

  const items = [
    { text: correctText, reason: correctReason, isCorrect: true },
    ...uniqueDistractors.map((d) => ({ ...d, isCorrect: false })),
  ];

  // Deterministic Fisher-Yates shuffle
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }

  const labels: Array<'A' | 'B' | 'C' | 'D'> = ['A', 'B', 'C', 'D'];
  let correctAnswer: 'A' | 'B' | 'C' | 'D' = 'A';
  const optionExplanations: Record<string, string> = {};
  const options: QuestionOption[] = items.map((item, idx) => {
    const id = labels[idx];
    if (item.isCorrect) correctAnswer = id;
    optionExplanations[id] = item.reason;
    return { id, text: item.text };
  });

  return { options, correctAnswer, optionExplanations };
}

function sourceMetaForDifficulty(
  difficulty: DifficultyLevel,
  year?: number,
  qIndex?: number
): { sourceCategory: QuestionSourceCategory; sourceLabel: string } {
  if (difficulty === 'Official PYQ') {
    return {
      sourceCategory: 'Official PYQ',
      sourceLabel: `GATE CS ${year || 2025} · Pattern Q${String((qIndex ?? 0) + 1).padStart(2, '0')}`,
    };
  }
  if (difficulty === 'Beginner') {
    return {
      sourceCategory: 'Original Beginner Mock',
      sourceLabel: 'GateArena Original · Beginner Level',
    };
  }
  if (difficulty === 'Extremely Hard') {
    return {
      sourceCategory: 'Original Extremely Hard Mock',
      sourceLabel: 'GateArena Original · Extremely Hard',
    };
  }
  return {
    sourceCategory: 'Original GATE-Level Mock',
    sourceLabel: 'GateArena Original · GATE Level',
  };
}

interface GenParams {
  id: string;
  subject: SubjectName;
  marks: 1 | 2;
  preferredType: QuestionType;
  difficulty: DifficultyLevel;
  variant: number;
  seed: string;
  year?: number;
  qIndex?: number;
}

function buildQuestion(
  params: GenParams,
  data: {
    topic: string;
    type: QuestionType;
    prompt: string;
    codeBlock?: string;
    options?: QuestionOption[];
    correctAnswer: Question['correctAnswer'];
    solution: string;
    steps: string[];
    keyConcept: string;
    optionExplanations?: Record<string, string>;
  }
): Question {
  const { sourceCategory, sourceLabel } = sourceMetaForDifficulty(
    params.difficulty,
    params.year,
    params.qIndex
  );
  return {
    id: params.id,
    subject: params.subject,
    topic: data.topic,
    type: data.type,
    marks: params.marks,
    negativeMarks: getNegativeMarks(data.type, params.marks),
    difficulty: params.difficulty,
    sourceCategory,
    sourceLabel,
    year: params.year,
    prompt: data.prompt,
    codeBlock: data.codeBlock,
    options: data.options,
    correctAnswer: data.correctAnswer,
    solution: data.solution,
    steps: data.steps,
    keyConcept: data.keyConcept,
    optionExplanations: data.optionExplanations,
  };
}

// ============================================================================
// SUBJECT-SPECIFIC MATHEMATICALLY VERIFIED GENERATORS (11 GATE CS SUBJECTS)
// ============================================================================

function generateEngineeringMath(p: GenParams, rng: () => number): Question {
  const k = p.variant % 7;
  const hardScale = p.difficulty === 'Extremely Hard' ? 2 : p.difficulty === 'Beginner' ? 0 : 1;

  if (k === 0) {
    // Eigenvalues & Determinant of Matrix Polynomial
    const l1 = pickInt(rng, 2, 5 + hardScale);
    const l2 = pickInt(rng, -4 - hardScale, -1);
    const l3 = pickInt(rng, 1, 4 + hardScale);
    const c = pickInt(rng, 1, 3);
    const detVal = (l1 + c) * (l2 + c) * (l3 + c);
    const prompt = `Let M be a 3×3 real matrix whose eigenvalues are ${l1}, ${l2}, and ${l3}. What is the determinant of the matrix (M + ${c === 1 ? 'I' : `${c}I`})?`;
    if (p.preferredType === 'NAT') {
      return buildQuestion(p, {
        topic: 'Linear Algebra',
        type: 'NAT',
        prompt,
        correctAnswer: { min: detVal, max: detVal, exact: detVal },
        solution: `Eigenvalues of M + ${c}I are λ_i + ${c}, namely ${l1 + c}, ${l2 + c}, and ${l3 + c}. Determinant = (${l1 + c}) × (${l2 + c}) × (${l3 + c}) = ${detVal}.`,
        steps: [
          `If λ is an eigenvalue of M, then λ + ${c} is an eigenvalue of M + ${c}I.`,
          `Shifted eigenvalues: ${l1 + c}, ${l2 + c}, ${l3 + c}.`,
          `Determinant equals the product of eigenvalues: (${l1 + c})(${l2 + c})(${l3 + c}) = ${detVal}.`,
        ],
        keyConcept: 'Eigenvalue Shift Theorem: det(M + cI) = Π(λ_i + c)',
      });
    }
    const mcq = makeMcqOptions(rng, `${detVal}`, `Correct: Product of shifted eigenvalues (${l1 + c})(${l2 + c})(${l3 + c}) = ${detVal}.`, [
      { text: `${l1 * l2 * l3 + c}`, reason: 'Incorrect: det(M + cI) is not det(M) + c.' },
      { text: `${l1 * l2 * l3 + c * c * c}`, reason: 'Incorrect: Determinant is not additive over matrices.' },
      { text: `${(l1 - c) * (l2 - c) * (l3 - c)}`, reason: `Incorrect: Uses subtraction (λ - ${c}) instead of addition (λ + ${c}).` },
    ]);
    return buildQuestion(p, {
      topic: 'Linear Algebra',
      type: 'MCQ',
      prompt,
      ...mcq,
      solution: `By eigenvalue shift property, eigenvalues of M + ${c}I are ${l1 + c}, ${l2 + c}, ${l3 + c}. Their product is ${detVal}.`,
      steps: [
        `Shift each eigenvalue by +${c}: {${l1 + c}, ${l2 + c}, ${l3 + c}}.`,
        `Multiply all three shifted eigenvalues to obtain ${detVal}.`,
      ],
      keyConcept: 'det(M + cI) = Π(λ_i + c)',
    });
  }

  if (k === 1) {
    // Planar Graph Euler Formula
    const v = pickInt(rng, 8, 28 + hardScale * 8);
    const extraEdges = pickInt(rng, 4, Math.min(20, 2 * v - 6));
    const e = v - 1 + extraEdges;
    const r = e - v + 2;
    const prompt = `A connected simple planar graph G has ${v} vertices and ${e} edges. How many faces (regions, including the infinite outer face) are formed by a planar drawing of G?`;
    if (p.preferredType === 'NAT') {
      return buildQuestion(p, {
        topic: 'Graph Theory',
        type: 'NAT',
        prompt,
        correctAnswer: { min: r, max: r, exact: r },
        solution: `By Euler's formula V - E + F = 2 ⇒ F = E - V + 2 = ${e} - ${v} + 2 = ${r}.`,
        steps: [
          'Euler’s formula for connected planar graphs: V − E + F = 2.',
          `Substitute V = ${v} and E = ${e}: F = ${e} − ${v} + 2 = ${r}.`,
        ],
        keyConcept: 'Euler’s Planar Graph Formula: V − E + F = 2',
      });
    }
    const mcq = makeMcqOptions(rng, `${r}`, `Correct: F = ${e} - ${v} + 2 = ${r}.`, [
      { text: `${r - 1}`, reason: 'Incorrect: Omits the unbounded exterior face.' },
      { text: `${r + 2}`, reason: 'Incorrect: Adds 2 twice in Euler’s identity.' },
      { text: `${e - v}`, reason: 'Incorrect: Forgets the constant +2 term in V - E + F = 2.' },
    ]);
    return buildQuestion(p, {
      topic: 'Graph Theory',
      type: 'MCQ',
      prompt,
      ...mcq,
      solution: `Using Euler's formula F = E - V + 2 = ${e} - ${v} + 2 = ${r}.`,
      steps: [`Apply V - E + F = 2 with V = ${v}, E = ${e}.`, `F = ${r}.`],
      keyConcept: 'Euler’s Formula: F = E − V + 2',
    });
  }

  if (k === 2) {
    // Probability & Bayes / Conditional Probability or Expected Value
    const n = pickInt(rng, 4, 10 + hardScale * 3);
    const pNum = pickInt(rng, 1, 3);
    const pDen = pNum + pickInt(rng, 2, 5);
    const expected = Math.round(((n * pNum) / pDen) * 100) / 100;
    const prompt = `A random variable X follows a Binomial distribution B(n = ${n}, p = ${pNum}/${pDen}). What is the expected value E[X]? (Round to 2 decimal places)`;
    if (p.preferredType === 'NAT') {
      return buildQuestion(p, {
        topic: 'Probability & Statistics',
        type: 'NAT',
        prompt,
        correctAnswer: { min: Math.round((expected - 0.02) * 100) / 100, max: Math.round((expected + 0.02) * 100) / 100, exact: expected },
        solution: `For X ~ Binomial(n, p), E[X] = n · p = ${n} × (${pNum}/${pDen}) = ${expected}.`,
        steps: [
          'Expectation of Binomial(n, p) is E[X] = np.',
          `Compute ${n} × ${pNum} / ${pDen} = ${(n * pNum)} / ${pDen} ≈ ${expected}.`,
        ],
        keyConcept: 'Binomial Distribution: E[X] = np, Var(X) = np(1 - p)',
      });
    }
    const mcq = makeMcqOptions(rng, `${expected}`, `Correct: E[X] = np = ${expected}.`, [
      { text: `${Math.round(((n * pNum * (pDen - pNum)) / (pDen * pDen)) * 100) / 100}`, reason: 'Incorrect: This is the variance np(1-p), not the expectation.' },
      { text: `${Math.round((pDen / pNum) * 100) / 100}`, reason: 'Incorrect: 1/p is the mean of a Geometric distribution, not Binomial.' },
      { text: `${Math.round(((n * (pDen - pNum)) / pDen) * 100) / 100}`, reason: 'Incorrect: Computes n(1-p) instead of np.' },
    ]);
    return buildQuestion(p, {
      topic: 'Probability & Statistics',
      type: 'MCQ',
      prompt,
      ...mcq,
      solution: `E[X] = np = ${n} × (${pNum}/${pDen}) = ${expected}.`,
      steps: [`E[X] = n · p = ${expected}.`],
      keyConcept: 'Binomial Expectation E[X] = np',
    });
  }

  if (k === 3) {
    // Combinatorics: Relations / Functions
    const a = pickInt(rng, 3, 5 + hardScale);
    const b = pickInt(rng, 2, 4);
    const totalFuncs = Math.pow(b, a);
    const totalRelations = Math.pow(2, a * b);
    const askFunctions = p.variant % 2 === 0;
    const ans = askFunctions ? totalFuncs : totalRelations;
    const prompt = askFunctions
      ? `Let |A| = ${a} and |B| = ${b}. How many distinct functions f: A → B exist from set A to set B?`
      : `Let |A| = ${a} and |B| = ${b}. How many distinct binary relations exist from set A to set B?`;
    if (p.preferredType === 'NAT') {
      return buildQuestion(p, {
        topic: 'Combinatorics & Set Theory',
        type: 'NAT',
        prompt,
        correctAnswer: { min: ans, max: ans, exact: ans },
        solution: askFunctions
          ? `Each of the ${a} elements in A independently maps to any of the ${b} elements in B, yielding |B|^|A| = ${b}^${a} = ${ans}.`
          : `Any subset of A × B is a binary relation. Since |A × B| = ${a} × ${b} = ${a * b}, the number of relations is 2^(${a * b}) = ${ans}.`,
        steps: askFunctions
          ? [`Number of functions from A to B = |B|^|A| = ${b}^${a} = ${ans}.`]
          : [`|A × B| = ${a} × ${b} = ${a * b}.`, `Power set cardinality = 2^(${a * b}) = ${ans}.`],
        keyConcept: askFunctions ? 'Number of Functions: |B|^|A|' : 'Number of Binary Relations: 2^(|A|·|B|)',
      });
    }
    const mcq = makeMcqOptions(rng, `${ans}`, `Correct: ${askFunctions ? `${b}^${a}` : `2^(${a * b})`} = ${ans}.`, [
      { text: `${Math.pow(a, b)}`, reason: 'Incorrect: Reverses domain and codomain exponents.' },
      { text: `${a * b}`, reason: 'Incorrect: Computes Cartesian product size |A × B| rather than total mappings/subsets.' },
      { text: `${ans * 2}`, reason: 'Incorrect: Doubles the exact combinatorial count.' },
    ]);
    return buildQuestion(p, {
      topic: 'Combinatorics & Set Theory',
      type: 'MCQ',
      prompt,
      ...mcq,
      solution: `Exact count = ${ans}.`,
      steps: [`Apply standard set-theoretic counting formula to get ${ans}.`],
      keyConcept: askFunctions ? 'Functions Count = |B|^|A|' : 'Relations Count = 2^(|A||B|)',
    });
  }

  if (k === 4) {
    // MSQ on Linear Algebra / Discrete Math Properties
    const variants = [
      {
        topic: 'Linear Algebra',
        prompt: 'Let A be an n × n real symmetric matrix. Which of the following statements are ALWAYS TRUE?',
        options: [
          { id: 'A' as const, text: 'All eigenvalues of A are real numbers.' },
          { id: 'B' as const, text: 'Eigenvectors corresponding to distinct eigenvalues of A are orthogonal.' },
          { id: 'C' as const, text: 'A is always invertible.' },
          { id: 'D' as const, text: 'A is orthogonally diagonalizable.' },
        ],
        correct: ['A', 'B', 'D'],
        solution: 'By the Spectral Theorem, every real symmetric matrix has real eigenvalues (A), orthogonal eigenspaces for distinct eigenvalues (B), and is orthogonally diagonalizable (D). A zero matrix is symmetric yet not invertible (C is false).',
      },
      {
        topic: 'Propositional & First-Order Logic',
        prompt: 'Which of the following propositional logic formulas are TAUTOLOGIES?',
        options: [
          { id: 'A' as const, text: '((P → Q) ∧ P) → Q' },
          { id: 'B' as const, text: '(P → Q) ↔ (¬Q → ¬P)' },
          { id: 'C' as const, text: '(P → Q) → (Q → P)' },
          { id: 'D' as const, text: 'P → (Q → P)' },
        ],
        correct: ['A', 'B', 'D'],
        solution: 'Modus Ponens (A), Contrapositive equivalence (B), and Weakening P → (Q → P) (D) are valid tautologies. Converse implication (C) fails when P = False and Q = True.',
      },
    ];
    const chosen = variants[p.variant % variants.length];
    return buildQuestion(p, {
      topic: chosen.topic,
      type: 'MSQ',
      prompt: chosen.prompt,
      options: chosen.options,
      correctAnswer: chosen.correct,
      solution: chosen.solution,
      steps: [
        'Evaluate each mathematical statement against standard theorems and counterexamples.',
        `Verified true options: ${chosen.correct.join(', ')}.`,
      ],
      keyConcept: `${chosen.topic} Structural Properties`,
    });
  }

  if (k === 5) {
    // Calculus: Limit evaluation using L'Hopital / Standard limits
    const a = pickInt(rng, 2, 9 + hardScale * 3);
    const b = pickInt(rng, 2, 7 + hardScale * 2);
    const val = Math.round((a / b) * 100) / 100;
    const prompt = `Evaluate the limit: lim (x → 0) [ sin(${a}x) / (${b}x) ]. (Round to 2 decimal places)`;
    if (p.preferredType === 'NAT') {
      return buildQuestion(p, {
        topic: 'Calculus',
        type: 'NAT',
        prompt,
        correctAnswer: { min: Math.round((val - 0.02) * 100) / 100, max: Math.round((val + 0.02) * 100) / 100, exact: val },
        solution: `Using lim_{u→0} sin(u)/u = 1: rewrite as (${a}/${b}) · [sin(${a}x)/(${a}x)] → ${a}/${b} ≈ ${val}.`,
        steps: [
          `0/0 indeterminate form as x → 0; apply L'Hôpital's rule.`,
          `Derivative of numerator = ${a} cos(${a}x); derivative of denominator = ${b}.`,
          `At x = 0: ${a} cos(0) / ${b} = ${a}/${b} ≈ ${val}.`,
        ],
        keyConcept: 'Standard Trigonometric Limit & L’Hôpital’s Rule',
      });
    }
    const mcq = makeMcqOptions(rng, `${a}/${b}`, `Correct: By L'Hôpital's rule, limit is ${a}/${b}.`, [
      { text: `${b}/${a}`, reason: 'Incorrect: Inverts numerator and denominator coefficients.' },
      { text: '1', reason: 'Incorrect: Ignores the inner scaling factors a and b.' },
      { text: '0', reason: 'Incorrect: Both numerator and denominator vanish at the same linear rate.' },
    ]);
    return buildQuestion(p, {
      topic: 'Calculus',
      type: 'MCQ',
      prompt: `Evaluate the limit: lim (x → 0) [ sin(${a}x) / (${b}x) ].`,
      ...mcq,
      solution: `By L'Hôpital's rule, (${a} cos(${a}x)) / ${b} evaluated at x=0 equals ${a}/${b}.`,
      steps: [`Differentiate numerator and denominator w.r.t. x and evaluate at x = 0 to get ${a}/${b}.`],
      keyConcept: 'L’Hôpital’s Rule for 0/0 Limits',
    });
  }

  // k === 6: Modular Arithmetic / Number Theory / Handshaking Lemma
  const nVerts = pickInt(rng, 6, 16 + hardScale * 4) * 2;
  const deg = pickInt(rng, 3, 6);
  const edges = (nVerts * deg) / 2;
  const prompt = `A simple undirected ${deg}-regular graph has ${nVerts} vertices. How many edges does this graph contain?`;
  if (p.preferredType === 'NAT') {
    return buildQuestion(p, {
      topic: 'Graph Theory',
      type: 'NAT',
      prompt,
      correctAnswer: { min: edges, max: edges, exact: edges },
      solution: `By the Handshaking Lemma, Σ deg(v) = 2|E| ⇒ ${nVerts} × ${deg} = 2|E| ⇒ |E| = ${edges}.`,
      steps: [
        'Handshaking Lemma: sum of all vertex degrees equals twice the number of edges.',
        `Total degree sum = ${nVerts} × ${deg} = ${nVerts * deg}.`,
        `Number of edges = ${nVerts * deg} / 2 = ${edges}.`,
      ],
      keyConcept: 'Handshaking Lemma: Σ deg(v) = 2|E|',
    });
  }
  const mcq = makeMcqOptions(rng, `${edges}`, `Correct: (${nVerts} × ${deg}) / 2 = ${edges}.`, [
    { text: `${nVerts * deg}`, reason: 'Incorrect: Forgets to divide the degree sum by 2.' },
    { text: `${edges - 1}`, reason: 'Incorrect: Off-by-one miscalculation.' },
    { text: `${edges + deg}`, reason: 'Incorrect: Overcounts edges.' },
  ]);
  return buildQuestion(p, {
    topic: 'Graph Theory',
    type: 'MCQ',
    prompt,
    ...mcq,
    solution: `By the Handshaking Lemma, |E| = (${nVerts} × ${deg}) / 2 = ${edges}.`,
    steps: [`2|E| = ${nVerts} × ${deg} ⇒ |E| = ${edges}.`],
    keyConcept: 'Handshaking Lemma',
  });
}

function generateDigitalLogic(p: GenParams, rng: () => number): Question {
  const k = p.variant % 5;

  if (k === 0) {
    // 2's complement representation
    const bits = pickFrom(rng, [6, 8, 10] as const);
    const val = pickInt(rng, 5, Math.min(95, Math.pow(2, bits - 1) - 2));
    const unsignedVal = Math.pow(2, bits) - val;
    const binStr = unsignedVal.toString(2).padStart(bits, '0');
    const prompt = `What is the ${bits}-bit 2's complement binary representation of the signed decimal integer -${val}?`;
    const onesComp = (Math.pow(2, bits) - 1 - val).toString(2).padStart(bits, '0');
    const signMag = '1' + val.toString(2).padStart(bits - 1, '0');
    const posBin = val.toString(2).padStart(bits, '0');
    const mcq = makeMcqOptions(rng, binStr, `Correct: 2^${bits} - ${val} = ${unsignedVal} = ${binStr}₂.`, [
      { text: onesComp, reason: "Incorrect: This is the 1's complement representation (forgot to add 1)." },
      { text: signMag, reason: 'Incorrect: This is sign-magnitude representation, not 2’s complement.' },
      { text: posBin, reason: `Incorrect: This represents +${val}, not -${val}.` },
    ]);
    return buildQuestion(p, {
      topic: 'Number Representations',
      type: 'MCQ',
      prompt,
      ...mcq,
      solution: `Invert all bits of +${val} (${posBin}) to get 1's complement (${onesComp}), then add 1 to obtain ${binStr}.`,
      steps: [
        `+${val} in ${bits}-bit binary = ${posBin}.`,
        `1's complement (bitwise invert) = ${onesComp}.`,
        `Add 1 to get 2's complement = ${binStr}.`,
      ],
      keyConcept: "2's Complement Representation: (-x) mod 2^n",
    });
  }

  if (k === 1) {
    // Base conversion NAT
    const base = pickFrom(rng, [4, 5, 6, 7, 8] as const);
    const d2 = pickInt(rng, 1, base - 1);
    const d1 = pickInt(rng, 0, base - 1);
    const d0 = pickInt(rng, 1, base - 1);
    const dec = d2 * base * base + d1 * base + d0;
    const rep = `${d2}${d1}${d0}`;
    const prompt = `Convert the unsigned base-${base} number (${rep})_${base} into its equivalent base-10 (decimal) integer value.`;
    if (p.preferredType === 'NAT') {
      return buildQuestion(p, {
        topic: 'Number Systems',
        type: 'NAT',
        prompt,
        correctAnswer: { min: dec, max: dec, exact: dec },
        solution: `(${rep})_${base} = ${d2}×${base}² + ${d1}×${base}¹ + ${d0}×${base}⁰ = ${d2 * base * base} + ${d1 * base} + ${d0} = ${dec}.`,
        steps: [
          `Expand positional weights in base ${base}: ${d2}×${base * base} + ${d1}×${base} + ${d0}.`,
          `Sum: ${d2 * base * base} + ${d1 * base} + ${d0} = ${dec}.`,
        ],
        keyConcept: 'Positional Number System Base Conversion',
      });
    }
    const mcq = makeMcqOptions(rng, `${dec}`, `Correct: ${d2}×${base}² + ${d1}×${base} + ${d0} = ${dec}.`, [
      { text: `${dec + base}`, reason: 'Incorrect: Off by one positional weight.' },
      { text: `${d2 * 100 + d1 * 10 + d0}`, reason: 'Incorrect: Treats digits as base-10 instead of base-' + base + '.' },
      { text: `${dec - d0}`, reason: 'Incorrect: Drops the least significant digit.' },
    ]);
    return buildQuestion(p, {
      topic: 'Number Systems',
      type: 'MCQ',
      prompt,
      ...mcq,
      solution: `(${rep})_${base} = ${dec}.`,
      steps: [`Evaluate ${d2}×${base}² + ${d1}×${base} + ${d0} = ${dec}.`],
      keyConcept: 'Positional Base Expansion',
    });
  }

  if (k === 2) {
    // Counter Modulus & Flip-Flops
    const modN = pickFrom(rng, [10, 12, 16, 20, 24, 30, 50, 60, 100] as const);
    const ffs = Math.ceil(Math.log2(modN));
    const unused = Math.pow(2, ffs) - modN;
    const askUnused = p.variant % 2 === 1;
    const ans = askUnused ? unused : ffs;
    const prompt = askUnused
      ? `A synchronous MOD-${modN} binary counter is designed using the minimum required number of flip-flops. How many unused (invalid) states exist in this counter?`
      : `What is the minimum number of flip-flops required to construct a MOD-${modN} synchronous binary counter?`;
    if (p.preferredType === 'NAT') {
      return buildQuestion(p, {
        topic: 'Sequential Circuits & Counters',
        type: 'NAT',
        prompt,
        correctAnswer: { min: ans, max: ans, exact: ans },
        solution: `Minimum flip-flops k = ceil(log2(${modN})) = ${ffs}, providing 2^${ffs} = ${Math.pow(2, ffs)} total states. Unused states = ${Math.pow(2, ffs)} - ${modN} = ${unused}.`,
        steps: [
          `Find smallest k such that 2^k ≥ ${modN}: k = ${ffs} (since 2^${ffs} = ${Math.pow(2, ffs)}).`,
          askUnused ? `Unused states = 2^${ffs} − ${modN} = ${unused}.` : `Therefore ${ffs} flip-flops are required.`,
        ],
        keyConcept: 'MOD-N Counter: k = ceil(log2 N) flip-flops, Unused states = 2^k - N',
      });
    }
    const mcq = makeMcqOptions(rng, `${ans}`, `Correct: ${askUnused ? `2^${ffs} - ${modN} = ${unused}` : `ceil(log2(${modN})) = ${ffs}`}.`, [
      { text: `${ans + 1}`, reason: 'Incorrect: Exceeds the minimum exact value by 1.' },
      { text: `${Math.max(1, ans - 1)}`, reason: 'Incorrect: Insufficient state count.' },
      { text: `${askUnused ? modN : modN / 2}`, reason: 'Incorrect: Does not apply the 2^k state bound.' },
    ]);
    return buildQuestion(p, {
      topic: 'Sequential Circuits & Counters',
      type: 'MCQ',
      prompt,
      ...mcq,
      solution: `Minimum flip-flops = ${ffs}; unused states = ${unused}.`,
      steps: [`2^${ffs} = ${Math.pow(2, ffs)} ≥ ${modN}.`],
      keyConcept: 'Sequential Counter State Capacity',
    });
  }

  if (k === 3) {
    // MUX / Combinational Circuits
    const vars = pickFrom(rng, [3, 4, 5, 6] as const);
    const muxSize = Math.pow(2, vars - 1);
    const prompt = `Any arbitrary ${vars}-variable Boolean function f(x1, ..., x${vars}) can ALWAYS be implemented using a single N:1 multiplexer (with ${vars - 1} select lines and at most one inverter for the remaining variable). What is the minimum value of N?`;
    return buildQuestion(p, {
      topic: 'Combinational Circuits (MUX)',
      type: 'NAT',
      prompt,
      correctAnswer: { min: muxSize, max: muxSize, exact: muxSize },
      solution: `With ${vars - 1} variables connected to select lines, the MUX has 2^(${vars - 1}) = ${muxSize} data inputs, each fed by {0, 1, x_${vars}, x_${vars}'}.`,
      steps: [
        `An N:1 MUX with s select lines (N = 2^s) can implement any (s + 1)-variable Boolean function.`,
        `Here s + 1 = ${vars} ⇒ s = ${vars - 1} ⇒ N = 2^${vars - 1} = ${muxSize}.`,
      ],
      keyConcept: 'Universal Logic Implementation with 2^(n-1):1 Multiplexer',
    });
  }

  // k === 4: MSQ Digital Logic
  return buildQuestion(p, {
    topic: 'Boolean Algebra & Logic Gates',
    type: 'MSQ',
    prompt: 'Which of the following sets of logic gates are FUNCTIONALLY COMPLETE (capable of realizing every Boolean function)?',
    options: [
      { id: 'A', text: '{ NAND }' },
      { id: 'B', text: '{ NOR }' },
      { id: 'C', text: '{ AND, OR }' },
      { id: 'D', text: '{ XOR, AND, Constant 1 }' },
    ],
    correctAnswer: ['A', 'B', 'D'],
    solution: 'NAND (A) and NOR (B) are universal gates. {XOR, AND, 1} can synthesize NOT via (x XOR 1) and OR via De Morgan, making it functionally complete (D). {AND, OR} is monotonic and cannot produce NOT (C is false).',
    steps: [
      'A & B: NAND and NOR each independently generate NOT, AND, and OR.',
      'C: {AND, OR} preserves 0→0 and 1→1, so it cannot invert.',
      'D: x ⊕ 1 = ¬x, and {AND, NOT} is functionally complete.',
    ],
    keyConcept: 'Post’s Functional Completeness Theorem for Boolean Gate Sets',
    optionExplanations: {
      A: 'Correct: NAND is a universal gate.',
      B: 'Correct: NOR is a universal gate.',
      C: 'Incorrect: Cannot construct complementation (NOT).',
      D: 'Correct: Constant 1 + XOR creates NOT; combined with AND it is functionally complete.',
    },
  });
}

function generateCOA(p: GenParams, rng: () => number): Question {
  const k = p.variant % 5;

  if (k === 0) {
    // Cache Tag Bits Calculation
    const addrBits = pickFrom(rng, [32, 36, 40] as const);
    const cacheExp = pickFrom(rng, [14, 15, 16, 17] as const); // 16KB to 128KB
    const blockExp = pickFrom(rng, [5, 6, 7] as const); // 32B, 64B, 128B
    const assocExp = pickFrom(rng, [0, 1, 2, 3] as const); // Direct, 2-way, 4-way, 8-way
    const setExp = cacheExp - blockExp - assocExp;
    const tagBits = addrBits - setExp - blockExp;
    const cacheKB = Math.pow(2, cacheExp - 10);
    const blockB = Math.pow(2, blockExp);
    const assoc = Math.pow(2, assocExp);
    const assocLabel = assoc === 1 ? 'direct-mapped' : `${assoc}-way set-associative`;
    const prompt = `A byte-addressable system with a ${addrBits}-bit physical address space uses a ${cacheKB} KB ${assocLabel} cache with ${blockB}-byte blocks. How many bits are required for the TAG field of each cache address?`;
    if (p.preferredType === 'NAT') {
      return buildQuestion(p, {
        topic: 'Cache Memory',
        type: 'NAT',
        prompt,
        correctAnswer: { min: tagBits, max: tagBits, exact: tagBits },
        solution: `Block offset = log2(${blockB}) = ${blockExp} bits. Lines = ${cacheKB}KB/${blockB}B = 2^${cacheExp - blockExp}. Sets = Lines/${assoc} = 2^${setExp} ⇒ ${setExp} index bits. Tag = ${addrBits} - ${setExp} - ${blockExp} = ${tagBits} bits.`,
        steps: [
          `Offset bits = log2(${blockB}) = ${blockExp}.`,
          `Cache lines = 2^${cacheExp} / 2^${blockExp} = 2^${cacheExp - blockExp}.`,
          `Sets = 2^${cacheExp - blockExp} / ${assoc} = 2^${setExp} ⇒ Index bits = ${setExp}.`,
          `Tag bits = ${addrBits} − ${setExp} − ${blockExp} = ${tagBits}.`,
        ],
        keyConcept: 'Cache Address Partitioning: Tag = Physical Bits − Set Index − Block Offset',
      });
    }
    const mcq = makeMcqOptions(rng, `${tagBits} bits`, `Correct: ${addrBits} - ${setExp} - ${blockExp} = ${tagBits} bits.`, [
      { text: `${tagBits - assocExp || tagBits + 2} bits`, reason: 'Incorrect: Ignores associativity when computing set index bits.' },
      { text: `${tagBits + blockExp} bits`, reason: 'Incorrect: Forgets to subtract block offset bits.' },
      { text: `${setExp} bits`, reason: 'Incorrect: This is the number of set index bits, not tag bits.' },
    ]);
    return buildQuestion(p, {
      topic: 'Cache Memory',
      type: 'MCQ',
      prompt,
      ...mcq,
      solution: `Tag bits = ${addrBits} - ${setExp} - ${blockExp} = ${tagBits}.`,
      steps: [`Tag = ${addrBits} - ${setExp} (index) - ${blockExp} (offset) = ${tagBits} bits.`],
      keyConcept: 'Set-Associative Cache Address Split',
    });
  }

  if (k === 1) {
    // Pipelining Speedup
    const stages = pickFrom(rng, [4, 5, 6] as const);
    const delays: number[] = [];
    for (let i = 0; i < stages; i++) {
      delays.push(pickInt(rng, 10, 25) * 10);
    }
    const latch = pickFrom(rng, [10, 20] as const);
    const nonPipe = delays.reduce((a, b) => a + b, 0);
    const pipeCycle = Math.max(...delays) + latch;
    const speedup = Math.round((nonPipe / pipeCycle) * 100) / 100;
    const prompt = `A ${stages}-stage instruction pipeline has stage latencies of ${delays.join(', ')} ps respectively, with a pipeline buffer delay of ${latch} ps between stages. Calculate the steady-state speedup over an equivalent non-pipelined processor (no buffer delay). (Round to 2 decimal places)`;
    return buildQuestion(p, {
      topic: 'Instruction Pipelining',
      type: 'NAT',
      prompt,
      correctAnswer: { min: Math.round((speedup - 0.03) * 100) / 100, max: Math.round((speedup + 0.03) * 100) / 100, exact: speedup },
      solution: `Non-pipelined time = ${delays.join(' + ')} = ${nonPipe} ps. Pipelined cycle = max(${delays.join(', ')}) + ${latch} = ${pipeCycle} ps. Speedup = ${nonPipe} / ${pipeCycle} ≈ ${speedup}.`,
      steps: [
        `T_non-pipelined = Σ(stage delays) = ${nonPipe} ps.`,
        `T_pipelined = max(stage delays) + latch = ${Math.max(...delays)} + ${latch} = ${pipeCycle} ps.`,
        `Speedup = ${nonPipe} / ${pipeCycle} ≈ ${speedup}.`,
      ],
      keyConcept: 'Pipelining Steady-State Speedup = Σt_i / (max(t_i) + t_latch)',
    });
  }

  if (k === 2) {
    // Average Memory Access Time (AMAT)
    const hitPct = pickFrom(rng, [80, 85, 90, 95] as const);
    const cacheTime = pickFrom(rng, [2, 4, 5, 10] as const);
    const missPenalty = pickFrom(rng, [40, 50, 80, 100] as const);
    const amat = Math.round((cacheTime + ((100 - hitPct) / 100) * missPenalty) * 100) / 100;
    const prompt = `An L1 cache has a hit time of ${cacheTime} ns, a hit rate of ${hitPct}%, and a miss penalty of ${missPenalty} ns. What is the Average Memory Access Time (AMAT) in nanoseconds?`;
    if (p.preferredType === 'NAT') {
      return buildQuestion(p, {
        topic: 'Memory Hierarchy & AMAT',
        type: 'NAT',
        prompt,
        correctAnswer: { min: amat - 0.05, max: amat + 0.05, exact: amat },
        solution: `AMAT = Hit Time + Miss Rate × Miss Penalty = ${cacheTime} + ${(100 - hitPct) / 100} × ${missPenalty} = ${amat} ns.`,
        steps: [
          `Miss rate = 1 − ${hitPct / 100} = ${(100 - hitPct) / 100}.`,
          `AMAT = ${cacheTime} + (${(100 - hitPct) / 100} × ${missPenalty}) = ${amat} ns.`,
        ],
        keyConcept: 'AMAT = Hit Time + Miss Rate × Miss Penalty',
      });
    }
    const mcq = makeMcqOptions(rng, `${amat} ns`, `Correct: ${cacheTime} + ${(100 - hitPct) / 100} × ${missPenalty} = ${amat} ns.`, [
      { text: `${Math.round((cacheTime * (hitPct / 100) + missPenalty * ((100 - hitPct) / 100)) * 100) / 100} ns`, reason: 'Incorrect: Omits L1 lookup time on cache misses.' },
      { text: `${cacheTime + missPenalty} ns`, reason: 'Incorrect: Assumes 100% miss rate.' },
      { text: `${Math.round((cacheTime + (hitPct / 100) * missPenalty) * 100) / 100} ns`, reason: 'Incorrect: Multiplies miss penalty by hit rate instead of miss rate.' },
    ]);
    return buildQuestion(p, {
      topic: 'Memory Hierarchy & AMAT',
      type: 'MCQ',
      prompt,
      ...mcq,
      solution: `AMAT = ${cacheTime} + ${(100 - hitPct) / 100} × ${missPenalty} = ${amat} ns.`,
      steps: [`AMAT = Hit Time + (1 - h) × Miss Penalty = ${amat} ns.`],
      keyConcept: 'Average Memory Access Time',
    });
  }

  if (k === 3) {
    // CPI & Clock Rate
    const baseCpi = pickFrom(rng, [1.0, 1.2, 1.5] as const);
    const branchFreq = pickFrom(rng, [20, 25] as const);
    const stallCycles = pickFrom(rng, [2, 3, 4] as const);
    const effectiveCpi = Math.round((baseCpi + (branchFreq / 100) * stallCycles) * 100) / 100;
    const prompt = `A pipelined processor has an ideal base CPI of ${baseCpi}. Conditional branch instructions account for ${branchFreq}% of all executed instructions, and every branch incurs a penalty of ${stallCycles} stall cycles. What is the effective CPI of the processor?`;
    return buildQuestion(p, {
      topic: 'CPU Performance & Hazards',
      type: 'NAT',
      prompt,
      correctAnswer: { min: effectiveCpi - 0.02, max: effectiveCpi + 0.02, exact: effectiveCpi },
      solution: `Effective CPI = Base CPI + Branch Frequency × Branch Penalty = ${baseCpi} + ${(branchFreq / 100)} × ${stallCycles} = ${effectiveCpi}.`,
      steps: [
        `Stall cycles per instruction = ${branchFreq}% × ${stallCycles} = ${(branchFreq / 100) * stallCycles}.`,
        `Effective CPI = ${baseCpi} + ${(branchFreq / 100) * stallCycles} = ${effectiveCpi}.`,
      ],
      keyConcept: 'Effective CPI = Base CPI + Stall Cycles per Instruction',
    });
  }

  // k === 4: MSQ COA
  return buildQuestion(p, {
    topic: 'Pipeline Hazards & DMA',
    type: 'MSQ',
    prompt: 'Which of the following statements regarding CPU pipelining and I/O transfers are TRUE?',
    options: [
      { id: 'A', text: 'Operand forwarding (bypassing) can eliminate all RAW stalls caused by a load-use hazard in a classic 5-stage RISC pipeline.' },
      { id: 'B', text: 'Register renaming eliminates WAR (anti-dependency) and WAW (output dependency) hazards.' },
      { id: 'C', text: 'DMA (Direct Memory Access) reduces CPU intervention during bulk block transfers between I/O devices and main memory.' },
      { id: 'D', text: 'A write-back cache requires a dirty bit per cache line to track modified blocks.' },
    ],
    correctAnswer: ['B', 'C', 'D'],
    solution: 'Load-use hazards still require 1 bubble even with forwarding in a classic 5-stage pipeline because data is only ready after MEM (A is false). Register renaming removes false dependencies WAR/WAW (B). DMA offloads bulk data movement from CPU (C). Write-back caches use dirty bits to avoid writing unmodified blocks on eviction (D).',
    steps: [
      'A: False — Load produces data at end of MEM stage, whereas next instruction needs it at start of EX ⇒ 1 stall cycle unavoidable without scheduling.',
      'B, C, D: Standard true architectural principles.',
    ],
    keyConcept: 'Pipeline Hazards, Register Renaming, DMA, and Write-Back Cache Policies',
  });
}

function generateProgrammingDS(p: GenParams, rng: () => number): Question {
  const k = p.variant % 5;

  if (k === 0) {
    // C Recursion trace
    const n = pickInt(rng, 4, 8);
    const step = pickFrom(rng, [1, 2] as const);
    let sum = 0;
    for (let x = n; x > 0; x -= step) sum += x;
    const prompt = `What integer value does the following C function return when invoked as compute(${n})?`;
    const codeBlock = `int compute(int n) {\n    if (n <= 0) return 0;\n    return n + compute(n - ${step});\n}`;
    if (p.preferredType === 'NAT') {
      return buildQuestion(p, {
        topic: 'C Programming & Recursion',
        type: 'NAT',
        prompt,
        codeBlock,
        correctAnswer: { min: sum, max: sum, exact: sum },
        solution: `The recursive calls sum terms starting at ${n} decreasing by ${step} until ≤ 0, totaling ${sum}.`,
        steps: [
          `Trace recursive arguments from ${n} down by ${step} while > 0.`,
          `Add returned values: total = ${sum}.`,
        ],
        keyConcept: 'Linear Recursion Call Stack Evaluation',
      });
    }
    const mcq = makeMcqOptions(rng, `${sum}`, `Correct: Sum of recursive sequence = ${sum}.`, [
      { text: `${sum - n}`, reason: 'Incorrect: Omits the top-level term n.' },
      { text: `${sum + step}`, reason: 'Incorrect: Off-by-step base case error.' },
      { text: `${n * step}`, reason: 'Incorrect: Multiplies n and step instead of summing.' },
    ]);
    return buildQuestion(p, {
      topic: 'C Programming & Recursion',
      type: 'MCQ',
      prompt,
      codeBlock,
      ...mcq,
      solution: `Summing the sequence down by ${step} from ${n} gives ${sum}.`,
      steps: [`Trace compute(${n}) to base case 0 ⇒ returns ${sum}.`],
      keyConcept: 'Recursive Function Tracing in C',
    });
  }

  if (k === 1) {
    // Full Binary Tree leaf/internal node relationship
    const internal = pickInt(rng, 10, 45);
    const leaves = internal + 1;
    const total = 2 * internal + 1;
    const askTotal = p.variant % 2 === 0;
    const ans = askTotal ? total : leaves;
    const prompt = askTotal
      ? `A strict (full) binary tree (where every internal node has exactly 2 children) has ${internal} internal nodes. What is the TOTAL number of nodes in the tree?`
      : `A strict (full) binary tree (where every internal node has exactly 2 children) has ${internal} internal nodes. How many leaf nodes does it have?`;
    return buildQuestion(p, {
      topic: 'Trees & Binary Trees',
      type: 'NAT',
      prompt,
      correctAnswer: { min: ans, max: ans, exact: ans },
      solution: `In any full binary tree, L = I + 1 = ${leaves} leaves, and total nodes = I + L = 2I + 1 = ${total}.`,
      steps: [
        `For a full binary tree with I internal nodes: Leaf nodes L = I + 1 = ${leaves}.`,
        askTotal ? `Total nodes = I + L = ${internal} + ${leaves} = ${total}.` : `Therefore L = ${leaves}.`,
      ],
      keyConcept: 'Full Binary Tree Identity: L = I + 1 and N = 2I + 1',
    });
  }

  if (k === 2) {
    // Postfix expression evaluation
    const a = pickInt(rng, 2, 7);
    const b = pickInt(rng, 2, 6);
    const c = pickInt(rng, 1, 5);
    const d = pickInt(rng, 2, 4);
    const result = (a + b * c) * d;
    const expr = `${a} ${b} ${c} * + ${d} *`;
    const prompt = `Evaluate the following postfix (Reverse Polish Notation) expression using a stack: "${expr}"`;
    if (p.preferredType === 'NAT') {
      return buildQuestion(p, {
        topic: 'Stacks & Expression Evaluation',
        type: 'NAT',
        prompt,
        correctAnswer: { min: result, max: result, exact: result },
        solution: `Stack trace: push ${a}, ${b}, ${c} → '*' gives ${b * c} → '+' gives ${a + b * c} → push ${d} → '*' gives ${result}.`,
        steps: [
          `Read ${a}, ${b}, ${c} onto stack.`,
          `Apply '*': ${b} × ${c} = ${b * c}. Stack: [${a}, ${b * c}].`,
          `Apply '+': ${a} + ${b * c} = ${a + b * c}. Push ${d}.`,
          `Apply '*': ${a + b * c} × ${d} = ${result}.`,
        ],
        keyConcept: 'Stack-Based Postfix Expression Evaluation',
      });
    }
    const mcq = makeMcqOptions(rng, `${result}`, `Correct: (${a} + ${b}×${c}) × ${d} = ${result}.`, [
      { text: `${(a + b) * c * d}`, reason: 'Incorrect: Evaluates (a + b) before b * c.' },
      { text: `${a + b * c * d}`, reason: 'Incorrect: Does not multiply a by d.' },
      { text: `${result + d}`, reason: 'Incorrect: Arithmetic error in final multiplication.' },
    ]);
    return buildQuestion(p, {
      topic: 'Stacks & Expression Evaluation',
      type: 'MCQ',
      prompt,
      ...mcq,
      solution: `Postfix "${expr}" evaluates to (${a} + ${b}×${c}) × ${d} = ${result}.`,
      steps: [`Evaluate step-by-step on operand stack ⇒ ${result}.`],
      keyConcept: 'Postfix Stack Evaluation',
    });
  }

  if (k === 3) {
    // 2D Array Row-Major Address Calculation
    const rows = pickInt(rng, 6, 12);
    const cols = pickInt(rng, 8, 15);
    const base = pickFrom(rng, [1000, 2000, 4000] as const);
    const elemSize = pickFrom(rng, [4, 8] as const);
    const ri = pickInt(rng, 1, rows - 2);
    const ci = pickInt(rng, 1, cols - 2);
    const addr = base + (ri * cols + ci) * elemSize;
    const prompt = `A 2D array A[${rows}][${cols}] (0-indexed) is stored in row-major order starting at base address ${base}. If each element occupies ${elemSize} bytes, what is the memory address of A[${ri}][${ci}]?`;
    return buildQuestion(p, {
      topic: 'Arrays & Memory Layout',
      type: 'NAT',
      prompt,
      correctAnswer: { min: addr, max: addr, exact: addr },
      solution: `Row-major address = Base + (i × cols + j) × size = ${base} + (${ri} × ${cols} + ${ci}) × ${elemSize} = ${base} + ${(ri * cols + ci) * elemSize} = ${addr}.`,
      steps: [
        `Elements preceding A[${ri}][${ci}] in row-major order = ${ri} × ${cols} + ${ci} = ${ri * cols + ci}.`,
        `Byte offset = ${ri * cols + ci} × ${elemSize} = ${(ri * cols + ci) * elemSize}.`,
        `Address = ${base} + ${(ri * cols + ci) * elemSize} = ${addr}.`,
      ],
      keyConcept: 'Row-Major Address Calculation: Base + (i·N + j)·w',
    });
  }

  // k === 4: MSQ Data Structures
  return buildQuestion(p, {
    topic: 'Binary Search Trees & Heaps',
    type: 'MSQ',
    prompt: 'Which of the following statements about Binary Search Trees (BSTs) and Binary Heaps are ALWAYS TRUE?',
    options: [
      { id: 'A', text: 'Inorder traversal of any valid BST visits keys in non-decreasing sorted order.' },
      { id: 'B', text: 'Finding the minimum element in a binary max-heap with n elements requires Ω(n) time in the worst case.' },
      { id: 'C', text: 'Preorder and Postorder traversals uniquely determine any arbitrary binary tree with distinct keys.' },
      { id: 'D', text: 'A single circular linked list with a tail pointer supports O(1) enqueue and O(1) dequeue for a FIFO queue.' },
    ],
    correctAnswer: ['A', 'B', 'D'],
    solution: 'Inorder of a BST yields sorted order (A). In a max-heap, the minimum can be at any of the ceil(n/2) leaves ⇒ Ω(n) (B). Preorder+Postorder only uniquely identify FULL binary trees, not arbitrary binary trees (C is false). Circular linked list with tail pointer accesses both head (tail->next) and tail in O(1) (D).',
    steps: [
      'A: BST invariant left ≤ root ≤ right ensures sorted inorder traversal.',
      'B: Max-heap guarantees no ordering among leaves, requiring scanning all ceil(n/2) leaves.',
      'C: Counterexample — a 2-node tree with root A and single child B (left vs right) shares preorder AB and postorder BA.',
      'D: Tail pointer gives O(1) insertion at rear and O(1) deletion at tail->next (front).',
    ],
    keyConcept: 'BST Traversals, Heap Extremal Search, and Linked List Queue Complexity',
  });
}

function generateAlgorithms(p: GenParams, rng: () => number): Question {
  const k = p.variant % 5;

  if (k === 0) {
    // Master Theorem Recurrence
    const cases = [
      { a: 4, b: 2, f: 'n', ans: 'Θ(n²)', reason: 'n^(log_2 4) = n² dominates f(n) = n polynomially (Case 1).' },
      { a: 2, b: 2, f: 'n', ans: 'Θ(n log n)', reason: 'n^(log_2 2) = n matches f(n) = n (Case 2, k = 0).' },
      { a: 8, b: 2, f: 'n²', ans: 'Θ(n³)', reason: 'n^(log_2 8) = n³ dominates f(n) = n² polynomially (Case 1).' },
      { a: 4, b: 2, f: 'n²', ans: 'Θ(n² log n)', reason: 'n^(log_2 4) = n² matches f(n) = n² (Case 2, k = 0).' },
      { a: 2, b: 2, f: 'n²', ans: 'Θ(n²)', reason: 'f(n) = n² polynomially dominates n^(log_2 2) = n and satisfies regularity (Case 3).' },
      { a: 9, b: 3, f: 'n²', ans: 'Θ(n² log n)', reason: 'n^(log_3 9) = n² matches f(n) = n² (Case 2).' },
    ];
    const chosen = cases[p.variant % cases.length];
    const prompt = `Using the Master Theorem, what is the tight asymptotic solution to the recurrence T(n) = ${chosen.a}T(n/${chosen.b}) + ${chosen.f} with T(1) = 1?`;
    const distractors = [
      { text: 'Θ(n)', reason: 'Incorrect: Underestimates recursion tree work.' },
      { text: 'Θ(n log n)', reason: 'Incorrect: Does not match critical exponent comparison.' },
      { text: 'Θ(n²)', reason: 'Incorrect: Does not match Master Theorem case.' },
      { text: 'Θ(n² log n)', reason: 'Incorrect: Extra or missing log factor.' },
      { text: 'Θ(n³)', reason: 'Incorrect: Overestimates growth rate.' },
    ].filter((d) => d.text !== chosen.ans);
    const mcq = makeMcqOptions(rng, chosen.ans, `Correct: ${chosen.reason}`, distractors);
    return buildQuestion(p, {
      topic: 'Recurrences & Master Theorem',
      type: 'MCQ',
      prompt,
      ...mcq,
      solution: `${chosen.reason} Therefore T(n) = ${chosen.ans}.`,
      steps: [
        `Identify a = ${chosen.a}, b = ${chosen.b}, f(n) = ${chosen.f}.`,
        `Compare f(n) against n^(log_b a).`,
        `${chosen.reason} ⇒ T(n) = ${chosen.ans}.`,
      ],
      keyConcept: 'Master Theorem for Divide-and-Conquer Recurrences',
    });
  }

  if (k === 1) {
    // Fractional Knapsack Maximum Profit NAT
    const cap = pickFrom(rng, [20, 30, 40, 50] as const);
    const items = [
      { w: 10, v: 60 },
      { w: 20, v: 100 },
      { w: 30, v: 120 },
    ];
    let rem: number = cap;
    let profit = 0;
    for (const it of items) {
      if (rem >= it.w) {
        profit += it.v;
        rem -= it.w;
      } else if (rem > 0) {
        profit += (it.v / it.w) * rem;
        rem = 0;
      }
    }
    const prompt = `Three divisible items have (weight, profit) pairs: I1 = (10, 60), I2 = (20, 100), and I3 = (30, 120). What is the maximum total profit achievable for a Fractional Knapsack of capacity W = ${cap}?`;
    return buildQuestion(p, {
      topic: 'Greedy Algorithms',
      type: 'NAT',
      prompt,
      correctAnswer: { min: profit, max: profit, exact: profit },
      solution: `Profit-to-weight ratios are I1 = 6, I2 = 5, I3 = 4. Greedily filling capacity ${cap} in descending ratio order yields maximum profit = ${profit}.`,
      steps: [
        'Compute profit/weight ratios: I1 = 60/10 = 6, I2 = 100/20 = 5, I3 = 120/30 = 4.',
        `Pack greedily up to capacity W = ${cap}.`,
        `Total maximum profit = ${profit}.`,
      ],
      keyConcept: 'Fractional Knapsack Greedy Choice Property (Sort by v_i / w_i)',
    });
  }

  if (k === 2) {
    // Huffman Coding Average Bits / Total Bits
    const freqs = [
      [5, 9, 12, 13, 16, 45],
      [10, 15, 20, 25, 30],
      [5, 10, 15, 30, 40],
    ];
    const f = freqs[p.variant % freqs.length];
    // Compute exact Huffman weighted external path length using min-heap simulation
    const pq = [...f].sort((a, b) => a - b);
    let totalCost = 0;
    while (pq.length > 1) {
      const x = pq.shift()!;
      const y = pq.shift()!;
      totalCost += x + y;
      pq.push(x + y);
      pq.sort((a, b) => a - b);
    }
    const prompt = `Characters appear in a message with frequencies {${f.join(', ')}} (sum = ${f.reduce((a, b) => a + b, 0)}). What is the MINIMUM total number of bits required to encode the entire message using an optimal Huffman prefix code?`;
    return buildQuestion(p, {
      topic: 'Greedy Algorithms (Huffman Coding)',
      type: 'NAT',
      prompt,
      correctAnswer: { min: totalCost, max: totalCost, exact: totalCost },
      solution: `Repeatedly merging the two smallest frequencies sums internal node weights to ${totalCost} total bits.`,
      steps: [
        'Maintain a min-priority queue of symbol frequencies.',
        'At each step, extract the two minimum weights, add their sum to the total bit cost, and re-insert the sum.',
        `Sum of all internal node merges = ${totalCost} bits.`,
      ],
      keyConcept: 'Huffman Tree Optimal Encoding Cost = Sum of All Internal Node Weights',
    });
  }

  if (k === 3) {
    // Worst-case comparisons in Merge / Quick / Binary Search
    const n = pickFrom(rng, [16, 32, 64, 128, 256, 512, 1024] as const);
    const maxCmp = Math.floor(Math.log2(n)) + 1;
    const prompt = `In a sorted array of ${n} distinct elements, what is the maximum number of key comparisons required by standard Binary Search (one 3-way comparison per iteration) to determine whether a target key is present?`;
    return buildQuestion(p, {
      topic: 'Divide & Conquer (Searching)',
      type: 'NAT',
      prompt,
      correctAnswer: { min: maxCmp, max: maxCmp, exact: maxCmp },
      solution: `Worst-case binary search comparisons = floor(log2(${n})) + 1 = ${Math.floor(Math.log2(n))} + 1 = ${maxCmp}.`,
      steps: [
        `Binary search halves the search interval at each step.`,
        `Worst-case comparisons = floor(log2(n)) + 1 = ${Math.floor(Math.log2(n))} + 1 = ${maxCmp}.`,
      ],
      keyConcept: 'Binary Search Decision Tree Height = floor(log2 n) + 1',
    });
  }

  // k === 4: MSQ Algorithms
  return buildQuestion(p, {
    topic: 'Shortest Paths & NP-Completeness',
    type: 'MSQ',
    prompt: 'Which of the following statements about graph algorithms and complexity classes are TRUE?',
    options: [
      { id: 'A', text: 'Dijkstra’s algorithm with a binary heap runs in O((V + E) log V) time for graphs with non-negative edge weights.' },
      { id: 'B', text: 'Bellman-Ford algorithm can detect negative-weight cycles reachable from the source vertex.' },
      { id: 'C', text: 'Every problem in NP can be solved in polynomial time if P = NP.' },
      { id: 'D', text: 'Dijkstra’s algorithm always computes correct shortest paths when negative edge weights exist (even without negative cycles).' },
    ],
    correctAnswer: ['A', 'B', 'C'],
    solution: 'Dijkstra’s binary heap complexity is O((V+E) log V) for non-negative weights (A). Bellman-Ford detects reachable negative cycles on the V-th relaxation pass (B). If P = NP, every NP problem has a polynomial-time algorithm (C). Dijkstra fails on negative edges even without cycles (D is false).',
    steps: [
      'A, B, C are foundational theorems in CLRS.',
      'D is false because greedy extraction of minimum tentative distance breaks when a future negative edge reduces a finalized vertex distance.',
    ],
    keyConcept: 'Shortest Path Algorithms & P vs NP',
  });
}

function generateTOC(p: GenParams, rng: () => number): Question {
  const k = p.variant % 4;

  if (k === 0) {
    // Minimal DFA for strings divisible by m or length mod m
    const m = pickInt(rng, 3, 9);
    const rem = pickInt(rng, 0, m - 1);
    const prompt = `What is the minimum number of states in a Deterministic Finite Automaton (DFA) over Σ = {0, 1} that accepts all binary strings whose unsigned integer value is congruent to ${rem} modulo ${m} (treating ε as 0)?`;
    return buildQuestion(p, {
      topic: 'Finite Automata',
      type: 'NAT',
      prompt,
      correctAnswer: { min: m, max: m, exact: m },
      solution: `Each residue class r ∈ {0, 1, ..., ${m - 1}} modulo ${m} is pairwise distinguishable (by appending appropriate binary suffixes), requiring exactly ${m} states.`,
      steps: [
        `Transition function δ(r, b) = (2r + b) mod ${m} for r ∈ {0, ..., ${m - 1}}.`,
        `All ${m} residue states are reachable and pairwise distinguishable.`,
        `Minimum DFA state count = ${m}.`,
      ],
      keyConcept: 'Modular Arithmetic DFA State Minimization',
    });
  }

  if (k === 1) {
    // Chomsky Hierarchy classification
    const langs = [
      { expr: 'L = { a^n b^n | n ≥ 0 }', ans: 'Context-Free but not Regular', reason: 'Requires unbounded stack counting; fails Pumping Lemma for regular languages.' },
      { expr: 'L = { a^n b^n c^n | n ≥ 0 }', ans: 'Context-Sensitive but not Context-Free', reason: 'Requires matching three unbounded counts; fails Pumping Lemma for CFLs.' },
      { expr: 'L = { w ∈ {0,1}* | w has an even number of 0s and odd number of 1s }', ans: 'Regular', reason: 'Recognized by a 4-state DFA tracking parities of 0s and 1s.' },
      { expr: 'L = { w w^R | w ∈ {a, b}* }', ans: 'Context-Free but not Regular', reason: 'Even-length palindromes are accepted by a non-deterministic PDA but not any DFA.' },
    ];
    const chosen = langs[p.variant % langs.length];
    const prompt = `Classify the language ${chosen.expr} into the TIGHTEST (most restrictive) class in the Chomsky Hierarchy:`;
    const allChoices = [
      'Regular',
      'Context-Free but not Regular',
      'Context-Sensitive but not Context-Free',
      'Recursively Enumerable but not Recursive',
    ];
    const mcq = makeMcqOptions(
      rng,
      chosen.ans,
      `Correct: ${chosen.reason}`,
      allChoices
        .filter((c) => c !== chosen.ans)
        .map((c) => ({ text: c, reason: `Incorrect: Does not represent the tightest Chomsky class for ${chosen.expr}.` }))
    );
    return buildQuestion(p, {
      topic: 'Chomsky Hierarchy & Languages',
      type: 'MCQ',
      prompt,
      ...mcq,
      solution: `${chosen.reason} Thus the tightest class is ${chosen.ans}.`,
      steps: [`Test against DFA, PDA, and LBA capabilities.`, `Tightest class: ${chosen.ans}.`],
      keyConcept: 'Chomsky Hierarchy: Regular ⊂ DCFL ⊂ CFL ⊂ CSL ⊂ Recursive ⊂ RE',
    });
  }

  if (k === 2) {
    // Closure properties MSQ
    return buildQuestion(p, {
      topic: 'Closure Properties',
      type: 'MSQ',
      prompt: 'Which of the following closure properties hold for the class of Context-Free Languages (CFLs)?',
      options: [
        { id: 'A', text: 'Closed under Union' },
        { id: 'B', text: 'Closed under Intersection with a Regular Language' },
        { id: 'C', text: 'Closed under Complement' },
        { id: 'D', text: 'Closed under Kleene Star (*)' },
      ],
      correctAnswer: ['A', 'B', 'D'],
      solution: 'CFLs are closed under Union (A), Concatenation, Kleene Star (D), and Intersection with Regular Languages (B). CFLs are NOT closed under general intersection or complement (C is false).',
      steps: [
        'Union & Kleene Star: Simple CFG start-symbol constructions.',
        'Intersection with Regular: Product construction of PDA and DFA.',
        'Complement: Not closed (since union + complement would imply intersection closure, contradicting {a^n b^n c^n} = {a^n b^n c^*} ∩ {a^* b^n c^n}).',
      ],
      keyConcept: 'CFL Closure Table: Closed under {∪, ·, *, ∩ Regular}, Not Closed under {∩, Complement}',
    });
  }

  // k === 3: Strings of exact length or pumping length
  const sigma = pickInt(rng, 2, 4);
  const len = pickInt(rng, 3, 5);
  const count = Math.pow(sigma, len);
  const prompt = `Over an alphabet Σ of size |Σ| = ${sigma}, how many distinct strings of length exactly ${len} exist in Σ*?`;
  return buildQuestion(p, {
    topic: 'Formal Languages Fundamentals',
    type: 'NAT',
    prompt,
    correctAnswer: { min: count, max: count, exact: count },
    solution: `Each of the ${len} positions can independently choose any of ${sigma} symbols ⇒ ${sigma}^${len} = ${count}.`,
    steps: [`|Σ^${len}| = |Σ|^${len} = ${sigma}^${len} = ${count}.`],
    keyConcept: 'Alphabet String Enumeration: |Σ^k| = |Σ|^k',
  });
}

function generateCompilerDesign(p: GenParams, rng: () => number): Question {
  const k = p.variant % 4;

  if (k === 0) {
    // Tokens count in C statement
    const snippets = [
      { code: 'int x = a + b * 2;', count: 9, tokens: 'int, x, =, a, +, b, *, 2, ;' },
      { code: 'if (x >= 10) return x++;', count: 10, tokens: 'if, (, x, >=, 10, ), return, x, ++, ;' },
      { code: 'printf("GATE=%d", val);', count: 7, tokens: 'printf, (, "GATE=%d", ,, val, ), ;' },
      { code: 'for (i = 0; i < n; i++) sum += i;', count: 17, tokens: 'for, (, i, =, 0, ;, i, <, n, ;, i, ++, ), sum, +=, i, ;' },
    ];
    const chosen = snippets[p.variant % snippets.length];
    const prompt = `How many lexical tokens are generated by a standard C lexical analyzer for the following single line of C code?`;
    return buildQuestion(p, {
      topic: 'Lexical Analysis',
      type: 'NAT',
      prompt,
      codeBlock: chosen.code,
      correctAnswer: { min: chosen.count, max: chosen.count, exact: chosen.count },
      solution: `The exact token sequence is: ${chosen.tokens} — a total of ${chosen.count} tokens (maximal munch combines multi-character operators like >=, ++, += into single tokens).`,
      steps: [
        'Apply maximal munch rule (longest match) to scan left-to-right.',
        `Tokens: [${chosen.tokens}].`,
        `Total token count = ${chosen.count}.`,
      ],
      keyConcept: 'Lexical Analysis & Maximal Munch Tokenization',
    });
  }

  if (k === 1) {
    // FIRST and FOLLOW / LL(1) Parsing
    const grammars = [
      {
        prompt: 'Consider the grammar S → aAb | c, A → d | ε. Which terminals belong to FOLLOW(A)?',
        ans: '{ b }',
        dist: [
          { text: '{ b, $ }', reason: 'Incorrect: A never appears at the rightmost end of S.' },
          { text: '{ d, b }', reason: 'Incorrect: d belongs to FIRST(A), not FOLLOW(A).' },
          { text: '{ d, ε }', reason: 'Incorrect: ε can never appear in any FOLLOW set.' },
        ],
        solution: 'In production S → aAb, terminal b immediately follows A. No other production contains A on the RHS. Hence FOLLOW(A) = { b }.',
      },
      {
        prompt: 'A context-free grammar with left recursion (e.g., E → E + T | T) CANNOT be parsed directly by which parser?',
        ans: 'LL(1) Top-Down Predictive Parser',
        dist: [
          { text: 'SLR(1) Parser', reason: 'Incorrect: Bottom-up LR parsers handle left recursion naturally.' },
          { text: 'LALR(1) Parser', reason: 'Incorrect: LALR(1) supports left-recursive grammars.' },
          { text: 'CLR(1) Parser', reason: 'Incorrect: CLR(1) handles left-recursive grammars without issue.' },
        ],
        solution: 'Left-recursive grammars cause infinite recursion in LL(k) top-down predictive parsers, whereas LR bottom-up parsers handle left recursion directly and efficiently.',
      },
    ];
    const chosen = grammars[p.variant % grammars.length];
    const mcq = makeMcqOptions(rng, chosen.ans, `Correct: ${chosen.solution}`, chosen.dist);
    return buildQuestion(p, {
      topic: 'Syntax Analysis (LL & LR Parsing)',
      type: 'MCQ',
      prompt: chosen.prompt,
      ...mcq,
      solution: chosen.solution,
      steps: [chosen.solution],
      keyConcept: 'FIRST/FOLLOW Sets & Top-Down vs Bottom-Up Parsing Capabilities',
    });
  }

  if (k === 2) {
    // Basic Blocks & Control Flow Graph
    const leaders = pickInt(rng, 3, 8);
    const prompt = `During intermediate code optimization, three-address code of a function is analyzed and exactly ${leaders} leader instructions are identified (the first instruction, targets of conditional/unconditional jumps, and instructions immediately following jumps). How many Basic Blocks exist in the resulting Control Flow Graph (CFG)?`;
    return buildQuestion(p, {
      topic: 'Code Optimization & Basic Blocks',
      type: 'NAT',
      prompt,
      correctAnswer: { min: leaders, max: leaders, exact: leaders },
      solution: `By definition, every leader begins a distinct basic block extending up to (but not including) the next leader. Therefore the number of basic blocks equals the number of leaders = ${leaders}.`,
      steps: ['Each leader uniquely initiates exactly one basic block.', `Number of basic blocks = ${leaders}.`],
      keyConcept: 'Basic Block Partitioning via Leader Identification',
    });
  }

  // k === 3: MSQ Compiler Design
  return buildQuestion(p, {
    topic: 'Syntax-Directed Translation & Runtime',
    type: 'MSQ',
    prompt: 'Which of the following statements about Syntax-Directed Definitions (SDDs) and compiler optimizations are TRUE?',
    options: [
      { id: 'A', text: 'Every S-attributed SDD is also an L-attributed SDD.' },
      { id: 'B', text: 'An S-attributed SDD uses only synthesized attributes and can be evaluated bottom-up during LR parsing.' },
      { id: 'C', text: 'Dead-code elimination removes statements whose computed values are never used along any subsequent execution path.' },
      { id: 'D', text: 'Static Single Assignment (SSA) form allows a variable name to be assigned multiple times inside the same basic block.' },
    ],
    correctAnswer: ['A', 'B', 'C'],
    solution: 'S-attributed SDDs use strictly synthesized attributes (B), which is a special case of L-attributed SDDs (A). Dead-code elimination removes unreachable or unused assignments (C). SSA mandates every variable is assigned EXACTLY ONCE statically (D is false).',
    steps: [
      'A & B: S-attributed ⊂ L-attributed; synthesized attributes align with bottom-up reductions.',
      'C: Standard definition of dead-code elimination.',
      'D: False — SSA requires single static definition per variable version using φ-functions at join points.',
    ],
    keyConcept: 'S-Attributed vs L-Attributed SDDs, SSA Form, and Code Optimization',
  });
}

function generateOS(p: GenParams, rng: () => number): Question {
  const k = p.variant % 5;

  if (k === 0) {
    // TLB Effective Memory Access Time
    const hitPct = pickFrom(rng, [80, 85, 90, 95] as const);
    const tlb = pickFrom(rng, [10, 15, 20] as const);
    const mem = pickFrom(rng, [80, 100, 120, 150] as const);
    const h = hitPct / 100;
    const emat = Math.round((h * (tlb + mem) + (1 - h) * (tlb + 2 * mem)) * 100) / 100;
    const prompt = `A demand-paged virtual memory system (single-level page table in RAM, zero page faults) has a TLB access time of ${tlb} ns, main memory access time of ${mem} ns, and TLB hit ratio of ${hitPct}%. Calculate the Effective Memory Access Time (EMAT) in nanoseconds.`;
    return buildQuestion(p, {
      topic: 'Virtual Memory & TLB',
      type: 'NAT',
      prompt,
      correctAnswer: { min: emat - 0.1, max: emat + 0.1, exact: emat },
      solution: `EMAT = ${h}×(${tlb}+${mem}) + ${(1 - h).toFixed(2)}×(${tlb}+${2 * mem}) = ${emat} ns.`,
      steps: [
        `TLB Hit cost = ${tlb} + ${mem} = ${tlb + mem} ns (probability ${h}).`,
        `TLB Miss cost = ${tlb} + 2×${mem} = ${tlb + 2 * mem} ns (probability ${(1 - h).toFixed(2)}).`,
        `EMAT = ${emat} ns.`,
      ],
      keyConcept: 'TLB EMAT = t_TLB + (2 - h)·t_MEM',
    });
  }

  if (k === 1) {
    // Multi-level Page Table Entry Count
    const vaBits = pickFrom(rng, [32, 36, 40, 48] as const);
    const pageKB = pickFrom(rng, [4, 8, 16] as const);
    const offsetBits = 10 + Math.round(Math.log2(pageKB));
    const pteBytes = pickFrom(rng, [4, 8] as const);
    const entriesPerPageBits = offsetBits - Math.round(Math.log2(pteBytes));
    const vpnBits = vaBits - offsetBits;
    const levels = Math.ceil(vpnBits / entriesPerPageBits);
    const prompt = `A processor uses a ${vaBits}-bit virtual address space, ${pageKB} KB page size, and ${pteBytes}-byte page table entries. If every page table fits within a single page frame, what is the minimum number of page table levels needed?`;
    return buildQuestion(p, {
      topic: 'Paging & Page Tables',
      type: 'NAT',
      prompt,
      correctAnswer: { min: levels, max: levels, exact: levels },
      solution: `Offset = ${offsetBits} bits ⇒ VPN = ${vpnBits} bits. Each page holds ${pageKB}KB / ${pteBytes}B = 2^${entriesPerPageBits} entries. Levels = ceil(${vpnBits} / ${entriesPerPageBits}) = ${levels}.`,
      steps: [
        `Page offset bits = log2(${pageKB} KB) = ${offsetBits}.`,
        `VPN bits = ${vaBits} − ${offsetBits} = ${vpnBits}.`,
        `Bits indexed per level = ${offsetBits} − log2(${pteBytes}) = ${entriesPerPageBits}.`,
        `Levels = ceil(${vpnBits} / ${entriesPerPageBits}) = ${levels}.`,
      ],
      keyConcept: 'Multi-Level Paging Depth Calculation',
    });
  }

  if (k === 2) {
    // Banker's Algorithm / Deadlock-free Minimum Resources
    const procs = pickInt(rng, 3, 7);
    const maxNeed = pickInt(rng, 3, 6);
    const minRes = procs * (maxNeed - 1) + 1;
    const prompt = `A system has ${procs} concurrent processes, each requiring at most ${maxNeed} identical instances of resource type R to complete. What is the MINIMUM number of instances of R required to guarantee that the system can NEVER enter a deadlock?`;
    if (p.preferredType === 'NAT') {
      return buildQuestion(p, {
        topic: 'Deadlocks',
        type: 'NAT',
        prompt,
        correctAnswer: { min: minRes, max: minRes, exact: minRes },
        solution: `Worst-case deadlock holds (${maxNeed} - 1) instances per process = ${procs} × ${maxNeed - 1} = ${procs * (maxNeed - 1)}. Adding 1 more instance guarantees at least one process finishes ⇒ ${minRes}.`,
        steps: [
          `Maximum resources that can still deadlock = n × (k - 1) = ${procs} × ${maxNeed - 1} = ${minRes - 1}.`,
          `Add 1 to guarantee deadlock freedom: ${minRes - 1} + 1 = ${minRes}.`,
        ],
        keyConcept: 'Pigeonhole Principle for Deadlock-Free Resource Allocation: R_min = Σ(M_i - 1) + 1',
      });
    }
    const mcq = makeMcqOptions(rng, `${minRes}`, `Correct: ${procs} × (${maxNeed} - 1) + 1 = ${minRes}.`, [
      { text: `${minRes - 1}`, reason: 'Incorrect: With this count, all processes can each hold maxNeed-1 and deadlock.' },
      { text: `${procs * maxNeed}`, reason: 'Incorrect: Sufficient, but strictly larger than the minimum required.' },
      { text: `${procs + maxNeed}`, reason: 'Incorrect: Does not account for per-process holdings.' },
    ]);
    return buildQuestion(p, {
      topic: 'Deadlocks',
      type: 'MCQ',
      prompt,
      ...mcq,
      solution: `Minimum resources = ${procs} × (${maxNeed} - 1) + 1 = ${minRes}.`,
      steps: [`R_min = ${procs} × ${maxNeed - 1} + 1 = ${minRes}.`],
      keyConcept: 'Deadlock-Free Resource Allocation Bound',
    });
  }

  if (k === 3) {
    // Semaphores Counting Value
    const init = pickInt(rng, 8, 20);
    const pOps = pickInt(rng, 10, 22);
    const vOps = pickInt(rng, 5, 16);
    const finalVal = init - pOps + vOps;
    const prompt = `A counting semaphore S is initialized to ${init}. Subsequently, ${pOps} wait (P) operations and ${vOps} signal (V) operations are completed on S (assuming enough V operations occur whenever needed so all operations complete). What is the final value of S?`;
    return buildQuestion(p, {
      topic: 'Process Synchronization',
      type: 'NAT',
      prompt,
      correctAnswer: { min: finalVal, max: finalVal, exact: finalVal },
      solution: `Each P decrements S by 1 and each V increments S by 1. Final S = ${init} - ${pOps} + ${vOps} = ${finalVal}.`,
      steps: [
        `S_final = S_initial − (# of P) + (# of V).`,
        `S_final = ${init} − ${pOps} + ${vOps} = ${finalVal}.`,
      ],
      keyConcept: 'Counting Semaphore Invariant: S = S_0 - P + V',
    });
  }

  // k === 4: MSQ OS
  return buildQuestion(p, {
    topic: 'Processes, Threads & Scheduling',
    type: 'MSQ',
    prompt: 'Which of the following resources are SHARED among user-level or kernel-level threads belonging to the SAME process?',
    options: [
      { id: 'A', text: 'Heap memory and global/static variables' },
      { id: 'B', text: 'Open file descriptors' },
      { id: 'C', text: 'CPU register set and Program Counter (PC)' },
      { id: 'D', text: 'Address space code (text) segment' },
    ],
    correctAnswer: ['A', 'B', 'D'],
    solution: 'Threads within a process share the code segment (D), data/heap (A), and open file descriptors (B), while each thread maintains its own private stack, register state, and Program Counter (C is false).',
    steps: [
      'Shared across sibling threads: Text, Data, Heap, Open files, Signals.',
      'Private per thread: Stack, Registers, Program Counter, Thread ID.',
    ],
    keyConcept: 'Thread Context vs. Process Address Space Sharing',
  });
}

function generateDBMS(p: GenParams, rng: () => number): Question {
  const k = p.variant % 4;

  if (k === 0) {
    // B+ Tree Internal Node Order
    const block = pickFrom(rng, [512, 1024, 2048, 4096] as const);
    const keySize = pickFrom(rng, [8, 10, 12, 16] as const);
    const ptrSize = pickFrom(rng, [4, 6, 8] as const);
    const order = Math.floor((block + keySize) / (keySize + ptrSize));
    const prompt = `A B+ tree internal (non-leaf) node fits inside a ${block}-byte disk block. Each search key is ${keySize} bytes and each block pointer is ${ptrSize} bytes. What is the maximum order p (maximum number of block pointers) of an internal node?`;
    return buildQuestion(p, {
      topic: 'B+ Trees & Indexing',
      type: 'NAT',
      prompt,
      correctAnswer: { min: order, max: order, exact: order },
      solution: `p·${ptrSize} + (p - 1)·${keySize} ≤ ${block} ⇒ p·${keySize + ptrSize} ≤ ${block + keySize} ⇒ p = floor(${block + keySize} / ${keySize + ptrSize}) = ${order}.`,
      steps: [
        `Internal node capacity constraint: p·P + (p − 1)·K ≤ B.`,
        `${ptrSize}p + ${keySize}(p − 1) ≤ ${block} ⇒ ${keySize + ptrSize}p ≤ ${block + keySize}.`,
        `p = floor(${block + keySize} / ${keySize + ptrSize}) = ${order}.`,
      ],
      keyConcept: 'B+ Tree Internal Node Order Formula: p = floor((B + K) / (P + K))',
    });
  }

  if (k === 1) {
    // Relational Algebra & SQL Join Cardinality
    const nR = pickInt(rng, 5, 12);
    const nS = pickInt(rng, 4, 10);
    const prod = nR * nS;
    const prompt = `Relation R has ${nR} tuples and Relation S has ${nS} tuples, with no common attribute names. How many tuples are returned by the natural join (R ⋈ S)?`;
    if (p.preferredType === 'NAT') {
      return buildQuestion(p, {
        topic: 'Relational Algebra',
        type: 'NAT',
        prompt,
        correctAnswer: { min: prod, max: prod, exact: prod },
        solution: `When R and S share no common attributes, Natural Join reduces to the Cartesian Product R × S, yielding ${nR} × ${nS} = ${prod} tuples.`,
        steps: [
          'Natural join matches tuples on all common attributes.',
          'With zero common attributes, every pair (r, s) matches vacuously ⇒ Cartesian product.',
          `Total tuples = ${nR} × ${nS} = ${prod}.`,
        ],
        keyConcept: 'Natural Join with Disjoint Schemas Equals Cartesian Product',
      });
    }
    const mcq = makeMcqOptions(rng, `${prod}`, `Correct: Disjoint schemas make R ⋈ S = R × S with ${prod} tuples.`, [
      { text: '0', reason: 'Incorrect: Empty join condition evaluates to true, not false.' },
      { text: `${Math.min(nR, nS)}`, reason: 'Incorrect: Applies only when joining on a foreign key with matching primary keys.' },
      { text: `${nR + nS}`, reason: 'Incorrect: Adds tuple counts instead of multiplying.' },
    ]);
    return buildQuestion(p, {
      topic: 'Relational Algebra',
      type: 'MCQ',
      prompt,
      ...mcq,
      solution: `Disjoint schemas turn natural join into R × S, producing ${prod} tuples.`,
      steps: [`|R ⋈ S| = |R × S| = ${nR} × ${nS} = ${prod}.`],
      keyConcept: 'Natural Join Semantics',
    });
  }

  if (k === 2) {
    // Normalization & Lossless Join
    const scenarios = [
      {
        prompt: 'A relation R(A, B, C, D) is decomposed into R1(A, B, C) and R2(C, D). Which functional dependency is SUFFICIENT to guarantee that this decomposition is lossless-join?',
        ans: 'C → D',
        dist: [
          { text: 'A → B', reason: 'Incorrect: A is not the common attribute (R1 ∩ R2 = {C}).' },
          { text: 'D → C', reason: 'Incorrect: Requires C to be a superkey of R1 or R2, not D → C.' },
          { text: 'B → A', reason: 'Incorrect: Does not involve the intersection attribute C.' },
        ],
        solution: 'For binary decomposition (R1, R2), lossless-join holds iff (R1 ∩ R2) → R1 OR (R1 ∩ R2) → R2. Here R1 ∩ R2 = {C}, so C → D makes C a superkey of R2(C, D), guaranteeing a lossless join.',
      },
      {
        prompt: 'Which isolation anomaly in SQL transactions occurs when a transaction re-executes a range query (e.g., WHERE salary > 50000) and sees newly inserted rows committed by another concurrent transaction?',
        ans: 'Phantom Read',
        dist: [
          { text: 'Dirty Read', reason: 'Incorrect: Dirty read involves reading uncommitted modifications.' },
          { text: 'Lost Update', reason: 'Incorrect: Lost update involves two transactions overwriting the same row.' },
          { text: 'Write Skew', reason: 'Incorrect: Write skew is a disjoint-write snapshot anomaly, not range-query row appearance.' },
        ],
        solution: 'New rows appearing in repeated range predicates due to concurrent committed inserts constitute a Phantom Read, prevented by SERIALIZABLE isolation.',
      },
    ];
    const chosen = scenarios[p.variant % scenarios.length];
    const mcq = makeMcqOptions(rng, chosen.ans, `Correct: ${chosen.solution}`, chosen.dist);
    return buildQuestion(p, {
      topic: 'Normalization & Transactions',
      type: 'MCQ',
      prompt: chosen.prompt,
      ...mcq,
      solution: chosen.solution,
      steps: [chosen.solution],
      keyConcept: 'Lossless Decomposition & SQL Isolation Anomalies',
    });
  }

  // k === 3: MSQ DBMS
  return buildQuestion(p, {
    topic: 'Concurrency Control & Normal Forms',
    type: 'MSQ',
    prompt: 'Which of the following statements about Relational Database Design and Concurrency Control are ALWAYS TRUE?',
    options: [
      { id: 'A', text: 'Every relation in BCNF is guaranteed to be in 3NF.' },
      { id: 'B', text: 'Every relation can be decomposed into BCNF such that the decomposition is ALWAYS both lossless-join and dependency-preserving.' },
      { id: 'C', text: 'Strict Two-Phase Locking (Strict 2PL) guarantees both conflict serializability and cascadeless schedules.' },
      { id: 'D', text: 'Every conflict-serializable schedule is also view-serializable.' },
    ],
    correctAnswer: ['A', 'C', 'D'],
    solution: 'BCNF ⊂ 3NF (A). BCNF guarantees lossless-join decomposition but NOT always dependency preservation (B is false; 3NF guarantees both). Strict 2PL ensures conflict serializability and strictness/cascadelessness (C). Conflict serializable ⊂ View serializable (D).',
    steps: [
      'A: BCNF is strictly stronger than 3NF.',
      'B: Counterexample R(A,B,C) with {AB→C, C→B} has no dependency-preserving BCNF decomposition.',
      'C & D: Standard database concurrency theorems.',
    ],
    keyConcept: 'Normal Form Hierarchy & Serializability Inclusions',
  });
}

function generateNetworks(p: GenParams, rng: () => number): Question {
  const k = p.variant % 5;

  if (k === 0) {
    // CIDR Subnetting Usable Hosts
    const prefix = pickFrom(rng, [20, 21, 22, 23, 24] as const);
    const subBits = pickFrom(rng, [1, 2, 3] as const);
    const subnets = Math.pow(2, subBits);
    const hostBits = 32 - (prefix + subBits);
    const usable = Math.pow(2, hostBits) - 2;
    const prompt = `A network block 172.16.0.0/${prefix} is partitioned into ${subnets} equal-sized subnets. How many usable host IPv4 addresses are available in each subnet?`;
    return buildQuestion(p, {
      topic: 'IPv4 Addressing & CIDR',
      type: 'NAT',
      prompt,
      correctAnswer: { min: usable, max: usable, exact: usable },
      solution: `Borrowing log2(${subnets}) = ${subBits} bits yields /${prefix + subBits} subnets with ${hostBits} host bits each. Usable hosts = 2^${hostBits} - 2 = ${usable}.`,
      steps: [
        `New prefix length = ${prefix} + ${subBits} = /${prefix + subBits}.`,
        `Host bits = 32 − ${prefix + subBits} = ${hostBits}.`,
        `Usable hosts = 2^${hostBits} − 2 = ${usable}.`,
      ],
      keyConcept: 'CIDR Subnet Host Count = 2^(32 - newPrefix) - 2',
    });
  }

  if (k === 1) {
    // Stop-and-Wait / Sliding Window Efficiency
    const tt = pickFrom(rng, [1, 2, 4] as const);
    const tp = pickFrom(rng, [2, 4, 6, 8, 10] as const);
    const a = tp / tt;
    const minWin = Math.ceil(1 + 2 * a);
    const prompt = `A full-duplex link has a frame transmission delay T_t = ${tt} ms and a one-way propagation delay T_p = ${tp} ms (neglecting ACK transmission time). What is the MINIMUM sender window size (in frames) needed for Go-Back-N or Selective Repeat to achieve 100% channel utilization?`;
    return buildQuestion(p, {
      topic: 'Data Link Layer (ARQ Protocols)',
      type: 'NAT',
      prompt,
      correctAnswer: { min: minWin, max: minWin, exact: minWin },
      solution: `Propagation-to-transmission ratio a = T_p / T_t = ${tp}/${tt} = ${a}. 100% utilization requires W ≥ 1 + 2a = 1 + ${2 * a} = ${minWin}.`,
      steps: [
        `a = T_p / T_t = ${tp} / ${tt} = ${a}.`,
        `Full utilization threshold: W = ceil(1 + 2a) = ${minWin}.`,
      ],
      keyConcept: 'Optimal Sliding Window Size: W ≥ 1 + 2(T_p / T_t)',
    });
  }

  if (k === 2) {
    // IPv4 Fragmentation count
    const datagram = pickFrom(rng, [2400, 3000, 4000, 5000] as const);
    const mtu = pickFrom(rng, [620, 1020, 1500] as const);
    const header = 20;
    const payload = datagram - header;
    const maxDataPerFrag = Math.floor((mtu - header) / 8) * 8;
    const frags = Math.ceil(payload / maxDataPerFrag);
    const prompt = `An IPv4 datagram of total length ${datagram} bytes (including a 20-byte IP header with no options) arrives at a router whose outgoing link has an MTU of ${mtu} bytes. Into how many IPv4 fragments will the datagram be split?`;
    return buildQuestion(p, {
      topic: 'Network Layer (IPv4 Fragmentation)',
      type: 'NAT',
      prompt,
      correctAnswer: { min: frags, max: frags, exact: frags },
      solution: `Payload = ${datagram} - 20 = ${payload} bytes. Max payload per fragment (multiple of 8 bytes) = floor((${mtu} - 20) / 8) × 8 = ${maxDataPerFrag} bytes. Fragments = ceil(${payload} / ${maxDataPerFrag}) = ${frags}.`,
      steps: [
        `Original IP payload = ${datagram} − 20 = ${payload} bytes.`,
        `Max payload per fragment must be a multiple of 8 bytes ≤ ${mtu - header} ⇒ ${maxDataPerFrag} bytes.`,
        `Number of fragments = ceil(${payload} / ${maxDataPerFrag}) = ${frags}.`,
      ],
      keyConcept: 'IPv4 Fragmentation: Fragment payload must be a multiple of 8 bytes',
    });
  }

  if (k === 3) {
    // CSMA/CD Minimum Frame Size
    const bwMbps = pickFrom(rng, [10, 100] as const);
    const propUs = pickFrom(rng, [10, 20, 25, 50] as const);
    // Min frame bits = 2 * Tp * BW
    const minBits = 2 * propUs * bwMbps;
    const minBytes = minBits / 8;
    const prompt = `A CSMA/CD LAN operates at ${bwMbps} Mbps with a maximum one-way propagation delay of ${propUs} microseconds. What is the MINIMUM frame size (in BYTES) required to reliably detect collisions?`;
    return buildQuestion(p, {
      topic: 'MAC Sublayer (CSMA/CD)',
      type: 'NAT',
      prompt,
      correctAnswer: { min: minBytes, max: minBytes, exact: minBytes },
      solution: `Collision detection requires T_t ≥ 2·T_p ⇒ L_min = 2 × (${propUs}×10^-6 s) × (${bwMbps}×10^6 bps) = ${minBits} bits = ${minBytes} bytes.`,
      steps: [
        `Condition: L / BW ≥ 2 · T_p.`,
        `L_min = 2 × ${propUs} μs × ${bwMbps} Mbps = ${minBits} bits.`,
        `Convert to bytes: ${minBits} / 8 = ${minBytes} bytes.`,
      ],
      keyConcept: 'CSMA/CD Minimum Frame Length: L ≥ 2 · T_p · Bandwidth',
    });
  }

  // k === 4: MSQ Computer Networks
  return buildQuestion(p, {
    topic: 'TCP, UDP & Application Protocols',
    type: 'MSQ',
    prompt: 'Which of the following statements about Internet transport and application layer protocols are TRUE?',
    options: [
      { id: 'A', text: 'TCP uses a 3-way handshake (SYN, SYN-ACK, ACK) for connection establishment.' },
      { id: 'B', text: 'UDP provides congestion control and guaranteed in-order packet delivery.' },
      { id: 'C', text: 'DNS queries typically use UDP port 53 for standard lookups and TCP port 53 for zone transfers or large responses.' },
      { id: 'D', text: 'HTTP/1.1 uses persistent TCP connections by default.' },
    ],
    correctAnswer: ['A', 'C', 'D'],
    solution: 'TCP uses SYN/SYN-ACK/ACK handshake (A). UDP is connectionless with no congestion control or ordering guarantees (B is false). DNS uses UDP/TCP 53 (C), and HTTP/1.1 defaults to keep-alive persistent connections (D).',
    steps: [
      'A, C, D are standard RFC specifications for TCP, DNS, and HTTP/1.1.',
      'B is false: UDP is best-effort and stateless.',
    ],
    keyConcept: 'Transport & Application Layer Protocol Characteristics',
  });
}

function generateGeneralAptitude(p: GenParams, rng: () => number): Question {
  const k = p.variant % 5;

  if (k === 0) {
    // Percentage / Successive Profit & Loss
    const inc = pickFrom(rng, [10, 20, 25, 30] as const);
    const dec = pickFrom(rng, [10, 20, 25] as const);
    const net = Math.round((inc - dec - (inc * dec) / 100) * 100) / 100;
    const prompt = `The price of a workstation is first increased by ${inc}% and subsequently discounted by ${dec}%. What is the net percentage change in price? (Enter negative value for decrease, e.g. -4)`;
    if (p.preferredType === 'NAT') {
      return buildQuestion(p, {
        topic: 'Quantitative Aptitude (Percentages)',
        type: 'NAT',
        prompt,
        correctAnswer: { min: net - 0.05, max: net + 0.05, exact: net },
        solution: `Successive percentage change = +${inc} - ${dec} - (${inc}×${dec})/100 = ${net}%.`,
        steps: [
          `Start with base 100: after +${inc}% → ${100 + inc}.`,
          `After -${dec}% discount: ${100 + inc} × ${(100 - dec) / 100} = ${100 + net}.`,
          `Net percentage change = ${net}%.`,
        ],
        keyConcept: 'Successive Percentage Formula: a + b + (ab)/100',
      });
    }
    const label = net === 0 ? '0% (No change)' : net > 0 ? `+${net}% increase` : `${Math.abs(net)}% decrease`;
    const mcq = makeMcqOptions(rng, label, `Correct: Net change = ${inc} - ${dec} - (${inc}×${dec})/100 = ${net}%.`, [
      { text: `${inc - dec >= 0 ? `+${inc - dec}% increase` : `${Math.abs(inc - dec)}% decrease`}`, reason: 'Incorrect: Ignores the multiplicative cross-term -(inc×dec)/100.' },
      { text: `${Math.abs(net) + 5}% decrease`, reason: 'Incorrect: Arithmetic miscalculation.' },
      { text: `+${inc + dec}% increase`, reason: 'Incorrect: Adds instead of applying a discount.' },
    ]);
    return buildQuestion(p, {
      topic: 'Quantitative Aptitude (Percentages)',
      type: 'MCQ',
      prompt: `The price of a workstation is first increased by ${inc}% and subsequently discounted by ${dec}%. What is the net effect on its price?`,
      ...mcq,
      solution: `Net change = ${inc} - ${dec} - (${inc}×${dec})/100 = ${net}%.`,
      steps: [`Apply successive percentage formula ⇒ ${label}.`],
      keyConcept: 'Successive Percentage Change',
    });
  }

  if (k === 1) {
    // Speed, Distance, Average Speed
    const v1 = pickFrom(rng, [30, 40, 60] as const);
    const v2 = pickFrom(rng, [60, 80, 90, 120] as const);
    const avg = Math.round(((2 * v1 * v2) / (v1 + v2)) * 100) / 100;
    const prompt = `A student travels from City A to City B at a constant speed of ${v1} km/h and returns along the same route at ${v2} km/h. What is the average speed (in km/h) for the entire round trip? (Round to 2 decimal places)`;
    return buildQuestion(p, {
      topic: 'Speed, Time & Distance',
      type: 'NAT',
      prompt,
      correctAnswer: { min: Math.round((avg - 0.05) * 100) / 100, max: Math.round((avg + 0.05) * 100) / 100, exact: avg },
      solution: `Average speed for equal distances is the harmonic mean: 2·v1·v2 / (v1 + v2) = (2 × ${v1} × ${v2}) / (${v1} + ${v2}) = ${avg} km/h.`,
      steps: [
        `Let one-way distance = D. Total distance = 2D.`,
        `Total time = D/${v1} + D/${v2}.`,
        `Average speed = 2D / (D/${v1} + D/${v2}) = 2(${v1})(${v2}) / (${v1}+${v2}) ≈ ${avg} km/h.`,
      ],
      keyConcept: 'Harmonic Mean for Equal-Distance Average Speed: 2v₁v₂ / (v₁ + v₂)',
    });
  }

  if (k === 2) {
    // Verbal Reasoning (Analogies & Grammar)
    const verbals = [
      {
        prompt: 'Select the pair of words that expresses the SAME relationship as "COMPILER : SOURCE CODE":',
        ans: 'Translator : Manuscript',
        dist: [
          { text: 'Hammer : Nail', reason: 'Incorrect: Physical impact tool rather than language/representation transformation.' },
          { text: 'Clock : Seconds', reason: 'Incorrect: Instrument-to-unit measurement relationship.' },
          { text: 'Library : Librarian', reason: 'Incorrect: Place-to-person relationship.' },
        ],
        solution: 'A compiler transforms source code into another target language, just as a translator converts a manuscript into another language.',
      },
      {
        prompt: 'Choose the grammatically correct sentence to complete the academic statement: "Neither the teaching assistants nor the chief invigilator ____ aware of the timetable revision."',
        ans: 'was',
        dist: [
          { text: 'were', reason: 'Incorrect: With "neither...nor", the verb agrees with the nearer subject ("chief invigilator", singular).' },
          { text: 'are', reason: 'Incorrect: Plural verb does not agree with singular nearer subject.' },
          { text: 'have been', reason: 'Incorrect: Plural auxiliary disagrees with "chief invigilator".' },
        ],
        solution: 'Under the proximity rule for "neither...nor", the verb agrees with the nearer noun phrase ("the chief invigilator"), which is singular → "was".',
      },
      {
        prompt: 'Choose the word CLOSEST in meaning to "PRAGMATIC":',
        ans: 'Practical',
        dist: [
          { text: 'Dogmatic', reason: 'Incorrect: Dogmatic means rigidly adhering to unproven doctrine.' },
          { text: 'Fanciful', reason: 'Incorrect: Fanciful means over-imaginative and unrealistic.' },
          { text: 'Arbitrary', reason: 'Incorrect: Arbitrary means based on random choice.' },
        ],
        solution: 'Pragmatic describes dealing with problems sensibly and realistically — closest in meaning to "Practical".',
      },
    ];
    const chosen = verbals[p.variant % verbals.length];
    const mcq = makeMcqOptions(rng, chosen.ans, `Correct: ${chosen.solution}`, chosen.dist);
    return buildQuestion(p, {
      topic: 'Verbal Aptitude',
      type: 'MCQ',
      prompt: chosen.prompt,
      ...mcq,
      solution: chosen.solution,
      steps: [chosen.solution],
      keyConcept: 'Verbal Analogies, Subject-Verb Agreement & Lexical Semantics',
    });
  }

  if (k === 3) {
    // Number Series / Logical Pattern
    const start = pickInt(rng, 2, 7);
    const diff0 = pickInt(rng, 3, 6);
    const seq = [start];
    for (let i = 0; i < 4; i++) {
      seq.push(seq[i] + diff0 + i * 2);
    }
    const nextVal = seq[4] + diff0 + 4 * 2;
    const prompt = `Find the next term in the following numerical sequence: ${seq.join(', ')}, ___`;
    return buildQuestion(p, {
      topic: 'Logical & Analytical Reasoning',
      type: 'NAT',
      prompt,
      correctAnswer: { min: nextVal, max: nextVal, exact: nextVal },
      solution: `Consecutive differences are ${diff0}, ${diff0 + 2}, ${diff0 + 4}, ${diff0 + 6} (increasing by +2 each step). Next difference = ${diff0 + 8}, so next term = ${seq[4]} + ${diff0 + 8} = ${nextVal}.`,
      steps: [
        `Compute first differences: ${diff0}, ${diff0 + 2}, ${diff0 + 4}, ${diff0 + 6}.`,
        `Second difference is constant (+2), so next increment is ${diff0 + 8}.`,
        `Next term = ${seq[4]} + ${diff0 + 8} = ${nextVal}.`,
      ],
      keyConcept: 'Quadratic Difference Sequences',
    });
  }

  // k === 4: Spatial / Geometry Area Ratio
  const scale = pickFrom(rng, [2, 3, 4] as const);
  const ratio = scale * scale;
  const prompt = `If the radius of a solid right circular cylinder is multiplied by ${scale} while its height remains unchanged, by what factor does its volume increase?`;
  const mcq = makeMcqOptions(rng, `${ratio} times`, `Correct: Volume V = πr²h scales quadratically with radius ⇒ ${scale}² = ${ratio} times.`, [
    { text: `${scale} times`, reason: 'Incorrect: Volume depends on r², not linearly on r.' },
    { text: `${scale * scale * scale} times`, reason: 'Incorrect: r³ applies to a sphere or when height also scales by the same factor.' },
    { text: `${2 * scale} times`, reason: 'Incorrect: Confuses 2r with r².' },
  ]);
  return buildQuestion(p, {
    topic: 'Spatial Aptitude & Mensuration',
    type: 'MCQ',
    prompt,
    ...mcq,
    solution: `V_new = π(${scale}r)²h = ${ratio}·πr²h = ${ratio}·V_old.`,
    steps: [`Volume of cylinder V = πr²h.`, `Replacing r with ${scale}r multiplies volume by ${scale}² = ${ratio}.`],
    keyConcept: 'Dimensional Scaling of Geometric Volumes',
  });
}

function generateSubjectQuestion(params: GenParams, rng: () => number): Question {
  switch (params.subject) {
    case 'Engineering Mathematics':
      return generateEngineeringMath(params, rng);
    case 'Digital Logic':
      return generateDigitalLogic(params, rng);
    case 'Computer Organization and Architecture':
      return generateCOA(params, rng);
    case 'Programming and Data Structures':
      return generateProgrammingDS(params, rng);
    case 'Algorithms':
      return generateAlgorithms(params, rng);
    case 'Theory of Computation':
      return generateTOC(params, rng);
    case 'Compiler Design':
      return generateCompilerDesign(params, rng);
    case 'Operating Systems':
      return generateOS(params, rng);
    case 'Databases / DBMS':
      return generateDBMS(params, rng);
    case 'Computer Networks':
      return generateNetworks(params, rng);
    case 'General Aptitude':
      return generateGeneralAptitude(params, rng);
  }
}

/**
 * Generates a complete, duplicate-free list of questions for any test specification.
 * - Full-length mocks & Full PYQ papers: 65 questions, 100 marks
 *   - Q1–Q10: General Aptitude (5 × 1m + 5 × 2m = 15 marks)
 *   - Q11–Q65: Technical CS & IT across all 10 technical subjects (25 × 1m + 30 × 2m = 85 marks)
 * - Subject-wise mocks: 25 questions, 30 marks
 *   - Q1–Q20: 1-mark questions (20 marks)
 *   - Q21–Q25: 2-mark questions (10 marks)
 */
export function generateQuestionSetForTest(config: {
  testId: string;
  category: 'mock_full' | 'mock_subject' | 'pyq_full';
  difficulty: DifficultyLevel;
  subject: SubjectName | 'All Subjects';
  year?: number;
}): Question[] {
  const rng = createRng(`gatearena::${config.testId}`);
  const seenPrompts = new Set<string>();
  const results: Question[] = [];

  const technicalDistribution: SubjectName[] = [
    // 55 technical questions weighted faithfully to official GATE CS & IT blueprint
    ...Array(7).fill('Engineering Mathematics'),
    ...Array(4).fill('Digital Logic'),
    ...Array(5).fill('Computer Organization and Architecture'),
    ...Array(7).fill('Programming and Data Structures'),
    ...Array(6).fill('Algorithms'),
    ...Array(5).fill('Theory of Computation'),
    ...Array(4).fill('Compiler Design'),
    ...Array(6).fill('Operating Systems'),
    ...Array(6).fill('Databases / DBMS'),
    ...Array(5).fill('Computer Networks'),
  ];

  // For PYQ full papers, include matching year curated PYQs first so students see authentic flagship questions
  const curatedPool =
    config.category === 'pyq_full'
      ? CURATED_PYQ_QUESTIONS.filter((q) => !config.year || q.year === config.year)
      : [];
  const usedCuratedIds = new Set<string>();

  // For GATE Level and Extremely Hard mocks, build a deterministically shuffled high-rigor
  // GATE 2007–2026 caliber tough pool so full mocks & extreme mocks have genuine IIT toughness.
  const toughPool =
    config.difficulty === 'GATE Level' || config.difficulty === 'Extremely Hard'
      ? [...TOUGH_GATE_QUESTIONS]
          .filter((t) => config.difficulty === 'Extremely Hard' || !t.extremeOnly)
          .sort((a, b) => {
            const ha = hashString(`${config.testId}::${a.id}`);
            const hb = hashString(`${config.testId}::${b.id}`);
            return ha - hb;
          })
      : [];
  const usedToughIds = new Set<string>();

  const makeUniqueQuestion = (
    subject: SubjectName,
    marks: 1 | 2,
    qIdx: number,
    section: 'General Aptitude' | 'Computer Science & IT'
  ): Question => {
    // Check if an unused curated PYQ matches subject & marks for PYQ papers
    if (config.category === 'pyq_full') {
      const match = curatedPool.find(
        (cq) =>
          cq.subject === subject &&
          cq.marks === marks &&
          !usedCuratedIds.has(cq.id) &&
          !seenPrompts.has(cq.prompt)
      );
      if (match) {
        usedCuratedIds.add(match.id);
        seenPrompts.add(match.prompt);
        return {
          ...match,
          id: `${config.testId}::q${qIdx + 1}`,
          questionNumber: qIdx + 1,
          section,
        };
      }
    }

    // Inject high-rigor GATE 2007–2026 caliber tough questions into GATE Level & Extremely Hard mocks
    if (
      (config.difficulty === 'GATE Level' || config.difficulty === 'Extremely Hard') &&
      (marks === 2 || (config.difficulty === 'Extremely Hard' && qIdx % 2 === 1))
    ) {
      const toughMatch = toughPool.find(
        (tq) =>
          tq.subject === subject &&
          !usedToughIds.has(tq.id) &&
          !seenPrompts.has(tq.prompt)
      );
      if (toughMatch) {
        usedToughIds.add(toughMatch.id);
        seenPrompts.add(toughMatch.prompt);
        return instantiateToughQuestion(
          toughMatch,
          `${config.testId}::q${qIdx + 1}`,
          config.difficulty,
          marks,
          qIdx + 1,
          section
        );
      }
    }

    // Determine preferred question type distribution
    // Extremely Hard pushes heavier MSQ & NAT shares (~28% MSQ, ~32% NAT);
    // GATE Level elevates MSQ/NAT above Beginner.
    const preferredType: QuestionType =
      config.difficulty === 'Extremely Hard'
        ? qIdx % 5 === 1 || qIdx % 7 === 4
          ? 'MSQ'
          : qIdx % 3 === 0
          ? 'NAT'
          : 'MCQ'
        : config.difficulty === 'GATE Level'
        ? qIdx % 6 === 4
          ? 'MSQ'
          : qIdx % 3 === 2
          ? 'NAT'
          : 'MCQ'
        : qIdx % 7 === 4
        ? 'MSQ'
        : qIdx % 4 === 2
        ? 'NAT'
        : 'MCQ';

    for (let attempt = 0; attempt < 25; attempt++) {
      const q = generateSubjectQuestion(
        {
          id: `${config.testId}::q${qIdx + 1}`,
          subject,
          marks,
          preferredType,
          difficulty: config.difficulty,
          variant: qIdx + attempt * 3 + (config.difficulty === 'Extremely Hard' ? 5 : 0),
          seed: `${config.testId}::${qIdx}::${attempt}`,
          year: config.year,
          qIndex: qIdx,
        },
        rng
      );
      if (!seenPrompts.has(q.prompt)) {
        seenPrompts.add(q.prompt);
        return { ...q, questionNumber: qIdx + 1, section };
      }
    }

    // Guaranteed unique parameterized fallback (never duplicates prompt)
    const saltVal = 100 + qIdx * 7 + pickInt(rng, 1, 9);
    const ans = saltVal * 2;
    const fallbackPrompt = `[${subject} · Set ${qIdx + 1}] A system processes ${saltVal} units per cycle in a dual-channel configuration with 100% parallel efficiency. What is the combined throughput in units per cycle?`;
    seenPrompts.add(fallbackPrompt);
    return buildQuestion(
      {
        id: `${config.testId}::q${qIdx + 1}`,
        subject,
        marks,
        preferredType: 'NAT',
        difficulty: config.difficulty,
        variant: qIdx,
        seed: config.testId,
        year: config.year,
        qIndex: qIdx,
      },
      {
        topic: `${subject} Core Concepts`,
        type: 'NAT',
        prompt: fallbackPrompt,
        correctAnswer: { min: ans, max: ans, exact: ans },
        solution: `Dual-channel throughput at 100% efficiency = 2 × ${saltVal} = ${ans} units per cycle.`,
        steps: [`Throughput = 2 × ${saltVal} = ${ans}.`],
        keyConcept: 'Parallel Throughput Scaling',
      }
    );
  };

  if (config.category === 'mock_subject') {
    // 25 questions, 30 marks: 20 × 1-mark + 5 × 2-mark = 30 marks
    const subj = config.subject === 'All Subjects' ? 'Operating Systems' : config.subject;
    const section = subj === 'General Aptitude' ? 'General Aptitude' : 'Computer Science & IT';
    for (let i = 0; i < 25; i++) {
      const marks: 1 | 2 = i < 20 ? 1 : 2;
      results.push(makeUniqueQuestion(subj, marks, i, section));
    }
    return results;
  }

  // Full-length mock or Full PYQ paper: 65 questions, 100 marks
  // Section 1: General Aptitude (Q1–Q5 = 1 mark each, Q6–Q10 = 2 marks each => 15 marks)
  for (let i = 0; i < 10; i++) {
    const marks: 1 | 2 = i < 5 ? 1 : 2;
    results.push(makeUniqueQuestion('General Aptitude', marks, i, 'General Aptitude'));
  }

  // Section 2: Technical CS & IT (Q11–Q35 = 25 × 1 mark, Q36–Q65 = 30 × 2 marks => 85 marks)
  for (let j = 0; j < 55; j++) {
    const marks: 1 | 2 = j < 25 ? 1 : 2;
    const subj = technicalDistribution[j];
    results.push(makeUniqueQuestion(subj, marks, 10 + j, 'Computer Science & IT'));
  }

  return results;
}

/**
 * Complete Subject-wise PYQ Practice Bank (curated flagship PYQs + structured 2022-2026
 * topic-wise reference items across all 11 GATE CS & IT subjects).
 */
export function buildAllPyqPracticeBank(): Question[] {
  const bank: Question[] = [...CURATED_PYQ_QUESTIONS];
  const seenPrompts = new Set<string>(bank.map((q) => q.prompt));
  const years = [2026, 2025, 2024, 2023, 2022];
  const subjects: SubjectName[] = [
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

  const rng = createRng('gatearena::pyq-practice-bank-v1');
  let counter = 1;

  for (const subj of subjects) {
    for (let yIdx = 0; yIdx < years.length; yIdx++) {
      const yr = years[yIdx];
      for (let slot = 0; slot < 2; slot++) {
        const marks: 1 | 2 = slot === 0 ? 1 : 2;
        const preferredType: QuestionType =
          (counter + slot) % 5 === 0 ? 'MSQ' : (counter + slot) % 3 === 0 ? 'NAT' : 'MCQ';

        for (let tries = 0; tries < 10; tries++) {
          const q = generateSubjectQuestion(
            {
              id: `pyq-bank-${yr}-${subj.toLowerCase().replace(/[^a-z]+/g, '-')}-${slot + 1}`,
              subject: subj,
              marks,
              preferredType,
              difficulty: 'Official PYQ',
              variant: counter + tries * 2,
              seed: `pyq-bank-${yr}-${subj}-${slot}-${tries}`,
              year: yr,
              qIndex: counter,
            },
            rng
          );
          if (!seenPrompts.has(q.prompt)) {
            seenPrompts.add(q.prompt);
            bank.push(q);
            break;
          }
        }
        counter++;
      }
    }
  }

  return bank;
}
