import { Search, LogOut, ShieldCheck, Sparkles, Menu } from "lucide-react";

export default function Navbar({
  activeLabel,
  activeEndpoint,
  searchQuery,
  setSearchQuery,
  user,
  atsScore,
  onLogout,
  onOpenMobileMenu,
}) {
  const initials = (user?.name || user?.email || "BD")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-30 h-16 border-b border-stone-200/90 bg-[#FAF8F5]/90 backdrop-blur-md px-4 sm:px-7 flex items-center justify-between gap-4">
      {/* Left: Mobile Menu + Brand/Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden h-9 w-9 rounded-xl border border-stone-200 bg-white flex items-center justify-center text-stone-700 hover:bg-stone-50 cursor-pointer"
          aria-label="Open menu"
        >
          <Menu className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 text-xs truncate">
          <span className="font-bold text-stone-900 hidden sm:inline">career/twin</span>
          <span className="text-stone-300 hidden sm:inline">/</span>
          <span className="font-semibold text-stone-800 truncate">{activeLabel}</span>
          {activeEndpoint && (
            <span className="hidden md:inline-block rounded-md border border-stone-200 bg-white px-2 py-0.5 font-mono text-[10px] text-stone-500">
              /api{activeEndpoint}
            </span>
          )}
        </div>
      </div>

      {/* Center/Right: Global Search + ATS Pill + User + Logout */}
      <div className="flex items-center gap-2.5 sm:gap-3">
        <div className="relative w-40 sm:w-64">
          <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter role, company, skill..."
            className="w-full rounded-xl border border-stone-200/90 bg-white pl-8 pr-3 py-1.5 text-xs text-stone-800 placeholder-stone-400 outline-none focus:border-orange-500 transition"
          />
        </div>

        <div className="hidden md:flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/80 px-2.5 py-1.5 font-mono text-[11px] font-semibold text-emerald-800">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
          <span>ATS {atsScore}%</span>
        </div>

        <div className="hidden sm:flex items-center gap-2 rounded-xl border border-stone-200/90 bg-white px-2.5 py-1">
          <div className="h-6 w-6 rounded-full bg-orange-600 text-white text-[10px] font-bold flex items-center justify-center">
            {initials}
          </div>
          <span className="text-xs font-semibold text-stone-800 max-w-[110px] truncate">
            {user?.name || "Builder"}
          </span>
        </div>

        <button
          type="button"
          onClick={onLogout}
          title="Sign out"
          className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 px-3 py-1.5 text-xs font-semibold text-stone-700 transition cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Logout</span>
        </button>
      </div>
    </header>
  );
}