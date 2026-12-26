interface VegIndicatorProps {
  vegType: "veg" | "egg" | "nonveg" | string;
  jainFriendly?: boolean;
  showLabel?: boolean;
}

export default function VegIndicator({ vegType, jainFriendly, showLabel }: VegIndicatorProps) {
  const vt = vegType.toLowerCase();
  const color =
    vt === "veg"
      ? { border: "border-emerald-600", dot: "bg-emerald-600", label: "Veg" }
      : vt === "egg"
      ? { border: "border-amber-500", dot: "bg-amber-500", label: "Egg" }
      : { border: "border-red-600", dot: "bg-red-600", label: "Non-Veg" };

  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={`inline-flex h-4 w-4 items-center justify-center rounded-[4px] border-2 bg-white ${color.border}`}
        title={color.label}
      >
        <span className={`h-2 w-2 rounded-full ${color.dot}`} />
      </span>
      {showLabel && <span className="text-xs font-semibold text-charcoal-soft">{color.label}</span>}
      {jainFriendly && (
        <span className="rounded-full bg-mint-soft px-2 py-0.5 text-[10px] font-bold text-mint-dark ring-1 ring-mint">
          Jain-Safe
        </span>
      )}
    </span>
  );
}
