from fastapi import FastAPI, HTTPException
from .schemas import MCQGradeRequest, RubricGradeRequest, CohortAnalyticsRequest, CertificatePreparationRequest
from .grading import grade_mcq, aggregate_rubric, prepare_certificate
from .content_utils import parse_assignment_metadata_csv
from .schemas import AssignmentMetadataImportRequest

app = FastAPI(title="EduSphere Learning Analytics", version="1.0.0", description="Deterministic grading utilities and transparent learning analytics.")


@app.get("/health/live")
def live():
    return {"status": "ok", "service": "edusphere-learning-analytics"}


@app.post("/v1/grading/mcq")
def mcq_grade(payload: MCQGradeRequest):
    return {"data": grade_mcq(payload.items, payload.passing_percent)}


@app.post("/v1/grading/rubric")
def rubric_grade(payload: RubricGradeRequest):
    try:
        return {"data": aggregate_rubric(payload.criteria, payload.passing_percent)}
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.post("/v1/analytics/course-completion")
def course_completion(payload: CohortAnalyticsRequest):
    learners = payload.learners
    percentages = [round((p.completed_lessons / p.total_lessons) * 100, 2) if p.total_lessons else 0.0 for p in learners]
    return {"data": {"learner_count": len(learners), "average_completion_percent": round(sum(percentages) / len(percentages), 2), "completed_count": sum(p.total_lessons > 0 and p.completed_lessons == p.total_lessons for p in learners), "completion_by_learner": [{"learner_id": p.learner_id, "completion_percent": value} for p, value in zip(learners, percentages)]}}


@app.post("/v1/analytics/at-risk")
def at_risk(payload: CohortAnalyticsRequest):
    flagged = []
    for learner in payload.learners:
        completion = learner.completed_lessons / learner.total_lessons if learner.total_lessons else 0
        reasons = []
        if learner.last_active_days >= 7:
            reasons.append("INACTIVE_7_DAYS")
        if learner.assessment_average is not None and learner.assessment_average < 50:
            reasons.append("LOW_ASSESSMENT_AVERAGE")
        if completion < 0.2 and learner.last_active_days >= 3:
            reasons.append("LOW_PROGRESS")
        if reasons:
            flagged.append({"learner_id": learner.learner_id, "reasons": reasons, "completion_percent": round(completion * 100, 2)})
    return {"data": {"thresholds": {"inactive_days": 7, "low_assessment_average": 50, "low_progress_fraction": 0.2, "low_progress_min_inactive_days": 3}, "at_risk_count": len(flagged), "learners": flagged}}


@app.post("/v1/certificates/prepare")
def certificate_prepare(payload: CertificatePreparationRequest):
    return {"data": prepare_certificate(payload.model_dump())}


@app.post("/v1/imports/assignment-metadata")
def import_assignment_metadata(payload: AssignmentMetadataImportRequest):
    try:
        return {"data": parse_assignment_metadata_csv(payload.csv_content)}
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
