import {
  MapPin,
  Search,
  ShoppingBag,
  Sparkles,
  UserCheck,
  ClipboardList,
  ChevronDown,
} from "lucide-react";
import type { ActiveScreen, CatalogMeta, UserProfile } from "../types";

interface NavbarProps {
  meta: CatalogMeta | null;
  profile: UserProfile | null;
  selectedCity: string;
  onCityChange: (city: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  cartCount: number;
  activeScreen: ActiveScreen;
  onNavigate: (screen: ActiveScreen) => void;
  onOpenProfile: () => void;
  orderCount: number;
}

const DIET_LABELS: Record<string, string> = {
  veg: "VEG",
  jain: "JAIN",
  eggetarian: "EGG",
  nonveg: "NON-VEG",
};

export default function Navbar({
  meta,
  profile,
  selectedCity,
  onCityChange,
  searchQuery,
  onSearchChange,
  cartCount,
  activeScreen,
  onNavigate,
  onOpenProfile,
  orderCount,
}: NavbarProps) {
  const cities = ["All", ...(meta?.cities ?? ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"])];
  const dietLabel = profile ? DIET_LABELS[profile.diet] ?? profile.diet.toUpperCase() : "VEG";
  const allergenCount = profile?.allergens.length ?? 0;

  return (
    <header className="sticky top-0 z-40 border-b border-[#EFEAD8] bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap sm:px-6">
        {/* Brand Logo */}
        <button
          onClick={() => onNavigate("home")}
          className="flex shrink-0 items-center gap-2 text-left transition hover:opacity-90"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-coral text-white shadow-sm">
            <Sparkles className="h-5 w-5" />
          </span>
          <div className="leading-tight">
            <div className="text-lg font-extrabold tracking-tight text-coral">Twiggy Genie</div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-charcoal-muted">
              AI Food Delivery
            </div>
          </div>
        </button>

        {/* City Dropdown */}
        <div className="relative flex shrink-0 items-center rounded-xl border border-[#EAE3CE] bg-cream px-2.5 py-2 text-sm font-semibold text-charcoal">
          <MapPin className="mr-1.5 h-4 w-4 text-coral" />
          <select
            aria-label="Select city"
            value={selectedCity}
            onChange={(e) => onCityChange(e.target.value)}
            className="cursor-pointer appearance-none bg-transparent pr-5 text-sm font-semibold text-charcoal outline-none"
          >
            {cities.map((c) => (
              <option key={c} value={c}>
                {c === "All" ? "All Cities" : c}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-charcoal-muted" />
        </div>

        {/* Search Input */}
        <div className="relative order-last w-full flex-1 sm:order-none sm:w-auto">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              onSearchChange(e.target.value);
              if (activeScreen !== "home" && activeScreen !== "menu") {
                onNavigate("home");
              }
            }}
            placeholder="Search jain, veg, non veg, egg, dosa, biryani..."
            className="w-full rounded-xl border border-[#EAE3CE] bg-cream py-2 pl-10 pr-4 text-sm text-charcoal placeholder:text-charcoal-muted focus:border-coral focus:bg-white focus:outline-none focus:ring-2 focus:ring-coral/15"
          />
        </div>

        {/* Right Actions */}
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {/* Diet / Allergen Profile Badge */}
          <button
            onClick={onOpenProfile}
            title="Edit dietary & allergen profile"
            className="flex items-center gap-1.5 rounded-xl border border-[#D4EDE6] bg-mint-soft px-3 py-2 text-xs font-bold text-mint-dark transition hover:bg-mint/40"
          >
            <UserCheck className="h-3.5 w-3.5" />
            <span>{dietLabel}</span>
            {allergenCount > 0 && (
              <span className="rounded-full bg-butter px-1.5 py-0.5 text-[10px] font-bold text-charcoal">
                −{allergenCount} allergen{allergenCount > 1 ? "s" : ""}
              </span>
            )}
          </button>

          {/* Order Tracker Button */}
          <button
            onClick={() => onNavigate("tracker")}
            className={`relative flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
              activeScreen === "tracker"
                ? "bg-butter text-charcoal shadow-sm"
                : "border border-[#EAE3CE] bg-white text-charcoal-soft hover:bg-cream"
            }`}
          >
            <ClipboardList className="h-4 w-4" />
            <span className="hidden md:inline">Orders</span>
            {orderCount > 0 && (
              <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-mint px-1 text-[10px] font-extrabold text-charcoal">
                {orderCount}
              </span>
            )}
          </button>

          {/* Cart Count Button */}
          <button
            onClick={() => onNavigate("genie")}
            className="relative flex items-center gap-1.5 rounded-xl border border-[#EAE3CE] bg-white px-3 py-2 text-xs font-bold text-charcoal transition hover:bg-butter-soft"
          >
            <ShoppingBag className="h-4 w-4 text-coral" />
            <span className="hidden sm:inline">Cart</span>
            <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-coral px-1.5 text-[11px] font-extrabold text-white">
              {cartCount}
            </span>
          </button>

          {/* Genie AI Chat Toggle */}
          <button
            onClick={() => onNavigate(activeScreen === "genie" ? "home" : "genie")}
            className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
              activeScreen === "genie"
                ? "bg-charcoal text-butter shadow-sm"
                : "bg-coral text-white shadow-sm hover:bg-coral-hover"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Genie Chat</span>
          </button>
        </div>
      </div>
    </header>
  );
}
