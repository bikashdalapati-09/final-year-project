import { GoogleGenAI, Type } from "@google/genai";

const pitchSchema = {
  type: Type.OBJECT,
  properties: {
    subjectLine: {
      type: Type.STRING,
      description: "Short email or LinkedIn outreach subject line.",
    },
    applicationPitch: {
      type: Type.STRING,
      description: "3 concise, natural sentences citing a relevant project and ready to paste into an application box or recruiter DM.",
    },
    resumeBulletTweaks: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "2-3 specific ways to highlight or tailor project/resume bullets for this role.",
    },
    gapTalkingPoint: {
      type: Type.STRING,
      description: "1 calm, honest sentence addressing missing skills using transferable stack experience.",
    },
  },
  required: ["subjectLine", "applicationPitch", "resumeBulletTweaks", "gapTalkingPoint"],
};

function getAiClient() {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is missing in environment variables");
  }
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
}

function formatProjects(projects = []) {
  if (!Array.isArray(projects) || projects.length === 0) return "";

  return projects
    .slice(0, 4)
    .map((p) => {
      const stack = Array.isArray(p.techStack) && p.techStack.length ? ` [${p.techStack.join(", ")}]` : "";
      const detail = p.impact || p.summary || "";
      return `  * ${p.title}${stack}${detail ? `: ${detail}` : ""}`;
    })
    .join("\n");
}

export async function generateJobPitch({
  candidateName,
  candidateSkills = [],
  experienceYears = 0,
  resumeStrengths = [],
  projects = [],
  jobTitle,
  company,
  matchedSkills = [],
  missingSkills = [],
  jobDescription = "",
}) {
  const ai = getAiClient();
  const expText =
    Number(experienceYears) > 0
      ? `${experienceYears} year(s)`
      : "Fresher / CS student with hands-on project work";

  const projectsBlock = formatProjects(projects);

  const prompt = `You are a sharp technical career coach writing an authentic, human-sounding job application pitch.

CANDIDATE:
- Name: ${candidateName || "Candidate"}
- Experience: ${expText}
- Core Skills: ${candidateSkills.join(", ") || "software development"}
${resumeStrengths.length ? `- Resume Highlights: ${resumeStrengths.join(" | ")}` : ""}
${projectsBlock ? `- Key Projects:\n${projectsBlock}` : ""}

TARGET ROLE:
- Role: ${jobTitle} at ${company}
- Matched Skills: ${matchedSkills.join(", ") || "general engineering stack"}
- Missing Skills: ${missingSkills.join(", ") || "none"}
${jobDescription ? `- Job Snippet: ${jobDescription.slice(0, 500)}` : ""}

RULES:
1. Write applicationPitch in 3 natural first-person sentences (under 70 words). Reference the single most relevant project from Key Projects (if provided) and the real stack overlap.
2. Never use clichés like "thrilled", "passionate", "delve", "testament", "fast-paced", or "esteemed".
3. Stay 100% truthful to the candidate's listed skills and projects—never invent metrics, tools, or years of experience.
4. Keep resumeBulletTweaks to 2-3 short, actionable bullet edits tailored to their actual projects/skills, and gapTalkingPoint to 1 honest sentence.`;

  const response = await ai.models.generateContent({
    model: "gemini-3.5-flash-lite",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: pitchSchema,
    },
  });

  if (!response?.text) {
    throw new Error("Empty response from Gemini pitch generator");
  }

  const parsed = JSON.parse(response.text);

  return {
    subjectLine: String(parsed.subjectLine || `${jobTitle} - ${candidateName || "Applicant"}`).trim(),
    applicationPitch: String(parsed.applicationPitch || "").trim(),
    resumeBulletTweaks: Array.isArray(parsed.resumeBulletTweaks)
      ? parsed.resumeBulletTweaks.map((item) => String(item).trim()).filter(Boolean).slice(0, 3)
      : [],
    gapTalkingPoint: String(parsed.gapTalkingPoint || "").trim(),
  };
}