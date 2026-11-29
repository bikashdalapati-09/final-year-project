import Groq from "groq-sdk";
import User from "../models/user.model.js";
import SavedJob from "../models/savedJob.model.js";
import { fetchJobOpenings } from "./jobFetcher.service.js";
import { rankJobsWithML } from "./mlScorer.service.js";
import { buildJobReadiness } from "../utils/jobReadiness.js";
import { buildRoiSkillRadar, findBestProjectProof } from "../utils/jobInsights.util.js";
import { generateSkillRoadmap } from "./roadmapAi.service.js";

function getGroqClient() {
  if (!process.env.GROQ_API_KEY) {
    throw new Error("GROQ_API_KEY is missing in environment variables");
  }

  return new Groq({
    apiKey: process.env.GROQ_API_KEY,
    maxRetries: 2,
    timeout: 30000,
  });
}

const groqTools = [
  {
    type: "function",
    function: {
      name: "get_my_profile",
      description:
        "Get the logged-in user's skills, experience years, saved resume projects, ATS score, and count of saved jobs.",
      parameters: {
        type: "object",
        properties: {},
      },
    },
  },
  {
    type: "function",
    function: {
      name: "search_and_rank_jobs",
      description:
        "Search live jobs for a role and location, rank them with ML against the user's skills, attach Best Project Proof, and calculate the Highest-ROI Skill Radar.",
      parameters: {
        type: "object",
        properties: {
          role: {
            type: "string",
            description: "Job role to search, e.g. 'full stack developer' or 'react developer'.",
          },
          location: {
            type: "string",
            description: "Location such as 'India', 'Bangalore', or 'remote'.",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "save_job_to_tracker",
      description: "Save a promising job into the user's Saved Jobs pipeline in MongoDB.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Exact job title." },
          company: { type: "string", description: "Company name." },
          location: { type: "string", description: "Job location." },
          applyUrl: { type: "string", description: "Direct application URL." },
          matchScore: { type: "number", description: "Match score between 0 and 1." },
          readinessLabel: {
            type: "string",
            description: "Strong Fit, Stretch Role, or Growth Target.",
          },
          matchedSkills: { type: "array", items: { type: "string" } },
          missingSkills: { type: "array", items: { type: "string" } },
          note: { type: "string", description: "Short reason why this job was saved." },
        },
        required: ["title", "company"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_skill_roadmap",
      description:
        "Generate a fast learning roadmap and mini-project for a missing technical skill.",
      parameters: {
        type: "object",
        properties: {
          missingSkill: {
            type: "string",
            description: "The missing skill to learn, e.g. 'docker' or 'typescript'.",
          },
        },
        required: ["missingSkill"],
      },
    },
  },
];

async function executeTool(name, args, userId) {
  try {
    const user = await User.findById(userId).select(
      "name skills experienceYears preferences resumeDetails"
    );
    if (!user) return { error: "User not found" };

    if (name === "get_my_profile") {
      const savedCount = await SavedJob.countDocuments({ userId });
      return {
        name: user.name,
        skills: user.skills || [],
        experienceYears: user.experienceYears || 0,
        atsScore: user.resumeDetails?.atsScore || 0,
        projects: user.resumeDetails?.projects || [],
        savedJobsCount: savedCount,
      };
    }

    if (name === "search_and_rank_jobs") {
      const role = args?.role || user.preferences?.preferredRole || "full stack developer";
      const location = args?.location || user.preferences?.preferredLocation || "India";

      const { source, jobs } = await fetchJobOpenings({ role, location });
      if (!Array.isArray(jobs) || jobs.length === 0) {
        return { source: source || "none", total_jobs: 0, roiSkillRadar: [], topJobs: [] };
      }

      const ranked = await rankJobsWithML({
        candidateSkills: user.skills || [],
        candidateExp: user.experienceYears || 0,
        jobs,
      });

      const relevantRanked = ranked.filter(
        (job) =>
          (Number(job.matchScore ?? job.match_score) || 0) >= 0.25 ||
          ((job.matchedSkills || job.matched_skills)?.length || 0) >= 1
      );

      const userProjects = user.resumeDetails?.projects || [];
      const enriched = relevantRanked.map((job) => {
        const withReadiness = { ...job, ...buildJobReadiness(job, user.experienceYears || 0) };
        return {
          ...withReadiness,
          bestProjectProof: findBestProjectProof(withReadiness, userProjects),
        };
      });

      const roiSkillRadar = buildRoiSkillRadar(enriched);

      const topJobs = enriched.slice(0, 15).map((j) => ({
        title: j.job_title || j.title || "Software Role",
        company: j.company || "Hiring Company",
        location: j.location || "India",
        applyUrl: j.apply_url || j.applyUrl || j.url || "",
        matchScore: j.matchScore ?? j.match_score ?? 0,
        readinessLabel: j.readinessLabel || "Stretch Role",
        matchedSkills: j.matchedSkills || j.matched_skills || [],
        missingSkills: j.missingSkills || j.missing_skills || [],
        bestProjectProof: j.bestProjectProof?.title || null,
      }));

      return {
        source,
        total_jobs: enriched.length,
        roiSkillRadar,
        topJobs,
      };
    }

    if (name === "save_job_to_tracker") {
      const cleanTitle = String(args?.title || "").trim();
      const cleanCompany = String(args?.company || "").trim();

      if (!cleanTitle || !cleanCompany) {
        return { error: "title and company are required to save a job" };
      }

      const saved = await SavedJob.findOneAndUpdate(
        {
          userId,
          title: cleanTitle,
          company: cleanCompany,
        },
        {
          userId,
          title: cleanTitle,
          company: cleanCompany,
          location: args.location || "India",
          applyUrl: args.applyUrl || "",
          matchScore: Number(args.matchScore) || 0,
          readinessLabel: args.readinessLabel || "Strong Fit",
          matchedSkills: Array.isArray(args.matchedSkills) ? args.matchedSkills : [],
          missingSkills: Array.isArray(args.missingSkills) ? args.missingSkills : [],
          notes: args.note || "Saved by Career Copilot",
          status: "saved",
        },
        { upsert: true, new: true }
      );

      const totalSaved = await SavedJob.countDocuments({ userId });
      await User.findByIdAndUpdate(userId, { savedJobsCount: totalSaved });

      return {
        saved: true,
        title: saved.title,
        company: saved.company,
        status: saved.status,
      };
    }

    if (name === "get_skill_roadmap") {
      const roadmap = await generateSkillRoadmap({
        missingSkill: String(args?.missingSkill || ""),
        currentSkills: user.skills || [],
        targetRole: user.preferences?.preferredRole || "Full Stack Developer",
      });
      return roadmap;
    }

    return { error: `Unknown tool: ${name}` };
  } catch (err) {
    console.log(`Tool error in ${name}:`, err.message);
    return { error: err.message || `Tool ${name} failed` };
  }
}

function safeParseArgs(rawArgs) {
  if (!rawArgs) return {};
  if (typeof rawArgs === "object") return rawArgs;
  try {
    return JSON.parse(rawArgs);
  } catch {
    return {};
  }
}

export async function runCareerCopilot({ userId, message }) {
  const groq = getGroqClient();

  const messages = [
    {
      role: "system",
      content:
        "You are a concise, action-oriented AI Career Copilot inside a developer job portal. Use your tools to inspect the user's profile/projects, search & rank live jobs, save matching jobs, and generate skill roadmaps. Present ALL related and partially related openings returned by search_and_rank_jobs—grouped clearly into Strong Fits and Partial/Stretch Matches with match percentages and missing skills—without imposing an arbitrary cap. When asked to save matches, call save_job_to_tracker for every Strong Fit or Stretch Role returned. Never invent fake jobs or fake skills.",
    },
    {
      role: "user",
      content: String(message || "").trim(),
    },
  ];

  const actionsTaken = [];

  for (let turn = 0; turn < 10; turn++) {
    const completion = await groq.chat.completions.create({
      model: "openai/gpt-oss-120b",
      messages,
      tools: groqTools,
      tool_choice: "auto",
      temperature: 0.2,
    });

    const assistantMessage = completion?.choices?.[0]?.message;
    if (!assistantMessage) {
      throw new Error("Empty response from Groq API");
    }

    const sanitizedAssistantMsg = {
      role: "assistant",
      content: assistantMessage.content || null,
      ...(assistantMessage.tool_calls ? { tool_calls: assistantMessage.tool_calls } : {}),
    };
    messages.push(sanitizedAssistantMsg);

    const toolCalls = assistantMessage.tool_calls;
    if (!Array.isArray(toolCalls) || toolCalls.length === 0) {
      return {
        reply: String(assistantMessage.content || "Done.").trim(),
        actionsTaken,
      };
    }

    for (const call of toolCalls) {
      const toolName = call.function?.name;
      const toolArgs = safeParseArgs(call.function?.arguments);

      const result = await executeTool(toolName, toolArgs, userId);
      actionsTaken.push({ tool: toolName, args: toolArgs });

      messages.push({
        role: "tool",
        tool_call_id: call.id,
        content: JSON.stringify(result),
      });
    }
  }

  return {
    reply: "I completed the requested actions on your job profile.",
    actionsTaken,
  };
}