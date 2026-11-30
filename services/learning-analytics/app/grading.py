from collections.abc import Sequence
from .schemas import MCQItem, RubricCriterionScore


def grade_mcq(items: Sequence[MCQItem], passing_percent: float = 60) -> dict:
    """Deterministic, exact-match MCQ scoring. Correct answers must be supplied by trusted server code."""
    earned = sum(item.points for item in items if item.learner_answer == item.correct_answer)
    maximum = sum(item.points for item in items)
    percent = round((earned / maximum) * 100, 2) if maximum else 0.0
    return {
        "earned_points": round(earned, 2),
        "max_points": round(maximum, 2),
        "percentage": percent,
        "passed": percent >= passing_percent,
        "correct_count": sum(item.learner_answer == item.correct_answer for item in items),
        "question_count": len(items),
    }


def aggregate_rubric(criteria: Sequence[RubricCriterionScore], passing_percent: float = 60) -> dict:
    """Aggregate rubric scores, rejecting any criterion score above its maximum."""
    for criterion in criteria:
        if criterion.points_awarded > criterion.max_points:
            raise ValueError(f"Score exceeds maximum for criterion {criterion.criterion_id}.")
    earned = sum(item.points_awarded for item in criteria)
    maximum = sum(item.max_points for item in criteria)
    percent = round((earned / maximum) * 100, 2) if maximum else 0.0
    return {"earned_points": round(earned, 2), "max_points": round(maximum, 2), "percentage": percent, "passed": percent >= passing_percent}


def prepare_certificate(payload: dict) -> dict:
    lessons_complete = payload["total_lessons"] > 0 and payload["completed_lessons"] == payload["total_lessons"]
    assessments_passed = payload["assessment_average"] >= payload["required_average"]
    return {
        "eligible": lessons_complete and assessments_passed,
        "learner_id": payload["learner_id"],
        "course_id": payload["course_id"],
        "learner_name": payload["learner_name"],
        "course_title": payload["course_title"],
        "requirements": {"all_lessons_completed": lessons_complete, "assessment_requirement_met": assessments_passed},
    }
