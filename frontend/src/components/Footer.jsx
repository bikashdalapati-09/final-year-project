import { Sparkles } from "lucide-react";

export default function Footer({ totalJobs, savedCount, atsScore }) {
  return (
    <footer className="border-t border-stone-200/90 bg-white/85 backdrop-blur-sm px-4 sm:px-7 py-4">
      <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-6">
          <div className="flex items-baseline gap-2">
            <span className="font-bold text-sm font-mono text-stone-900">
              {totalJobs}
            </span>
            <span className="text-[11px] font-mono text-stone-400 uppercase">
              RANKED ROLES
            </span>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="font-bold text-sm font-mono text-stone-900">
              {savedCount}
            </span>
            <span className="text-[11px] font-mono text-stone-400 uppercase">
              IN PIPELINE
            </span>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="font-bold text-sm font-mono text-emerald-700">
              {atsScore}%
            </span>
            <span className="text-[11px] font-mono text-stone-400 uppercase">
              ATS SCORE
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-stone-500">
          <Sparkles className="w-3.5 h-3.5 text-orange-600" />
          <span>career/twin • ML Job Intelligence &amp; Copilot</span>
        </div>
      </div>
    </footer>
  );
}