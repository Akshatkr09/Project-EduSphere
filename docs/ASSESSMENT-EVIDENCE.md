# Evidence capture checklist

Capture evidence only after running the actual application and checks. Suggested folder: `docs/evidence/`.

- [ ] Learner course catalogue and search/category filters.
- [ ] Learner account dashboard with an enrollment.
- [ ] Course page showing topics and lesson reader.
- [ ] Lesson progress saved; verify API response and persisted row in PostgreSQL.
- [ ] Instructor creates a draft course.
- [ ] Role denial: learner attempts instructor-only course creation and receives 403.
- [ ] API liveness and readiness endpoints.
- [ ] FastAPI Swagger UI and sample grading/analytics responses.
- [ ] Docker Compose services healthy.
- [ ] Backend test output, Python test output and GitHub Actions run.

Never include passwords, JWTs, `.env`, real learner records, or other secrets in evidence.
