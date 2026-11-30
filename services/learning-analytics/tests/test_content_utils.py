import pytest
from app.content_utils import parse_assignment_metadata_csv


def test_assignment_csv_import_accepts_valid_rows_and_reports_duplicates():
    content = "submission_id,learner_id,assignment_id,submitted_at,file_url\ns1,l1,a1,2026-11-30T12:00:00Z,https://files.example.test/a.pdf\ns1,l2,a1,2026-11-30T12:05:00Z,"
    result = parse_assignment_metadata_csv(content)
    assert result["valid_count"] == 1
    assert result["rejected_count"] == 1
    assert result["errors"][0]["row"] == 3


def test_assignment_csv_import_rejects_missing_headers():
    with pytest.raises(ValueError, match="missing required columns"):
        parse_assignment_metadata_csv("learner_id,assignment_id\nl1,a1")


def test_assignment_csv_import_rejects_invalid_timestamp_by_row():
    content = "submission_id,learner_id,assignment_id,submitted_at\ns1,l1,a1,not-a-date"
    result = parse_assignment_metadata_csv(content)
    assert result["valid_count"] == 0
    assert result["rejected_count"] == 1
