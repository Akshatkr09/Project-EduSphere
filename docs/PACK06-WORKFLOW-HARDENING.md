# EduSphere Pack 06 — Workflow Hardening & Learner Integration

This pack builds on Packs 02–05. It does not replace the project foundation and does not alter the Prisma schema.

## Included changes

### API
- Assignment submission is executed in a PostgreSQL serializable transaction with bounded retries for Prisma `P2034` serialization conflicts.
- Idempotency replays are accepted only when both learner ID and assignment ID match the original submission.
- Unique-key race recovery returns a replay only for the same learner and assignment; otherwise it returns a conflict.
- The learner assignment endpoint includes criterion-level score and feedback details for the latest submission.
- Grading uses a conditional status transition as a transactional claim so two assessors cannot both grade the same pending submission concurrently.
- Existing rubric scores are updated on a returned submission's re-evaluation.
- A grade notification is created for the learner in the same transaction as the grade and audit log.
- Returned submissions are included in the assessor review queue for re-evaluation.
- Video and file lessons require a valid media URL on create and on updates that result in a media lesson.

### Web
- Learners can see published assignments inside the course page, in addition to the existing learner workspace.
- Course assignment UI displays instructions, deadlines, rubric criteria, submission status, total grade and criterion feedback.
- Course-page submissions support a written response and/or a file URL.
- Submission idempotency keys are retained after a network failure and reused on retry.
- Learner workspace submission retries also reuse the same idempotency key and avoid non-null assertion crashes when refreshing stale assignment lists.
- Instructor/Course Author lesson builder exposes a media URL field for video/file lesson types.

### Tests
- Adds API role-boundary regression tests for learner/assessor/instructor restrictions.

## Apply

Run `APPLY-TO-REPO.ps1` from the extracted pack folder. The script verifies Packs 02–05 prerequisites, creates a timestamped backup under `.upgrade-backup\Pack06-*`, then copies the patch files.

No migration, Prisma generation, package installation, or database reset is required.

## Verification

From `C:\EduSphere`:

```powershell
npm run build --workspace @edusphere/api
npm test --workspace @edusphere/api
npm run build --workspace @edusphere/web
```

## Explicit limitations (not claimed as complete)

- File submissions still use a URL; this pack does not provision object storage or implement binary upload.
- The assessment/quiz authoring and attempt engine is not implemented by this pack.
- The new tests cover role boundaries. They do not replace database-backed concurrency and full end-to-end tests; those should be added/run against the local PostgreSQL environment.
- This patch does not introduce assignment resubmission. A learner may submit once per assignment under the current data model.
