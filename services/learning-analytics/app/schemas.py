from pydantic import BaseModel, Field, ConfigDict, field_validator


class MCQItem(BaseModel):
    model_config = ConfigDict(extra="forbid")
    question_id: str = Field(min_length=1, max_length=80)
    correct_answer: str | int | bool
    learner_answer: str | int | bool
    points: float = Field(gt=0, le=10000)


class MCQGradeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    items: list[MCQItem] = Field(min_length=1, max_length=500)
    passing_percent: float = Field(default=60, ge=0, le=100)


class RubricCriterionScore(BaseModel):
    model_config = ConfigDict(extra="forbid")
    criterion_id: str = Field(min_length=1, max_length=80)
    points_awarded: float = Field(ge=0, le=10000)
    max_points: float = Field(gt=0, le=10000)


class RubricGradeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    criteria: list[RubricCriterionScore] = Field(min_length=1, max_length=100)
    passing_percent: float = Field(default=60, ge=0, le=100)


class LearnerProgress(BaseModel):
    model_config = ConfigDict(extra="forbid")
    learner_id: str = Field(min_length=1, max_length=80)
    completed_lessons: int = Field(ge=0)
    total_lessons: int = Field(ge=0)
    last_active_days: int = Field(ge=0, le=3650)
    assessment_average: float | None = Field(default=None, ge=0, le=100)


class CohortAnalyticsRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    learners: list[LearnerProgress] = Field(min_length=1, max_length=10000)


class CertificatePreparationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    learner_id: str = Field(min_length=1, max_length=80)
    course_id: str = Field(min_length=1, max_length=80)
    learner_name: str = Field(min_length=1, max_length=160)
    course_title: str = Field(min_length=1, max_length=200)
    completed_lessons: int = Field(ge=0)
    total_lessons: int = Field(gt=0)
    assessment_average: float = Field(ge=0, le=100)
    required_average: float = Field(default=60, ge=0, le=100)


class AssignmentMetadataRow(BaseModel):
    model_config = ConfigDict(extra="forbid")
    submission_id: str = Field(min_length=1, max_length=80)
    learner_id: str = Field(min_length=1, max_length=80)
    assignment_id: str = Field(min_length=1, max_length=80)
    submitted_at: str = Field(min_length=10, max_length=40)
    file_url: str | None = Field(default=None, max_length=2048)

    @field_validator("submitted_at")
    @classmethod
    def validate_submitted_at(cls, value: str) -> str:
        from datetime import datetime
        try:
            datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError as exc:
            raise ValueError("submitted_at must be an ISO 8601 datetime.") from exc
        return value


class AssignmentMetadataImportRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    csv_content: str = Field(min_length=1, max_length=1_000_000)
