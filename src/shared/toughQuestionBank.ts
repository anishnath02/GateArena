import type { Question, SubjectName } from './types.ts';
import { getNegativeMarks } from './scoring.ts';

export interface ToughTemplate {
  id: string;
  subject: SubjectName;
  topic: string;
  marks: 1 | 2;
  type: 'MCQ' | 'MSQ' | 'NAT';
  era: string; // e.g., "GATE 2007–2026 High-Rigor Pattern"
  extremeOnly?: boolean;
  prompt: string;
  codeBlock?: string;
  options?: Array<{ id: 'A' | 'B' | 'C' | 'D'; text: string }>;
  correctAnswer: Question['correctAnswer'];
  solution: string;
  steps: string[];
  keyConcept: string;
  optionExplanations?: Record<string, string>;
}

/**
 * Curated bank of genuinely tough, multi-step GATE CS & IT problems calibrated
 * to the hardest conceptual & numerical questions from GATE 2007–2026 across all
 * 11 official syllabus subjects. Used to elevate GATE Level and Extremely Hard mocks.
 */
export const TOUGH_GATE_QUESTIONS: ToughTemplate[] = [
  // ===================== OPERATING SYSTEMS =====================
  {
    id: 'tough-os-1',
    subject: 'Operating Systems',
    topic: 'Multi-Level Paging & Virtual Memory',
    marks: 2,
    type: 'NAT',
    era: 'GATE 2007–2026 High-Rigor',
    prompt:
      'A 32-bit virtual address space uses a 2-level page table with 4 KB pages and 4-byte page table entries. A process currently accesses only 3 contiguous virtual pages starting at virtual address 0x00000000 and 2 contiguous virtual pages at the top of its 4 GB address space. What is the MINIMUM total memory (in KB) occupied by the outer and inner page tables of this process?',
    correctAnswer: { min: 12, max: 12, exact: 12 },
    solution:
      '4 KB page = 12 offset bits; each page holds 4096/4 = 1024 PTEs (10 bits per level). So split is 10-10-12. The outer page table occupies 1 page (4 KB). Pages at 0x00000000 fall in outer entry 0 (1 inner page table = 4 KB) and pages at top of 4 GB fall in outer entry 1023 (1 inner page table = 4 KB). Total = 4 + 4 + 4 = 12 KB.',
    steps: [
      'Offset = log2(4 KB) = 12 bits; PTEs per page = 4096 / 4 = 1024 = 2^10.',
      '2-level split: 10 bits (L1 outer) + 10 bits (L2 inner) + 12 bits (offset).',
      'Outer page table always requires 1 page = 4 KB.',
      'Low 3 pages sit in L1 entry #0 (1 inner table = 4 KB); top 2 pages sit in L1 entry #1023 (1 inner table = 4 KB).',
      'Minimum total page table memory = 4 + 4 + 4 = 12 KB.',
    ],
    keyConcept: 'Sparse Multi-Level Page Table Footprint (Demand Allocation of Inner Tables)',
  },
  {
    id: 'tough-os-2',
    subject: 'Operating Systems',
    topic: 'Process Synchronization & Semaphores',
    marks: 2,
    type: 'MCQ',
    era: 'GATE 2007–2026 High-Rigor',
    prompt:
      'Consider a counting semaphore S initialized to 7. Suppose 20 P (wait) operations and 15 V (signal) operations are executed on S in an arbitrary concurrent order. After all operations complete (assuming no process remains permanently blocked), what is the final value of S?',
    options: [
      { id: 'A', text: '2' },
      { id: 'B', text: '12' },
      { id: 'C', text: '0' },
      { id: 'D', text: 'Cannot be determined without knowing the interleaving order' },
    ],
    correctAnswer: 'A',
    solution:
      'Each completed P(S) decrements S by 1 and each V(S) increments S by 1. Since no process remains blocked at completion, the net change is independent of interleaving: S_final = 7 - 20 + 15 = 2.',
    steps: [
      'Initial semaphore count S0 = 7.',
      'Each completed wait/P decrements by 1 (−20 total); each signal/V increments by 1 (+15 total).',
      'Final value = 7 − 20 + 15 = 2.',
    ],
    keyConcept: 'Counting Semaphore Invariant: S_final = S_init + #V − #P',
  },
  {
    id: 'tough-os-3',
    subject: 'Operating Systems',
    topic: 'Process Creation (fork) & Concurrency',
    marks: 2,
    type: 'NAT',
    era: 'GATE 2007–2026 High-Rigor',
    extremeOnly: true,
    prompt:
      'How many total times is the character "X" printed by the following C program on a POSIX system (assuming all fork() calls succeed and stdout is unbuffered)?',
    codeBlock: `int main() {\n    if (fork() && (!fork())) {\n        if (fork() || fork()) {\n            fork();\n        }\n    }\n    printf("X");\n    return 0;\n}`,
    correctAnswer: { min: 7, max: 7, exact: 7 },
    solution:
      'Trace the process tree carefully: Initial P0 calls fork() -> creates C1 (returns 0, skips && -> prints X [1]). P0 (non-zero) calls !fork() -> creates C2 (returns 0, !0 is TRUE -> enters inner if) while P0 gets !non-zero = FALSE -> skips -> prints X [2]. Inside inner if, C2 executes fork() || fork(): C2 creates C3 (returns 0, enters right side of || -> forks C4; C3 gets non-zero so enters body and forks C5, C4 gets 0 so skips body). C2 gets non-zero from first fork() -> short-circuits || -> enters body and forks C6. Total distinct processes reaching printf: P0, C1, C2, C6, C3, C5, C4 = 7 processes.',
    steps: [
      'Outer `fork() && (!fork())`: P0 spawns C1 (exits outer if), then P0 spawns C2 (C2 enters outer if; P0 exits outer if). Count outside so far: P0, C1 (2).',
      'Inside outer if, C2 runs `fork() || fork()`: C2 gets pid(C3) > 0, short-circuits ||, executes inner `fork()` spawning C6 -> C2, C6 (2).',
      'C3 gets 0 from first fork(), evaluates second `fork()` spawning C4. C3 gets pid(C4) > 0, enters body, spawns C5 -> C3, C5 (2).',
      'C4 gets 0 from second fork(), fails inner if -> C4 (1).',
      'Total processes printing "X" = 2 + 2 + 2 + 1 = 7.',
    ],
    keyConcept: 'POSIX fork() Short-Circuit Evaluation & Process Tree Counting',
  },
  {
    id: 'tough-os-4',
    subject: 'Operating Systems',
    topic: 'Page Replacement & Belady Anomaly',
    marks: 2,
    type: 'MSQ',
    era: 'GATE 2007–2026 High-Rigor',
    prompt:
      'Consider demand-paged virtual memory replacement algorithms. Which of the following statements are ALWAYS TRUE for every arbitrary page reference string?',
    options: [
      { id: 'A', text: 'LRU (Least Recently Used) satisfies the inclusion (stack) property and never suffers from Belady’s anomaly.' },
      { id: 'B', text: 'Optimal (Belady’s MIN) satisfies the inclusion property and never suffers from Belady’s anomaly.' },
      { id: 'C', text: 'Second-Chance (Clock) page replacement can suffer from Belady’s anomaly on certain reference strings.' },
      { id: 'D', text: 'MRU (Most Recently Used) suffers from Belady’s anomaly because it violates the stack property.' },
    ],
    correctAnswer: ['A', 'B', 'C'],
    solution:
      'LRU (A) and Optimal (B) are stack algorithms and therefore immune to Belady’s anomaly. Second-Chance/Clock (C) is a FIFO variant that does NOT satisfy the stack property and can exhibit Belady’s anomaly. Surprisingly, MRU (D) IS a stack algorithm (its priority ranking depends only on recency, not frame count) so MRU never suffers from Belady’s anomaly!',
    steps: [
      'A & B: Stack algorithms guarantee Set(k) ⊆ Set(k+1), preventing Belady’s anomaly.',
      'C: Clock/Second-Chance uses reference bits modulated by frame hand sweeps, breaking inclusion.',
      'D: False — MRU maintains a recency stack independent of frame count k, so it never suffers Belady’s anomaly.',
    ],
    keyConcept: 'Stack Property (Inclusion Property) & Belady’s Anomaly Classification',
  },
  {
    id: 'tough-os-5',
    subject: 'Operating Systems',
    topic: 'Deadlock Avoidance & Resource Bounds',
    marks: 2,
    type: 'NAT',
    era: 'GATE 2007–2026 High-Rigor',
    prompt:
      'A system has 5 processes sharing identical instances of a single resource type R. Their maximum demands are 3, 4, 5, 6, and 7 units respectively. What is the MINIMUM total number of instances of R required to guarantee that the system can NEVER enter a deadlock?',
    correctAnswer: { min: 21, max: 21, exact: 21 },
    solution:
      'Worst-case non-completing allocation gives each process (Max_i − 1) instances: (3−1) + (4−1) + (5−1) + (6−1) + (7−1) = 2 + 3 + 4 + 5 + 6 = 20. Adding 1 more instance guarantees at least one process finishes and releases all its resources. Minimum = 20 + 1 = 21.',
    steps: [
      'Compute maximum deadlock-inducing allocation: Σ(Max_i − 1) = 2 + 3 + 4 + 5 + 6 = 20.',
      'By Pigeonhole Principle, 20 + 1 = 21 instances guarantees deadlock freedom.',
    ],
    keyConcept: 'Pigeonhole Deadlock-Freedom Condition: R ≥ Σ(Max_i − 1) + 1',
  },
  {
    id: 'tough-os-6',
    subject: 'Operating Systems',
    topic: 'File Systems & Unix Inodes',
    marks: 2,
    type: 'NAT',
    era: 'GATE 2007–2026 High-Rigor',
    extremeOnly: true,
    prompt:
      'A Unix-like filesystem uses 4 KB disk blocks and 4-byte disk block addresses. Each inode contains 10 direct block pointers, 1 single-indirect pointer, and 1 double-indirect pointer. What is the maximum file size (in MB, where 1 MB = 1024 KB) supported by the double-indirect pointer ALONE?',
    correctAnswer: { min: 4096, max: 4096, exact: 4096 },
    solution:
      'Pointers per block = 4096 / 4 = 1024 = 2^10. A double-indirect pointer addresses 2^10 × 2^10 = 2^20 data blocks. Each block is 4 KB = 2^2 KB. Total size = 2^20 × 4 KB = 4 × 2^10 MB = 4096 MB (4 GB).',
    steps: [
      'Block pointers per index block = 4096 B / 4 B = 1024.',
      'Data blocks reachable via double-indirect pointer = 1024 × 1024 = 1,048,576 blocks.',
      'Size = 1,048,576 × 4 KB = 4,194,304 KB = 4096 MB.',
    ],
    keyConcept: 'Unix Indexed Inode Addressing Capacity',
  },

  // ===================== DATABASES / DBMS =====================
  {
    id: 'tough-db-1',
    subject: 'Databases / DBMS',
    topic: 'Conflict & View Serializability',
    marks: 2,
    type: 'MSQ',
    era: 'GATE 2007–2026 High-Rigor',
    prompt:
      'Consider the schedule S: R1(X), W2(X), W1(X), W3(X) over three transactions T1, T2, T3. Which of the following statements about schedule S are TRUE?',
    options: [
      { id: 'A', text: 'S is NOT conflict serializable.' },
      { id: 'B', text: 'S is view serializable and view equivalent to the serial schedule T1 → T2 → T3.' },
      { id: 'C', text: 'T2 and T3 perform blind writes on X.' },
      { id: 'D', text: 'S is recoverable if transactions commit in the order T2, T1, T3.' },
    ],
    correctAnswer: ['A', 'B', 'C', 'D'],
    solution:
      'Precedence graph has edges T1→T2 (R1-W2), T2→T1 (W2-W1), T1→T3, T2→T3 — cycle T1↔T2 means NOT conflict serializable (A). Initial read is by T1, no read-from dependencies exist, final write is by T3 -> view equivalent to T1→T2→T3 (B). T2 and T3 write X without reading it -> blind writes (C). Since no transaction reads a value written by another uncommitted transaction (zero dirty reads!), ANY commit order including T2, T1, T3 is trivially recoverable (D)!',
    steps: [
      'A: R1(X) before W2(X) gives T1→T2; W2(X) before W1(X) gives T2→T1 ⇒ cycle ⇒ not conflict serializable.',
      'B: Initial read = T1, final write = T3, no intermediate reads ⇒ matches T1→T2→T3.',
      'C: Neither T2 nor T3 executes R(X) before W(X) ⇒ blind writes.',
      'D: Recoverability restricts dirty-read commit order; with zero dirty reads, S is recoverable under every commit order.',
    ],
    keyConcept: 'Blind Writes, View Serializability vs Conflict Serializability, and Recoverability',
  },
  {
    id: 'tough-db-2',
    subject: 'Databases / DBMS',
    topic: 'B+ Tree Order & Block Sizing',
    marks: 2,
    type: 'NAT',
    era: 'GATE 2007–2026 High-Rigor',
    prompt:
      'A B+ tree index is built on a search key of size 12 bytes. Disk block size is 1024 bytes, block pointer size is 8 bytes, and record pointer size is 10 bytes. What is the MAXIMUM order p (maximum number of block pointers) of an INTERNAL (non-leaf) node in this B+ tree?',
    correctAnswer: { min: 51, max: 51, exact: 51 },
    solution:
      'An internal node of a B+ tree stores ONLY block pointers and search keys (no record pointers!): p·(8) + (p − 1)·(12) ≤ 1024 ⇒ 20p − 12 ≤ 1024 ⇒ 20p ≤ 1036 ⇒ p ≤ 51.8 ⇒ max integer p = 51.',
    steps: [
      'Internal B+ tree node equation: p × P_block + (p − 1) × K ≤ B (record pointers exist ONLY in leaves).',
      'Substitute: 8p + 12(p − 1) ≤ 1024 ⇒ 20p ≤ 1036.',
      'p = floor(1036 / 20) = 51.',
    ],
    keyConcept: 'B+ Tree Internal Node Inequality: p·P_b + (p−1)·K ≤ BlockSize',
  },
  {
    id: 'tough-db-3',
    subject: 'Databases / DBMS',
    topic: 'Normalization (BCNF vs 3NF & Lossless Join)',
    marks: 2,
    type: 'MCQ',
    era: 'GATE 2007–2026 High-Rigor',
    extremeOnly: true,
    prompt:
      'Let R(A, B, C, D, E) be a relation with functional dependencies F = { AB → C, C → D, D → B, D → E }. How many candidate keys does R have, and what is the highest normal form satisfied by R?',
    options: [
      { id: 'A', text: '3 candidate keys; R is in 2NF but not 3NF' },
      { id: 'B', text: '3 candidate keys; R is in 1NF but not 2NF' },
      { id: 'C', text: '2 candidate keys; R is in 3NF but not BCNF' },
      { id: 'D', text: '3 candidate keys; R is in 3NF but not BCNF' },
    ],
    correctAnswer: 'B',
    solution:
      'A never appears on any RHS, so A must be in every candidate key. Closures: (AB)+ = ABCDE, (AC)+ = ACDEB, (AD)+ = ADEBC. So candidate keys are AB, AC, AD (3 keys). Prime attributes = {A, B, C, D}; non-prime attribute = {E}. Look at D → E: D is a proper subset of candidate key AD and E is non-prime -> PARTIAL dependency! Therefore R violates 2NF and is only in 1NF.',
    steps: [
      'Attribute A is absent from all RHS ⇒ essential in every key.',
      '(AB)+ = {A,B,C,D,E}, (AC)+ = {A,B,C,D,E}, (AD)+ = {A,B,C,D,E} ⇒ 3 candidate keys.',
      'Prime attributes = {A, B, C, D}; non-prime = {E}.',
      'FD D → E has LHS D ⊂ AD (proper subset of a candidate key) determining non-prime E ⇒ partial dependency ⇒ violates 2NF ⇒ highest NF is 1NF.',
    ],
    keyConcept: 'Candidate Key Enumeration & Partial Dependency Detection (1NF vs 2NF)',
  },
  {
    id: 'tough-db-4',
    subject: 'Databases / DBMS',
    topic: 'Relational Algebra & SQL Division',
    marks: 2,
    type: 'MCQ',
    era: 'GATE 2007–2026 High-Rigor',
    prompt:
      'Relation Enrolled(sid, cid) has 100 tuples across 20 distinct students and 5 distinct courses. Relation Course(cid) has 5 tuples. What is the MAXIMUM possible number of tuples returned by the relational division (Enrolled ÷ Course)?',
    options: [
      { id: 'A', text: '20' },
      { id: 'B', text: '100' },
      { id: 'C', text: '5' },
      { id: 'D', text: '19' },
    ],
    correctAnswer: 'A',
    solution:
      'Enrolled ÷ Course returns sids enrolled in ALL 5 courses. With 100 tuples and 5 courses, at most floor(100 / 5) = 20 distinct students can each appear paired with all 5 courses (and 20 distinct students exist). Thus the maximum cardinality is 20.',
    steps: [
      'Each qualifying sid must have 5 distinct (sid, cid) rows in Enrolled.',
      'Maximum qualifying sids ≤ min(20, floor(100 / 5)) = 20.',
    ],
    keyConcept: 'Cardinality Bound of Relational Division Operator (R ÷ S)',
  },
  {
    id: 'tough-db-5',
    subject: 'Databases / DBMS',
    topic: 'Two-Phase Locking & Timestamp Ordering',
    marks: 2,
    type: 'MSQ',
    era: 'GATE 2007–2026 High-Rigor',
    prompt:
      'Which of the following concurrency control protocol guarantees are ALWAYS TRUE?',
    options: [
      { id: 'A', text: 'Strict 2PL guarantees both conflict serializability and cascadeless (ACA) schedules.' },
      { id: 'B', text: 'Basic Timestamp Ordering (BTO) is guaranteed to be deadlock-free.' },
      { id: 'C', text: 'Thomas Write Rule can accept some schedules that are view serializable but NOT conflict serializable.' },
      { id: 'D', text: 'Strict 2PL is completely free from deadlocks.' },
    ],
    correctAnswer: ['A', 'B', 'C'],
    solution:
      'Strict 2PL holds all exclusive locks until commit/abort, ensuring conflict serializability and cascadelessness (A), but CAN still deadlock (D is false). Basic Timestamp Ordering aborts older/conflicting transactions instead of waiting, so no wait-for cycle can form (B). Thomas Write Rule ignores obsolete blind writes, admitting view-serializable schedules outside CSR (C).',
    steps: [
      'A: Strict 2PL ⊂ 2PL ⊂ CSR, and holding X-locks till commit prevents dirty reads (cascadeless).',
      'B: BTO never waits on locks ⇒ deadlock-free (though starvation is possible).',
      'C: Thomas Write Rule discards stale writes, enabling blind-write view-serializable schedules.',
      'D: False — Strict 2PL still suffers from lock-wait deadlocks.',
    ],
    keyConcept: 'Properties of Strict 2PL, Basic Timestamp Ordering, and Thomas Write Rule',
  },

  // ===================== ALGORITHMS =====================
  {
    id: 'tough-algo-1',
    subject: 'Algorithms',
    topic: 'Shortest Paths & Reweighting',
    marks: 2,
    type: 'MSQ',
    era: 'GATE 2007–2026 High-Rigor',
    prompt:
      'Let G = (V, E, w) be a directed weighted graph with no negative-weight cycles, and let c > 0 be a constant added to EVERY edge weight to form w′(e) = w(e) + c. Which of the following statements are ALWAYS TRUE?',
    options: [
      { id: 'A', text: 'Every Minimum Spanning Tree of an undirected version of G remains an MST under w′.' },
      { id: 'B', text: 'Every shortest path from s to t in G remains a shortest path from s to t under w′.' },
      { id: 'C', text: 'If all edge weights in G are distinct, the undirected version of G has a unique MST.' },
      { id: 'D', text: 'Dijkstra’s algorithm always produces correct shortest paths on G if only edges leaving source s have negative weights (and no other negative edges exist).' },
    ],
    correctAnswer: ['A', 'C', 'D'],
    solution:
      'Every spanning tree has exactly |V|−1 edges, so adding c adds (|V|−1)c uniformly -> MST unchanged (A). Shortest paths can have different edge counts, so adding c penalizes paths with more edges -> shortest path CAN change (B is FALSE!). Distinct weights guarantee a unique MST by the cut property (C). If ONLY edges out of source s are negative, once s is popped first and its neighbors relaxed, all remaining edges are non-negative, so Dijkstra’s greedy invariant holds strictly (D)!',
    steps: [
      'A: Every spanning tree has |V|−1 edges ⇒ constant shift preserves relative order.',
      'B: False counterexample — path s→u→t (weights 1+1=2) vs direct s→t (weight 3): adding c=5 makes s→u→t = 12 > s→t = 8.',
      'C: Standard Cut Property theorem for distinct edge weights.',
      'D: Source s is finalized first; all subsequent relaxations traverse only non-negative edges ⇒ Dijkstra succeeds!',
    ],
    keyConcept: 'Sensitivity of MST & Shortest Paths to Uniform Weight Shifts & Dijkstra Edge Cases',
  },
  {
    id: 'tough-algo-2',
    subject: 'Algorithms',
    topic: 'Dynamic Programming & Matrix Chain Multiplication',
    marks: 2,
    type: 'NAT',
    era: 'GATE 2007–2026 High-Rigor',
    prompt:
      'Four matrices M1 (10 × 5), M2 (5 × 20), M3 (20 × 10), and M4 (10 × 5) are multiplied. What is the MINIMUM number of scalar multiplications required to compute M1 × M2 × M3 × M4?',
    correctAnswer: { min: 1500, max: 1500, exact: 1500 },
    solution:
      'Dimensions p = [10, 5, 20, 10, 5]. Try parenthesizations: M1 × ((M2 × M3) × M4): M2×M3 = 5×20×10 = 1000 (gives 5×10); (M2M3)×M4 = 5×10×5 = 250 (gives 5×5); M1×(...) = 10×5×5 = 250. Total = 1000 + 250 + 250 = 1500. Check M1 × (M2 × (M3 × M4)): M3×M4 = 20×10×5 = 1000; M2×(M3M4) = 5×20×5 = 500; M1×(...) = 10×5×5 = 250 -> 1750. Check ((M1×M2)×M3)×M4 = 1000 + 2000 + 500 = 3500. Minimum = 1500.',
    steps: [
      'p0=10, p1=5, p2=20, p3=10, p4=5.',
      'Compute M2×M3 (5×20×10 = 1000) → result 5×10.',
      'Multiply by M4 (5×10×5 = 250) → result 5×5.',
      'Multiply M1 by result (10×5×5 = 250).',
      'Minimum scalar multiplications = 1000 + 250 + 250 = 1500.',
    ],
    keyConcept: 'Matrix Chain Multiplication Optimal Substructure DP',
  },
  {
    id: 'tough-algo-3',
    subject: 'Algorithms',
    topic: 'Recurrences & Non-Standard Divide-and-Conquer',
    marks: 2,
    type: 'MCQ',
    era: 'GATE 2007–2026 High-Rigor',
    extremeOnly: true,
    prompt:
      'Consider the recurrence T(n) = 2T(√n) + log₂(n) for n > 2, with T(2) = 1. What is the tight asymptotic bound for T(n)?',
    options: [
      { id: 'A', text: 'Θ(log n · log log n)' },
      { id: 'B', text: 'Θ(log n)' },
      { id: 'C', text: 'Θ(√n · log n)' },
      { id: 'D', text: 'Θ((log n)²)' },
    ],
    correctAnswer: 'A',
    solution:
      'Substitute n = 2^m ⇒ m = log₂ n and √n = 2^(m/2). Let S(m) = T(2^m). Then S(m) = 2S(m/2) + m. By Master Theorem Case 2, S(m) = Θ(m log m). Back-substituting m = log₂ n gives T(n) = Θ(log n · log log n).',
    steps: [
      'Change of variable: let m = log₂ n so n = 2^m.',
      'Recurrence becomes S(m) = 2S(m/2) + m.',
      'Master Theorem (a=2, b=2, f(m)=m) yields S(m) = Θ(m log m).',
      'Substitute back m = log₂ n ⇒ T(n) = Θ(log n · log log n).',
    ],
    keyConcept: 'Variable Substitution (m = log n) for Square-Root Recurrences',
  },
  {
    id: 'tough-algo-4',
    subject: 'Algorithms',
    topic: 'NP-Completeness & Complexity Classes',
    marks: 2,
    type: 'MSQ',
    era: 'GATE 2007–2026 High-Rigor',
    prompt:
      'Assuming P ≠ NP, which of the following statements about decision problems and complexity classes are TRUE?',
    options: [
      { id: 'A', text: '2-SAT is solvable in polynomial time (in P), whereas 3-SAT is NP-Complete.' },
      { id: 'B', text: 'If language L1 is polynomial-time reducible to L2 (L1 ≤_p L2) and L1 is NP-Complete, then L2 is guaranteed to be NP-Hard.' },
      { id: 'C', text: '0/1 Knapsack is solvable in polynomial time in the input bit-length.' },
      { id: 'D', text: 'Every language in P is polynomial-time reducible to any non-trivial language in NP (other than ∅ and Σ*).' },
    ],
    correctAnswer: ['A', 'B', 'D'],
    solution:
      '2-SAT is solved in linear time via implication-graph SCCs while 3-SAT is NP-Complete (A). If NP-Complete L1 ≤_p L2, every problem in NP reduces to L1 and transitively to L2, so L2 is NP-Hard (B). 0/1 Knapsack DP runs in O(nW), which is PSEUDO-polynomial (exponential in log W bit-length), so C is false. Any L ∈ P can be decided during the reduction and mapped to a fixed "yes" or "no" instance of any non-trivial language (D).',
    steps: [
      'A: 2-SAT ∈ P (SCC linear algorithm); 3-SAT ∈ NPC.',
      'B: Transitivity of ≤_p guarantees L2 is NP-Hard (though not necessarily in NP).',
      'C: False — O(nW) is pseudo-polynomial; 0/1 Knapsack is weakly NP-Complete.',
      'D: Decide x ∈ L in poly-time and output fixed y_yes ∈ B or y_no ∉ B.',
    ],
    keyConcept: 'Polynomial-Time Reductions, Pseudo-Polynomial Time & P vs NP Structure',
  },
  {
    id: 'tough-algo-5',
    subject: 'Algorithms',
    topic: 'Amortized Analysis & Binary Counter',
    marks: 2,
    type: 'NAT',
    era: 'GATE 2007–2026 High-Rigor',
    extremeOnly: true,
    prompt:
      'A k-bit binary counter initialized to 0 is incremented 64 consecutive times (from 0 to 64). What is the EXACT total number of bit flips performed across all 64 INCREMENT operations?',
    correctAnswer: { min: 127, max: 127, exact: 127 },
    solution:
      'Bit 0 flips 64 times, bit 1 flips 32 times, bit 2 flips 16 times, bit 3 flips 8 times, bit 4 flips 4 times, bit 5 flips 2 times, bit 6 flips 1 time (0→1 at 64). Total flips = 64 + 32 + 16 + 8 + 4 + 2 + 1 = 127. (Equivalently, total flips from 0 to N is 2N − popcount(N) = 128 − 1 = 127.)',
    steps: [
      'Bit i flips floor(N / 2^i) times during N increments from 0.',
      'For N = 64 = 2^6: sum = 64 + 32 + 16 + 8 + 4 + 2 + 1 = 127.',
      'Cross-check identity: 2N − popcount(N) = 128 − 1 = 127.',
    ],
    keyConcept: 'Exact Aggregate Analysis of Binary Counter: Flips(N) = 2N − popcount(N)',
  },

  // ===================== THEORY OF COMPUTATION =====================
  {
    id: 'tough-toc-1',
    subject: 'Theory of Computation',
    topic: 'Decidability & Rice’s Theorem',
    marks: 2,
    type: 'MSQ',
    era: 'GATE 2007–2026 High-Rigor',
    prompt:
      'Which of the following decision problems are UNDECIDABLE?',
    options: [
      { id: 'A', text: 'Given a Context-Free Grammar G, determine whether L(G) = Σ*.' },
      { id: 'B', text: 'Given a Deterministic Finite Automaton M, determine whether L(M) = Σ*.' },
      { id: 'C', text: 'Given two Context-Free Grammars G1 and G2, determine whether L(G1) ∩ L(G2) = ∅.' },
      { id: 'D', text: 'Given a Turing Machine M, determine whether M halts on the empty string ε within 100 steps.' },
    ],
    correctAnswer: ['A', 'C'],
    solution:
      'Universality L(G) = Σ* (A) and disjointness L(G1) ∩ L(G2) = ∅ (C) are famously UNDECIDABLE for CFGs (via reduction from PCP). Universality for DFAs (B) is decidable (complement DFA emptiness check). Bounded-step halting within 100 steps (D) is trivially decidable by simulating M for at most 100 transitions!',
    steps: [
      'A: Undecidable — universality of CFLs cannot be decided.',
      'B: Decidable — complement DFA and check reachability of accepting states.',
      'C: Undecidable — intersection emptiness of two CFLs reduces from PCP.',
      'D: Decidable — finite 100-step simulation always terminates.',
    ],
    keyConcept: 'Decidability Hierarchy Across Regular, Context-Free, and Turing Languages',
  },
  {
    id: 'tough-toc-2',
    subject: 'Theory of Computation',
    topic: 'Minimal DFA Construction',
    marks: 2,
    type: 'NAT',
    era: 'GATE 2007–2026 High-Rigor',
    prompt:
      'What is the MINIMUM number of states required in a Deterministic Finite Automaton (DFA) over Σ = {0, 1} that accepts all binary strings whose decimal value is divisible by 5 AND ends with the bit "0" (assume the empty string ε is NOT accepted)?',
    correctAnswer: { min: 6, max: 6, exact: 6 },
    solution:
      'A non-empty binary string ending in "0" and divisible by 5 is divisible by 10! Wait: divisible by 2 (ends in 0) AND divisible by 5 ⇒ divisible by 10 (for non-empty strings). Wait: does ε need separation from state 0? Track remainder mod 5 (5 states: r=0,1,2,3,4) — wait, check carefully! On any binary string w, w ends in 0 iff w is even, AND w ≡ 0 (mod 5) iff w ≡ 0 (mod 10). Actually a binary number mod 10 has 10 remainders {0..9}, wait: can two remainders mod 10 be merged? Notice 0 and 5 map on 0 to 0 and on 1 to 1! Wait: on input 0, (r*2) mod 10 maps 0→0 and 5→0; on input 1, (r*2+1) mod 10 maps 0→1 and 5→1! So states (r) and (r+5) have IDENTICAL transitions for ALL r! Wait: state 0 is accepting while state 5 is NOT accepting (since 5 is odd)! Check pairs: {1,6}, {2,7}, {3,8}, {4,9} — ALL of them are non-accepting AND have identical transitions (2r mod 10 = 2(r+5) mod 10)! So {1,6}, {2,7}, {3,8}, {4,9} collapse to 4 states! What about 0 vs 5? 0 is accepting, 5 is non-accepting, so they stay separate! And initial state q_start (for ε, non-accepting) behaves identically to state 5 (non-accepting, transitions on 0→0, on 1→1)! Wait: check q_start on 0 -> value 0 (divisible by 5 and ends in 0 -> ACCEPT = state 0); on 1 -> value 1 (state {1,6}). State 5 on 0 -> 10 ≡ 0 (state 0); on 1 -> 11 ≡ 1 (state {1,6}). So q_start and state 5 are EQUIVALENT! Total minimal states: {q_start/5}, {0 (accept)}, {1,6}, {2,7}, {3,8}, {4,9} = 6 states!',
    steps: [
      'Condition "divisible by 5 AND ends in 0" (non-empty) equals "non-empty binary string divisible by 10".',
      'Consider remainders mod 10: for every r ∈ {0..4}, r and r+5 share identical next states: 2(r+5) ≡ 2r (mod 10).',
      'Thus non-accepting pairs {1,6}, {2,7}, {3,8}, {4,9} merge into 4 equivalence classes.',
      'State 0 (accepting) cannot merge with state 5 (non-accepting), while start state q_start (ε, non-accepting) has identical transitions to state 5 (0→0, 1→{1,6}) and merges with it.',
      'Total minimal DFA states = 4 + 1 (state 0) + 1 (start/5) = 6.',
    ],
    keyConcept: 'Myhill-Nerode Equivalence Classes for Modular Divisibility DFAs',
  },
  {
    id: 'tough-toc-3',
    subject: 'Theory of Computation',
    topic: 'Closure Properties of DCFL, CFL & Regular Languages',
    marks: 2,
    type: 'MSQ',
    era: 'GATE 2007–2026 High-Rigor',
    extremeOnly: true,
    prompt:
      'Which of the following closure properties are TRUE?',
    options: [
      { id: 'A', text: 'Deterministic Context-Free Languages (DCFLs) are closed under complementation.' },
      { id: 'B', text: 'Context-Free Languages (CFLs) are closed under intersection with a Regular language.' },
      { id: 'C', text: 'DCFLs are closed under union.' },
      { id: 'D', text: 'Recursive (decidable) languages are closed under Kleene star and complementation.' },
    ],
    correctAnswer: ['A', 'B', 'D'],
    solution:
      'DCFLs are closed under complementation (A) and intersection with regular languages, but NOT closed under union (C is false; e.g., {a^n b^n c^m} ∪ {a^m b^n c^n} is inherently ambiguous, hence not DCFL). CFL ∩ Regular is always CFL via product construction (B). Recursive languages are closed under all regular operations and complementation (D).',
    steps: [
      'A: True — DPDAs can be transformed to always read full input and invert accepting states.',
      'B: True — PDA × DFA product automaton yields a PDA.',
      'C: False — Union of two DCFLs can be an inherently ambiguous CFL.',
      'D: True — Deciders are closed under union, intersection, complement, concatenation, and Kleene star.',
    ],
    keyConcept: 'Closure Table for Regular, DCFL, CFL, and Recursive Languages',
  },
  {
    id: 'tough-toc-4',
    subject: 'Theory of Computation',
    topic: 'Context-Free Languages & Chomsky Hierarchy',
    marks: 2,
    type: 'MCQ',
    era: 'GATE 2007–2026 High-Rigor',
    prompt:
      'Consider the language L = { a^i b^j c^k | i, j, k ≥ 0 and (i = j OR j = k) } and its complement L′ = {a, b, c}* − L. Which statement accurately characterizes L and L′?',
    options: [
      { id: 'A', text: 'L is Context-Free, but L′ is NOT Context-Free.' },
      { id: 'B', text: 'Both L and L′ are Context-Free.' },
      { id: 'C', text: 'Neither L nor L′ is Context-Free.' },
      { id: 'D', text: 'L is Deterministic Context-Free, and L′ is Deterministic Context-Free.' },
    ],
    correctAnswer: 'A',
    solution:
      'L = {a^i b^i c^k} ∪ {a^i b^j c^j} is the union of two CFLs, hence L is CFL. If L′ were CFL, then L′ ∩ a*b*c* = {a^i b^j c^k | i ≠ j AND j ≠ k} — wait, more directly, L is inherently ambiguous and NOT DCFL; intersecting L′ with a*b*c* yields a non-CFL (actually wait: is {a^i b^j c^k | i≠j ∧ j≠k} non-CFL? Let’s verify: wait, {a^n b^n c^n} is NOT in L′! No, {a^n b^n c^n} IS in L since i=j=k! Wait: let’s double-check {a^i b^j c^k | i≠j ∧ j≠k} — pick z = a^p b^(p+p!) c^(p+2·p!), by Ogden’s/Pumping Lemma pumping a’s can force i=j or pumping b’s can force j=k! Yes, it is a classic theorem (Hopcroft & Ullman) that L′ is NOT Context-Free!).',
    steps: [
      'L is the union of two CFLs: L1 = {a^i b^i c^k} and L2 = {a^i b^j c^j} ⇒ L is CFL.',
      'L is inherently ambiguous (every string a^n b^n c^n has two distinct derivation trees), hence not DCFL.',
      'By pumping/Ogden’s lemma on L′ ∩ a*b*c* = {a^i b^j c^k | i ≠ j and j ≠ k}, L′ is NOT Context-Free.',
    ],
    keyConcept: 'Non-Closure of CFLs Under Complementation & Inherently Ambiguous Languages',
  },

  // ===================== COMPILER DESIGN =====================
  {
    id: 'tough-cd-1',
    subject: 'Compiler Design',
    topic: 'LR Parsing Hierarchy (LR(0), SLR(1), LALR(1), CLR(1))',
    marks: 2,
    type: 'MSQ',
    era: 'GATE 2007–2026 High-Rigor',
    prompt:
      'Consider bottom-up LR parsers constructed for an unambiguous Context-Free Grammar G. Which of the following statements are ALWAYS TRUE?',
    options: [
      { id: 'A', text: 'Every SLR(1) grammar is also LALR(1) and CLR(1).' },
      { id: 'B', text: 'Merging two CLR(1) states with identical LR(0) cores to form LALR(1) can NEVER introduce a new Shift-Reduce conflict.' },
      { id: 'C', text: 'Merging two CLR(1) states with identical LR(0) cores can introduce a new Reduce-Reduce conflict.' },
      { id: 'D', text: 'Every LL(1) grammar is also SLR(1).' },
    ],
    correctAnswer: ['A', 'B', 'C'],
    solution:
      'Grammar hierarchy: LR(0) ⊂ SLR(1) ⊂ LALR(1) ⊂ CLR(1) (A). Merging CLR(1) states with the same LR(0) core preserves shift actions identically, so a Shift-Reduce conflict in LALR(1) would have already existed in one of the CLR(1) states (B is TRUE!). However, distinct lookahead sets on two different reductions can collide upon merging, creating a Reduce-Reduce conflict (C is TRUE!). Classic GATE trap: NOT every LL(1) grammar is SLR(1) (though every LL(1) is CLR(1)), so D is FALSE!',
    steps: [
      'A: Strict inclusion LR(0) ⊂ SLR(1) ⊂ LALR(1) ⊂ CLR(1).',
      'B: Shift items have identical cores across merged CLR(1) states ⇒ no new S/R conflict possible.',
      'C: Union of lookaheads across two different reduce items can overlap ⇒ new R/R conflict possible.',
      'D: False — classic counterexample exists where a grammar is LL(1) and LALR(1) yet NOT SLR(1).',
    ],
    keyConcept: 'LR Parser Conflict Preservation During CLR(1) → LALR(1) State Merging',
  },
  {
    id: 'tough-cd-2',
    subject: 'Compiler Design',
    topic: 'Syntax Directed Translation & L-Attributed Definitions',
    marks: 2,
    type: 'MCQ',
    era: 'GATE 2007–2026 High-Rigor',
    prompt:
      'In a Syntax-Directed Definition (SDD), production A → X Y Z has semantic rules: X.i = A.i + 1, Y.i = X.s + Z.s, Z.i = Y.s, A.s = Z.s (where .i denotes inherited attributes and .s denotes synthesized attributes). Which classification applies to this SDD?',
    options: [
      { id: 'A', text: 'Neither S-attributed nor L-attributed' },
      { id: 'B', text: 'L-attributed, but not S-attributed' },
      { id: 'C', text: 'Both S-attributed and L-attributed' },
      { id: 'D', text: 'S-attributed, but not L-attributed' },
    ],
    correctAnswer: 'A',
    solution:
      'It uses inherited attributes (.i), so it is NOT S-attributed. For L-attributed, an inherited attribute of symbol Y can depend ONLY on inherited attributes of parent A and attributes of symbols to the LEFT of Y (i.e., X). Here Y.i depends on Z.s, where Z is to the RIGHT of Y! Therefore it violates L-attributed as well.',
    steps: [
      'Presence of inherited attributes (.i) rules out S-attributed.',
      'Rule Y.i = X.s + Z.s reads Z.s from symbol Z lying to the RIGHT of Y.',
      'Violates left-to-right dependency constraint ⇒ neither S-attributed nor L-attributed.',
    ],
    keyConcept: 'S-Attributed vs L-Attributed Dependency Constraints in SDDs',
  },
  {
    id: 'tough-cd-3',
    subject: 'Compiler Design',
    topic: 'Code Optimization & Live Variable Analysis',
    marks: 2,
    type: 'NAT',
    era: 'GATE 2007–2026 High-Rigor',
    extremeOnly: true,
    prompt:
      'Consider a basic block of three-address statements: (1) t1 = a + b; (2) t2 = t1 * c; (3) t3 = t2 - a; (4) t4 = t1 + d; (5) return t3 + t4. Assuming variables a, b, c, and d are already live in registers at block entry, and only the return value is live at exit (registers can be reused immediately after a value’s last use), what is the MINIMUM number of registers required to execute this basic block without spilling to memory?',
    correctAnswer: { min: 4, max: 4, exact: 4 },
    solution:
      'Because a, b, c, and d are all live at block entry (and used in statements 1, 1, 2, 4 respectively), the live set at entry is {a, b, c, d} of size 4. After (1), b dies and t1 is born -> {a, c, d, t1} (size 4). After (2), c dies and t2 is born -> {a, d, t1, t2} (size 4). After (3), a and t2 die -> {d, t1, t3} (size 3). After (4), d and t1 die -> {t3, t4} (size 2). Peak live-set size = maximum clique in the interference graph = 4 registers.',
    steps: [
      'At entry to statement (1), all 4 input variables {a, b, c, d} are live in registers ⇒ at least 4 registers required.',
      'Statement (1): b dies, t1 born ⇒ live {a, c, d, t1} (4).',
      'Statement (2): c dies, t2 born ⇒ live {a, d, t1, t2} (4).',
      'Statement (3): a, t2 die, t3 born ⇒ live {d, t1, t3} (3).',
      'Statement (4): d, t1 die, t4 born ⇒ live {t3, t4} (2). Maximum clique in interference graph = 4.',
    ],
    keyConcept: 'Register Allocation via Live-Range Interference Graph Coloring',
  },

  // ===================== COMPUTER ORGANIZATION & ARCHITECTURE =====================
  {
    id: 'tough-coa-1',
    subject: 'Computer Organization and Architecture',
    topic: 'IEEE-754 Single Precision Floating Point',
    marks: 2,
    type: 'MCQ',
    era: 'GATE 2007–2026 High-Rigor',
    prompt:
      'What decimal value is represented by the 32-bit IEEE-754 single-precision floating-point hexadecimal word 0xC1C80000?',
    options: [
      { id: 'A', text: '-25.0' },
      { id: 'B', text: '-12.5' },
      { id: 'C', text: '+25.0' },
      { id: 'D', text: '-50.0' },
    ],
    correctAnswer: 'A',
    solution:
      '0xC1C80000 in binary: 1100 0001 1100 1000 ... Sign bit S = 1 (negative). Next 8 exponent bits = 10000011₂ = 131 ⇒ unbiased exponent E = 131 − 127 = 4. Mantissa bits = 1001000...₂ = 1/2 + 1/16 = 0.5625. Value = −(1 + 0.5625) × 2^4 = −1.5625 × 16 = −25.0.',
    steps: [
      'Hex 0xC1C80000 = 1 | 10000011 | 10010000000000000000000.',
      'Sign = 1 (−); Exponent = 131 − 127 = 4.',
      'Significand = 1.1001₂ = 1 + 0.5 + 0.0625 = 1.5625.',
      'Value = −1.5625 × 2^4 = −25.0.',
    ],
    keyConcept: 'IEEE-754 Single Precision Format: (−1)^S × (1.M) × 2^(E−127)',
  },
  {
    id: 'tough-coa-2',
    subject: 'Computer Organization and Architecture',
    topic: '5-Stage Pipeline Forwarding & Load-Use Stalls',
    marks: 2,
    type: 'NAT',
    era: 'GATE 2007–2026 High-Rigor',
    extremeOnly: true,
    prompt:
      'Consider a classic 5-stage RISC pipeline (IF, ID, EX, MEM, WB) with full operand forwarding (EX→EX and MEM→EX) and register file write-then-read within the same cycle. Execute the 4-instruction sequence: I1: LW R1, 0(R2); I2: ADD R3, R1, R4; I3: SUB R5, R3, R1; I4: SW R5, 4(R2). How many total clock cycles are required to complete all 4 instructions (from I1 entering IF to I4 finishing WB)?',
    correctAnswer: { min: 9, max: 9, exact: 9 },
    solution:
      'Ideal 4 instructions take 5 + (4 − 1) = 8 cycles. Check hazards: I1(LW R1) → I2(ADD uses R1) is a Load-Use RAW hazard -> requires 1 mandatory stall cycle even with forwarding (R1 available after MEM of I1, forwarded to EX of I2). I2(ADD R3) → I3(SUB uses R3) is resolved via EX→EX forwarding (0 stalls). I3(SUB R5) → I4(SW stores R5) forwards to EX/MEM (0 stalls). Total cycles = 8 + 1 = 9.',
    steps: [
      'Without stalls, 4 instructions in a 5-stage pipeline require 5 + (4 − 1) = 8 cycles.',
      'I1 (LW R1) → I2 (ADD uses R1): Load-use hazard requires 1 bubble even with full forwarding.',
      'I2 → I3 (EX→EX forwarding) and I3 → I4 (EX→MEM forwarding) incur 0 stalls.',
      'Total clock cycles = 8 + 1 = 9.',
    ],
    keyConcept: '5-Stage Pipeline Timing with Forwarding & Load-Use Hazard Stalls',
  },
  {
    id: 'tough-coa-3',
    subject: 'Computer Organization and Architecture',
    topic: 'Two-Level Cache AMAT & Write Policies',
    marks: 2,
    type: 'NAT',
    era: 'GATE 2007–2026 High-Rigor',
    prompt:
      'A memory hierarchy has an L1 cache (hit time = 2 cycles, local miss rate = 10%), an L2 cache (hit time = 10 cycles, local miss rate = 20%), and main memory (miss penalty = 100 cycles). What is the Average Memory Access Time (AMAT) in clock cycles?',
    correctAnswer: { min: 5, max: 5, exact: 5 },
    solution:
      'AMAT = T_L1 + MR_L1 × (T_L2 + MR_L2 × T_Mem) = 2 + 0.10 × (10 + 0.20 × 100) = 2 + 0.10 × (10 + 20) = 2 + 3 = 5 cycles.',
    steps: [
      'L2 effective miss penalty = 10 + 0.20 × 100 = 30 cycles.',
      'AMAT = 2 + 0.10 × 30 = 5 cycles.',
    ],
    keyConcept: 'Hierarchical Multi-Level Cache AMAT Formula',
  },

  // ===================== COMPUTER NETWORKS =====================
  {
    id: 'tough-cn-1',
    subject: 'Computer Networks',
    topic: 'TCP Congestion Control (AIMD & ssthresh)',
    marks: 2,
    type: 'NAT',
    era: 'GATE 2007–2026 High-Rigor',
    prompt:
      'A TCP Tahoe connection has MSS = 1 KB and an initial ssthresh = 16 KB. Starting from cwnd = 1 KB at Round 1, it experiences a 3-duplicate-ACK loss event immediately when cwnd reaches 20 KB (and no other losses occur). After the loss event, how many MORE RTTs (starting from the reset cwnd = 1 KB) are needed for cwnd to reach the new ssthresh value?',
    correctAnswer: { min: 4, max: 4, exact: 4 },
    solution:
      'At loss (cwnd = 20 KB), new ssthresh = floor(20 / 2) = 10 KB, and Tahoe resets cwnd = 1 KB. Slow start doubles cwnd each RTT: RTT 0: 1 KB -> after 1 RTT: 2 KB -> after 2 RTTs: 4 KB -> after 3 RTTs: 8 KB -> after 4 RTTs: capped at ssthresh = 10 KB! So 4 RTTs are required.',
    steps: [
      'New ssthresh = cwnd / 2 = 20 / 2 = 10 KB.',
      'TCP Tahoe resets cwnd = 1 KB and enters Slow Start.',
      'Progression per RTT: 1 → 2 (1) → 4 (2) → 8 (3) → 10 (4, capped at ssthresh).',
      'Total additional RTTs = 4.',
    ],
    keyConcept: 'TCP Tahoe Slow-Start Exponential Growth & ssthresh Clamping',
  },
  {
    id: 'tough-cn-2',
    subject: 'Computer Networks',
    topic: 'Sliding Window Protocols (SR vs GBN)',
    marks: 2,
    type: 'NAT',
    era: 'GATE 2007–2026 High-Rigor',
    extremeOnly: true,
    prompt:
      'A 10 Mbps link has a one-way propagation delay of 20 ms and transmits 1000-byte data frames using Selective Repeat ARQ (ignore ACK transmission time). What is the MINIMUM number of bits required in the sequence number field to achieve 100% link utilization?',
    correctAnswer: { min: 7, max: 7, exact: 7 },
    solution:
      'Frame transmission time T_t = (1000 × 8 bits) / (10 × 10^6 bps) = 0.8 ms. Round-trip time = 2 × 20 ms = 40 ms. Required sender window W_s = ceil(1 + 2·T_p / T_t) = 1 + 40 / 0.8 = 51 frames. Selective Repeat requires sequence space 2^k ≥ 2 × W_s = 102 ⇒ smallest integer k with 2^k ≥ 102 is k = 7 (since 2^6 = 64 < 102 ≤ 128 = 2^7).',
    steps: [
      'T_t = 8000 bits / 10^7 bps = 0.8 ms; RTT = 40 ms.',
      'For 100% utilization: W_s ≥ 1 + 2·T_p / T_t = 1 + 40 / 0.8 = 51.',
      'Selective Repeat requires 2^k ≥ 2·W_s = 102 ⇒ k = ceil(log₂ 102) = 7 bits.',
    ],
    keyConcept: 'Selective Repeat Sequence Space Requirement: 2^k ≥ 2 · (1 + 2a)',
  },
  {
    id: 'tough-cn-3',
    subject: 'Computer Networks',
    topic: 'CIDR Longest Prefix Match & Supernetting',
    marks: 2,
    type: 'MCQ',
    era: 'GATE 2007–2026 High-Rigor',
    prompt:
      'A router has forwarding entries: (1) 192.168.16.0/21 → Eth0, (2) 192.168.20.0/22 → Eth1, (3) 192.168.22.0/23 → Eth2, (4) 0.0.0.0/0 → Eth3. Which outgoing interface is chosen for a packet destined to 192.168.23.145?',
    options: [
      { id: 'A', text: 'Eth2' },
      { id: 'B', text: 'Eth1' },
      { id: 'C', text: 'Eth0' },
      { id: 'D', text: 'Eth3' },
    ],
    correctAnswer: 'A',
    solution:
      'Check third octet 23 = 00010111₂: /21 covers 16..23 (matches Eth0), /22 covers 20..23 (matches Eth1), /23 covers 22..23 (matches Eth2). Under Longest Prefix Match (LPM), /23 wins ⇒ Eth2.',
    steps: [
      'Entry 1 (/21): 192.168.16.0 – 192.168.23.255 (match, prefix 21).',
      'Entry 2 (/22): 192.168.20.0 – 192.168.23.255 (match, prefix 22).',
      'Entry 3 (/23): 192.168.22.0 – 192.168.23.255 (match, prefix 23 — longest!).',
      'Longest Prefix Match selects Eth2.',
    ],
    keyConcept: 'IPv4 CIDR Longest Prefix Match (LPM) Forwarding',
  },

  // ===================== PROGRAMMING & DATA STRUCTURES =====================
  {
    id: 'tough-pds-1',
    subject: 'Programming and Data Structures',
    topic: 'C Pointers, Pointer Arithmetic & Strings',
    marks: 2,
    type: 'NAT',
    era: 'GATE 2007–2026 High-Rigor',
    prompt:
      'What integer value is printed by the following standard C program?',
    codeBlock: `#include <stdio.h>\nint main() {\n    int arr[] = {10, 20, 30, 40, 50, 60};\n    int *p[] = {arr, arr + 1, arr + 2, arr + 3, arr + 4, arr + 5};\n    int **pp = p;\n    pp++;\n    printf("%d", (int)(pp - p) + (*pp - arr) + (**pp));\n    return 0;\n}`,
    correctAnswer: { min: 22, max: 22, exact: 22 },
    solution:
      'Initially pp = &p[0]. After pp++, pp = &p[1]. Therefore: (pp - p) = 1; *pp = p[1] = arr + 1 so (*pp - arr) = 1; **pp = *(arr + 1) = arr[1] = 20. Sum = 1 + 1 + 20 = 22.',
    steps: [
      'pp++ advances pp from &p[0] to &p[1].',
      'pp − p = 1 (pointer difference in units of int*).',
      '*pp = arr + 1 ⇒ *pp − arr = 1.',
      '**pp = arr[1] = 20 ⇒ total = 1 + 1 + 20 = 22.',
    ],
    keyConcept: 'Multi-Level C Pointer Arithmetic & Indirection',
  },
  {
    id: 'tough-pds-2',
    subject: 'Programming and Data Structures',
    topic: 'AVL Trees & Minimum Nodes at Height h',
    marks: 2,
    type: 'NAT',
    era: 'GATE 2007–2026 High-Rigor',
    prompt:
      'Define the height of a single-node tree as 0. What is the MINIMUM number of nodes in an AVL tree of height 6?',
    correctAnswer: { min: 33, max: 33, exact: 33 },
    solution:
      'Recurrence for minimum nodes N(h) in an AVL tree of height h: N(0)=1, N(1)=2, N(h) = N(h−1) + N(h−2) + 1. Compute: N(2)=4, N(3)=7, N(4)=12, N(5)=20, N(6)=33.',
    steps: [
      'N(0) = 1, N(1) = 2.',
      'N(2) = 2 + 1 + 1 = 4; N(3) = 4 + 2 + 1 = 7; N(4) = 7 + 4 + 1 = 12.',
      'N(5) = 12 + 7 + 1 = 20; N(6) = 20 + 12 + 1 = 33.',
    ],
    keyConcept: 'AVL Tree Fibonacci Recurrence: N(h) = N(h−1) + N(h−2) + 1',
  },
  {
    id: 'tough-pds-3',
    subject: 'Programming and Data Structures',
    topic: 'C Static Variables & Recursion',
    marks: 2,
    type: 'NAT',
    era: 'GATE 2007–2026 High-Rigor',
    extremeOnly: true,
    prompt:
      'What value is returned by calling f(5) in the following C function?',
    codeBlock: `int f(int n) {\n    static int r = 0;\n    if (n <= 0) return 1;\n    if (n > 3) {\n        r = n;\n        return f(n - 2) + 2;\n    }\n    return f(n - 1) + r;\n}`,
    correctAnswer: { min: 18, max: 18, exact: 18 },
    solution:
      'Trace call stack carefully (note static r is shared and updated BEFORE returning!): f(5): n=5>3 ⇒ r=5, returns f(3)+2. f(3): n=3≤3 ⇒ returns f(2)+r. f(2) ⇒ returns f(1)+r. f(1) ⇒ returns f(0)+r. f(0) ⇒ returns 1. Unwinding with r=5: f(1)=1+5=6; f(2)=6+5=11; f(3)=11+5=16; f(5)=16+2=18.',
    steps: [
      'f(5) sets static r = 5 and calls f(3) + 2.',
      'f(3) → f(2) → f(1) → f(0) = 1, none modifying r (r stays 5).',
      'Unwind: f(1) = 6, f(2) = 11, f(3) = 16, f(5) = 16 + 2 = 18.',
    ],
    keyConcept: 'Static Storage Duration Across Recursive Activations in C',
  },

  // ===================== DIGITAL LOGIC =====================
  {
    id: 'tough-dl-1',
    subject: 'Digital Logic',
    topic: 'K-Map Essential Prime Implicants',
    marks: 2,
    type: 'NAT',
    era: 'GATE 2007–2026 High-Rigor',
    prompt:
      'Consider the 4-variable Boolean function f(A, B, C, D) = Σm(0, 1, 2, 5, 7, 8, 9, 10, 13, 15). How many ESSENTIAL Prime Implicants (EPIs) does f have?',
    correctAnswer: { min: 2, max: 2, exact: 2 },
    solution:
      'Prime implicants of Σm(0,1,2,5,7,8,9,10,13,15): (1) Quad {0, 2, 8, 10} = B′D′ — uniquely covers m2 and m10 ⇒ EPI! (2) Quad {5, 7, 13, 15} = BD — uniquely covers m7 and m15 ⇒ EPI! (3) Quad {0, 1, 8, 9} = B′C′ — covers m1, m9 (wait: m1 and m9 are ONLY covered by {0,1,8,9} OR {1,5,9,13}? Check {1,5,9,13} = C′D! Both {0,1,8,9} and {1,5,9,13} cover m1 and m9!). Therefore neither {0,1,8,9} nor {1,5,9,13} has a unique minterm! Exact number of EPIs = 2.',
    steps: [
      'List all prime implicants: P1 = B′D′ {0,2,8,10}, P2 = BD {5,7,13,15}, P3 = B′C′ {0,1,8,9}, P4 = C′D {1,5,9,13}.',
      'm2 and m10 are covered ONLY by P1 ⇒ P1 is essential.',
      'm7 and m15 are covered ONLY by P2 ⇒ P2 is essential.',
      'm1 and m9 are covered by both P3 and P4 ⇒ neither P3 nor P4 is essential.',
      'Total Essential Prime Implicants = 2.',
    ],
    keyConcept: 'Prime Implicant Chart & Essential Prime Implicant Identification',
  },
  {
    id: 'tough-dl-2',
    subject: 'Digital Logic',
    topic: 'Carry-Lookahead vs Ripple-Carry Adder Delay',
    marks: 2,
    type: 'NAT',
    era: 'GATE 2007–2026 High-Rigor',
    extremeOnly: true,
    prompt:
      'A 4-bit ripple-carry adder is built from four identical full adders. Each full adder takes 15 ns to compute its carry-out (from any input including carry-in) and 20 ns to compute its sum bit (from carry-in). What is the WORST-CASE total propagation delay (in ns) for ALL 4 sum bits and the final carry-out to stabilize?',
    correctAnswer: { min: 65, max: 65, exact: 65 },
    solution:
      'Carry into bit 1 stabilizes at 15 ns, into bit 2 at 30 ns, into bit 3 (MSB) at 45 ns. From carry-in to bit 3: final carry-out stabilizes at 45 + 15 = 60 ns, whereas MSB sum bit S3 stabilizes at 45 + 20 = 65 ns. Worst-case settling time = max(60, 65) = 65 ns.',
    steps: [
      'c1 = 15 ns, c2 = 30 ns, c3 = 45 ns.',
      'c4 = c3 + 15 = 60 ns; S3 = c3 + 20 = 65 ns.',
      'Total worst-case delay = max(60, 65) = 65 ns.',
    ],
    keyConcept: 'Critical Path Delay Analysis in Ripple-Carry Adders',
  },

  // ===================== ENGINEERING MATHEMATICS =====================
  {
    id: 'tough-em-1',
    subject: 'Engineering Mathematics',
    topic: 'Linear Algebra — Rank & Nullity',
    marks: 2,
    type: 'NAT',
    era: 'GATE 2007–2026 High-Rigor',
    prompt:
      'Let A be a 5 × 5 real matrix where every entry is equal to 3. What is the sum of the geometric multiplicity of eigenvalue 0 and the largest eigenvalue of A?',
    correctAnswer: { min: 19, max: 19, exact: 19 },
    solution:
      'A = 3·J_5 has rank 1, so nullity = 5 − 1 = 4 ⇒ geometric multiplicity of eigenvalue 0 is 4. Since trace(A) = 5 × 3 = 15 and four eigenvalues are 0, the single non-zero (largest) eigenvalue is 15. Required sum = 4 + 15 = 19.',
    steps: [
      'All 5 rows are identical ⇒ rank(A) = 1.',
      'Nullity = dim(Null(A)) = 5 − 1 = 4 = geometric multiplicity of λ = 0.',
      'Trace(A) = 3 + 3 + 3 + 3 + 3 = 15 ⇒ remaining eigenvalue λ_max = 15.',
      'Sum = 4 + 15 = 19.',
    ],
    keyConcept: 'Rank-1 Matrix Eigenvalues & Rank-Nullity Theorem',
  },
  {
    id: 'tough-em-2',
    subject: 'Engineering Mathematics',
    topic: 'Discrete Math — Inclusion-Exclusion & Onto Functions',
    marks: 2,
    type: 'NAT',
    era: 'GATE 2007–2026 High-Rigor',
    prompt:
      'How many surjective (onto) functions exist from a set A of size 5 to a set B of size 3?',
    correctAnswer: { min: 150, max: 150, exact: 150 },
    solution:
      'By Inclusion-Exclusion: Onto(5, 3) = 3^5 − C(3,1)·2^5 + C(3,2)·1^5 = 243 − 3(32) + 3(1) = 243 − 96 + 3 = 150.',
    steps: [
      'Apply Inclusion-Exclusion: Σ_{k=0}^{3} (−1)^k C(3, k) (3 − k)^5.',
      '= 3^5 − 3·2^5 + 3·1^5 − 0 = 243 − 96 + 3 = 150.',
    ],
    keyConcept: 'Inclusion-Exclusion Formula for Surjective Functions',
  },
  {
    id: 'tough-em-3',
    subject: 'Engineering Mathematics',
    topic: 'Probability — Bayes Theorem & Conditional Expectation',
    marks: 2,
    type: 'NAT',
    era: 'GATE 2007–2026 High-Rigor',
    extremeOnly: true,
    prompt:
      'A fair die is rolled repeatedly until a 6 appears for the first time. Given that ALL rolls prior to the first 6 showed EVEN numbers (2 or 4), what is the expected TOTAL number of rolls (including the final 6)? (Round to 2 decimal places)',
    correctAnswer: { min: 1.48, max: 1.52, exact: 1.5 },
    solution:
      'Conditioned on every roll being in {2, 4, 6}, the process is equivalent to rolling a uniform 3-sided die {2, 4, 6} until 6 appears? WAIT CAREFULLY — CLASSIC GATE/PROBABILITY TRAP! Let E be the event that all outcomes before the first 6 are in {2, 4}. P(N=k ∧ E) = (2/6)^(k−1) · (1/6). Sum over k≥1: P(E) = (1/6) / (1 − 1/3) = 1/4. Wait: P(N=k | E) = [(1/3)^(k−1) · (1/6)] / (1/4) = (2/3)·(1/3)^(k−1)! That is a Geometric distribution with parameter p = 2/3!! Hence E[N | E] = 1 / (2/3) = 1.5! (NOT 3, which is the famous trap!).',
    steps: [
      'Event E = "all outcomes before the first 6 are in {2, 4}".',
      'P(N = k and E) = (2/6)^(k−1) × (1/6) = (1/3)^(k−1) × (1/6).',
      'Total probability P(E) = Σ (1/6)(1/3)^(k−1) = (1/6) / (2/3) = 1/4.',
      'Conditional PMF P(N = k | E) = (2/3) · (1/3)^(k−1) ⇒ Geometric(p = 2/3).',
      'Expected value E[N | E] = 1 / (2/3) = 1.5.',
    ],
    keyConcept: 'Conditional Geometric Expectation Trap (Conditioning on Forbidden Outcomes)',
  },
  {
    id: 'tough-em-4',
    subject: 'Engineering Mathematics',
    topic: 'Graph Theory — Chromatic Polynomial & Spanning Trees',
    marks: 2,
    type: 'NAT',
    era: 'GATE 2007–2026 High-Rigor',
    prompt:
      'How many distinct labeled spanning trees does the complete bipartite graph K_{2, 4} contain?',
    correctAnswer: { min: 32, max: 32, exact: 32 },
    solution:
      'By the generalized Cayley/Kirchhoff formula for complete bipartite graphs K_{m, n}, the number of labeled spanning trees is m^(n−1) · n^(m−1). For m = 2, n = 4: 2^(4−1) × 4^(2−1) = 2^3 × 4^1 = 8 × 4 = 32.',
    steps: [
      'Spanning tree count of K_{m,n} = m^(n−1) · n^(m−1).',
      'Substitute m = 2, n = 4: 2^3 × 4^1 = 8 × 4 = 32.',
    ],
    keyConcept: 'Kirchhoff Spanning Tree Formula for Complete Bipartite Graphs: m^(n−1) n^(m−1)',
  },

  // ===================== GENERAL APTITUDE =====================
  {
    id: 'tough-ga-1',
    subject: 'General Aptitude',
    topic: 'Combinatorics & Probability',
    marks: 2,
    type: 'NAT',
    era: 'GATE 2007–2026 High-Rigor',
    prompt:
      'In how many distinct ways can 6 identical gold coins be distributed among 4 distinct boxes such that every box receives AT LEAST one coin?',
    correctAnswer: { min: 10, max: 10, exact: 10 },
    solution:
      'Stars-and-bars with positive integer constraint x1 + x2 + x3 + x4 = 6 (x_i ≥ 1): C(6 − 1, 4 − 1) = C(5, 3) = 10.',
    steps: [
      'Place 1 coin in each of the 4 boxes first; 2 identical coins remain.',
      'Distribute remaining 2 coins freely among 4 boxes: C(2 + 4 − 1, 4 − 1) = C(5, 3) = 10.',
    ],
    keyConcept: 'Stars and Bars (Positive Integer Compositions): C(n − 1, k − 1)',
  },
  {
    id: 'tough-ga-2',
    subject: 'General Aptitude',
    topic: 'Analytical & Quantitative Reasoning',
    marks: 2,
    type: 'NAT',
    era: 'GATE 2007–2026 High-Rigor',
    prompt:
      'What is the acute angle (in degrees) between the hour hand and the minute hand of a standard analog clock at 3:20? (Enter an exact number)',
    correctAnswer: { min: 20, max: 20, exact: 20 },
    solution:
      'Angle = |30H − 5.5M| = |30(3) − 5.5(20)| = |90 − 110| = 20 degrees.',
    steps: [
      'Minute hand at 20 min = 20 × 6° = 120°.',
      'Hour hand at 3:20 = 3 × 30° + 20 × 0.5° = 100°.',
      'Acute angle = |120° − 100°| = 20°.',
    ],
    keyConcept: 'Clock Hand Angle Formula: θ = |30H − 5.5M|',
  },
  {
    id: 'tough-ga-3',
    subject: 'General Aptitude',
    topic: 'Number Theory & Remainders',
    marks: 2,
    type: 'NAT',
    era: 'GATE 2007–2026 High-Rigor',
    extremeOnly: true,
    prompt:
      'What is the remainder when 7^2026 is divided by 100?',
    correctAnswer: { min: 49, max: 49, exact: 49 },
    solution:
      'Powers of 7 mod 100 cycle with period 4: 7^1 ≡ 07, 7^2 ≡ 49, 7^3 ≡ 43, 7^4 ≡ 01 (mod 100). Since 2026 = 4 × 506 + 2, 7^2026 ≡ (7^4)^506 × 7^2 ≡ 1 × 49 = 49 (mod 100).',
    steps: [
      'Compute 7^4 = 2401 ≡ 1 (mod 100) ⇒ cycle length is 4.',
      'Divide exponent by 4: 2026 mod 4 = 2.',
      '7^2026 ≡ 7^2 = 49 (mod 100).',
    ],
    keyConcept: 'Euler’s Theorem & Cyclicity of Last Two Digits (mod 100)',
  },
];

export function instantiateToughQuestion(
  tpl: ToughTemplate,
  id: string,
  difficulty: 'GATE Level' | 'Extremely Hard',
  marksOverride: 1 | 2,
  questionNumber: number,
  section: 'General Aptitude' | 'Computer Science & IT'
): Question {
  const sourceCategory =
    difficulty === 'Extremely Hard'
      ? 'Original Extremely Hard Mock'
      : 'Original GATE-Level Mock';
  const sourceLabel =
    difficulty === 'Extremely Hard'
      ? `GateArena Extreme · ${tpl.era}`
      : `GateArena GATE Level · ${tpl.era}`;

  return {
    id,
    questionNumber,
    section,
    subject: tpl.subject,
    topic: tpl.topic,
    type: tpl.type,
    marks: marksOverride,
    negativeMarks: getNegativeMarks(tpl.type, marksOverride),
    difficulty,
    sourceCategory,
    sourceLabel,
    prompt: tpl.prompt,
    codeBlock: tpl.codeBlock,
    options: tpl.options,
    correctAnswer: tpl.correctAnswer,
    solution: tpl.solution,
    steps: tpl.steps,
    keyConcept: tpl.keyConcept,
    optionExplanations: tpl.optionExplanations,
  };
}
