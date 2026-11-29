from pathlib import Path
import joblib
import pandas as pd
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "job_matcher.pkl"

if not MODEL_PATH.exists():
    raise FileNotFoundError(f"Model file not found at {MODEL_PATH}")

bundle = joblib.load(MODEL_PATH)
model = bundle["model"]
features = bundle["features"]

app = FastAPI(title="Job Matcher ML Service", version="1.0.0")


class CandidateJobInput(BaseModel):
    candidate_skills: list[str] = Field(default_factory=list)
    required_skills: list[str] = Field(default_factory=list)
    candidate_exp: int = Field(default=0, ge=0)
    required_exp: int = Field(default=0, ge=0)
    domain_match: int = Field(default=1, ge=0, le=1)


class RankRequest(BaseModel):
    candidate_skills: list[str] = Field(default_factory=list)
    candidate_exp: int = Field(default=0, ge=0)
    jobs: list[dict] = Field(default_factory=list)


def normalize_skills(items: list[str]) -> set[str]:
    return {s.strip().lower() for s in items if isinstance(s, str) and s.strip()}


def score_single_pair(
    candidate_skills: list[str],
    required_skills: list[str],
    candidate_exp: int,
    required_exp: int,
    domain_match: int,
) -> dict:
    cand_set = normalize_skills(candidate_skills)
    req_set = normalize_skills(required_skills)

    matched = sorted(req_set & cand_set)
    missing = sorted(req_set - cand_set)

    row = {
        "skill_match_ratio": len(matched) / len(req_set) if req_set else 0.75,
        "missing_skill_count": len(missing),
        "exp_gap": abs(required_exp - candidate_exp),
        "domain_match": 1 if domain_match else 0,
    }

    X = pd.DataFrame([row])[features]
    fit_score = float(model.predict_proba(X)[0][1])

    return {
        "fit_score": round(fit_score, 4),
        "is_match": bool(fit_score >= 0.5),
        "matched_skills": matched,
        "missing_skills": missing,
        "computed_features": {
            "skill_match_ratio": round(row["skill_match_ratio"], 4),
            "missing_skill_count": row["missing_skill_count"],
            "exp_gap": row["exp_gap"],
            "domain_match": row["domain_match"],
        },
    }


@app.get("/health")
def health():
    return {"status": "ok", "features_loaded": features}


@app.post("/predict")
def predict(payload: CandidateJobInput):
    return score_single_pair(
        candidate_skills=payload.candidate_skills,
        required_skills=payload.required_skills,
        candidate_exp=payload.candidate_exp,
        required_exp=payload.required_exp,
        domain_match=payload.domain_match,
    )


@app.post("/rank")
def rank_jobs(payload: RankRequest):
    if not payload.jobs:
        raise HTTPException(status_code=400, detail="jobs list cannot be empty")

    ranked = []
    for idx, job in enumerate(payload.jobs):
        req_skills = job.get("required_skills") or []
        raw_exp = job.get("required_exp", 0)
        req_exp = int(float(raw_exp)) if raw_exp is not None else 0
        raw_domain = job.get("domain_match", 1)
        domain_match = int(float(raw_domain)) if raw_domain is not None else 1

        result = score_single_pair(
            candidate_skills=payload.candidate_skills,
            required_skills=req_skills,
            candidate_exp=payload.candidate_exp,
            required_exp=req_exp,
            domain_match=domain_match,
        )
        ranked.append({
            "job_id": job.get("job_id", f"job_{idx + 1}"),
            "job_title": job.get("job_title", "Untitled Role"),
            "company": job.get("company", "Company Not Listed"),
            "company_logo": job.get("company_logo", ""),
            "employer_website": job.get("employer_website", ""),
            "location": job.get("location", "India"),
            "work_arrangement": job.get("work_arrangement", ""),
            "employment_type": job.get("employment_type", ""),
            "salary": job.get("salary", ""),
            "posted_at": job.get("posted_at", ""),
            "apply_url": job.get("apply_url", ""),
            "is_direct_apply": bool(job.get("is_direct_apply", False)),
            "source_board": job.get("source_board", "Job Portal"),
            "apply_options": job.get("apply_options", []),
            **result,
        })

    ranked.sort(key=lambda item: item["fit_score"], reverse=True)
    return {"ranked_jobs": ranked}