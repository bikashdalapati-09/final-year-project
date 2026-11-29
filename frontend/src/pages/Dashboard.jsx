import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { MotionConfig, motion, AnimatePresence } from "framer-motion";
import {
  Sparkles,
  Compass,
  Bookmark,
  TrendingUp,
  FileText,
  Briefcase,
  Search,
  MapPin,
  UploadCloud,
  Plus,
  Trash2,
  ShieldCheck,
  Bell,
  RefreshCw,
  Loader2,
  CheckCircle2,
  BookOpen,
  Users,
  MessageSquare,
  X,
} from "lucide-react";
import Navbar from "../components/Navbar.jsx";
import Footer from "../components/Footer.jsx";
import JobCard from "../components/JobCard.jsx";
import CopilotDrawer from "../components/CopilotDrawer.jsx";
import CommunityFeed from "../components/CommunityFeed.jsx";
import DirectChatModal from "../components/DirectChatModal.jsx";

const API_URL = "http://localhost:5000/api";

const extractSkillNames = (rawSkills) => {
  if (!Array.isArray(rawSkills)) return [];
  return rawSkills
    .map((item) =>
      typeof item === "string" ? item : item?.name || item?.skill || "",
    )
    .map((s) => s.trim())
    .filter(Boolean);
};

const toMatchPercentage = (job, matchedCount = 0, missingCount = 0) => {
  const candidate =
    typeof job.matchScore === "number" && job.matchScore > 0
      ? job.matchScore
      : typeof job.score === "number" && job.score > 0
        ? job.score
        : typeof job.fit_score === "number" && job.fit_score > 0
          ? job.fit_score
          : null;

  if (typeof candidate === "number" && !Number.isNaN(candidate)) {
    const scaled =
      candidate > 0 && candidate <= 1 ? candidate * 100 : candidate;
    return Math.max(0, Math.min(100, Math.round(scaled)));
  }

  const total = matchedCount + missingCount;
  if (total > 0) {
    return Math.round((matchedCount / total) * 100);
  }

  return 0;
};

const buildGapsFromJobs = (jobsList = [], apiRadar = []) => {
  if (Array.isArray(apiRadar) && apiRadar.length > 0) {
    return apiRadar.map((item) => {
      const skillName = item.skill || item.name || "Unknown Skill";
      return {
        skill: skillName,
        lift:
          item.lift ||
          (typeof item.unlockPercent === "number"
            ? `+${Math.round(item.unlockPercent)}% match lift`
            : `+${Math.min(25, (item.count || 1) * 6)}% match lift`),
        demand:
          item.demand ||
          (typeof item.unlockedJobsCount === "number"
            ? `Unlocks ${item.unlockedJobsCount} matched roles`
            : `Missing in ${item.count || 1} target roles`),
        step:
          item.step ||
          `Click to generate an AI learning & build roadmap for ${skillName}.`,
      };
    });
  }

  const counts = new Map();
  const total = jobsList.length || 1;
  for (const job of jobsList) {
    for (const raw of job.missingSkills || []) {
      const clean = String(raw || "").trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      const entry = counts.get(key) || { skill: clean, count: 0 };
      entry.count += 1;
      counts.set(key, entry);
    }
  }

  return Array.from(counts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 9)
    .map(({ skill, count }) => {
      const liftPct = Math.min(
        24,
        Math.max(6, Math.round((count / total) * 28)),
      );
      return {
        skill,
        lift: `+${liftPct}% match lift`,
        demand: `Missing in ${count} of ${jobsList.length} recommended roles`,
        step: `Click card to generate a step-by-step roadmap for ${skill}.`,
      };
    });
};

function SkeletonBlock({ className = "" }) {
  return (
    <div
      className={`animate-pulse rounded-2xl bg-stone-200/80 ${className}`}
      aria-hidden="true"
    />
  );
}

function JobCardSkeleton() {
  return (
    <div className="rounded-3xl border border-stone-200/90 bg-white p-6 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2 flex-1">
          <SkeletonBlock className="h-3 w-24 rounded-md" />
          <SkeletonBlock className="h-5 w-3/4 rounded-lg" />
          <SkeletonBlock className="h-3 w-44 rounded-md" />
        </div>
        <div className="space-y-1.5 flex flex-col items-end">
          <SkeletonBlock className="h-7 w-16 rounded-xl" />
          <SkeletonBlock className="h-5 w-20 rounded-full" />
        </div>
      </div>

      <SkeletonBlock className="h-11 w-full rounded-2xl" />

      <div className="flex flex-wrap gap-1.5">
        <SkeletonBlock className="h-6 w-16 rounded-lg" />
        <SkeletonBlock className="h-6 w-20 rounded-lg" />
        <SkeletonBlock className="h-6 w-14 rounded-lg" />
        <SkeletonBlock className="h-6 w-18 rounded-lg" />
      </div>

      <div className="pt-3 border-t border-stone-100 flex items-center justify-between">
        <SkeletonBlock className="h-9 w-20 rounded-xl" />
        <div className="flex gap-2">
          <SkeletonBlock className="h-9 w-16 rounded-xl" />
          <SkeletonBlock className="h-9 w-20 rounded-xl" />
        </div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const hasFetchedInitialRef = useRef(false);

  const [activeNav, setActiveNav] = useState("recommended");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);

  // Community 1-on-1 Chat state
  const [chatOpen, setChatOpen] = useState(false);
  const [chatRecipient, setChatRecipient] = useState(null);
  const [chatPostId, setChatPostId] = useState(null);
  const [unreadMessages, setUnreadMessages] = useState(0);

  // Loading states per section
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [loadingRecommended, setLoadingRecommended] = useState(true);
  const [loadingAllJobs, setLoadingAllJobs] = useState(true);
  const [loadingSaved, setLoadingSaved] = useState(true);
  const [loadingGaps, setLoadingGaps] = useState(true);
  const [refreshingAll, setRefreshingAll] = useState(false);

  // User & Profile state
  const [user, setUser] = useState(null);
  const [skills, setSkills] = useState([]);
  const [newSkill, setNewSkill] = useState("");
  const [targetRole, setTargetRole] = useState("");
  const [preferredLocation, setPreferredLocation] = useState("");
  const [atsScore, setAtsScore] = useState(0);
  const [resumeFileName, setResumeFileName] = useState("");
  const [uploadingResume, setUploadingResume] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Jobs, Saved Tracker & Skill Gap + Roadmap state
  const [recommendedJobs, setRecommendedJobs] = useState([]);
  const [allJobs, setAllJobs] = useState([]);
  const [savedJobs, setSavedJobs] = useState([]);
  const [skillGaps, setSkillGaps] = useState([]);
  const [selectedGapSkill, setSelectedGapSkill] = useState("");
  const [roadmapsBySkill, setRoadmapsBySkill] = useState({});
  const [loadingRoadmapSkill, setLoadingRoadmapSkill] = useState("");

  // Filters
  const [fitFilter, setFitFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [locationQuery, setLocationQuery] = useState("");
  const [alertsEnabled, setAlertsEnabled] = useState(true);

  const handleStartMessage = useCallback((author, postId = null) => {
    if (!author?._id) return;
    setChatRecipient(author);
    setChatPostId(postId);
    setChatOpen(true);
  }, []);

  const normalizeJobList = (raw) => {
    const list =
      raw?.jobs ||
      raw?.ranked_jobs ||
      raw?.recommendations ||
      raw?.savedJobs ||
      (Array.isArray(raw?.data) ? raw.data : raw?.data?.jobs) ||
      (Array.isArray(raw) ? raw : []);
    return Array.isArray(list)
      ? list.map((j, idx) => {
          const matchedSkills = extractSkillNames(
            j.matchedSkills || j.matched_skills,
          );
          const missingSkills = extractSkillNames(
            j.missingSkills || j.missing_skills,
          );
          const requiredSkills = extractSkillNames(
            j.requiredSkills || j.required_skills || j.skills,
          );

          return {
            ...j,
            id: j._id || j.id || j.job_id || `job-${idx}`,
            title: j.title || j.job_title || "Software Role",
            company: j.company || j.employer_name || "Hiring Company",
            compensation: j.compensation || j.salary || "",
            matchScore: toMatchPercentage(
              j,
              matchedSkills.length,
              missingSkills.length,
            ),
            fit: j.fit || j.readinessLabel,
            matchedSkills,
            missingSkills,
            requiredSkills,
            applyUrl: j.applyUrl || j.apply_url || "",
          };
        })
      : [];
  };

  const fetchProfile = useCallback(async () => {
    setLoadingProfile(true);
    try {
      const { data } = await axios.get(`${API_URL}/users/profile`, {
        withCredentials: true,
      });
      const u = data?.user || data?.data || data;
      if (u && typeof u === "object") {
        setUser(u);
        setSkills(extractSkillNames(u.skills || u.profile?.skills));
        setTargetRole(
          u.targetRole ||
            u.profile?.targetRole ||
            u.preferences?.preferredRole ||
            "",
        );
        setPreferredLocation(
          u.preferredLocation ||
            u.profile?.preferredLocation ||
            u.preferences?.preferredLocation ||
            "",
        );
        setAtsScore(
          typeof u.atsScore === "number"
            ? u.atsScore
            : u.resumeDetails?.atsScore || 0,
        );
        setResumeFileName(
          u.resumeFileName || u.resumeName || u.resumeDetails?.name || "",
        );
        if (typeof u.highFitAlerts === "boolean") {
          setAlertsEnabled(u.highFitAlerts);
        }
      }
    } catch (err) {
      const status = err.response?.status;
      if (status === 401 || status === 403) {
        navigate("/login", { replace: true });
      } else {
        toast.error(err.response?.data?.message || "Failed to load profile");
      }
    } finally {
      setLoadingProfile(false);
    }
  }, [navigate]);

  const fetchRecommendedJobs = useCallback(async () => {
    setLoadingRecommended(true);
    setLoadingGaps(true);
    try {
      const { data } = await axios.post(
        `${API_URL}/jobs/recommend`,
        {},
        {
          withCredentials: true,
        },
      );
      const normalized = normalizeJobList(data);
      setRecommendedJobs(normalized);
      const gaps = buildGapsFromJobs(normalized, data?.roiSkillRadar);
      setSkillGaps(gaps);
    } catch (err) {
      toast.error(
        err.response?.data?.message || "Failed to load recommendations",
      );
      setRecommendedJobs([]);
      setSkillGaps([]);
    } finally {
      setLoadingRecommended(false);
      setLoadingGaps(false);
    }
  }, []);

  const fetchAllJobs = useCallback(async (role = "", location = "") => {
    setLoadingAllJobs(true);
    try {
      const params = {};
      if (role.trim()) params.role = role.trim();
      if (location.trim()) params.location = location.trim();

      const { data } = await axios.get(`${API_URL}/jobs/search`, {
        params,
        withCredentials: true,
      });
      setAllJobs(normalizeJobList(data));
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load jobs");
      setAllJobs([]);
    } finally {
      setLoadingAllJobs(false);
    }
  }, []);

  const fetchSavedJobs = useCallback(async () => {
    setLoadingSaved(true);
    try {
      const { data } = await axios.get(`${API_URL}/saved-jobs`, {
        withCredentials: true,
      });
      const list =
        data?.savedJobs ||
        data?.jobs ||
        (Array.isArray(data?.data) ? data.data : []);
      setSavedJobs(Array.isArray(list) ? list : []);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load saved jobs");
      setSavedJobs([]);
    } finally {
      setLoadingSaved(false);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setRefreshingAll(true);
    try {
      await Promise.all([
        fetchProfile(),
        fetchRecommendedJobs(),
        fetchAllJobs(searchQuery, locationQuery),
        fetchSavedJobs(),
      ]);
      toast.success("Dashboard data refreshed");
    } finally {
      setRefreshingAll(false);
    }
  }, [
    fetchProfile,
    fetchRecommendedJobs,
    fetchAllJobs,
    fetchSavedJobs,
    searchQuery,
    locationQuery,
  ]);

  useEffect(() => {
    if (hasFetchedInitialRef.current) return;
    hasFetchedInitialRef.current = true;
    fetchProfile();
    fetchRecommendedJobs();
    fetchAllJobs();
    fetchSavedJobs();
  }, [fetchProfile, fetchRecommendedJobs, fetchAllJobs, fetchSavedJobs]);

  const handleSelectGapCard = useCallback(
    async (skillName, forceRegenerate = false) => {
      if (!skillName) return;
      setSelectedGapSkill(skillName);

      if (!forceRegenerate && roadmapsBySkill[skillName]) {
        return;
      }

      if (loadingRoadmapSkill === skillName) return;
      setLoadingRoadmapSkill(skillName);

      try {
        const { data } = await axios.post(
          `${API_URL}/jobs/roadmap`,
          {
            missingSkill: skillName,
            role: targetRole || "Full Stack Developer",
          },
          { withCredentials: true },
        );
        const roadmap = data?.roadmap || data?.data || data;
        setRoadmapsBySkill((prev) => ({
          ...prev,
          [skillName]: roadmap,
        }));
      } catch (err) {
        toast.error(
          err.response?.data?.message ||
            `Failed to generate learning roadmap for ${skillName}`,
        );
      } finally {
        setLoadingRoadmapSkill("");
      }
    },
    [loadingRoadmapSkill, roadmapsBySkill, targetRole],
  );

  const handleLogout = async () => {
    try {
      await axios.post(
        `${API_URL}/users/logout`,
        {},
        { withCredentials: true },
      );
      toast.success("Signed out");
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not sign out cleanly");
    } finally {
      navigate("/login", { replace: true });
    }
  };

  const getJobKey = (job) => String(job._id || job.id);

  const isJobSaved = (job) => {
    const key = getJobKey(job);
    return savedJobs.some(
      (s) =>
        String(s.jobId?._id || s.jobId || s._id || s.id) === key ||
        (s.title === job.title && s.company === job.company),
    );
  };

  const handleToggleSave = async (job) => {
    const key = getJobKey(job);
    const existing = savedJobs.find(
      (s) =>
        String(s.jobId?._id || s.jobId || s._id || s.id) === key ||
        (s.title === job.title && s.company === job.company),
    );

    if (existing) {
      const savedDocId = existing._id || existing.id;
      try {
        await axios.delete(`${API_URL}/saved-jobs/${savedDocId}`, {
          withCredentials: true,
        });
        setSavedJobs((prev) => prev.filter((item) => item !== existing));
        toast.success("Removed from tracker");
      } catch (err) {
        toast.error(
          err.response?.data?.message || "Failed to remove saved job",
        );
      }
      return;
    }

    try {
      const { data } = await axios.post(
        `${API_URL}/saved-jobs`,
        {
          jobId: job._id || job.id,
          title: job.title,
          company: job.company,
          location: job.location,
          fitScore: job.matchScore ?? job.score ?? 0,
          readinessLabel: job.fit || job.readinessLabel || "",
          applyUrl: job.applyUrl || "",
          workArrangement: job.work_arrangement || "all",
          isDirectApply: Boolean(job.is_direct_apply),
          matchedSkills: job.matchedSkills || [],
          missingSkills: job.missingSkills || [],
          status: "saved",
        },
        { withCredentials: true },
      );
      const created = data?.savedJob || data?.data || data;
      if (created && typeof created === "object") {
        setSavedJobs((prev) => [created, ...prev]);
      } else {
        await fetchSavedJobs();
      }
      toast.success(`Saved ${job.company} to tracker`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save job");
    }
  };

  const handleUpdateSaved = async (savedItem, patch) => {
    const id = savedItem._id || savedItem.id;
    try {
      const { data } = await axios.patch(`${API_URL}/saved-jobs/${id}`, patch, {
        withCredentials: true,
      });
      const updated = data?.savedJob || data?.data;
      setSavedJobs((prev) =>
        prev.map((item) =>
          (item._id || item.id) === id
            ? updated
              ? { ...item, ...updated }
              : { ...item, ...patch }
            : item,
        ),
      );
      toast.success("Tracker updated");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update tracker");
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const { data } = await axios.patch(
        `${API_URL}/users/profile`,
        { skills, targetRole, preferredLocation, highFitAlerts: alertsEnabled },
        { withCredentials: true },
      );
      const u = data?.user || data?.data;
      if (u) setUser(u);
      toast.success("Profile saved");
      await fetchRecommendedJobs();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save profile");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleResumeUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingResume(true);
    const formData = new FormData();
    formData.append("resume", file);

    try {
      const { data } = await axios.post(`${API_URL}/users/resume`, formData, {
        withCredentials: true,
        headers: { "Content-Type": "multipart/form-data" },
      });

      const updatedUser = data?.user || data?.data?.user || null;
      const nextSkills = extractSkillNames(
        data?.skills ||
          data?.extractedSkills ||
          updatedUser?.skills ||
          updatedUser?.resumeDetails?.extractedSkills ||
          [],
      );
      const nextAts =
        typeof data?.atsScore === "number"
          ? data.atsScore
          : typeof updatedUser?.atsScore === "number"
            ? updatedUser.atsScore
            : atsScore;
      const nextFileName =
        data?.resumeFileName ||
        updatedUser?.resumeFileName ||
        updatedUser?.resumeDetails?.name ||
        file.name;

      if (updatedUser) setUser(updatedUser);
      setResumeFileName(nextFileName);
      setAtsScore(nextAts);
      setSkills(nextSkills);

      setSelectedGapSkill("");
      setRoadmapsBySkill({});

      toast.success(
        `Resume updated • ${nextSkills.length} skills synced (ATS ${nextAts}/100)`,
      );

      await Promise.all([
        fetchRecommendedJobs(),
        fetchAllJobs(searchQuery, locationQuery),
      ]);
    } catch (err) {
      toast.error(err.response?.data?.message || "Resume upload failed");
    } finally {
      setUploadingResume(false);
      e.target.value = "";
    }
  };

  const handleAddSkill = (e) => {
    e.preventDefault();
    const clean = newSkill.trim();
    if (!clean || skills.includes(clean)) return;
    setSkills((prev) => [...prev, clean]);
    setNewSkill("");
  };

  const handleMarkSkillLearned = async (skillName) => {
    const clean = String(skillName || "").trim();
    if (!clean) return;
    if (skills.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      toast("Already in your profile skills");
      return;
    }

    const updatedSkills = [...skills, clean];
    setSkills(updatedSkills);

    try {
      await axios.patch(
        `${API_URL}/users/profile`,
        {
          skills: updatedSkills,
          targetRole,
          preferredLocation,
          highFitAlerts: alertsEnabled,
        },
        { withCredentials: true },
      );
      toast.success(`Added ${clean} to your profile & re-ranking jobs`);
      fetchRecommendedJobs();
    } catch (err) {
      toast.error(
        err.response?.data?.message || `Could not save ${clean} to profile`,
      );
    }
  };

  const filterJobsList = (list) =>
    list.filter((job) => {
      const score = job.matchScore ?? job.score ?? 0;
      const isStrong = score >= 75 || job.fit === "Strong Fit";
      const matchesFit =
        fitFilter === "all"
          ? true
          : fitFilter === "strong"
            ? isStrong
            : !isStrong;

      const q = searchQuery.trim().toLowerCase();
      const loc = locationQuery.trim().toLowerCase();
      const matched = job.matchedSkills || job.matched || [];
      const missing = job.missingSkills || job.missing || [];
      const required = job.requiredSkills || [];

      const matchesSearch =
        !q ||
        job.title?.toLowerCase().includes(q) ||
        job.company?.toLowerCase().includes(q) ||
        matched.some((s) => s.toLowerCase().includes(q)) ||
        missing.some((s) => s.toLowerCase().includes(q)) ||
        required.some((s) => s.toLowerCase().includes(q));

      const matchesLoc = !loc || job.location?.toLowerCase().includes(loc);

      return matchesFit && matchesSearch && matchesLoc;
    });

  const filteredRecommendedJobs = filterJobsList(recommendedJobs);
  const filteredAllJobs = filterJobsList(allJobs);
  const activeFilteredJobs =
    activeNav === "all-jobs" ? filteredAllJobs : filteredRecommendedJobs;
  const isCurrentJobsLoading =
    activeNav === "all-jobs" ? loadingAllJobs : loadingRecommended;

  const navItems = [
    {
      id: "recommended",
      label: "Recommended",
      endpoint: "/jobs/recommend",
      icon: Sparkles,
      count: loadingRecommended ? null : recommendedJobs.length,
    },
    {
      id: "all-jobs",
      label: "All Jobs",
      endpoint: "/jobs/search",
      icon: Compass,
      count: loadingAllJobs ? null : allJobs.length,
    },
    {
      id: "saved",
      label: "Saved Tracker",
      endpoint: "/saved-jobs",
      icon: Bookmark,
      count: loadingSaved ? null : savedJobs.length,
    },
    {
      id: "skills",
      label: "Skill Gap & ROI",
      endpoint: "/jobs/roadmap",
      icon: TrendingUp,
      count: loadingGaps ? null : skillGaps.length,
    },
    {
      id: "community",
      label: "Community",
      endpoint: "/posts",
      icon: Users,
    },
    {
      id: "resume",
      label: "Resume & Profile",
      endpoint: "/users/resume",
      icon: FileText,
    },
  ];

  const activeItem = navItems.find((n) => n.id === activeNav) || navItems[0];

  const activeRoadmapData = selectedGapSkill
    ? roadmapsBySkill[selectedGapSkill]
    : null;
  const isSelectedLoading =
    Boolean(selectedGapSkill) && loadingRoadmapSkill === selectedGapSkill;

  const SidebarContent = () => (
    <div className="flex flex-col justify-between h-full">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-2 pt-1">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-full border border-stone-300 bg-white flex items-center justify-center shadow-2xs">
              <span className="h-3.5 w-3.5 rounded-full border-2 border-stone-900" />
            </div>
            <div>
              <div className="font-bold text-sm tracking-tight text-stone-900 leading-none">
                career/twin
              </div>
              <div className="text-[10px] font-mono tracking-wider text-stone-400 mt-1 uppercase">
                WORKSPACE
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden h-8 w-8 rounded-xl border border-stone-200 bg-white flex items-center justify-center text-stone-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="px-2.5 text-[10px] font-mono font-semibold tracking-widest text-stone-400 uppercase">
            Features
          </div>
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveNav(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`relative w-full flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? "text-white"
                      : "text-stone-600 hover:bg-stone-200/50 hover:text-stone-900"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="activeSidebarPill"
                      transition={{
                        type: "spring",
                        stiffness: 420,
                        damping: 32,
                      }}
                      className="absolute inset-0 rounded-xl bg-stone-900 shadow-xs"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-2.5">
                    <Icon className="w-3.5 h-3.5" />
                    <div className="text-left">
                      <div>{item.label}</div>
                      <div className="text-[10px] font-mono text-stone-400">
                        /api{item.endpoint}
                      </div>
                    </div>
                  </span>
                  {typeof item.count === "number" && (
                    <span
                      className={`relative z-10 rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                        active
                          ? "bg-white/15 text-white"
                          : "bg-orange-100 text-orange-700 font-semibold"
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      <div className="space-y-2.5 pt-4 border-t border-stone-200/80">
        <button
          type="button"
          onClick={() => {
            setChatRecipient(null);
            setChatPostId(null);
            setChatOpen(true);
            setMobileMenuOpen(false);
          }}
          className="w-full flex items-center justify-between rounded-xl border border-stone-200/90 bg-white hover:bg-stone-50 px-3 py-2 text-[11px] font-semibold text-stone-800 transition cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5 text-orange-600" />
            <span>Direct Messages</span>
          </span>
          <span className="flex items-center gap-1.5">
            {unreadMessages > 0 && (
              <span className="rounded-full bg-orange-600 text-white font-mono text-[10px] font-bold px-1.5 py-0.2">
                {unreadMessages}
              </span>
            )}
            <span className="font-mono text-[10px] text-orange-600">
              OPEN →
            </span>
          </span>
        </button>

        {loadingProfile ? (
          <SkeletonBlock className="h-16 w-full rounded-2xl" />
        ) : (
          <div className="rounded-2xl border border-emerald-700/20 bg-emerald-950 text-emerald-50 p-3.5 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>Session Active</span>
            </div>
            <p className="text-[11px] text-emerald-200/80 mt-0.5 pl-5">
              ATS {atsScore}/100 • {skills.length} skills
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            setAlertsEnabled((v) => !v);
            toast.success(
              !alertsEnabled ? "High-fit alerts enabled" : "Alerts paused",
            );
          }}
          className="w-full flex items-center justify-between rounded-xl border border-stone-200/90 bg-white px-3 py-2 text-[11px] font-medium text-stone-700 hover:bg-stone-50 transition cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <Bell className="w-3.5 h-3.5 text-orange-600" />
            <span>High-fit alerts</span>
          </span>
          <span
            className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded ${
              alertsEnabled
                ? "bg-emerald-100 text-emerald-800"
                : "bg-stone-100 text-stone-500"
            }`}
          >
            {alertsEnabled ? "ON" : "OFF"}
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#FAF8F5] text-stone-900 flex">
        <aside className="hidden lg:block w-64 shrink-0 border-r border-stone-200/90 bg-[#F5F1EA]/85 p-4 sticky top-0 h-screen">
          <SidebarContent />
        </aside>

        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 lg:hidden bg-stone-900/40 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            >
              <motion.aside
                initial={{ x: -260 }}
                animate={{ x: 0 }}
                exit={{ x: -260 }}
                transition={{ type: "spring", stiffness: 360, damping: 32 }}
                onClick={(e) => e.stopPropagation()}
                className="w-64 h-full bg-[#F5F1EA] p-4 border-r border-stone-200"
              >
                <SidebarContent />
              </motion.aside>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex-1 min-w-0 flex flex-col justify-between">
          <div>
            <Navbar
              activeLabel={activeItem.label}
              activeEndpoint={activeItem.endpoint}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              user={user}
              atsScore={atsScore}
              onLogout={handleLogout}
              onOpenMobileMenu={() => setMobileMenuOpen(true)}
            />

            <main className="max-w-6xl mx-auto px-4 sm:px-7 pt-6 pb-24 space-y-6">
              {/* 1. RECOMMENDED / COMMAND CENTER */}
              {activeNav === "recommended" && (
                <>
                  <motion.section
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex flex-col sm:flex-row sm:items-end justify-between gap-4"
                  >
                    <div className="space-y-2">
                      {loadingProfile ? (
                        <>
                          <SkeletonBlock className="h-6 w-40 rounded-full" />
                          <SkeletonBlock className="h-9 w-72 rounded-xl" />
                        </>
                      ) : (
                        <>
                          <div className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 py-1 text-[11px] font-medium text-stone-600">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            <span>
                              Welcome back{user?.name ? `, ${user.name}` : ""}
                            </span>
                          </div>
                          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-stone-900">
                            Your career{" "}
                            <span className="font-editorial italic font-normal text-orange-600">
                              command center.
                            </span>
                          </h1>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        disabled={refreshingAll}
                        onClick={refreshAll}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 px-3.5 py-2.5 text-xs font-semibold text-stone-800 transition cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 text-orange-600 ${
                            refreshingAll ? "animate-spin" : ""
                          }`}
                        />
                        <span>
                          {refreshingAll ? "Refreshing..." : "Refresh"}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveNav("all-jobs")}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 px-3.5 py-2.5 text-xs font-semibold text-stone-800 transition cursor-pointer"
                      >
                        <Briefcase className="w-3.5 h-3.5 text-orange-600" />
                        <span>All Jobs ({allJobs.length})</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setCopilotOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 px-4 py-2.5 text-xs font-semibold text-white shadow-sm shadow-orange-600/20 transition cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Ask Copilot</span>
                      </button>
                    </div>
                  </motion.section>

                  {/* Bento Overview Cards */}
                  <section className="grid grid-cols-1 md:grid-cols-12 gap-4">
                    <div
                      onClick={() => setActiveNav("resume")}
                      className="md:col-span-5 rounded-3xl border border-stone-200/90 bg-white p-5 shadow-[0_8px_28px_-14px_rgba(28,25,23,0.07)] flex flex-col justify-between gap-4 cursor-pointer hover:border-orange-300 transition"
                    >
                      {loadingProfile ? (
                        <div className="space-y-3">
                          <SkeletonBlock className="h-4 w-32" />
                          <SkeletonBlock className="h-8 w-24" />
                          <SkeletonBlock className="h-3 w-48" />
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-stone-500">
                              Resume ATS Score
                            </span>
                            <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-800">
                              Update PDF →
                            </span>
                          </div>
                          <div className="flex items-end justify-between">
                            <div>
                              <div className="text-3xl font-bold font-mono text-stone-900">
                                {atsScore}
                                <span className="text-sm font-normal text-stone-400">
                                  /100
                                </span>
                              </div>
                              <p className="text-xs text-stone-500 mt-1">
                                {skills.length} skills
                                {targetRole ? ` • ${targetRole}` : ""}
                              </p>
                            </div>
                            <div className="flex items-end gap-1.5 h-10">
                              {[42, 58, 66, 79, atsScore].map((val, i) => (
                                <div
                                  key={i}
                                  style={{
                                    height: `${Math.min(100, Math.max(8, val))}%`,
                                  }}
                                  className={`w-2.5 rounded-t-md ${
                                    i === 4 ? "bg-orange-600" : "bg-stone-200"
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                        </>
                      )}
                    </div>

                    <div
                      onClick={() => setActiveNav("skills")}
                      className="md:col-span-4 rounded-3xl border border-stone-200/90 bg-white p-5 shadow-[0_8px_28px_-14px_rgba(28,25,23,0.07)] space-y-3 cursor-pointer hover:border-orange-300 transition"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-stone-500 flex items-center gap-1.5">
                          <TrendingUp className="w-3.5 h-3.5 text-orange-600" />
                          <span>Highest-ROI Skill Lift</span>
                        </span>
                        <span className="font-mono text-[10px] text-orange-600 font-semibold">
                          ROADMAP →
                        </span>
                      </div>

                      {loadingGaps ? (
                        <div className="space-y-2.5">
                          <SkeletonBlock className="h-6 w-full" />
                          <SkeletonBlock className="h-6 w-full" />
                        </div>
                      ) : skillGaps.length === 0 ? (
                        <p className="text-xs text-stone-400 py-2">
                          No skill gaps reported yet.
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {skillGaps.slice(0, 2).map((item, idx) => (
                            <div key={item.skill} className="space-y-1">
                              <div className="flex justify-between text-xs">
                                <span className="font-semibold text-stone-800">
                                  {item.skill}
                                </span>
                                <span className="font-mono font-semibold text-orange-600">
                                  {item.lift}
                                </span>
                              </div>
                              <div className="h-1.5 w-full rounded-full bg-stone-100 overflow-hidden">
                                <div
                                  style={{ width: idx === 0 ? "82%" : "60%" }}
                                  className="h-full rounded-full bg-stone-900"
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div
                      onClick={() => setActiveNav("saved")}
                      className="md:col-span-3 rounded-3xl border border-stone-200/90 bg-white p-5 shadow-[0_8px_28px_-14px_rgba(28,25,23,0.07)] flex flex-col justify-between cursor-pointer hover:border-orange-300 transition"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-stone-500">
                          Saved Tracker
                        </span>
                        <span className="font-mono text-[10px] text-orange-600 font-semibold">
                          OPEN →
                        </span>
                      </div>

                      {loadingSaved ? (
                        <div className="space-y-2 mt-3">
                          <SkeletonBlock className="h-4 w-full" />
                          <SkeletonBlock className="h-4 w-full" />
                          <SkeletonBlock className="h-4 w-full" />
                        </div>
                      ) : (
                        <div className="mt-3 space-y-1.5 text-xs">
                          <div className="flex justify-between">
                            <span className="text-stone-500">Saved</span>
                            <span className="font-mono font-bold text-stone-900">
                              {savedJobs.length}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-stone-500">Applied</span>
                            <span className="font-mono font-bold text-stone-900">
                              {
                                savedJobs.filter((s) => s.status === "applied")
                                  .length
                              }
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-stone-500">Interviews</span>
                            <span className="font-mono font-bold text-orange-600">
                              {
                                savedJobs.filter(
                                  (s) => s.status === "interview",
                                ).length
                              }
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </section>

                  {/* Recommended Roles Grid */}
                  <section className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1 rounded-xl border border-stone-200/90 bg-white p-1">
                          {[
                            { id: "all", label: "All Matches" },
                            { id: "strong", label: "Strong Fit" },
                            { id: "stretch", label: "Stretch Role" },
                          ].map((tab) => (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setFitFilter(tab.id)}
                              className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                                fitFilter === tab.id
                                  ? "bg-stone-900 text-white"
                                  : "text-stone-500 hover:text-stone-900"
                              }`}
                            >
                              {tab.label}
                            </button>
                          ))}
                        </div>
                        <span className="font-mono text-xs text-stone-500">
                          {filteredRecommendedJobs.length} /{" "}
                          {recommendedJobs.length} recommended
                        </span>
                      </div>

                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          disabled={loadingRecommended}
                          onClick={fetchRecommendedJobs}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-stone-700 hover:text-orange-600 transition cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${
                              loadingRecommended ? "animate-spin" : ""
                            }`}
                          />
                          <span>Refresh</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveNav("all-jobs")}
                          className="text-xs font-semibold text-orange-600 hover:underline cursor-pointer"
                        >
                          Explore all jobs ({allJobs.length}) →
                        </button>
                      </div>
                    </div>

                    {loadingRecommended ? (
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                        <JobCardSkeleton />
                        <JobCardSkeleton />
                        <JobCardSkeleton />
                        <JobCardSkeleton />
                      </div>
                    ) : activeFilteredJobs.length === 0 ? (
                      <div className="rounded-3xl border border-stone-200 bg-white p-10 text-center space-y-3">
                        <p className="text-sm font-semibold text-stone-800">
                          {recommendedJobs.length === 0
                            ? "No live job recommendations loaded yet"
                            : "No recommended roles match your current filter"}
                        </p>
                        <p className="text-xs text-stone-500 max-w-md mx-auto">
                          {recommendedJobs.length === 0
                            ? "Click Refresh to fetch live recommended openings."
                            : "Switch back to All Matches or click Refresh to reload openings."}
                        </p>
                        <div className="flex items-center justify-center gap-2.5 pt-1">
                          {fitFilter !== "all" && (
                            <button
                              type="button"
                              onClick={() => setFitFilter("all")}
                              className="rounded-xl border border-stone-200 bg-[#FAF8F5] hover:bg-stone-100 px-4 py-2 text-xs font-semibold text-stone-800 transition cursor-pointer"
                            >
                              Show All Matches
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={fetchRecommendedJobs}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 hover:bg-orange-600 px-4 py-2 text-xs font-semibold text-white transition cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Refresh</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                        <AnimatePresence mode="popLayout">
                          {activeFilteredJobs.map((job) => (
                            <JobCard
                              key={getJobKey(job)}
                              job={job}
                              userSkills={skills}
                              isSaved={isJobSaved(job)}
                              onToggleSave={handleToggleSave}
                            />
                          ))}
                        </AnimatePresence>
                      </div>
                    )}
                  </section>
                </>
              )}

              {/* 2. ALL JOBS EXPLORER */}
              {activeNav === "all-jobs" && (
                <section className="space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div>
                      <h1 className="text-2xl sm:text-3xl font-bold text-stone-900">
                        All Live Openings ({filteredAllJobs.length} of{" "}
                        {allJobs.length})
                      </h1>
                      <p className="text-xs sm:text-sm text-stone-500 mt-1">
                        Filter by role, skill, or location, or click Refresh to
                        pull new listings from the server.
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={loadingAllJobs}
                      onClick={() => fetchAllJobs(searchQuery, locationQuery)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 px-3.5 py-2 text-xs font-semibold text-stone-800 transition cursor-pointer self-start disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 text-orange-600 ${
                          loadingAllJobs ? "animate-spin" : ""
                        }`}
                      />
                      <span>
                        {loadingAllJobs ? "Refreshing..." : "Refresh Jobs"}
                      </span>
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3 rounded-2xl border border-stone-200/90 bg-white p-3">
                    <div className="flex items-center gap-2 flex-1 rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-2">
                      <Search className="w-4 h-4 text-stone-400" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Role, company, or skill..."
                        className="w-full bg-transparent text-xs font-medium text-stone-900 outline-none"
                      />
                    </div>

                    <div className="flex items-center gap-2 sm:w-56 rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-2">
                      <MapPin className="w-4 h-4 text-stone-400" />
                      <input
                        type="text"
                        value={locationQuery}
                        onChange={(e) => setLocationQuery(e.target.value)}
                        placeholder="City or Remote..."
                        className="w-full bg-transparent text-xs font-medium text-stone-900 outline-none"
                      />
                    </div>

                    <div className="flex items-center gap-1 rounded-xl border border-stone-200 bg-[#FAF8F5] p-1">
                      {[
                        { id: "all", label: "All" },
                        { id: "strong", label: "Strong Fit" },
                        { id: "stretch", label: "Stretch" },
                      ].map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setFitFilter(tab.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                            fitFilter === tab.id
                              ? "bg-stone-900 text-white"
                              : "text-stone-500 hover:text-stone-900"
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {isCurrentJobsLoading ? (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                      <JobCardSkeleton />
                      <JobCardSkeleton />
                      <JobCardSkeleton />
                      <JobCardSkeleton />
                    </div>
                  ) : filteredAllJobs.length === 0 ? (
                    <div className="rounded-3xl border border-stone-200 bg-white p-10 text-center space-y-3">
                      <p className="text-sm font-semibold text-stone-800">
                        {allJobs.length === 0
                          ? "No live openings returned right now"
                          : "No jobs match your search or filter"}
                      </p>
                      <p className="text-xs text-stone-500 max-w-md mx-auto">
                        {allJobs.length === 0
                          ? "Click Refresh Jobs to load openings."
                          : "Reset active filters or click Refresh Jobs."}
                      </p>
                      <div className="flex items-center justify-center gap-2.5 pt-1">
                        {(fitFilter !== "all" ||
                          searchQuery ||
                          locationQuery) && (
                          <button
                            type="button"
                            onClick={() => {
                              setFitFilter("all");
                              setSearchQuery("");
                              setLocationQuery("");
                            }}
                            className="rounded-xl border border-stone-200 bg-[#FAF8F5] hover:bg-stone-100 px-4 py-2 text-xs font-semibold text-stone-800 transition cursor-pointer"
                          >
                            Reset Filters
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            fetchAllJobs(searchQuery, locationQuery)
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 hover:bg-orange-600 px-4 py-2 text-xs font-semibold text-white transition cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Refresh Jobs</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                      <AnimatePresence mode="popLayout">
                        {filteredAllJobs.map((job) => (
                          <JobCard
                            key={getJobKey(job)}
                            job={job}
                            userSkills={skills}
                            isSaved={isJobSaved(job)}
                            onToggleSave={handleToggleSave}
                          />
                        ))}
                      </AnimatePresence>
                    </div>
                  )}
                </section>
              )}

              {/* 3. SAVED APPLICATION TRACKER */}
              {activeNav === "saved" && (
                <section className="space-y-5">
                  <div>
                    <h1 className="text-2xl sm:text-3xl font-bold text-stone-900">
                      Saved Application Tracker
                    </h1>
                    <p className="text-xs sm:text-sm text-stone-500 mt-1">
                      Track progress across Saved, Applied, Interview, and Offer
                      stages.
                    </p>
                  </div>

                  {loadingSaved ? (
                    <div className="space-y-4">
                      <SkeletonBlock className="h-28 w-full rounded-3xl" />
                      <SkeletonBlock className="h-28 w-full rounded-3xl" />
                    </div>
                  ) : savedJobs.length === 0 ? (
                    <div className="rounded-3xl border border-stone-200 bg-white p-10 text-center space-y-3">
                      <p className="text-sm font-semibold text-stone-800">
                        No saved roles in your pipeline yet
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveNav("all-jobs")}
                        className="rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                      >
                        Browse All Jobs
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {savedJobs.map((item) => {
                        const title = item.jobId?.title || item.title;
                        const company = item.jobId?.company || item.company;
                        const location = item.jobId?.location || item.location;
                        const score =
                          item.fitScore ??
                          item.matchScore ??
                          item.jobId?.matchScore;
                        const key = item._id || item.id;

                        return (
                          <div
                            key={key}
                            className="rounded-3xl border border-stone-200/90 bg-white p-5 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4"
                          >
                            <div className="space-y-1 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-orange-600">
                                  {company}
                                </span>
                                {typeof score === "number" && (
                                  <span className="font-mono text-[11px] text-stone-400">
                                    • {score}% fit
                                  </span>
                                )}
                              </div>
                              <h3 className="text-base font-bold text-stone-900">
                                {title}
                              </h3>
                              {location && (
                                <p className="text-xs text-stone-500">
                                  {location}
                                </p>
                              )}
                              <input
                                type="text"
                                defaultValue={item.notes || ""}
                                onBlur={(e) => {
                                  if (e.target.value !== (item.notes || "")) {
                                    handleUpdateSaved(item, {
                                      notes: e.target.value,
                                    });
                                  }
                                }}
                                placeholder="Add interview or referral notes..."
                                className="mt-2 w-full max-w-md rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-1.5 text-xs text-stone-800 outline-none focus:border-orange-500"
                              />
                            </div>

                            <div className="flex items-center gap-2.5">
                              <select
                                value={item.status || "saved"}
                                onChange={(e) =>
                                  handleUpdateSaved(item, {
                                    status: e.target.value,
                                  })
                                }
                                className="rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-2 text-xs font-semibold text-stone-800 outline-none"
                              >
                                <option value="saved">Saved</option>
                                <option value="applied">Applied</option>
                                <option value="interview">Interview</option>
                                <option value="offer">Offer</option>
                              </select>

                              <button
                                type="button"
                                onClick={() =>
                                  handleToggleSave({
                                    _id: item.jobId?._id || item.jobId,
                                    id: item.jobId || key,
                                    title,
                                    company,
                                  })
                                }
                                className="p-2 rounded-xl border border-stone-200 text-stone-500 hover:text-rose-600 hover:border-rose-200 transition cursor-pointer"
                                title="Remove from tracker"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}

              {/* 4. SKILL GAP & CLICK-TO-LEARN ROADMAP */}
              {activeNav === "skills" && (
                <section className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div>
                      <h1 className="text-2xl sm:text-3xl font-bold text-stone-900">
                        Skill Gap &amp; Learning Roadmap
                      </h1>
                      <p className="text-xs sm:text-sm text-stone-500 mt-1">
                        Click any missing skill card below to generate and open
                        a step-by-step AI learning roadmap.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={fetchRecommendedJobs}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 px-3.5 py-2 text-xs font-semibold text-stone-800 transition cursor-pointer self-start"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-orange-600" />
                      <span>Recalculate Gaps</span>
                    </button>
                  </div>

                  {loadingGaps ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      <SkeletonBlock className="h-40 w-full rounded-3xl" />
                      <SkeletonBlock className="h-40 w-full rounded-3xl" />
                      <SkeletonBlock className="h-40 w-full rounded-3xl" />
                      <SkeletonBlock className="h-40 w-full rounded-3xl" />
                      <SkeletonBlock className="h-40 w-full rounded-3xl" />
                      <SkeletonBlock className="h-40 w-full rounded-3xl" />
                    </div>
                  ) : skillGaps.length === 0 ? (
                    <div className="rounded-3xl border border-stone-200 bg-white p-10 text-center space-y-3">
                      <p className="text-sm font-semibold text-stone-800">
                        No skill gaps detected yet
                      </p>
                      <p className="text-xs text-stone-500 max-w-md mx-auto">
                        Load recommended roles first so we can analyze which
                        required technologies are missing from your profile.
                      </p>
                      <button
                        type="button"
                        onClick={fetchRecommendedJobs}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 hover:bg-orange-600 px-4 py-2 text-xs font-semibold text-white transition cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Analyze Target Roles</span>
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {skillGaps.map((item) => {
                          const isSelected = selectedGapSkill === item.skill;
                          const isCached = Boolean(roadmapsBySkill[item.skill]);
                          const isCardLoading =
                            loadingRoadmapSkill === item.skill;
                          const alreadyLearned = skills.some(
                            (s) => s.toLowerCase() === item.skill.toLowerCase(),
                          );

                          return (
                            <motion.div
                              key={item.skill}
                              whileHover={{ y: -2 }}
                              whileTap={{ scale: 0.99 }}
                              onClick={() => handleSelectGapCard(item.skill)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  handleSelectGapCard(item.skill);
                                }
                              }}
                              className={`rounded-3xl border p-5 space-y-3 transition cursor-pointer select-none ${
                                isSelected
                                  ? "border-orange-500 bg-orange-50/35 ring-2 ring-orange-500/20 shadow-sm"
                                  : "border-stone-200/90 bg-white hover:border-orange-300 shadow-2xs"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-base text-stone-900">
                                  {item.skill}
                                </span>
                                <span
                                  style={{
                                    backgroundColor: "#FEF3C7",
                                    borderColor: "#FBBF24",
                                    color: "#78350F",
                                  }}
                                  className="rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold shrink-0"
                                >
                                  {item.lift}
                                </span>
                              </div>

                              <p className="text-xs font-medium text-stone-500">
                                {item.demand}
                              </p>

                              <div className="pt-2 border-t border-stone-100 flex items-center justify-between text-[11px] font-semibold">
                                <span className="inline-flex items-center gap-1.5 text-orange-600">
                                  {isCardLoading ? (
                                    <>
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      <span>Building roadmap...</span>
                                    </>
                                  ) : isSelected ? (
                                    <>
                                      <BookOpen className="w-3.5 h-3.5" />
                                      <span>Viewing roadmap below</span>
                                    </>
                                  ) : isCached ? (
                                    <>
                                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                      <span className="text-emerald-700">
                                        Open saved roadmap →
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <Sparkles className="w-3.5 h-3.5" />
                                      <span>Click to view roadmap →</span>
                                    </>
                                  )}
                                </span>

                                {alreadyLearned && (
                                  <span className="rounded-md bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px]">
                                    Added
                                  </span>
                                )}
                              </div>
                            </motion.div>
                          );
                        })}
                      </div>

                      <AnimatePresence mode="wait">
                        {selectedGapSkill && (
                          <motion.div
                            key={selectedGapSkill}
                            initial={{ opacity: 0, y: 12 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 8 }}
                            transition={{ duration: 0.22 }}
                            className="rounded-3xl border border-stone-200/90 bg-white p-6 sm:p-7 shadow-[0_12px_36px_-16px_rgba(28,25,23,0.12)] space-y-5"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-stone-100">
                              <div className="space-y-1">
                                <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold text-orange-600 uppercase">
                                  <Sparkles className="w-3.5 h-3.5" />
                                  <span>AI Learning Roadmap</span>
                                </div>
                                <h2 className="text-xl font-bold text-stone-900">
                                  {typeof activeRoadmapData === "object" &&
                                  activeRoadmapData?.targetSkill
                                    ? `${activeRoadmapData.targetSkill} Roadmap`
                                    : `How to Master ${selectedGapSkill}`}
                                </h2>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                {typeof activeRoadmapData === "object" &&
                                  typeof activeRoadmapData?.estimatedDays ===
                                    "number" && (
                                    <span className="rounded-full bg-orange-50 border border-orange-200 px-3 py-1.5 font-mono text-xs font-semibold text-orange-700">
                                      ~{activeRoadmapData.estimatedDays} days
                                    </span>
                                  )}

                                <button
                                  type="button"
                                  disabled={isSelectedLoading}
                                  onClick={() =>
                                    handleSelectGapCard(selectedGapSkill, true)
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-[#FAF8F5] hover:bg-stone-100 px-3 py-2 text-xs font-semibold text-stone-700 transition cursor-pointer disabled:opacity-50"
                                >
                                  <RefreshCw
                                    className={`w-3.5 h-3.5 ${
                                      isSelectedLoading ? "animate-spin" : ""
                                    }`}
                                  />
                                  <span>Regenerate</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    handleMarkSkillLearned(selectedGapSkill)
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-900 hover:bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white transition cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Mark Learned &amp; Add Skill</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setSelectedGapSkill("")}
                                  className="p-2 rounded-xl border border-stone-200 text-stone-500 hover:text-stone-900 cursor-pointer"
                                  title="Close roadmap"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                            </div>

                            {isSelectedLoading ? (
                              <div className="space-y-3 py-2">
                                <SkeletonBlock className="h-5 w-2/3" />
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                  <SkeletonBlock className="h-44 w-full" />
                                  <SkeletonBlock className="h-44 w-full" />
                                  <SkeletonBlock className="h-44 w-full" />
                                </div>
                              </div>
                            ) : !activeRoadmapData ? (
                              <p className="text-xs text-stone-500">
                                Click Regenerate to build a custom learning plan
                                for {selectedGapSkill}.
                              </p>
                            ) : typeof activeRoadmapData === "string" ? (
                              <div className="rounded-2xl border border-stone-200/80 bg-[#FAF8F5] p-5 text-xs sm:text-sm text-stone-800 whitespace-pre-line leading-relaxed">
                                {activeRoadmapData}
                              </div>
                            ) : (
                              <div className="space-y-4">
                                {activeRoadmapData.bridgeSummary && (
                                  <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                                    {activeRoadmapData.bridgeSummary}
                                  </p>
                                )}

                                {Array.isArray(activeRoadmapData.steps) &&
                                  activeRoadmapData.steps.length > 0 && (
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                      {activeRoadmapData.steps.map(
                                        (stepItem, idx) => (
                                          <div
                                            key={stepItem.stepNumber || idx}
                                            className="rounded-2xl border border-stone-200/80 bg-[#FAF8F5] p-4 flex flex-col justify-between gap-3"
                                          >
                                            <div className="space-y-2.5">
                                              <div className="text-xs font-bold text-stone-900">
                                                {stepItem.stepNumber || idx + 1}
                                                .{" "}
                                                {stepItem.phase ||
                                                  `Step ${idx + 1}`}
                                              </div>

                                              {Array.isArray(
                                                stepItem.focusTopics,
                                              ) &&
                                                stepItem.focusTopics.length >
                                                  0 && (
                                                  <div className="flex flex-wrap gap-1.5">
                                                    {stepItem.focusTopics.map(
                                                      (topic, tIdx) => (
                                                        <span
                                                          key={tIdx}
                                                          className="rounded-md border border-stone-200 bg-white px-2 py-0.5 text-[11px] font-medium text-stone-700"
                                                        >
                                                          {topic}
                                                        </span>
                                                      ),
                                                    )}
                                                  </div>
                                                )}
                                            </div>

                                            {stepItem.actionableTask && (
                                              <div className="rounded-xl border border-emerald-200/90 bg-emerald-50/70 p-3 text-xs text-emerald-950 leading-relaxed">
                                                <strong className="font-semibold">
                                                  Actionable Task:
                                                </strong>{" "}
                                                {stepItem.actionableTask}
                                              </div>
                                            )}
                                          </div>
                                        ),
                                      )}
                                    </div>
                                  )}
                              </div>
                            )}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </>
                  )}
                </section>
              )}

              {/* 5. COMMUNITY FEED & PEER MESSAGES */}
              {activeNav === "community" && (
                <section className="space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div>
                      <h1 className="text-2xl sm:text-3xl font-bold text-stone-900">
                        Community Feed
                      </h1>
                      <p className="text-xs sm:text-sm text-stone-500 mt-1">
                        Share updates with photos, explore career posts, and
                        send 1-on-1 messages to registered users.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setChatRecipient(null);
                        setChatPostId(null);
                        setChatOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 px-4 py-2.5 text-xs font-semibold text-white shadow-sm shadow-orange-600/20 transition cursor-pointer self-start"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Open Direct Messages</span>
                    </button>
                  </div>

                  <CommunityFeed
                    onStartMessage={handleStartMessage}
                    currentUserId={user?._id || user?.id}
                  />
                </section>
              )}

              {/* 6. RESUME & PROFILE */}
              {activeNav === "resume" && (
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {loadingProfile ? (
                    <>
                      <SkeletonBlock className="lg:col-span-7 h-72 w-full rounded-3xl" />
                      <SkeletonBlock className="lg:col-span-5 h-72 w-full rounded-3xl" />
                    </>
                  ) : (
                    <>
                      <form
                        onSubmit={handleSaveProfile}
                        className="lg:col-span-7 rounded-3xl border border-stone-200/90 bg-white p-6 space-y-5"
                      >
                        <div>
                          <h1 className="text-xl font-bold text-stone-900">
                            Profile &amp; Core Stack
                          </h1>
                          <p className="text-xs text-stone-500 mt-1">
                            Update your target role, preferred location, and
                            skills for ML job ranking.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-stone-700">
                              Target Role
                            </label>
                            <input
                              type="text"
                              value={targetRole}
                              onChange={(e) => setTargetRole(e.target.value)}
                              placeholder="e.g. Full Stack AI Engineer"
                              className="w-full rounded-xl border border-stone-200 bg-[#FAF8F5] px-3.5 py-2 text-xs font-medium text-stone-900 outline-none focus:border-orange-500"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-stone-700">
                              Preferred Location
                            </label>
                            <input
                              type="text"
                              value={preferredLocation}
                              onChange={(e) =>
                                setPreferredLocation(e.target.value)
                              }
                              placeholder="e.g. Bengaluru or Remote"
                              className="w-full rounded-xl border border-stone-200 bg-[#FAF8F5] px-3.5 py-2 text-xs font-medium text-stone-900 outline-none focus:border-orange-500"
                            />
                          </div>
                        </div>

                        <div className="space-y-2">
                          <label className="text-xs font-semibold text-stone-700">
                            Active Skills ({skills.length})
                          </label>
                          <div className="flex flex-wrap gap-1.5">
                            {skills.map((s) => (
                              <span
                                key={s}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-1 text-xs font-medium text-stone-800"
                              >
                                {s}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSkills((prev) =>
                                      prev.filter((x) => x !== s),
                                    )
                                  }
                                  className="text-stone-400 hover:text-rose-600 cursor-pointer"
                                >
                                  ×
                                </button>
                              </span>
                            ))}
                          </div>

                          <div className="flex gap-2 pt-1">
                            <input
                              type="text"
                              value={newSkill}
                              onChange={(e) => setNewSkill(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleAddSkill(e);
                                }
                              }}
                              placeholder="Add a skill..."
                              className="flex-1 rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-2 text-xs text-stone-900 outline-none focus:border-orange-500"
                            />
                            <button
                              type="button"
                              onClick={handleAddSkill}
                              className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 px-3.5 py-2 text-xs font-semibold text-stone-800 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" /> Add
                            </button>
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={savingProfile}
                          className="rounded-xl bg-stone-900 hover:bg-orange-600 px-5 py-2.5 text-xs font-semibold text-white transition cursor-pointer disabled:opacity-50"
                        >
                          {savingProfile ? "Saving..." : "Save Profile Changes"}
                        </button>
                      </form>

                      <div className="lg:col-span-5 rounded-3xl border border-stone-200/90 bg-white p-6 space-y-4">
                        <div className="flex items-center justify-between">
                          <h2 className="text-base font-bold text-stone-900">
                            Resume PDF &amp; ATS
                          </h2>
                          <span className="font-mono text-sm font-bold text-emerald-700">
                            {atsScore}/100
                          </span>
                        </div>

                        <label className="block rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] hover:border-orange-400 p-6 text-center space-y-2 cursor-pointer transition">
                          <UploadCloud className="w-6 h-6 text-orange-600 mx-auto" />
                          <p className="text-xs font-semibold text-stone-800">
                            {resumeFileName || "Upload Resume PDF"}
                          </p>
                          <p className="text-[11px] text-stone-500">
                            {uploadingResume
                              ? "Parsing PDF & calculating ATS score..."
                              : "Click to upload a PDF resume (POST /api/users/resume)"}
                          </p>
                          <input
                            type="file"
                            accept="application/pdf"
                            onChange={handleResumeUpload}
                            className="hidden"
                          />
                        </label>

                        {skills.length > 0 && (
                          <div className="rounded-2xl border border-stone-200/80 bg-[#FAF8F5] p-3.5 space-y-2">
                            <div className="flex items-center justify-between text-[11px] font-semibold text-stone-600">
                              <span>Synced Resume Skills</span>
                              <span className="font-mono text-orange-600">
                                {skills.length} live
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {skills.slice(0, 12).map((s) => (
                                <span
                                  key={s}
                                  className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-900"
                                >
                                  {s}
                                </span>
                              ))}
                              {skills.length > 12 && (
                                <span className="text-[11px] font-mono text-stone-400 px-1 py-0.5">
                                  +{skills.length - 12} more
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </section>
              )}
            </main>
          </div>

          <Footer
            totalJobs={
              loadingAllJobs && loadingRecommended
                ? 0
                : allJobs.length > 0
                  ? allJobs.length
                  : recommendedJobs.length
            }
            savedCount={loadingSaved ? 0 : savedJobs.length}
            atsScore={atsScore}
          />
        </div>

        <CopilotDrawer
          open={copilotOpen}
          setOpen={setCopilotOpen}
          onActionComplete={refreshAll}
        />

        <DirectChatModal
          open={chatOpen}
          onClose={() => setChatOpen(false)}
          currentUserId={user?._id || user?.id}
          initialRecipient={chatRecipient}
          initialPostId={chatPostId}
          onUnreadChange={setUnreadMessages}
        />
      </div>
    </MotionConfig>
  );
}
