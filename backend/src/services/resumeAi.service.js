import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const resumeAnalysisSchema = {
  type: Type.OBJECT,
  properties: {
    atsScore: {
      type: Type.INTEGER,
      description: "ATS score from 0 to 100 based on keyword clarity, structure, projects, and impact.",
    },
    extractedSkills: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "Lowercase technical skills, languages, frameworks, tools, and databases found.",
    },
    projects: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: {
            type: Type.STRING,
            description: "Project name from the resume.",
          },
          techStack: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "Lowercase technologies used in this project.",
          },
          summary: {
            type: Type.STRING,
            description: "1 concise sentence describing what the project does.",
          },
          impact: {
            type: Type.STRING,
            description: "Key feature, architecture detail, or outcome (empty string if none listed).",
          },
        },
        required: ["title", "techStack", "summary", "impact"],
      },
      description: "Up to 4 strongest projects from the resume ordered by technical depth and impact.",
    },
    experienceYears: {
      type: Type.NUMBER,
      description: "Estimated years of experience (0 for freshers/students).",
    },
    strengths: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "Up to 3 concise resume strengths.",
    },
    improvements: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "Up to 4 actionable ways to improve ATS score and job fit.",
    },
  },
  required: [
    "atsScore",
    "extractedSkills",
    "projects",
    "experienceYears",
    "strengths",
    "improvements",
  ],
};

export async function analyzeResumeWithAI(pdfBuffer) {
  const response = await ai.models.generateContent({
    model: "gemini-3.5-flash-lite",
    contents: [
      {
        inlineData: {
          mimeType: "application/pdf",
          data: pdfBuffer.toString("base64"),
        },
      },
      "Analyze this resume PDF for ATS compatibility. Extract lowercase technical skills, up to 4 strongest projects with techStack, summary, and impact, estimated experience years, strengths, and concrete improvements.",
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: resumeAnalysisSchema,
    },
  });

  const parsed = JSON.parse(response.text);

  const projects = Array.isArray(parsed.projects)
    ? parsed.projects
        .slice(0, 4)
        .map((project) => ({
          title: String(project?.title || "").trim(),
          techStack: Array.isArray(project?.techStack)
            ? Array.from(
                new Set(
                  project.techStack
                    .map((tech) => String(tech).trim().toLowerCase())
                    .filter(Boolean)
                )
              )
            : [],
          summary: String(project?.summary || "").trim(),
          impact: String(project?.impact || "").trim(),
        }))
        .filter((project) => project.title)
    : [];

  return {
    atsScore: Math.max(0, Math.min(100, Math.round(Number(parsed.atsScore) || 0))),
    extractedSkills: Array.from(
      new Set(
        (parsed.extractedSkills || [])
          .map((s) => String(s).trim().toLowerCase())
          .filter(Boolean)
      )
    ),
    projects,
    experienceYears: Math.max(0, Number(parsed.experienceYears) || 0),
    strengths: (parsed.strengths || []).slice(0, 3),
    improvements: (parsed.improvements || []).slice(0, 4),
  };
}