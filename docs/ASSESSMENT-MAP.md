# EduSphere assessment implementation map

The supplied project brief defines 15 mandatory assessments. Work is intentionally staged; the presence of a schema or placeholder screen does not mean a full assessment has been completed.

| # | Assessment | Pack 01 status | Planned implementation |
|---|---|---|---|
| 01 | LMS learner and author frontend | Partial foundation: catalogue, login, learner dashboard, lesson reader, course draft form | Complete author builder, assessment UI, assignment submissions, admin reporting, accessibility and UI tests |
| 02 | LMS backend APIs | Partial: auth, courses, enrollment, progress | Topics/lessons CRUD, assessment attempts, submissions, grading, feedback, certificate APIs |
| 03 | Learning data model | Core Prisma entities defined | Migration review, constraints, query indexes, versioning, ER diagram and data-integrity tests |
| 04 | Learning authorization | JWT access and role middleware; learner enrollment ownership and lesson access checks | Course ownership, assessor scope, attempt policy, certificate authorization, refresh/revocation |
| 05 | Python grading and content utilities | Deterministic MCQ grading, rubric aggregation, CSV assignment-metadata validation and certificate preparation | CSV imports, assignment metadata, richer validation, benchmark and edge-case suite |
| 06 | FastAPI learning analytics | Completion, at-risk rules, health endpoint | Cohort analytics, course progress reports, documented synthetic dataset and benchmark |
| 07 | Progress and assessment engine | Sequential lesson unlock and progress persistence | Prerequisites, deadlines, attempt limits, re-evaluation and authoritative certificate eligibility |
| 08 | EdTech integrations | Not started | Mock/real video provider adapter, object storage, email/calendar sandbox and payment sandbox with timeout/retry/webhook/idempotency tests |
| 09 | Docker LMS environment | PostgreSQL and Redis Compose services | Containerize web, API, analytics and workers; reproducible all-in-one local environment |
| 10 | Git and course-content governance | Basic repo/workflow foundation | Protected branch guidance, reviewed changes, content versions, change history and migration review |
| 11 | LMS CI/CD | Basic Node/Python CI checks | Security scanning, regression matrix, image builds, staging and controlled release workflow |
| 12 | Learning workflow testing | API foundation tests and analytics unit/API tests | Integration, E2E, security and failure-path tests for grades, attempts, progress, certificates and enrollment conflicts |
| 13 | LMS API documentation | Initial REST routes and conventions documented | OpenAPI/Swagger and complete Postman collection with examples/error cases |
| 14 | LMS deployment | Not started | HTTPS deployment, private database network, object storage/video integration, backups and monitoring |
| 15 | LMS incident simulation | Not started | Reproduce seeded incidents, inspect logs/data, RCA, fix and regression-test each incident |

## Acceptance policy

An assessment is marked complete only when its business behavior is implemented, server-enforced, tested (including invalid and failure cases), documented, and supported by demonstrable evidence. Mock integrations must be clearly labelled as mocks.
