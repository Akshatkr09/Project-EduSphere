"""Small reproducible correctness/performance smoke benchmark; no hard timing gate."""
from time import perf_counter
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.schemas import MCQItem
from app.grading import grade_mcq

COUNT = 50_000
items = [MCQItem(question_id=f"q{i}", correct_answer="A", learner_answer="A" if i % 4 else "B", points=1) for i in range(COUNT)]
started = perf_counter()
result = grade_mcq(items, passing_percent=60)
elapsed = perf_counter() - started
assert result["question_count"] == COUNT
assert result["correct_count"] == COUNT - COUNT // 4
print({"questions": COUNT, "seconds": round(elapsed, 4), "questions_per_second": round(COUNT / elapsed), "percentage": result["percentage"]})
