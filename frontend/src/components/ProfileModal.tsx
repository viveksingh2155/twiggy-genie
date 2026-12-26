import { useEffect, useState } from "react";
import { ShieldCheck, X } from "lucide-react";
import type { CatalogMeta, DietType, UserProfile } from "../types";

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
  profile: UserProfile | null;
  meta: CatalogMeta | null;
  onSave: (patch: {
    diet: DietType;
    allergens: string[];
    city: string;
    budget: number | null;
    default_address: string;
  }) => Promise<void>;
}

const DIET_OPTIONS: { value: DietType; label: string; desc: string }[] = [
  { value: "veg", label: "Vegetarian", desc: "Strictly veg dishes" },
  { value: "jain", label: "Jain", desc: "Veg + Jain-friendly only" },
  { value: "eggetarian", label: "Eggetarian", desc: "Veg & egg dishes" },
  { value: "nonveg", label: "Non-Veg", desc: "All dishes (subject to allergens)" },
];

export default function ProfileModal({ open, onClose, profile, meta, onSave }: ProfileModalProps) {
  const [diet, setDiet] = useState<DietType>(profile?.diet ?? "veg");
  const [allergens, setAllergens] = useState<string[]>(profile?.allergens ?? []);
  const [city, setCity] = useState<string>(profile?.city ?? "Bengaluru");
  const [budget, setBudget] = useState<string>(profile?.budget ? String(profile.budget) : "");
  const [address, setAddress] = useState<string>(profile?.default_address ?? "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile && open) {
      setDiet(profile.diet);
      setAllergens(profile.allergens);
      setCity(profile.city);
      setBudget(profile.budget ? String(profile.budget) : "");
      setAddress(profile.default_address);
    }
  }, [profile, open]);

  if (!open) return null;

  const allAllergens = meta?.allergens ?? ["dairy", "egg", "gluten", "peanut", "shellfish", "soy", "tree_nut"];
  const allCities = meta?.cities ?? ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        diet,
        allergens,
        city,
        budget: budget.trim() ? Number(budget) : null,
        default_address: address.trim() || city,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/40 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg animate-fade-in-up rounded-3xl bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2 text-lg font-extrabold text-charcoal">
              <ShieldCheck className="h-5 w-5 text-mint-dark" />
              Safety & Diet Profile
            </div>
            <p className="mt-1 text-xs text-charcoal-muted">
              Enforced deterministically in Python on both REST and MCP tools.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-1.5 text-charcoal-muted transition hover:bg-cream hover:text-charcoal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          {/* Diet selection */}
          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-charcoal-soft">
              Dietary Preference
            </label>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {DIET_OPTIONS.map((opt) => {
                const active = diet === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDiet(opt.value)}
                    className={`rounded-2xl border p-3 text-left transition ${
                      active
                        ? "border-coral bg-coral-soft text-charcoal shadow-sm"
                        : "border-[#EAE3CE] bg-cream text-charcoal-soft hover:bg-butter-soft"
                    }`}
                  >
                    <div className="text-sm font-bold">{opt.label}</div>
                    <div className="text-[11px] text-charcoal-muted">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Allergens */}
          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-charcoal-soft">
              Allergens to Block
            </label>
            <div className="mt-2 flex flex-wrap gap-2">
              {allAllergens.map((a) => {
                const selected = allergens.includes(a);
                return (
                  <button
                    key={a}
                    type="button"
                    onClick={() => toggleAllergen(a)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-bold capitalize transition ${
                      selected
                        ? "bg-butter text-charcoal ring-2 ring-coral/40"
                        : "border border-[#EAE3CE] bg-white text-charcoal-soft hover:bg-cream"
                    }`}
                  >
                    {selected ? `✕ ${a.replace("_", " ")}` : a.replace("_", " ")}
                  </button>
                );
              })}
            </div>
          </div>

          {/* City & Budget */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-charcoal-soft">
                Default City
              </label>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#EAE3CE] bg-cream px-3 py-2 text-sm font-semibold text-charcoal outline-none focus:border-coral"
              >
                {allCities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-charcoal-soft">
                Budget Cap (₹)
              </label>
              <input
                type="number"
                min={0}
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                placeholder="e.g. 500"
                className="mt-1.5 w-full rounded-xl border border-[#EAE3CE] bg-cream px-3 py-2 text-sm font-semibold text-charcoal outline-none focus:border-coral"
              />
            </div>
          </div>

          {/* Delivery address */}
          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-charcoal-soft">
              Delivery Address
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Indiranagar, Bengaluru"
              className="mt-1.5 w-full rounded-xl border border-[#EAE3CE] bg-cream px-3 py-2 text-sm text-charcoal outline-none focus:border-coral"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#EAE3CE] px-4 py-2.5 text-sm font-bold text-charcoal-soft hover:bg-cream"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-coral px-5 py-2.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-coral-hover disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save Safety Profile"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
