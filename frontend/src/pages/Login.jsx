import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { MotionConfig, motion, AnimatePresence } from "framer-motion";
import {
  Mail,
  Lock,
  User,
  ArrowUpRight,
  AlertCircle,
  Sparkles,
  Loader2,
  CheckCircle2,
  Wand2,
} from "lucide-react";
import FormInput from "../components/FormInput.jsx";

const API_URL = import.meta.env.VITE_API_URL || "/api";

const PREVIEW_CARDS = [
  {
    company: "Razorpay",
    role: "Full Stack AI Engineer",
    fit: "94% Match",
    proof: "RAG & Vector Pipeline Proof",
  },
  {
    company: "Atlassian",
    role: "Product Engineer — React/TS",
    fit: "88% Match",
    proof: "Real-Time Sync & UI Craft",
  },
];

export default function Login() {
  const navigate = useNavigate();

  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [error, setError] = useState("");
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const switchMode = (nextIsRegister) => {
    if (isRegister === nextIsRegister || loading) return;
    setError("");
    setSuccessMsg("");
    setIsRegister(nextIsRegister);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading || cooldown > 0) return;

    setError("");
    setSuccessMsg("");
    setLoading(true);

    try {
      const endpoint = isRegister ? "/users/register" : "/users/login";
      const payload = isRegister
        ? { name: name.trim(), email: email.trim(), password }
        : { email: email.trim(), password };

      await axios.post(`${API_URL}${endpoint}`, payload, {
        withCredentials: true,
      });

      setSuccessMsg(
        isRegister ? "Account created. Opening dashboard..." : "Signed in. Opening dashboard..."
      );
      setTimeout(() => {
        navigate("/dashboard", { replace: true });
      }, 450);
    } catch (err) {
      const data = err.response?.data || {};
      setError(
        data.message ||
          err.message ||
          (isRegister ? "Could not create account." : "Invalid email or password.")
      );
      if (err.response?.status === 429 && typeof data.retryAfterSec === "number") {
        setCooldown(data.retryAfterSec);
      }
      setLoading(false);
    }
  };

  const isBlocked = loading || cooldown > 0 || Boolean(successMsg);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#FAF8F5] text-stone-900 flex items-center justify-center relative overflow-hidden px-4 sm:px-8 py-10">
        {/* Subtle Editorial Grid & Ambient Glow */}
        <div
          className="pointer-events-none fixed inset-0 opacity-45"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(214,211,209,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(214,211,209,0.35) 1px, transparent 1px)",
            backgroundSize: "40px 40px",
          }}
        />
        <motion.div
          animate={{ scale: [1, 1.08, 1], opacity: [0.35, 0.5, 0.35] }}
          transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
          className="pointer-events-none fixed -top-32 right-1/4 h-96 w-96 rounded-full bg-orange-200/40 blur-[115px]"
        />

        <main className="relative z-10 max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left Animated Job Recommendation Showcase */}
          <motion.section
            initial={{ opacity: 0, x: -18 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6 space-y-5"
          >
            <div className="flex items-center gap-3">
              <motion.div
                whileHover={{ rotate: 12 }}
                className="h-10 w-10 rounded-full border border-stone-300 bg-white flex items-center justify-center shadow-2xs"
              >
                <span className="h-3.5 w-3.5 rounded-full border-2 border-stone-900" />
              </motion.div>
              <div>
                <span className="font-bold text-base tracking-tight text-stone-900">
                  career/twin
                </span>
                <p className="text-[11px] text-stone-500">
                  AI Job Matching &amp; Career Copilot
                </p>
              </div>
            </div>

            <h1 className="text-4xl sm:text-5xl leading-[1.04] tracking-tight">
              <span className="block font-bold text-stone-900">
                Smarter matches,
              </span>
              <span className="block font-editorial italic font-normal text-orange-600 text-5xl sm:text-6xl">
                backed by proof.
              </span>
            </h1>

            <p className="text-sm text-stone-600 max-w-md leading-relaxed">
              Rank open roles by skill fit, surface your strongest project evidence, and track applications in one place.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
              {PREVIEW_CARDS.map((card, idx) => (
                <motion.div
                  key={card.company}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: [0, idx === 0 ? -4 : 4, 0] }}
                  transition={{
                    opacity: { duration: 0.4, delay: 0.15 + idx * 0.1 },
                    y: { duration: 4.5 + idx * 0.7, repeat: Infinity, ease: "easeInOut" },
                  }}
                  className="rounded-2xl border border-stone-200/90 bg-white/95 p-4 shadow-xs space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-bold text-orange-600">
                        {card.company}
                      </span>
                      <h2 className="text-xs font-bold text-stone-900 leading-snug">
                        {card.role}
                      </h2>
                    </div>
                    <span className="rounded-lg bg-emerald-50 border border-emerald-200 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-800 shrink-0">
                      {card.fit}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#FAF8F5] border border-stone-200/70 px-2.5 py-1.5 flex items-center gap-1.5 text-[11px] text-stone-700">
                    <Wand2 className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                    <span className="truncate font-medium">{card.proof}</span>
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.section>

          {/* Right Animated Auth Card */}
          <motion.section
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6"
          >
            <motion.div
              layout
              className="w-full max-w-md mx-auto rounded-3xl border border-stone-200/90 bg-white p-7 sm:p-8 shadow-[0_18px_45px_-20px_rgba(28,25,23,0.14)] space-y-6"
            >
              {/* Animated Mode Switcher */}
              <div className="relative grid grid-cols-2 rounded-xl border border-stone-200 bg-[#FAF8F5] p-1">
                <button
                  type="button"
                  onClick={() => switchMode(false)}
                  className={`relative z-10 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    !isRegister ? "text-white" : "text-stone-600 hover:text-stone-900"
                  }`}
                >
                  {!isRegister && (
                    <motion.span
                      layoutId="loginModePill"
                      transition={{ type: "spring", stiffness: 460, damping: 34 }}
                      className="absolute inset-0 rounded-lg bg-stone-900 -z-10"
                    />
                  )}
                  Sign in
                </button>

                <button
                  type="button"
                  onClick={() => switchMode(true)}
                  className={`relative z-10 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    isRegister ? "text-white" : "text-stone-600 hover:text-stone-900"
                  }`}
                >
                  {isRegister && (
                    <motion.span
                      layoutId="loginModePill"
                      transition={{ type: "spring", stiffness: 460, damping: 34 }}
                      className="absolute inset-0 rounded-lg bg-stone-900 -z-10"
                    />
                  )}
                  Register
                </button>
              </div>

              {/* Animated Heading */}
              <AnimatePresence mode="wait">
                <motion.div
                  key={isRegister ? "reg-title" : "log-title"}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                >
                  <h2 className="text-2xl font-bold text-stone-900">
                    {isRegister ? "Create account" : "Welcome back"}
                  </h2>
                  <p className="text-xs text-stone-500 mt-1">
                    {isRegister
                      ? "Sign up to start ranking jobs and using AI Copilot."
                      : "Sign in to open your dashboard."}
                  </p>
                </motion.div>
              </AnimatePresence>

              {/* Success State */}
              <AnimatePresence>
                {successMsg && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800 flex items-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{successMsg}</span>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Error / Rate Limit State */}
              <AnimatePresence>
                {error && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0, x: [0, -4, 4, -2, 0] }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.25 }}
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <p>{error}</p>
                      {cooldown > 0 && (
                        <p className="font-mono text-[11px] mt-0.5">
                          Try again in {cooldown}s
                        </p>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <form onSubmit={handleSubmit} className="space-y-4">
                <AnimatePresence initial={false}>
                  {isRegister && (
                    <motion.div
                      key="reg-name"
                      initial={{ opacity: 0, height: 0, y: -6 }}
                      animate={{ opacity: 1, height: "auto", y: 0 }}
                      exit={{ opacity: 0, height: 0, y: -6 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <FormInput
                        label="Full Name"
                        type="text"
                        required
                        icon={User}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Your name"
                      />
                    </motion.div>
                  )}
                </AnimatePresence>

                <FormInput
                  label="Email"
                  type="email"
                  required
                  icon={Mail}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />

                <FormInput
                  label="Password"
                  type="password"
                  required
                  icon={Lock}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />

                <motion.button
                  whileHover={isBlocked ? undefined : { scale: 1.015, y: -1 }}
                  whileTap={isBlocked ? undefined : { scale: 0.97 }}
                  type="submit"
                  disabled={isBlocked}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:bg-stone-300 px-4 py-3 text-xs font-semibold text-white shadow-md shadow-orange-600/20 disabled:shadow-none transition cursor-pointer disabled:cursor-not-allowed mt-1"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}

                  <span>
                    {cooldown > 0
                      ? `Wait ${cooldown}s`
                      : successMsg
                      ? "Redirecting..."
                      : loading
                      ? isRegister
                        ? "Creating account..."
                        : "Signing in..."
                      : isRegister
                      ? "Create Account"
                      : "Sign in"}
                  </span>

                  {!isBlocked && (
                    <motion.span
                      initial={false}
                      whileHover={{ x: 2, y: -2 }}
                      className="inline-flex"
                    >
                      <ArrowUpRight className="w-4 h-4" />
                    </motion.span>
                  )}
                </motion.button>
              </form>
            </motion.div>
          </motion.section>
        </main>
      </div>
    </MotionConfig>
  );
}