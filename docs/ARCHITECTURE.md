# Architecture and service boundaries

## Services

### Web (`apps/web`)
Next.js App Router application. It renders the public course library and role-specific learning/workspace experiences. TanStack Query owns remote server-state caching; Zod provides client-side form validation. It does not own business rules or trusted progress/grade state.

### Core API (`apps/api`)
Express service. It owns identity and authorization decisions, course/catalogue records, enrollment, progress, assessment lifecycle, submissions, grading orchestration, and certificate issuance. PostgreSQL is the intended system of record.

### Learning analytics (`services/learning-analytics`)
FastAPI service for deterministic grading utilities and read-oriented analytics calculations. It receives validated request payloads and returns calculations. It does not persist or become the authoritative owner of learner/course data.

### Infrastructure
PostgreSQL is the primary relational database. Redis is reserved for caching, throttling or queue coordination. Later integration work will add a retry-safe worker/outbox strategy where asynchronous delivery is required.

## Key integrity decisions

- Enrollment is unique per learner and course.
- Lesson progress is unique per enrollment and lesson.
- Assessment attempt numbers are unique per assessment and learner; idempotency keys are unique.
- Assignment submission idempotency keys are unique.
- Certificates are unique per enrollment and certificate number.
- Important relationships use explicit foreign keys and deletion policies.
- Sequential lesson unlocks are checked by the API using persisted progress, not browser state.
- Progress update and completion evaluation run in a database transaction.
- JWT carries the user's ID, role and email; protected API routes verify it server-side.

## Current trade-offs

Pack 01 uses access JWTs and seeded password accounts to provide a working authentication baseline. Refresh-token rotation and revocation are represented in the data model but not yet exposed as an end-to-end flow. Course draft creation is available, while detailed topic/lesson authoring is reserved for the next pack. The analytics service is deterministic and request-driven; background processing will be introduced with the integration and job assessments.
