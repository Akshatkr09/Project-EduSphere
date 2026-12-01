# EduSphere
````
EduSphere is a role-based Learning Management System designed to simplify online learning, course management, assessments, assignments, and evaluation.

The platform provides dedicated workspaces for learners, instructors, course authors, assessors, and administrators, with role-based access control and structured learning workflows.

---

## Features

### Role-Based Workspaces

EduSphere provides separate workspaces based on user roles:

- **Learner:** Browse courses, enroll, access lessons, track learning progress, attempt assessments, and submit assignments.
- **Instructor:** Manage assigned courses, create and manage assignments, define evaluation rubrics, and oversee learner activity.
- **Course Author:** Create and manage courses, organize topics and lessons, and submit courses for review.
- **Assessor:** Review submitted assignments, evaluate learner work using rubrics, provide feedback, and access review history.
- **Administrator:** Access administrative areas and oversee platform-level operations.

### Course Management

- Create and manage courses.
- Organize course content into topics and lessons.
- Support article, video, and file-based lesson content.
- Submit courses for review and publication.
- Manage learner access to published courses.

### Learning Experience

- Browse and access published courses.
- Enroll in available courses.
- Access structured lessons.
- Track course progress.
- View learning activity through the learner workspace.

### Assessment Engine

- Create and manage assessments.
- Support MCQ-based questions.
- Configure assessment availability and attempt limits.
- Support timed assessments.
- Maintain versioned assessment drafts.
- Evaluate submitted MCQ responses on the server.
- Prevent correct answers from being exposed before submission.

### Assignment and Evaluation Workflow

- Instructors can create assignments and configure evaluation rubrics.
- Learners can submit assignment responses.
- Submission validation checks enrollment, course publication, deadlines, and submission policies.
- Assessors can access a review queue.
- Evaluate submissions using rubrics.
- Provide marks and feedback.
- View previously reviewed submissions.

### Platform Foundations

- JWT-based authentication.
- Role-based access control (RBAC).
- PostgreSQL database with Prisma ORM.
- Redis service configured through Docker Compose.
- Express API with modular route organization.
- Separate Python FastAPI service for bounded processing and analytics.
- API tests and production build checks.

---

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js, React, TypeScript |
| Backend API | Node.js, Express.js, TypeScript |
| Database | PostgreSQL |
| ORM | Prisma |
| Cache / Infrastructure | Redis |
| Python Service | FastAPI |
| Authentication | JWT |
| Testing | Vitest |
| Containerization | Docker, Docker Compose |
| Package Management | npm Workspaces |

---

## System Architecture

```text
                    ┌──────────────────────┐
                    │      Web Client      │
                    │   Next.js + React    │
                    └──────────┬───────────┘
                               │
                               ▼
                    ┌──────────────────────┐
                    │     Express API      │
                    │   Authentication     │
                    │   RBAC & Workflows   │
                    └───────┬──────────────┘
                            │
                 ┌──────────┴───────────┐
                 │                      │
                 ▼                      ▼
        ┌─────────────────┐    ┌─────────────────┐
        │   PostgreSQL    │    │      Redis      │
        │   Prisma ORM    │    │  Infrastructure │
        └─────────────────┘    └─────────────────┘

                    ┌──────────────────────┐
                    │   Python FastAPI     │
                    │ Analytics & Bounded  │
                    │     Processing       │
                    └──────────────────────┘
````

## **Project Structure**

```
EduSphere/
│
├── apps/
│   ├── api/                  # Express backend API
│   │   ├── prisma/           # Prisma schema and migrations
│   │   └── src/
│   │       ├── routes/
│   │       ├── middleware/
│   │       └── ...
│   │
│   └── web/                  # Next.js frontend
│       ├── app/
│       ├── components/
│       └── ...
│
├── services/
│   └── learning-analytics/   # Python FastAPI service
│
├── docker-compose.yml
├── package.json
└── README.md
```

## **Getting Started**

Follow these steps to run EduSphere locally.

### **Prerequisites**

Make sure the following tools are installed:

- Node.js 22+
- npm
- Python 3.11+
- Docker Desktop
- Git

### **1. Clone the Repository**

```
git clone https://github.com/Akshatkr09/Project-EduSphere.git
cd Project-EduSphere
```

### **2. Install Dependencies**

```
npm install
```

### **3. Configure Environment Variables**

Copy the example API environment file:

```
Copy-Item apps/api/.env.example apps/api/.env
```

Configure the database connection in `apps/api/.env`:

```
DATABASE_URL="postgresql://edusphere:edusphere_dev@localhost:5440/edusphere?schema=public"
PORT=4001
WEB_ORIGIN="http://localhost:3000"
```

Create `apps/web/.env.local` with:

```
NEXT_PUBLIC_API_URL="http://localhost:4001/api/v1"
```

Make sure the environment variables match your local configuration.

### **4. Start Database and Redis**

Start the Docker services:

```
docker compose up -d
```

Check running containers:

```
docker compose ps
```

### **5. Run Database Migrations**

Generate the Prisma client:

```
npm run db:generate
```

Apply database migrations:

```
npm run db:migrate
```

### **6. Seed Demo Data**

Populate the database with demo users and sample course content:

```
npm run db:seed
```

### **7. Start the Application**

Run the frontend and backend together:

```
npm run dev
```

The application will be available at:

- Frontend: [http://localhost:3000](http://localhost:3000?utm_source=chatgpt.com)
- Backend API: [http://localhost:4001](http://localhost:4001?utm_source=chatgpt.com)

## **Running the Python Service**

The learning analytics service runs separately from the main application.

Navigate to the service directory:

```
cd services/learning-analytics
```

Create a virtual environment:

```
py -3.11 -m venv .venv
```

Activate it:

```
.\.venv\Scripts\Activate.ps1
```

Install dependencies:

```
python -m pip install -r requirements.txt
```

Start the FastAPI server:

```
uvicorn app.main:app --reload --port 8003
```

Access the API documentation:

[http://localhost:8003/docs](http://localhost:8003/docs?utm_source=chatgpt.com)

## **Demo Accounts**

The database seed script creates demo accounts for the different user roles.

| Role          | Email                       |
| ------------- | --------------------------- |
| Learner       | learner\@edusphere.local    |
| Instructor    | instructor\@edusphere.local |
| Course Author | author\@edusphere.local     |
| Assessor      | assessor\@edusphere.local   |
| Administrator | admin\@edusphere.local      |

**Demo password for all accounts:**

```
Learn@2026!
```

Use these accounts to explore the role-specific workspaces and workflows.

## **Useful URLs**

| Service               | URL                                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------------- |
| Web Application       | [http://localhost:3000](http://localhost:3000?utm_source=chatgpt.com)                                         |
| Express API           | [http://localhost:4001](http://localhost:4001?utm_source=chatgpt.com)                                         |
| API Health Check      | [http://localhost:4001/api/v1/health/live](http://localhost:4001/api/v1/health/live?utm_source=chatgpt.com)   |
| API Readiness Check   | [http://localhost:4001/api/v1/health/ready](http://localhost:4001/api/v1/health/ready?utm_source=chatgpt.com) |
| FastAPI Service       | [http://localhost:8003](http://localhost:8003?utm_source=chatgpt.com)                                         |
| FastAPI Documentation | [http://localhost:8003/docs](http://localhost:8003/docs?utm_source=chatgpt.com)                               |
| FastAPI Health Check  | [http://localhost:8003/health/live](http://localhost:8003/health/live?utm_source=chatgpt.com)                 |

## **Available Scripts**

Run these commands from the project root.

| Command               | Description                         |
| --------------------- | ----------------------------------- |
| `npm run dev`         | Start frontend and backend together |
| `npm run dev:api`     | Start the Express API               |
| `npm run dev:web`     | Start the Next.js frontend          |
| `npm run build`       | Build API and frontend              |
| `npm test`            | Run API tests                       |
| `npm run db:generate` | Generate Prisma client              |
| `npm run db:migrate`  | Apply database migrations           |
| `npm run db:seed`     | Seed demo data                      |

## **API Overview**

The Express API is organized into modular route groups.

| Route                 | Purpose                             |
| --------------------- | ----------------------------------- |
| `/api/v1/health`      | API health checks                   |
| `/api/v1/auth`        | Authentication                      |
| `/api/v1/courses`     | Course discovery and management     |
| `/api/v1/learning`    | Learner learning workflows          |
| `/api/v1/authoring`   | Course authoring                    |
| `/api/v1/assessments` | Assessment management and attempts  |
| `/api/v1/assignments` | Assignment creation and submissions |
| `/api/v1/review`      | Assessor review and history         |

### **Python Service Endpoints**

The FastAPI service provides separate processing and analytics endpoints.

| Endpoint                          | Purpose                      |
| --------------------------------- | ---------------------------- |
| `/v1/grading/mcq`                 | MCQ grading                  |
| `/v1/grading/rubric`              | Rubric-based grading support |
| `/v1/analytics/course-completion` | Course completion analytics  |
| `/v1/analytics/at-risk`           | At-risk learner analytics    |
| `/v1/certificates/prepare`        | Certificate preparation      |
| `/v1/imports/assignment-metadata` | Assignment metadata import   |
| `/health/live`                    | Service health check         |

## **Testing and Build**

Run the API test suite:

```
npm test
```

Build the application:

```
npm run build
```

For the Python service, run tests from its directory:

```
pytest
```

## **Current Implementation Notes**

EduSphere includes working authentication, role-based workspaces, course management, learner workflows, assessments, assignment submissions, and assessor evaluation.

Some capabilities are currently foundational or independently implemented rather than fully integrated:

- Assignment file submissions currently use a URL-based approach; a complete object-storage upload pipeline is not included.
- Redis is configured through Docker Compose but is not yet connected to the core application workflows.
- The Python FastAPI service runs independently and is not automatically integrated into every Express API workflow.
- Certificate functionality currently focuses on preparation rather than a complete issuance and delivery pipeline.
- External integrations such as email delivery, calendar synchronization, payments, and third-party video hosting are not implemented as complete workflows.
- Full browser-based end-to-end testing is not yet included.

## **Security Notes**

- Never commit real environment files or API secrets.
- Change demo credentials before using the application outside local development.
- Use secure environment variables for production deployments.
- Review authentication, authorization, and CORS settings before deployment.

## **License**

This project is developed for educational and demonstration purposes.

```
```ifies the result count and prints elapsed time and throughput. Timing is informational rather than a machine-dependent pass/fail threshold.
