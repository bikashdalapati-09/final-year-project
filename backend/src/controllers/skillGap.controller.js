import User from "../models/user.model.js";
import { fetchJobOpenings } from "../services/jobFetcher.service.js";
import { rankJobsWithML } from "../services/mlScorer.service.js";

export async function getSkillGapRoi(req, res) {
  try {
    const user = await User.findById(req.userId).select("skills experienceYears preferences");
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const role = req.body?.role || user.preferences?.preferredRole || "full stack developer";
    const location = req.body?.location || user.preferences?.preferredLocation || "India";
    const skills = Array.isArray(req.body?.skills) ? req.body.skills : user.skills || [];
    const exp =
      typeof req.body?.experienceYears === "number"
        ? req.body.experienceYears
        : user.experienceYears || 0;

    const { source, jobs } = await fetchJobOpenings({ role, location });
    if (!jobs.length) {
      return res.status(200).json({
        source,
        totalJobsAnalyzed: 0,
        highImpactSkills: [],
      });
    }

    const ranked = await rankJobsWithML({
      candidateSkills: skills,
      candidateExp: exp,
      jobs,
    });

    const skillCounts = new Map();
    for (const job of ranked) {
      for (const missing of job.missing_skills || []) {
        const key = String(missing).toLowerCase().trim();
        if (key) {
          skillCounts.set(key, (skillCounts.get(key) || 0) + 1);
        }
      }
    }

    const highImpactSkills = Array.from(skillCounts.entries())
      .map(([skill, unlockedJobsCount]) => ({
        skill,
        unlockedJobsCount,
        unlockPercent: Number(((unlockedJobsCount / ranked.length) * 100).toFixed(1)),
      }))
      .sort((a, b) => b.unlockedJobsCount - a.unlockedJobsCount)
      .slice(0, 8);

    return res.status(200).json({
      source,
      role,
      location,
      totalJobsAnalyzed: ranked.length,
      highImpactSkills,
    });
  } catch (error) {
    console.log("Error in getSkillGapRoi:", error);
    return res.status(500).json({ message: "Server error" });
  }
}