# Data model overview

PostgreSQL is the intended system of record. The Prisma schema in `apps/api/prisma/schema.prisma` provides the initial domain model.

| Entity | Responsibility |
|---|---|
| User | Identity, role and account status |
| Course | Course metadata, ownership, author and publication state |
| CoursePrerequisite | Course-to-course prerequisite relationship |
| Topic | Ordered course section |
| Lesson | Ordered learning item within a topic |
| Enrollment | Learner's course registration and lifecycle |
| LessonProgress | Per-enrollment completion and last playback position |
| Assessment | Versioned quiz/exam policy and publication state |
| AssessmentQuestion | Ordered question and trusted answer key |
| AssessmentAttempt | Learner attempt number, state, idempotency and result |
| AssessmentAnswer | Learner response and awarded points |
| Assignment | Coursework instructions and due-date policy |
| AssignmentSubmission | Learner work, status, idempotency and feedback |
| Rubric / RubricCriterion | Structured assessment criteria |
| RubricScore | Assessor's score and criterion feedback |
| Certificate | Issuance/revocation record tied to enrollment |
| Notification | User-facing event notification |
| RefreshToken | Hashed refresh-token record for future rotation/revocation workflow |
| AuditLog | Actor, operation, affected entity and request context |

Important uniqueness constraints include one enrollment per learner/course, one progress row per enrollment/lesson, unique attempt numbers per assessment/learner, globally unique idempotency keys, one score per submission/criterion, and one certificate per enrollment. Service-level authorization and transaction logic complement database constraints; neither should be replaced by frontend checks.
