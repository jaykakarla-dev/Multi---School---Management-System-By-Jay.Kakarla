from __future__ import annotations

import csv
import io
from datetime import datetime, timezone
from typing import Any

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

app = FastAPI(
    title="Multi-School ERP AI & Analytics Engine",
    version="3.7.0",
    description="Python AI Assistant, Risk Scoring, and High-Speed Report Engine",
)


class AIQueryRequest(BaseModel):
    school_id: int | None = None
    workspace_slug: str = "school_admin"
    prompt: str = Field(..., min_length=2, max_length=2000)
    context_snapshot: dict[str, Any] = Field(default_factory=dict)


class ReportTransformRequest(BaseModel):
    title: str
    columns: list[str]
    rows: list[dict[str, Any]]


class StudentRiskInput(BaseModel):
    studentId: int
    fullName: str
    className: str
    attendancePct: float = 100.0
    unpaidAmount: float = 0.0
    avgMarksPct: float = 80.0


class RiskAuditRequest(BaseModel):
    schoolId: int
    students: list[StudentRiskInput] = Field(default_factory=list)


@app.get("/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "service": "python-ai-analytics",
        "version": "3.7.0",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.post("/ai/ask")
def ask_ai(req: AIQueryRequest) -> dict[str, Any]:
    q = req.prompt.lower()
    snap = req.context_snapshot
    students_count = int(snap.get("studentsCount", 0) or 0)
    attendance_rate = float(snap.get("attendanceRate", 0) or 0)
    fees_collected = float(snap.get("feesCollected", 0) or 0)
    fees_pending = float(snap.get("feesPending", 0) or 0)
    active_buses = int(snap.get("activeBuses", 0) or 0)
    biometric_online = int(snap.get("biometricDevicesOnline", 0) or 0)

    insights: list[str] = []
    recommendations: list[str] = []

    if any(k in q for k in ("fee", "revenue", "payment", "due", "invoice", "upi")):
        total = fees_collected + fees_pending
        collection_pct = round((fees_collected / total) * 100, 1) if total > 0 else 100.0
        answer = (
            f"Fee Collection Summary: Collected {fees_collected:,.2f} with {fees_pending:,.2f} pending "
            f"({collection_pct}% recovery rate across active invoices)."
        )
        insights = [
            f"Collection rate stands at {collection_pct}%.",
            f"Pending receivables total {fees_pending:,.2f}.",
        ]
        recommendations = [
            "Trigger automated Email SMTP + In-App reminders for overdue invoices > 7 days.",
            "Promote instant UPI QR payment links inside Parent & Student App.",
        ]
    elif any(k in q for k in ("attend", "biometric", "zkteco", "absent", "present")):
        answer = (
            f"Attendance & Biometric Telemetry: Today's attendance is {attendance_rate:.1f}% across "
            f"{students_count} students with {biometric_online} ZKTeco ADMS terminals online."
        )
        insights = [
            f"Live attendance rate: {attendance_rate:.1f}%.",
            f"Active biometric terminals synced: {biometric_online}.",
        ]
        recommendations = [
            "Review repeated tardiness logs from Gate terminal ADMS sync.",
            "Enable automatic parent push/email alerts for unmarked morning check-ins.",
        ]
    elif any(k in q for k in ("gps", "bus", "driver", "transport", "route", "track")):
        answer = (
            f"Fleet & Live GPS Status: {active_buses} active transport vehicles reporting live telemetry "
            "with route compliance and speed monitoring enabled."
        )
        insights = [
            f"Active tracked vehicles: {active_buses}.",
            "Live GT06/HTTP + Driver App GPS pings active.",
        ]
        recommendations = [
            "Monitor geofence arrival alerts 10 minutes before stop ETAs.",
            "Audit driver trip history weekly inside Transport Reports.",
        ]
    elif any(k in q for k in ("exam", "mark", "grade", "result", "lms", "student")):
        answer = (
            f"Academic & Student Intelligence: {students_count} enrolled students in active workspace "
            f"with automated grading, report card generation, and LMS assessment tracking."
        )
        insights = [
            f"Enrolled student cohort size: {students_count}.",
            "Cross-module exam & attendance correlation ready.",
        ]
        recommendations = [
            "Identify students below 75% attendance before final exam eligibility lock.",
            "Publish digital report cards to Parent Workspace.",
        ]
    else:
        answer = (
            f"Workspace Overview ({req.workspace_slug}): {students_count} students, "
            f"{attendance_rate:.1f}% attendance, {fees_collected:,.2f} collected fees, "
            f"{active_buses} live GPS buses, and {biometric_online} biometric terminals."
        )
        insights = [
            f"Students tracked: {students_count}",
            f"Fees collected: {fees_collected:,.2f} | Pending: {fees_pending:,.2f}",
            f"Biometric online: {biometric_online} | Live GPS buses: {active_buses}",
        ]
        recommendations = [
            "Ask specifically about fees, attendance/biometric, GPS transport, or exams for deeper action plans.",
        ]

    return {
        "answer": answer,
        "insights": insights,
        "recommendations": recommendations,
        "metrics": {
            "studentsCount": students_count,
            "attendanceRate": attendance_rate,
            "feesCollected": fees_collected,
            "feesPending": fees_pending,
            "activeBuses": active_buses,
            "biometricDevicesOnline": biometric_online,
        },
        "generatedAt": datetime.now(timezone.utc).isoformat(),
    }


@app.post("/reports/csv")
def export_csv(req: ReportTransformRequest) -> dict[str, Any]:
    if not req.columns:
        raise HTTPException(status_code=400, detail="columns cannot be empty")
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=req.columns, extrasaction="ignore")
    writer.writeheader()
    for row in req.rows:
        writer.writerow({c: row.get(c, "") for c in req.columns})
    return {
        "filename": f"{req.title.lower().replace(' ', '_')}.csv",
        "mimeType": "text/csv",
        "content": buf.getvalue(),
        "rowCount": len(req.rows),
    }


@app.post("/analytics/risk-audit")
def risk_audit(req: RiskAuditRequest) -> dict[str, Any]:
    scored: list[dict[str, Any]] = []
    high_count = 0
    medium_count = 0
    total_unpaid = 0.0

    for stu in req.students:
        score = 0
        reasons: list[str] = []
        if stu.attendancePct < 75:
            score += 45
            reasons.append(f"Attendance {stu.attendancePct:.0f}% (<75%)")
        elif stu.attendancePct < 88:
            score += 20
            reasons.append(f"Moderate attendance {stu.attendancePct:.0f}%")

        if stu.unpaidAmount > 10000:
            score += 35
            reasons.append(f"Unpaid balance ₹{stu.unpaidAmount:,.0f}")
        elif stu.unpaidAmount > 0:
            score += 15
            reasons.append(f"Pending ₹{stu.unpaidAmount:,.0f}")

        if stu.avgMarksPct < 50:
            score += 30
            reasons.append(f"Exam avg {stu.avgMarksPct:.0f}%")
        elif stu.avgMarksPct < 65:
            score += 15
            reasons.append(f"Monitor academics ({stu.avgMarksPct:.0f}%)")

        score = min(100, score)
        level = "HIGH" if score >= 55 else ("MEDIUM" if score >= 25 else "LOW")
        if level == "HIGH":
            high_count += 1
        elif level == "MEDIUM":
            medium_count += 1

        total_unpaid += max(0.0, stu.unpaidAmount)
        scored.append(
            {
                "studentId": stu.studentId,
                "fullName": stu.fullName,
                "className": stu.className,
                "attendancePct": round(stu.attendancePct, 1),
                "unpaidAmount": round(stu.unpaidAmount, 2),
                "avgMarksPct": round(stu.avgMarksPct, 1),
                "riskScore": score,
                "riskLevel": level,
                "reasons": reasons or ["On track across attendance, fees & grades"],
            }
        )

    scored.sort(key=lambda x: (-x["riskScore"], -x["unpaidAmount"]))
    avg_risk = round(sum(s["riskScore"] for s in scored) / len(scored), 1) if scored else 0.0
    health_score = max(0, round(100 - avg_risk))

    return {
        "schoolId": req.schoolId,
        "healthScore": health_score,
        "cohortSummary": {
            "evaluated": len(scored),
            "highRiskCount": high_count,
            "mediumRiskCount": medium_count,
            "lowRiskCount": max(0, len(scored) - high_count - medium_count),
            "totalUnpaidINR": round(total_unpaid, 2),
        },
        "studentRisks": scored,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
    }
