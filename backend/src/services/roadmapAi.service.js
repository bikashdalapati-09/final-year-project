import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const roadmapSchema = {
  type: Type.OBJECT,
  properties: {
    targetSkill: {
      type: Type.STRING,
      description: "The missing skill being learned.",
    },
    estimatedDays: {
      type: Type.INTEGER,
      description: "Realistic days needed to reach job-ready proficiency.",
    },
    bridgeSummary: {
      type: Type.STRING,
      description: "1-2 sentences explaining how this skill connects to the user's current stack.",
    },
    steps: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          stepNumber: { type: Type.INTEGER },
          phase: {
            type: Type.STRING,
            description: "Phase title (e.g., Core Fundamentals, Practical Mini-Project, Interview Check).",
          },
          focusTopics: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "3-4 concrete topics or tasks to complete in this step.",
          },
          actionableTask: {
            type: Type.STRING,
            description: "One specific hands-on exercise or build integrating their existing stack.",
          },
        },
        required: ["stepNumber", "phase", "focusTopics", "actionableTask"],
      },
    },
  },
  required: ["targetSkill", "estimatedDays", "bridgeSummary", "steps"],
};

export async function generateSkillRoadmap({ missingSkill, currentSkills = [], targetRole = "" }) {
  const stackText = currentSkills.length > 0 ? currentSkills.join(", ") : "general software development";

  const prompt = `Create a concise, practical 3-step learning roadmap for "${missingSkill}"${
    targetRole ? ` for a ${targetRole} role` : ""
  }.
The candidate already knows: ${stackText}.
Structure the 3 steps strictly as:
1. Core Fundamentals (connecting new concepts to what they already know)
2. Practical Mini-Build (integrating ${missingSkill} into a small feature using their existing stack)
3. Production & Interview Readiness (common pitfalls, best practices, and key interview topics).`;

  const response = await ai.models.generateContent({
    model: "gemini-3.5-flash-lite",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: roadmapSchema,
    },
  });

  const parsed = JSON.parse(response.text);

  return {
    targetSkill: String(parsed.targetSkill || missingSkill).trim(),
    estimatedDays: Math.max(1, Number(parsed.estimatedDays) || 7),
    bridgeSummary: String(parsed.bridgeSummary || "").trim(),
    steps: Array.isArray(parsed.steps) ? parsed.steps.slice(0, 3) : [],
  };
}