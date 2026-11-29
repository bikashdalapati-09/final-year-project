import axios from "axios";

const ML_COOLDOWN_MS = 30 * 1000;
let mlCooldownUntil = 0;
let lastLoggedError = "";

function getRankEndpoint() {
  const raw = (
    process.env.ML_SERVICE_URL || "http://127.0.0.1:8000/rank"
  ).trim();
  const clean = raw.replace(/\/+$/, "");
  if (clean.endsWith("/rank")) return clean;
  return `${clean}/rank`;
}

function normalizeRankedJob(job, idx = 0) {
  const rawScore =
    typeof job.matchScore === "number"
      ? job.matchScore
      : typeof job.fit_score === "number"
      ? Math.round(job.fit_score * 100)
      : 0;

  const clampedScore = Math.max(0, Math.min(100, rawScore));
  const fitScoreFloat =
    typeof job.fit_score === "number"
      ? Number(job.fit_score.toFixed(4))
      : Number((clampedScore / 100).toFixed(4));

  const matchedSkills = job.matchedSkills || job.matched_skills || [];
  const missingSkills = job.missingSkills || job.missing_skills || [];

  return {
    ...job,
    id: job.job_id || job._id || job.id || `job-${idx + 1}`,
    title: job.job_title || job.title || "Untitled Role",
    matchScore: clampedScore,
    fit_score: fitScoreFloat,
    matchedSkills,
    missingSkills,
    matched_skills: matchedSkills,
    missing_skills: missingSkills,
  };
}

function fallbackRankJobs(candidateSkills = [], jobs = []) {
  const userSet = new Set(
    candidateSkills.map((s) => String(s).trim().toLowerCase()).filter(Boolean)
  );

  return jobs
    .map((job, idx) => {
      const reqSkills = job.required_skills || job.requiredSkills || [];
      const matchedSkills = reqSkills.filter((s) =>
        userSet.has(String(s).trim().toLowerCase())
      );
      const missingSkills = reqSkills.filter(
        (s) => !userSet.has(String(s).trim().toLowerCase())
      );
      const matchScore = reqSkills.length
        ? Math.min(
            99,
            Math.max(
              40,
              Math.round((matchedSkills.length / reqSkills.length) * 100)
            )
          )
        : 75;

      return normalizeRankedJob(
        {
          ...job,
          fit_score: matchScore / 100,
          matchScore,
          matched_skills: matchedSkills,
          missing_skills: missingSkills,
          matchedSkills,
          missingSkills,
        },
        idx
      );
    })
    .sort((a, b) => b.matchScore - a.matchScore);
}

export async function rankJobsWithML(params = {}) {
  const candidateSkills =
    params.candidate_skills || params.candidateSkills || [];
  const candidateExp =
    Number(params.candidate_exp ?? params.candidateExp ?? 0) || 0;
  const jobs = Array.isArray(params.jobs) ? params.jobs : [];

  if (jobs.length === 0) return [];

  if (Date.now() < mlCooldownUntil) {
    return fallbackRankJobs(candidateSkills, jobs);
  }

  const rankUrl = getRankEndpoint();

  try {
    const { data } = await axios.post(
      rankUrl,
      {
        candidate_skills: candidateSkills,
        candidate_exp: candidateExp,
        jobs,
      },
      { timeout: 5000 }
    );
    const list =
      data?.ranked_jobs || data?.jobs || (Array.isArray(data) ? data : []);
    mlCooldownUntil = 0;
    lastLoggedError = "";
    return list
      .map(normalizeRankedJob)
      .sort((a, b) => b.matchScore - a.matchScore);
  } catch (err) {
    mlCooldownUntil = Date.now() + ML_COOLDOWN_MS;
    if (err.message !== lastLoggedError) {
      lastLoggedError = err.message;
      console.warn(
        `ML scorer unavailable for ${ML_COOLDOWN_MS / 1000}s, using fallback ranker:`,
        err.message
      );
    }
    return fallbackRankJobs(candidateSkills, jobs);
  }
}