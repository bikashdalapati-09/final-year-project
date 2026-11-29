import { Link } from "react-router-dom";

export default function AuthHeader({ linkTo, linkLabel }) {
  return (
    <header className="h-16 border-b border-stone-200/80 bg-[#FAF8F5]/90 backdrop-blur-md px-4 sm:px-8 flex items-center justify-between">
      <Link to="/login" className="flex items-center gap-2.5">
        <div className="h-9 w-9 rounded-full border border-stone-300 bg-white flex items-center justify-center shadow-2xs">
          <span className="h-3.5 w-3.5 rounded-full border-2 border-stone-900" />
        </div>
        <span className="font-bold text-sm tracking-tight text-stone-900">
          career/twin
        </span>
      </Link>

      <Link
        to={linkTo}
        className="rounded-xl border border-stone-200 bg-white hover:bg-stone-50 px-3.5 py-2 text-xs font-semibold text-stone-800 transition"
      >
        {linkLabel}
      </Link>
    </header>
  );
}