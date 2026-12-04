# GateArena Structured JSON Question Bank

All questions used across **Mock Tests** and **Previous Year Questions (PYQ Practice & Full Papers)** are stored directly in separate, structured JSON files in this directory so the backend loads papers straight from JSON without runtime procedural question generation.

## Directory Layout

- `manifest.json` — Master index mapping every Mock Test ID, Full PYQ Paper ID, and PYQ Practice subject to its JSON file.
- `mocks/`
  - `beginner/full/` — 2 Full-Length Beginner Mock Tests (65 Qs, 100 Marks each)
  - `beginner/subject/` — 11 Subject-wise Beginner Mock Tests (25 Qs, 30 Marks each)
  - `gate-level/full/` — 3 Full-Length GATE Level Mock Tests (65 Qs, 100 Marks each)
  - `gate-level/subject/` — 11 Subject-wise GATE Level Mock Tests (25 Qs, 30 Marks each)
  - `extremely-hard/full/` — 2 Full-Length Extremely Hard Mock Tests (65 Qs, 100 Marks each)
  - `extremely-hard/subject/` — 11 Subject-wise Extremely Hard Mock Tests (25 Qs, 30 Marks each)
- `pyq/`
  - `papers/` — 5 Full GATE CS & IT Previous Year Papers (`pyq-full-2022.json` through `pyq-full-2026.json`, 65 Qs / 100 Marks each)
  - `practice/` — 11 Subject-wise PYQ Practice JSON files (one per official GATE CS & IT subject)

## Editing or Adding Questions

You can edit any question, option, answer key, or step-by-step solution directly in its `.json` file and restart the server — `src/server/questionStore.ts` reads directly from these JSON files.
