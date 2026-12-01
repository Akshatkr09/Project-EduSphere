# EduSphere Pack 07 - Assessment Engine

## What this adds

Pack 07 adds an end-to-end objective assessment workflow using the existing Prisma models. It does not change the Prisma schema, add dependencies, run migrations, or reset data.

### Instructor / Course Author / Admin
- Create QUIZ or EXAM drafts for a course they are authorized to manage.
- Configure pass percentage, maximum attempts, optional time limit, availability and due dates through the API.
- Add single-answer or multi-answer multiple-choice questions with unique options, exact correct answer values, points and optional explanations.
- Publish an assessment only after at least one question exists.
- Published assessments are immutable. Create a new version to carry the configuration and questions forward into a new editable draft.

### Learner
- View only published assessments in courses where they have an active enrollment.
- Start or resume an in-progress attempt.
- Submit answers once. Grading is deterministic and performed by the API, not trusted from browser-supplied scores.
- The API enforces availability windows, due dates, attempt limits and time limits.
- Results include score, maximum score, pass/fail and per-question correctness/explanations after submission.

### Security and integrity
- Correct answers are never included in the learner assessment listing or in-progress attempt listing.
- Attempts are scoped to the authenticated learner.
- Assessment authoring is restricted to INSTRUCTOR, COURSE_AUTHOR and ADMIN roles, with course ownership checks.
- Attempt creation uses a serializable transaction and bounded retry for Prisma serialization conflicts. Unique idempotency keys are replay-safe only for the same learner and assessment.
- Submission re-checks attempt ownership/status and grades against server-stored correct answers.
- Audit events are recorded for assessment creation, publication, version creation, attempt start and grading.

## API endpoints

All paths are prefixed with `/api/v1/assessments`.

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | `/courses/:courseId` | Instructor, Course Author, Admin | Create assessment draft |
| POST | `/:assessmentId/questions` | Instructor, Course Author, Admin | Add question to draft |
| POST | `/:assessmentId/publish` | Instructor, Course Author, Admin | Publish assessment |
| POST | `/:assessmentId/versions` | Instructor, Course Author, Admin | Clone as next draft version |
| GET | `/courses/:courseId/mine` | Enrolled learner | List published assessments without answer keys |
| POST | `/:assessmentId/attempts` | Enrolled learner | Start or replay attempt |
| POST | `/attempts/:attemptId/submit` | Attempt owner | Submit and grade attempt |
| GET | `/attempts/:attemptId` | Attempt owner | Read own attempt/result |

### Create assessment

```json
{
  "title": "Java fundamentals",
  "instructions": "Choose the best answer.",
  "type": "QUIZ",
  "passingPercent": 60,
  "maxAttempts": 3,
  "timeLimitMinutes": 20,
  "availableFrom": null,
  "dueAt": null
}
```

### Add question

```json
{
  "prompt": "Which keyword declares a constant in JavaScript?",
  "options": ["const", "let", "var"],
  "correctAnswer": "const",
  "explanation": "const declares a block-scoped binding that cannot be reassigned.",
  "points": 2
}
```

For multi-select, `correctAnswer` is an array containing the exact option strings. The learner UI uses checkboxes and submits an array; a one-element array is also valid for a single-answer question.

## Apply

Run the Pack 07 PowerShell script from the repository root (`C:\EduSphere`). It creates a timestamped backup before replacing files. The script intentionally does not touch `.env`, Prisma schema/migrations, database contents, package files or lockfiles.

## Verification

The pack adds pure grading/idempotency tests and API role-boundary tests. The current test suite still needs to be run in the user's local repository after applying the pack:

```powershell
npm run build --workspace @edusphere/api
npm test --workspace @edusphere/api
npm run build --workspace @edusphere/web
```

This delivery was assembled against the Pack 01 foundation layered with Packs 02-06. The container used to assemble it did not contain the project's installed `node_modules`, so a full TypeScript build, Vitest run and browser E2E run were not performed here. The source files passed TypeScript transpilation syntax checks only.

## Current limitations

- The engine currently supports objective single-select and multi-select questions only. Essay/free-text questions and manual grading are not included.
- The UI supports adding questions and publishing, but does not yet expose assessment availability/deadline fields; those are supported by the API.
- The UI resumes an in-progress attempt but does not show a live countdown. The server remains authoritative and rejects late submissions.
- No database-backed concurrency integration test or Playwright E2E test is included in this pack. The transaction logic and role/grade helper tests are not a substitute for those tests.
- Assessment version creation clones the source assessment and its questions. Existing attempts remain attached to their original assessment version.
