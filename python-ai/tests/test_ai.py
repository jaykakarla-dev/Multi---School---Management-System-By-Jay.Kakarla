from fastapi.testclient import TestClient
from app import app

client = TestClient(app)


def test_health() -> None:
    res = client.get("/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "ok"


def test_ai_fee_insight() -> None:
    res = client.post(
        "/ai/ask",
        json={
            "workspace_slug": "finance_fees",
            "prompt": "What is our fee collection status?",
            "context_snapshot": {"feesCollected": 5534760, "feesPending": 450000},
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert "Fee Collection Summary" in data["answer"]
    assert len(data["recommendations"]) >= 1


def test_csv_report() -> None:
    res = client.post(
        "/reports/csv",
        json={
            "title": "Audit Students",
            "columns": ["id", "name"],
            "rows": [{"id": 1, "name": "Ananya"}],
        },
    )
    assert res.status_code == 200
    assert "id,name" in res.json()["content"]


def test_risk_audit() -> None:
    res = client.post(
        "/analytics/risk-audit",
        json={
            "schoolId": 1,
            "students": [
                {"studentId": 1, "fullName": "Aarav", "className": "Grade 8", "attendancePct": 68, "unpaidAmount": 12000, "avgMarksPct": 45},
                {"studentId": 2, "fullName": "Ananya", "className": "Grade 8", "attendancePct": 98, "unpaidAmount": 0, "avgMarksPct": 94},
            ],
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["cohortSummary"]["highRiskCount"] == 1
    assert data["cohortSummary"]["lowRiskCount"] == 1
    assert data["studentRisks"][0]["studentId"] == 1
