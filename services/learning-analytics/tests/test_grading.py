import pytest
from app.schemas import MCQItem, RubricCriterionScore
from app.grading import grade_mcq, aggregate_rubric, prepare_certificate


def test_mcq_grading_is_deterministic_and_weighted():
    items = [
        MCQItem(question_id="q1", correct_answer="A", learner_answer="A", points=2),
        MCQItem(question_id="q2", correct_answer="B", learner_answer="C", points=1),
    ]
    result = grade_mcq(items, passing_percent=60)
    assert result["earned_points"] == 2
    assert result["max_points"] == 3
    assert result["percentage"] == 66.67
    assert result["passed"] is True


def test_rubric_aggregation():
    result = aggregate_rubric([RubricCriterionScore(criterion_id="clarity", points_awarded=8, max_points=10)], 60)
    assert result["percentage"] == 80
    assert result["passed"] is True


def test_rubric_rejects_score_above_maximum():
    with pytest.raises(ValueError):
        aggregate_rubric([RubricCriterionScore(criterion_id="clarity", points_awarded=11, max_points=10)])


def test_certificate_requires_all_course_requirements():
    base = {"learner_id": "u1", "course_id": "c1", "learner_name": "Alex", "course_title": "Web 101", "completed_lessons": 4, "total_lessons": 4, "assessment_average": 75, "required_average": 60}
    assert prepare_certificate(base)["eligible"] is True
    base["completed_lessons"] = 3
    assert prepare_certificate(base)["eligible"] is False


def test_certificate_rejects_failed_assessment_requirement():
    payload = {"learner_id": "u1", "course_id": "c1", "learner_name": "Alex", "course_title": "Web 101", "completed_lessons": 4, "total_lessons": 4, "assessment_average": 40, "required_average": 60}
    assert prepare_certificate(payload)["eligible"] is False
