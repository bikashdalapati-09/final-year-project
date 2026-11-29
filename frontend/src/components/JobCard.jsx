import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import axios from "axios";
import toast from "react-hot-toast";
import {
  CheckCircle2,
  Wand2,
  Check,
  Bookmark,
  Copy,
  ExternalLink,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";

const API_URL = "http://localhost:5000/api";

const canonicalSkill = (val) => {
  const raw = typeof val === "string" ? val : val?.name || val?.skill || "";
  return raw
    .trim()
    .toLowerCase()
    .replace(/\.js$/i, "")
    .replace(/[^a-z0-9+#]/g, "")
    .replace(/apis$/, "api");
};

const toSkillLabel = (val) =>
  (typeof val === "string" ? val : val?.name || val?.skill || "").trim();

export default function JobCard({ job, userSkills = [], isSaved, onToggleSave }) {
  const [copied, setCopied] = useState(false);
  const [bodyCopied, setBodyCopied] = useState(false);
  const [generatingPitch, setGeneratingPitch] = useState(false);
  const [pitchData, setPitchData] = useState(null);
  const [pitchOpen, setPitchOpen] = useState(false);

  const title = job.title || job.job_title || "Untitled Role";
  const applyUrl = job.applyUrl || job.apply_url || job.url || "";

  const userSkillKeys = new Set(
    (Array.isArray(userSkills) ? userSkills : [])
      .map(canonicalSkill)
      .filter(Boolean)
  );

  const backendMatchedKeys = new Set(
    [
      ...(job.matchedSkills || []),
      ...(job.matched_skills || []),
      ...(job.matched || []),
    ]
      .map(canonicalSkill)
      .filter(Boolean)
  );

  const allJobSkills = Array.from(
    new Map(
      [
        ...(job.matchedSkills || []),
        ...(job.matched_skills || []),
        ...(job.matched || []),
        ...(job.missingSkills || []),
        ...(job.missing_skills || []),
        ...(job.missing || []),
        ...(job.requiredSkills || []),
        ...(job.required_skills || []),
        ...(job.skills || []),
      ]
        .map(toSkillLabel)
        .filter(Boolean)
        .map((label) => [canonicalSkill(label), label])
    ).values()
  );

  const hasSkill = (label) => {
    const key = canonicalSkill(label);
    return userSkillKeys.size > 0
      ? userSkillKeys.has(key)
      : backendMatchedKeys.has(key);
  };

  const haveSkills = allJobSkills.filter(hasSkill);
  const missingSkills = allJobSkills.filter((s) => !hasSkill(s));

  const totalSkills = haveSkills.length + missingSkills.length;
  const skillMatchScore =
    totalSkills > 0 ? Math.round((haveSkills.length / totalSkills) * 100) : null;

  const fallbackBackendScore = (() => {
    const raw =
      typeof job.matchScore === "number"
        ? job.matchScore
        : typeof job.score === "number"
        ? job.score
        : typeof job.fit_score === "number"
        ? job.fit_score
        : 0;
    if (Number.isNaN(raw)) return 0;
    const scaled = raw > 0 && raw <= 1 ? raw * 100 : raw;
    return Math.max(0, Math.min(100, Math.round(scaled)));
  })();

  const score = skillMatchScore !== null ? skillMatchScore : fallbackBackendScore;
  const isStrong = score >= 75 || job.fit === "Strong Fit";
  const fitLabel = job.fit || (isStrong ? "Strong Fit" : "Stretch Role");

  const rawProof =
    job.bestProjectProof || job.projectProof || job.proof || null;

  const proof =
    typeof rawProof === "string"
      ? rawProof
      : rawProof && typeof rawProof === "object"
      ? [
          rawProof.title,
          rawProof.summary,
          Array.isArray(rawProof.matchedTech) && rawProof.matchedTech.length > 0
            ? `(${rawProof.matchedTech.join(", ")})`
            : "",
        ]
          .filter(Boolean)
          .join(" — ") ||
        rawProof.badgeText ||
        `Matched ${haveSkills.slice(0, 3).join(", ") || "core stack"} from your profile`
      : `Matched ${haveSkills.slice(0, 3).join(", ") || "core stack"} from your profile`;

  const copyTextSafely = async (text, toastMessage, onSuccess) => {
    try {
      await navigator.clipboard?.writeText(text);
    } catch {
      // Clipboard API may be blocked in non-secure contexts
    }
    onSuccess(true);
    toast.success(toastMessage);
    setTimeout(() => onSuccess(false), 2000);
  };

  const handleCopyBodyOnly = async () => {
    if (!pitchData?.applicationPitch) return;
    await copyTextSafely(
      pitchData.applicationPitch,
      `Pitch body copied for ${job.company}`,
      setBodyCopied
    );
  };

  const handleGenerateAndCopyPitch = async () => {
    if (generatingPitch) return;

    if (pitchData) {
      setPitchOpen((prev) => !prev);
      const formatted = pitchData.subjectLine
        ? `Subject: ${pitchData.subjectLine}\n\n${pitchData.applicationPitch}`
        : pitchData.applicationPitch;
      await copyTextSafely(
        formatted,
        `Recruiter pitch copied for ${job.company}`,
        setCopied
      );
      return;
    }

    setGeneratingPitch(true);
    try {
      const { data } = await axios.post(
        `${API_URL}/jobs/pitch`,
        {
          title,
          company: job.company || "Hiring Company",
          matchedSkills: haveSkills,
          missingSkills,
          description: job.job_description || job.description || "",
        },
        { withCredentials: true }
      );

      const rawPitch = data?.pitch || data?.data?.pitch || data;
      const normalizedPitch =
        typeof rawPitch === "string"
          ? {
              subjectLine: `${title} Application`,
              applicationPitch: rawPitch.trim(),
              resumeBulletTweaks: [],
              gapTalkingPoint: "",
            }
          : {
              subjectLine: String(
                rawPitch?.subjectLine || `${title} Application`
              ).trim(),
              applicationPitch: String(rawPitch?.applicationPitch || "").trim(),
              resumeBulletTweaks: Array.isArray(rawPitch?.resumeBulletTweaks)
                ? rawPitch.resumeBulletTweaks
                : [],
              gapTalkingPoint: String(rawPitch?.gapTalkingPoint || "").trim(),
            };

      setPitchData(normalizedPitch);
      setPitchOpen(true);

      const formatted = normalizedPitch.subjectLine
        ? `Subject: ${normalizedPitch.subjectLine}\n\n${normalizedPitch.applicationPitch}`
        : normalizedPitch.applicationPitch;

      await copyTextSafely(
        formatted,
        `Recruiter pitch copied for ${job.company}`,
        setCopied
      );
    } catch (err) {
      toast.error(
        err.response?.data?.message || "Failed to generate recruiter pitch"
      );
    } finally {
      setGeneratingPitch(false);
    }
  };

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      whileHover={{ y: -3 }}
      transition={{ duration: 0.24 }}
      className="rounded-3xl border border-stone-200/90 bg-white p-6 shadow-[0_8px_28px_-14px_rgba(28,25,23,0.08)] flex flex-col justify-between gap-4"
    >
      <div className="space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-orange-600">{job.company}</div>
            <h3 className="text-base font-bold text-stone-900 leading-snug mt-0.5">
              {title}
            </h3>
            <p className="text-xs text-stone-500 mt-1">
              {job.location || "India • Remote/Hybrid"}
              {job.compensation || job.salary ? (
                <>
                  {" "}
                  •{" "}
                  <span className="font-mono font-semibold text-stone-700">
                    {job.compensation || job.salary}
                  </span>
                </>
              ) : null}
            </p>
          </div>

          <div className="text-right shrink-0">
            <span className="inline-block rounded-xl border border-stone-200 bg-[#FAF8F5] px-2.5 py-1 font-mono text-xs font-bold text-stone-900">
              {score}% fit
            </span>
            <div className="mt-1.5">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  isStrong
                    ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                    : "bg-amber-50 text-amber-800 border border-amber-200"
                }`}
              >
                <CheckCircle2 className="w-3 h-3" />
                {fitLabel}
              </span>
            </div>
          </div>
        </div>

        {/* Project / Profile Proof */}
        <div className="rounded-2xl border border-stone-200/80 bg-[#FAF8F5] px-3.5 py-2.5 flex items-center gap-2.5 text-xs">
          <Wand2 className="w-4 h-4 text-orange-600 shrink-0" />
          <span className="text-stone-600">
            <strong className="text-stone-900">Proof:</strong> {proof}
          </span>
        </div>

        {/* Green (User has) vs Golden (User lacks) */}
        <div className="flex flex-wrap gap-1.5">
          {haveSkills.map((s) => (
            <span
              key={`have-${canonicalSkill(s)}`}
              style={{
                backgroundColor: "#DCFCE7",
                borderColor: "#4ADE80",
                color: "#14532D",
              }}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold"
            >
              <Check className="w-3 h-3 text-emerald-700" />
              <span>{s}</span>
            </span>
          ))}

          {missingSkills.map((s) => (
            <span
              key={`need-${canonicalSkill(s)}`}
              style={{
                backgroundColor: "#FEF3C7",
                borderColor: "#FBBF24",
                color: "#78350F",
              }}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              <span>{s}</span>
            </span>
          ))}
        </div>

        {/* Expandable AI Pitch & Resume Tweaks Drawer inside Card */}
        <AnimatePresence>
          {pitchOpen && pitchData && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="rounded-2xl border border-orange-200 bg-orange-50/40 p-3.5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 font-bold text-orange-700">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Tailored Pitch</span>
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopyBodyOnly}
                      className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-white hover:bg-orange-50 px-2.5 py-1 text-[11px] font-semibold text-stone-800 transition cursor-pointer"
                    >
                      {bodyCopied ? (
                        <Check className="w-3 h-3 text-emerald-700" />
                      ) : (
                        <Copy className="w-3 h-3 text-orange-600" />
                      )}
                      <span>{bodyCopied ? "Copied" : "Copy Body"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPitchOpen(false)}
                      className="p-1 rounded-lg text-stone-400 hover:text-stone-700 cursor-pointer"
                      title="Close pitch panel"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {pitchData.subjectLine && (
                  <div className="font-semibold text-stone-900">
                    Subject: {pitchData.subjectLine}
                  </div>
                )}

                <p className="text-stone-700 leading-relaxed bg-white rounded-xl border border-stone-200/80 p-2.5">
                  {pitchData.applicationPitch}
                </p>

                {pitchData.resumeBulletTweaks?.length > 0 && (
                  <div className="space-y-1">
                    <div className="font-semibold text-stone-800">
                      Resume Bullet Tweaks:
                    </div>
                    <ul className="list-disc list-inside space-y-0.5 text-stone-600">
                      {pitchData.resumeBulletTweaks.map((tweak, i) => (
                        <li key={i}>{tweak}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {pitchData.gapTalkingPoint && (
                  <div className="text-[11px] text-amber-900 bg-amber-50/90 border border-amber-200 rounded-xl p-2">
                    <strong>Gap Framing:</strong> {pitchData.gapTalkingPoint}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Footer Buttons */}
      <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-2">
        <motion.button
          whileTap={{ scale: 0.96 }}
          type="button"
          onClick={() => onToggleSave(job)}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
            isSaved
              ? "bg-emerald-950 text-emerald-50"
              : "border border-stone-200 bg-[#FAF8F5] text-stone-700 hover:bg-stone-100"
          }`}
        >
          <Bookmark className="w-3.5 h-3.5" />
          {isSaved ? "Saved" : "Save"}
        </motion.button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={generatingPitch}
            onClick={handleGenerateAndCopyPitch}
            className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-700 transition cursor-pointer disabled:opacity-60"
          >
            {generatingPitch ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>
              {generatingPitch
                ? "Generating..."
                : copied
                ? "Copied"
                : pitchData
                ? "View Pitch"
                : "Pitch"}
            </span>
          </button>

          <a
            href={applyUrl || "#"}
            target={applyUrl ? "_blank" : undefined}
            rel="noreferrer"
            onClick={(e) => {
              if (!applyUrl) {
                e.preventDefault();
                toast.error("No external apply link available for this job.");
              }
            }}
            className="inline-flex items-center gap-1 rounded-xl bg-stone-900 hover:bg-orange-600 px-4 py-2 text-xs font-semibold text-white transition"
          >
            <span>Apply</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </motion.article>
  );
}