export function buildJobReadiness(job, candidateExp = 0) {
  const matched = job.matched_skills || [];
  const missing = job.missing_skills || [];
  const total = matched.length + missing.length;

  const skillCoveragePercent = total > 0 ? Math.round((matched.length / total) * 100) : 100;
  const requiredExp = Number(job.required_experience_years) || 0;
  const experienceGapYears = Math.max(0, Number((requiredExp - candidateExp).toFixed(1)));
  const fitScore = Number(job.fit_score) || 0;

  let readinessLabel = "Skill Gap";
  let readinessReason = `Missing ${missing.length} skill(s)`;

  if (fitScore >= 0.7 && experienceGapYears <= 1) {
    readinessLabel = "Strong Fit";
    readinessReason = "Good match on skills and experience";
  } else if (fitScore >= 0.45 && experienceGapYears <= 2) {
    readinessLabel = "Stretch Role";
    readinessReason = "Close match; some skills or experience to bridge";
  }

  return {
    readinessLabel,
    readinessReason,
    fitBreakdown: {
      overallScorePercent: Math.round(fitScore * 100),
      skillCoveragePercent,
      matchedSkillsCount: matched.length,
      missingSkillsCount: missing.length,
      requiredExperienceYears: requiredExp,
      candidateExperienceYears: candidateExp,
      experienceGapYears,
    },
  };
}