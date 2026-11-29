import User from "../models/user.model.js";
import { fetchJobOpenings } from "../services/jobFetcher.service.js";
import { rankJobsWithML } from "../services/mlScorer.service.js";
import { buildJobReadiness } from "../utils/jobReadiness.js";
import {
  buildRoiSkillRadar,
  findBestProjectProof,
} from "../utils/jobInsights.util.js";
import { generateSkillRoadmap } from "../services/roadmapAi.service.js";
import { generateJobPitch } from "../services/pitchAi.service.js";

function inferRoleFromSkills(skills = []) {
  const lower = skills.map((s) => String(s).toLowerCase());
  if (
    lower.some((s) =>
      ["pytorch", "tensorflow", "machine learning", "deep learning", "nlp"].includes(s)
    )
  ) {
    return "machine learning engineer";
  }
  if (
    lower.some((s) =>
      ["power bi", "tableau", "data analysis", "pandas", "excel"].includes(s)
    )
  ) {
    return "data analyst";
  }
  if (
    lower.some((s) =>
      ["react", "node.js", "express", "mongodb", "next.js"].includes(s)
    )
  ) {
    return "full stack developer";
  }
  return "software developer";
}

function computeNormalizedScore(job) {
  const matched = job.matchedSkills || job.matched_skills || [];
  const missing = job.missingSkills || job.missing_skills || [];
  const total = matched.length + missing.length;

  const skillPct = total > 0 ? Math.round((matched.length / total) * 100) : null;

  const rawMl =
    typeof job.fit_score === "number"
      ? job.fit_score
      : typeof job.matchScore === "number"
      ? job.matchScore
      : 0;

  const mlPct = Math.max(
    0,
    Math.min(100, Math.round(rawMl > 0 && rawMl <= 1 ? rawMl * 100 : rawMl))
  );

  return skillPct !== null ? skillPct : mlPct;
}

function enrichAndScoreJobs(rankedJobs = [], candidateExp = 0, userProjects = []) {
  return rankedJobs
    .map((job) => {
      const matched = job.matchedSkills || job.matched_skills || [];
      const missing = job.missingSkills || job.missing_skills || [];
      const score = computeNormalizedScore(job);

      const scoredJob = {
        ...job,
        matchScore: score,
        fit_score: Number((score / 100).toFixed(4)),
        matchedSkills: matched,
        missingSkills: missing,
        matched_skills: matched,
        missing_skills: missing,
      };

      const readiness = buildJobReadiness(scoredJob, candidateExp);
      const enrichedJob = {
        ...scoredJob,
        ...readiness,
      };

      return {
        ...enrichedJob,
        bestProjectProof: findBestProjectProof(enrichedJob, userProjects),
      };
    })
    .sort((a, b) => b.matchScore - a.matchScore);
}

export async function recommendJobs(req, res) {
  try {
    const user = await User.findById(req.userId).select(
      "skills experienceYears preferences resumeDetails"
    );
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const body = req.body || {};

    const candidateSkills = Array.isArray(body.candidate_skills)
      ? body.candidate_skills
      : Array.isArray(body.candidateSkills)
      ? body.candidateSkills
      : user.skills || [];

    const candidateExp =
      body.candidate_exp !== undefined
        ? Number(body.candidate_exp)
        : body.candidateExp !== undefined
        ? Number(body.candidateExp)
        : user.experienceYears || 0;

    const role =
      body.role ||
      user.preferences?.preferredRole ||
      inferRoleFromSkills(candidateSkills);
    const location =
      body.location || user.preferences?.preferredLocation || "India";

    const { source, jobs } = await fetchJobOpenings({
      role,
      preferredRole: role,
      location,
      mode: "recommended",
    });

    if (!Array.isArray(jobs) || jobs.length === 0) {
      return res.status(200).json({
        source: source || "none",
        total_jobs: 0,
        roiSkillRadar: [],
        recommendations: [],
      });
    }

    const rankedJobs = await rankJobsWithML({
      candidateSkills,
      candidateExp,
      jobs,
    });

    const userProjects = user.resumeDetails?.projects || [];

    const recommendations = enrichAndScoreJobs(
      rankedJobs,
      candidateExp,
      userProjects
    ).filter((job) => job.matchScore >= 20 || job.matchedSkills.length >= 1);

    const roiSkillRadar = buildRoiSkillRadar(recommendations);

    await User.findByIdAndUpdate(req.userId, { $inc: { totalSearches: 1 } });

    return res.status(200).json({
      source,
      total_jobs: recommendations.length,
      roiSkillRadar,
      recommendations,
    });
  } catch (error) {
    console.log("Error in recommendJobs:", error);
    return res
      .status(500)
      .json({ message: "Failed to get job recommendations" });
  }
}

export async function searchJobs(req, res) {
  try {
    const user = await User.findById(req.userId).select(
      "skills experienceYears preferences resumeDetails"
    );
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const role = String(req.query.role || "").trim();
    const preferredRole = String(
      user.preferences?.preferredRole || inferRoleFromSkills(user.skills || [])
    ).trim();
    const location = String(
      req.query.location || user.preferences?.preferredLocation || "India"
    ).trim();

    const { source, jobs } = await fetchJobOpenings({
      role: role || "all",
      preferredRole,
      location,
      mode: "all",
    });

    if (!jobs.length) {
      return res.status(200).json({ source, total_jobs: 0, jobs: [] });
    }

    const candidateExp = user.experienceYears || 0;
    const rankedJobs = await rankJobsWithML({
      candidateSkills: user.skills || [],
      candidateExp,
      jobs,
    });

    const userProjects = user.resumeDetails?.projects || [];
    const formattedJobs = enrichAndScoreJobs(
      rankedJobs,
      candidateExp,
      userProjects
    );

    return res.status(200).json({
      source,
      total_jobs: formattedJobs.length,
      jobs: formattedJobs,
    });
  } catch (error) {
    console.log("Error in searchJobs:", error);
    return res.status(500).json({ message: "Failed to search jobs" });
  }
}

export async function getSkillRoadmap(req, res) {
  try {
    const missingSkill = String(req.body?.missingSkill || "").trim();
    if (!missingSkill) {
      return res.status(400).json({ message: "missingSkill is required" });
    }

    const user = await User.findById(req.userId).select("skills preferences");
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const targetRole = req.body?.role || user.preferences?.preferredRole || "";

    const roadmap = await generateSkillRoadmap({
      missingSkill,
      currentSkills: user.skills || [],
      targetRole,
    });

    return res.status(200).json({
      message: "Roadmap generated",
      roadmap,
    });
  } catch (error) {
    console.log("Error in getSkillRoadmap:", error);
    return res
      .status(500)
      .json({ message: "Failed to generate skill roadmap" });
  }
}

export async function getJobPitch(req, res) {
  try {
    const {
      title,
      company,
      matchedSkills = [],
      missingSkills = [],
      description = "",
    } = req.body || {};

    if (!title || !company) {
      return res
        .status(400)
        .json({ message: "title and company are required" });
    }

    const user = await User.findById(req.userId).select(
      "name skills experienceYears resumeDetails"
    );
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const pitch = await generateJobPitch({
      candidateName: user.name,
      candidateSkills: user.skills || [],
      experienceYears: user.experienceYears || 0,
      resumeStrengths: user.resumeDetails?.strengths || [],
      projects: user.resumeDetails?.projects || [],
      jobTitle: String(title).trim(),
      company: String(company).trim(),
      matchedSkills: Array.isArray(matchedSkills) ? matchedSkills : [],
      missingSkills: Array.isArray(missingSkills) ? missingSkills : [],
      jobDescription: String(description || ""),
    });

    return res.status(200).json({
      message: "Application pitch generated",
      pitch,
    });
  } catch (error) {
    console.log("Error in getJobPitch:", error);
    return res
      .status(500)
      .json({ message: "Failed to generate application pitch" });
  }
}