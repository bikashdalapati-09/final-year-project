import axios from "axios";

const SKILL_DICTIONARY = [
  // Software & Web
  "react", "typescript", "javascript", "node.js", "express", "mongodb",
  "postgresql", "mysql", "sql", "next.js", "tailwind css", "graphql",
  "rest api", "rest apis", "api", "html", "css", "java", "c++", "c#",
  "angular", "vue", "spring boot", "php", "laravel", "flutter", "react native",
  // AI, ML & Data Science
  "python", "fastapi", "django", "flask", "machine learning", "deep learning",
  "pytorch", "tensorflow", "scikit-learn", "pandas", "numpy", "nlp",
  "computer vision", "langchain", "rag", "llm", "generative ai", "mlops",
  // Data Analytics & BI
  "data analysis", "data analytics", "power bi", "tableau", "excel",
  "statistics", "r", "etl", "bigquery", "snowflake", "spark", "hadoop",
  // Cloud, DevOps & Security
  "docker", "kubernetes", "aws", "azure", "gcp", "git", "redis", "ci/cd",
  "linux", "terraform", "cybersecurity",
  // Product & Design
  "figma", "ui/ux", "product management", "agile", "scrum", "jira",
];

const CACHE_TTL_MS = 30 * 60 * 1000;
const EMPTY_CACHE_TTL_MS = 2 * 60 * 1000;
const FAILURE_COOLDOWN_MS = 30 * 1000;
const cache = new Map();
const inFlight = new Map();
let lastTimeoutAt = 0;

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesSkillText(text, skill) {
  const clean = String(skill || "").trim().toLowerCase();
  if (!clean) return false;

  // Single-letter or short tokens need strict word boundaries so "r" doesn't match every word
  if (clean.length <= 2) {
    return new RegExp(`(^|[^a-z0-9+#])${escapeRegex(clean)}([^a-z0-9+#]|$)`, "i").test(
      text
    );
  }

  return text.includes(clean);
}

function normalizeTechList(items = []) {
  return Array.from(
    new Set(
      items
        .filter((s) => typeof s === "string" && s.trim())
        .map((s) => s.trim().toLowerCase())
    )
  );
}

function extractSkills(item) {
  if (
    Array.isArray(item.required_technologies) &&
    item.required_technologies.length > 0
  ) {
    return normalizeTechList(item.required_technologies);
  }

  const text = `${item.job_title || ""} ${item.job_description || ""} ${(
    item.job_highlights?.Qualifications || []
  ).join(" ")}`.toLowerCase();

  return SKILL_DICTIONARY.filter((skill) => matchesSkillText(text, skill));
}

function resolveRequiredExp(item) {
  if (
    typeof item.required_experience_years === "number" &&
    item.required_experience_years >= 0
  ) {
    return Math.round(item.required_experience_years);
  }
  if (
    typeof item.job_required_experience?.required_experience_in_months ===
    "number"
  ) {
    return Math.max(
      0,
      Math.round(
        item.job_required_experience.required_experience_in_months / 12
      )
    );
  }
  const combined = `${item.job_title || ""} ${
    item.seniority_level || ""
  }`.toLowerCase();
  if (combined.includes("senior") || combined.includes("lead")) return 4;
  if (combined.includes("mid")) return 2;
  return 1;
}

function resolveBestApplyLink(item) {
  const options = Array.isArray(item.apply_options) ? item.apply_options : [];
  const directOption = options.find((opt) => opt?.is_direct && opt?.apply_link);

  if (directOption) {
    return {
      apply_url: directOption.apply_link,
      is_direct_apply: true,
      source_board:
        directOption.publisher || item.job_publisher || "Company Portal",
    };
  }

  return {
    apply_url: item.job_apply_link || item.employer_website || "",
    is_direct_apply: Boolean(item.job_apply_is_direct),
    source_board: item.job_publisher || "Job Portal",
  };
}

async function fetchSingleQuery({ queryText, location, numPages = 2 }) {
  const apiKey = (process.env.OPENWEBNINJA_API_KEY || "").trim();
  if (!apiKey) return { jobs: [], timedOut: false };

  if (Date.now() - lastTimeoutAt < FAILURE_COOLDOWN_MS) {
    return { jobs: [], timedOut: true };
  }

  try {
    const isRemote = location.toLowerCase().includes("remote");
    const fullQuery = isRemote
      ? `${queryText} in India`
      : `${queryText} in ${location}`;

    const { data } = await axios.get(
      "https://api.openwebninja.com/jsearch/search",
      {
        params: {
          query: fullQuery,
          page: 1,
          num_pages: numPages,
          country: "in",
          date_posted: "month",
          ...(isRemote ? { work_from_home: true } : {}),
        },
        headers: {
          "x-api-key": apiKey,
          "User-Agent": "CareerTwin/1.0",
        },
        timeout: 12000,
      }
    );

    const mapped = (data.data || []).map((item, idx) => {
      const { apply_url, is_direct_apply, source_board } =
        resolveBestApplyLink(item);
      const formattedLocation =
        item.job_location ||
        [item.job_city, item.job_state, item.job_country]
          .filter(Boolean)
          .join(", ") ||
        location;

      return {
        job_id: String(item.job_id || `OWN-${idx + 1}`),
        job_title: item.job_title || "Open Role",
        company: item.employer_name || "Hiring Company",
        company_logo: item.employer_logo || "",
        employer_website: item.employer_website || "",
        location: item.job_is_remote
          ? `${formattedLocation} (Remote)`
          : formattedLocation,
        work_arrangement:
          item.work_arrangement || (item.job_is_remote ? "remote" : "onsite"),
        employment_type: item.job_employment_type || "Full-time",
        salary: item.job_salary_string || "",
        posted_at: item.job_posted_at || "",
        apply_url,
        is_direct_apply,
        source_board,
        apply_options: (item.apply_options || []).slice(0, 4).map((opt) => ({
          publisher: opt.publisher || "Apply",
          apply_link: opt.apply_link || "",
          is_direct: Boolean(opt.is_direct),
        })),
        required_skills: extractSkills(item),
        required_exp: resolveRequiredExp(item),
        domain_match: 1,
      };
    });

    return { jobs: mapped, timedOut: false };
  } catch (err) {
    const isTimeout =
      err.code === "ECONNABORTED" ||
      String(err.message).toLowerCase().includes("timeout");
    if (isTimeout) {
      lastTimeoutAt = Date.now();
    }
    console.error("[OpenWebNinja Error]:", err.response?.data || err.message);
    return { jobs: [], timedOut: isTimeout };
  }
}

function deduplicateJobs(jobs) {
  const seen = new Set();
  return jobs.filter((job) => {
    const key = `${String(job.company || "")
      .trim()
      .toLowerCase()}::${String(job.job_title || "").trim().toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function getCachedOrFetch({ queryText, location, numPages = 2 }) {
  const key = `q::${queryText.trim().toLowerCase()}::${location
    .trim()
    .toLowerCase()}`;
  const cached = cache.get(key);
  if (cached) {
    const ttl = cached.payload.jobs.length > 0 ? CACHE_TTL_MS : EMPTY_CACHE_TTL_MS;
    if (Date.now() - cached.timestamp < ttl) {
      return cached;
    }
  }

  if (inFlight.has(key)) {
    return inFlight.get(key);
  }

  const promise = (async () => {
    try {
      const result = await fetchSingleQuery({ queryText, location, numPages });
      const hasJobs = result.jobs.length > 0;
      const entry = {
        timestamp: Date.now(),
        payload: {
          source: hasJobs ? "openwebninja_live" : "empty",
          jobs: result.jobs,
        },
        timedOut: result.timedOut,
      };

      if (hasJobs || !result.timedOut) {
        cache.set(key, entry);
      }
      return entry;
    } finally {
      inFlight.delete(key);
    }
  })();

  inFlight.set(key, promise);
  return promise;
}

export async function fetchJobOpenings({
  role = "",
  preferredRole = "",
  location = "India",
  mode = "recommended",
} = {}) {
  const cleanRole = String(role || "").trim();
  const cleanPreferredRole = String(preferredRole || "").trim();
  const cleanLocation = String(location || "India").trim();

  if (mode === "recommended") {
    const targetRole = cleanRole || cleanPreferredRole || "software developer";
    const res = await getCachedOrFetch({
      queryText: targetRole,
      location: cleanLocation,
      numPages: 2,
    });
    const combined = deduplicateJobs(res.payload.jobs);
    return {
      source: combined.length > 0 ? "openwebninja_live" : "empty",
      jobs: combined,
    };
  }

  if (cleanRole && cleanRole.toLowerCase() !== "all") {
    const res = await getCachedOrFetch({
      queryText: cleanRole,
      location: cleanLocation,
      numPages: 2,
    });
    const combined = deduplicateJobs(res.payload.jobs);
    return {
      source: combined.length > 0 ? "openwebninja_live" : "empty",
      jobs: combined,
    };
  }

  const primaryRole = cleanPreferredRole || "software developer";
  const extraRoles = ["data analyst", "machine learning engineer"].filter(
    (r) => r.toLowerCase() !== primaryRole.toLowerCase()
  );

  const primaryRes = await getCachedOrFetch({
    queryText: primaryRole,
    location: cleanLocation,
    numPages: 2,
  });

  const merged = [...(primaryRes.payload?.jobs || [])];

  if (!primaryRes.timedOut) {
    for (const extraRole of extraRoles) {
      const extraRes = await getCachedOrFetch({
        queryText: extraRole,
        location: cleanLocation,
        numPages: 1,
      });
      merged.push(...(extraRes.payload?.jobs || []));
      if (extraRes.timedOut) break;
    }
  }

  const combined = deduplicateJobs(merged);

  if (combined.length > 0) {
    return {
      source: "openwebninja_live",
      jobs: combined,
    };
  }

  return {
    source: "empty",
    jobs: [],
  };
}