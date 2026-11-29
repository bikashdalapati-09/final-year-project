export default function FormInput({
  label,
  type = "text",
  value,
  onChange,
  placeholder,
  icon: Icon,
  required = false,
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-semibold text-stone-700">{label}</label>
      <div className="relative">
        {Icon && (
          <Icon className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        )}
        <input
          type={type}
          required={required}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          className={`w-full rounded-xl border border-stone-200 bg-[#FAF8F5] ${
            Icon ? "pl-10" : "pl-3.5"
          } pr-3.5 py-2.5 text-sm text-stone-900 placeholder-stone-400 outline-none focus:border-orange-500 focus:bg-white transition`}
        />
      </div>
    </div>
  );
}