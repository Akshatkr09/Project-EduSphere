from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_health():
    response = client.get("/health/live")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_analytics_validates_completion_input():
    response = client.post("/v1/analytics/course-completion", json={"learners": [{"learner_id": "l1", "completed_lessons": -1, "total_lessons": 3, "last_active_days": 1}]})
    assert response.status_code == 422
