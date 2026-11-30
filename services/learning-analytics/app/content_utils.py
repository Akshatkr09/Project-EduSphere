import csv
from datetime import datetime
from io import StringIO
from .schemas import AssignmentMetadataRow

REQUIRED_COLUMNS = {"submission_id", "learner_id", "assignment_id", "submitted_at"}
MAX_CSV_BYTES = 1_000_000
MAX_CSV_ROWS = 10_000


def parse_assignment_metadata_csv(content: str) -> dict:
    """Parse a bounded CSV import and return validated rows plus row-level errors."""
    if len(content.encode("utf-8")) > MAX_CSV_BYTES:
        raise ValueError("CSV exceeds the 1 MB import limit.")
    reader = csv.DictReader(StringIO(content))
    if not reader.fieldnames:
        raise ValueError("CSV must include a header row.")
    reader.fieldnames = [header.strip() if header else "" for header in reader.fieldnames]
    normalized_headers = set(reader.fieldnames)
    missing = sorted(REQUIRED_COLUMNS - normalized_headers)
    if missing:
        raise ValueError(f"CSV is missing required columns: {', '.join(missing)}.")

    rows: list[dict] = []
    errors: list[dict] = []
    seen_submissions: set[str] = set()
    for row_number, raw in enumerate(reader, start=2):
        if row_number - 1 > MAX_CSV_ROWS:
            raise ValueError(f"CSV exceeds the {MAX_CSV_ROWS} row limit.")
        values = {(key or "").strip(): (value or "").strip() for key, value in raw.items()}
        try:
            if None in raw:
                raise ValueError("Row contains more values than the header.")
            metadata = AssignmentMetadataRow.model_validate(values)
            if metadata.submission_id in seen_submissions:
                raise ValueError("Duplicate submission_id in this import.")
            seen_submissions.add(metadata.submission_id)
            rows.append(metadata.model_dump(mode="json"))
        except Exception as exc:
            errors.append({"row": row_number, "message": str(exc)[:240]})
    return {"valid_count": len(rows), "rejected_count": len(errors), "rows": rows, "errors": errors}
