# EduSphere

A learning management, course authoring and assessment platform. This repository is being delivered in staged implementation packs aligned to the 15-assessment project brief. The first pack establishes the monorepo, persistent data model, identity foundation, course discovery, enrollment/progress vertical slice, and a separate deterministic Python grading/analytics service.

## Current implementation stage

**Pack 01 — Foundation + learning vertical slice**

Implemented in this pack:
- Next.js App Router learner-facing course catalogue, login, learner dashboard, lesson reader, and role-aware workspaces. TanStack Query manages server-state caching; Zod validates sign-in input.
- Express REST API with request IDs, structured request logs, safe error envelopes, security headers, CORS, rate limiting, JWT access tokens, and role middleware.
- PostgreSQL/Prisma schema covering users and roles, course hierarchy, prerequisites, enrollment, lesson progress, assessments and attempts, assignments and rubric grading, certificates, notifications, refresh-token records, and audit logs.
- Server-side course catalogue, course details, course draft creation, enrollment, sequential lesson unlock checks, and progress updates.
- Seed data for five demo roles and a published Web Development Foundations course.
- Python FastAPI service for deterministic MCQ grading, rubric aggregation, course completion analytics, transparent at-risk rules, certificate eligibility preparation, and bounded assignment-metadata CSV validation.
- Docker Compose for PostgreSQL and Redis; GitHub Actions checks for Node and Python.

Not yet implemented in this pack: full topic/lesson authoring UI and CRUD, assessment attempt lifecycle and versioning endpoints, assignments/submission/grading workflows, actual certificate issuance, notification delivery, provider integrations, background queues, full end-to-end tests, deployment, and incident simulation/RCA. These are planned in subsequent packs. Do not present them as completed until implemented and verified.

## Requirements

- Node.js 22 or newer
- npm 10 or newer
- Docker Desktop with Docker Compose
- Python 3.11 for the analytics service

## First-time setup (Windows PowerShell)

1. Copy the API environment template and create the web API URL setting:

```powershell
Copy-Item .env.example apps\api\.env
"NEXT_PUBLIC_API_URL=http://localhost:4001/api/v1" | Set-Content apps\web\.env.local -Encoding ascii
```

2. Start infrastructure:

```powershell
docker compose up -d
```

3. Install JavaScript dependencies:

```powershell
npm install
```

4. Generate Prisma Client and create the initial database migration:

```powershell
npm run db:generate
Set-Location apps\api
npx prisma migrate dev --name init
Set-Location ..\..
```

5. Seed demo accounts and the sample course:

```powershell
npm run db:seed
```

6. Start API and web app (one command, two processes):

```powershell
npm run dev
```

7. In a separate terminal, start analytics:

```powershell
Set-Location services\learning-analytics
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
uvicorn app.main:app --reload --port 8003
```

## Local URLs

- Web: http://localhost:3000
- Express API: http://localhost:4001
- API liveness: http://localhost:4001/api/v1/health/live
- API readiness (requires database): http://localhost:4001/api/v1/health/ready
- FastAPI docs: http://localhost:8003/docs
- FastAPI liveness: http://localhost:8003/health/live

## Demo accounts

All seeded demo accounts use the local-only password `Learn@2026!`.

| Role | Email |
|---|---|
| Learner | learner@edusphere.local |
| Instructor | instructor@edusphere.local |
| Course author | author@edusphere.local |
| Assessor | assessor@edusphere.local |
| Administrator | admin@edusphere.local |

These credentials are for local demonstration only. Change the seed password and secrets before any public deployment. Do not use real learner records in this project demo.

## Quality checks

```powershell
npm run db:generate
npm run build
npm test
```

Python tests:

```powershell
Set-Location services\learning-analytics
python -m pytest -q
```

## API response conventions

Successful responses use a `data` property. Errors use an `error` object with a stable `code` and safe human-readable `message`. Request correlation is exposed using the `x-request-id` response header. Course listing supports `q`, `category`, `level`, `page`, and `pageSize` query parameters.

## Configuration and data ownership

PostgreSQL is intended to own authoritative LMS records. Redis is reserved for cache and asynchronous job use in later packs. The FastAPI service currently performs deterministic calculations on request payloads; it does not own or persist learner/course records. The Express API remains the owner of core LMS entities.

## Development notes

- Keep secrets in `.env`, never commit them.
- Use synthetic learner records only.
- Business rules must be enforced in the API, not only in the browser.
- Add regression tests for every fix to prerequisite, attempt-limit, grading, progress, or certificate logic.
- Use database transactions for state changes that must succeed or fail together.

## Analytics benchmark

From `services/learning-analytics` with the virtual environment active:

```powershell
python benchmarks/benchmark_grading.py
```

The benchmark processes a synthetic 50,000-question workload, verifies the result count and prints elapsed time and throughput. Timing is informational rather than a machine-dependent pass/fail threshold.
