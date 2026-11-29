function cleanWord(text) {
  return String(text || "").trim().toLowerCase();
}

export function findBestProjectProof(job, projects = []) {
  if (!Array.isArray(projects) || projects.length === 0) {
    return null;
  }

  const jobSkills = new Set(
    [...(job?.matchedSkills || []), ...(job?.requiredSkills || [])]
      .map(cleanWord)
      .filter(Boolean)
  );

  let bestProject = null;
  let highestOverlap = 0;

  for (const project of projects) {
    if (!project?.title) continue;

    const stack = (project.techStack || []).map(cleanWord).filter(Boolean);
    const matchedTech = stack.filter((tech) => jobSkills.has(tech));

    if (matchedTech.length > highestOverlap) {
      highestOverlap = matchedTech.length;
      bestProject = {
        title: project.title,
        matchedTech,
        summary: project.summary || "",
        badgeText: `Best Proof: ${project.title} (${matchedTech.slice(0, 3).join(", ")})`,
      };
    }
  }

  return bestProject;
}

export function buildRoiSkillRadar(jobs = []) {
  if (!Array.isArray(jobs) || jobs.length === 0) return [];

  const counts = {};

  for (const job of jobs) {
    const uniqueMissing = new Set((job?.missingSkills || []).map(cleanWord).filter(Boolean));
    for (const skill of uniqueMissing) {
      counts[skill] = (counts[skill] || 0) + 1;
    }
  }

  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([skill, jobsUnlocked]) => ({
      skill,
      jobsUnlocked,
      unlockPercent: Math.round((jobsUnlocked / jobs.length) * 100),
      insightText: `Learn ${skill} -> unlocks ${jobsUnlocked} jobs`,
    }));
}