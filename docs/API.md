# EduSphere REST API — Pack 01

Base URL: `http://localhost:4001/api/v1`

## Authentication

### `POST /auth/login`

```json
{ "email": "learner@edusphere.local", "password": "Learn@2026!" }
```

Returns `{ "data": { "accessToken", "tokenType", "expiresIn", "user" } }`. Send `Authorization: Bearer <accessToken>` to protected endpoints.

### `GET /auth/me`

Returns the authenticated account summary.

## Health

- `GET /health/live` — process liveness, no dependency required.
- `GET /health/ready` — checks PostgreSQL connectivity.

## Courses

### `GET /courses`

Optional query parameters: `q`, `category`, `level`, `page` (default 1), `pageSize` (default 12, maximum 50). Only published courses are returned.

### `GET /courses/:slug`

Returns published course details, ordered topics and published lesson metadata. Lesson body is intentionally not exposed on the public catalogue response.

### `POST /courses`

Roles: `INSTRUCTOR`, `COURSE_AUTHOR`, `ADMIN`.

```json
{
  "title": "API Design Fundamentals",
  "shortDescription": "Design clean and predictable HTTP APIs.",
  "description": "A practical course description with at least thirty characters.",
  "category": "Engineering",
  "level": "BEGINNER",
  "language": "English",
  "estimatedMinutes": 90
}
```

Creates a draft course. Publishing and detailed topic/lesson authoring are part of a later pack.

## Learning

### `POST /learning/enrollments`

Role: `LEARNER`.

```json
{ "courseId": "<published-course-id>" }
```

Enrollment is unique per learner and course. Repeating the call returns the existing enrollment with `alreadyEnrolled: true`.

### `GET /learning/enrollments/me`

Role: `LEARNER`. Returns enrolled courses and progress totals.

### `POST /learning/progress`

Role: `LEARNER`.

```json
{ "lessonId": "<published-lesson-id>", "lastPositionSeconds": 0, "completed": true }
```

Requires an active enrollment. Lessons must be completed in course order. The API persists progress in a transaction and marks an enrollment completed when every published lesson is complete.

## Error shape

```json
{
  "error": { "code": "FORBIDDEN", "message": "You do not have permission to perform this action." },
  "requestId": "request-correlation-id"
}
```

Validation errors use `VALIDATION_ERROR` and include field-level `details`. Responses include the `x-request-id` header.

## FastAPI analytics/grading service (port 8003)

- `GET /health/live` — liveness.
- `POST /v1/grading/mcq` — deterministic exact-match MCQ scoring with weighted points.
- `POST /v1/grading/rubric` — rubric score aggregation; rejects scores above criterion maximums.
- `POST /v1/analytics/course-completion` — course completion summary for a supplied cohort.
- `POST /v1/analytics/at-risk` — transparent threshold-based at-risk flags.
- `POST /v1/certificates/prepare` — prepares eligibility data; it does not issue a certificate.
- `POST /v1/imports/assignment-metadata` — validates a bounded CSV string and reports valid/rejected rows.

Interactive OpenAPI docs are available at `http://localhost:8003/docs`. The analytics calculations are deterministic and operate on request data; the Express API remains the source of truth for persisted LMS records.
