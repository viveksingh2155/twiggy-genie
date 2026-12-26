import { AlertTriangle, Flame, RefreshCw, Sparkles, Tag, X } from "lucide-react";
import type { CatalogMeta, Restaurant } from "../types";
import RestaurantCard from "../components/RestaurantCard";
import { DIET_FILTER_META, parseDietSearch } from "../utils/searchParser";

interface HomePageProps {
  meta: CatalogMeta | null;
  restaurants: Restaurant[];
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
  searchQuery: string;
  onClearSearch: () => void;
  selectedCity: string;
  selectedCuisine: string;
  onCuisineChange: (cuisine: string) => void;
  openOnly: boolean;
  onOpenOnlyChange: (v: boolean) => void;
  onSelectRestaurant: (r: Restaurant) => void;
  onLaunchGenie: (prompt?: string) => void;
}

export default function HomePage({
  meta,
  restaurants,
  loading,
  error,
  onRetry,
  searchQuery,
  onClearSearch,
  selectedCity,
  selectedCuisine,
  onCuisineChange,
  openOnly,
  onOpenOnlyChange,
  onSelectRestaurant,
  onLaunchGenie,
}: HomePageProps) {
  const cuisines = ["All", ...(meta?.cuisines ?? ["South Indian", "North Indian", "Biryani", "Chinese", "Desserts", "Healthy", "Seafood", "Street Food"])];
  const parsed = parseDietSearch(searchQuery);
  const dietMeta = parsed.dietFilter ? DIET_FILTER_META[parsed.dietFilter] : null;

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-6 sm:px-6">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-coral via-[#E86652] to-amberbrand p-6 text-white shadow-card sm:p-10">
        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-butter px-3 py-1 text-xs font-extrabold text-charcoal shadow-sm">
            <Sparkles className="h-3.5 w-3.5 text-coral" />
            AI-Guarded Ordering via Remote MCP
          </div>
          <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
            Craving something delicious in{" "}
            <span className="underline decoration-butter decoration-4 underline-offset-4">
              {selectedCity === "All" ? "India" : selectedCity}
            </span>
            ?
          </h1>
          <p className="mt-3 max-w-xl text-sm font-medium text-white/95 sm:text-base">
            Every cart action is verified for your diet, allergens, restaurant status, and &gt; ₹2,000 confirmations — browse menus or let Genie build your order live.
          </p>

          <div className="mt-5 flex flex-wrap gap-2.5">
            <button
              onClick={() => onLaunchGenie()}
              className="rounded-2xl bg-charcoal px-5 py-3 text-sm font-extrabold text-butter shadow-md transition hover:bg-black"
            >
              Ask Twiggy Genie ✨
            </button>
            <button
              onClick={() => onLaunchGenie("order something spicy under 300 that arrives in 30 minutes")}
              className="rounded-2xl bg-white/20 px-4 py-3 text-xs font-bold text-white backdrop-blur transition hover:bg-white/30"
            >
              “Spicy under ₹300 in 30 min”
            </button>
            <button
              onClick={() => onLaunchGenie("get me a light jain lunch")}
              className="rounded-2xl bg-white/20 px-4 py-3 text-xs font-bold text-white backdrop-blur transition hover:bg-white/30"
            >
              “Light Jain lunch”
            </button>
          </div>
        </div>

        {/* Promo Pills */}
        {meta?.promos && (
          <div className="relative z-10 mt-6 flex flex-wrap gap-2">
            {meta.promos.map((p) => (
              <div
                key={p.code}
                className="flex items-center gap-1.5 rounded-xl bg-white/95 px-3 py-1.5 text-xs font-bold text-charcoal shadow-sm"
              >
                <Tag className="h-3.5 w-3.5 text-coral" />
                <span className="font-mono text-coral">{p.code}</span>
                <span className="text-charcoal-soft">{p.label}</span>
              </div>
            ))}
          </div>
        )}

        {/* Decorative circles */}
        <div className="pointer-events-none absolute -right-12 -top-16 h-64 w-64 rounded-full bg-butter/25 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-20 right-24 h-72 w-72 rounded-full bg-mint/30 blur-2xl" />
      </section>

      {/* Cuisine Chips + Open Filter */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
          {cuisines.map((c) => {
            const active = selectedCuisine === c;
            return (
              <button
                key={c}
                onClick={() => onCuisineChange(c)}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-extrabold transition ${
                  active
                    ? "bg-butter text-charcoal ring-2 ring-amberbrand shadow-sm"
                    : "border border-[#EAE3CE] bg-white text-charcoal-soft hover:bg-butter-soft"
                }`}
              >
                {c}
              </button>
            );
          })}
        </div>

        <button
          onClick={() => onOpenOnlyChange(!openOnly)}
          className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-xs font-extrabold transition ${
            openOnly
              ? "bg-mint text-charcoal shadow-sm"
              : "border border-[#EAE3CE] bg-white text-charcoal-soft hover:bg-mint-soft"
          }`}
        >
          <span className={`h-2 w-2 rounded-full ${openOnly ? "bg-mint-dark" : "bg-charcoal-muted"}`} />
          Open Now Only
        </button>
      </section>

      {/* Detected Diet Search Banner */}
      {(parsed.dietFilter || parsed.keyword) && (
        <section className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#EFEAD8] bg-white px-4 py-2.5 text-xs shadow-sm">
          <span className="font-bold text-charcoal-muted">Active Search:</span>
          {dietMeta && (
            <span className={`rounded-full px-3 py-1 text-[11px] font-extrabold ${dietMeta.badgeClass}`}>
              {dietMeta.label}
            </span>
          )}
          {parsed.keyword && (
            <span className="rounded-full bg-butter px-3 py-1 text-[11px] font-extrabold text-charcoal">
              “{parsed.keyword}”
            </span>
          )}
          {dietMeta && <span className="text-charcoal-muted">— {dietMeta.hint}</span>}
          <button
            onClick={onClearSearch}
            className="ml-auto inline-flex items-center gap-1 rounded-full bg-cream px-2.5 py-1 font-bold text-charcoal-soft hover:bg-butter-soft"
          >
            <X className="h-3.5 w-3.5" />
            Clear
          </button>
        </section>
      )}

      {/* Results Header */}
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-xl font-extrabold text-charcoal">
          <Flame className="h-5 w-5 text-coral" />
          {selectedCity === "All" ? "Top Restaurants Across India" : `Restaurants in ${selectedCity}`}
          <span className="rounded-full bg-butter-soft px-2.5 py-0.5 text-xs font-bold text-charcoal-soft">
            {restaurants.length}
          </span>
        </h2>
        {meta && (
          <div className="hidden text-xs font-semibold text-charcoal-muted sm:block">
            {meta.counts.open_restaurants}/{meta.counts.restaurants} open • {meta.counts.dishes.toLocaleString()} dishes seeded
          </div>
        )}
      </div>

      {/* Restaurant Grid */}
      {error ? (
        <div className="flex flex-col items-center rounded-3xl border border-coral bg-coral-soft p-10 text-center shadow-card">
          <AlertTriangle className="h-10 w-10 text-coral" />
          <h3 className="mt-3 text-lg font-extrabold text-charcoal">Backend Server Not Connected</h3>
          <p className="mt-1 max-w-lg text-sm text-charcoal-soft">{error}</p>
          {onRetry && (
            <button
              onClick={onRetry}
              className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-coral px-5 py-2.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-coral-hover"
            >
              <RefreshCw className="h-4 w-4" />
              Retry Connection
            </button>
          )}
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-80 animate-pulse rounded-3xl bg-white/80 p-4 shadow-card">
              <div className="h-44 rounded-2xl bg-butter-soft" />
              <div className="mt-4 h-5 w-2/3 rounded bg-butter-soft" />
              <div className="mt-2 h-4 w-1/2 rounded bg-cream" />
            </div>
          ))}
        </div>
      ) : restaurants.length === 0 ? (
        <div className="rounded-3xl border border-[#EFEAD8] bg-white p-12 text-center shadow-card">
          <div className="text-4xl">🍲</div>
          <h3 className="mt-3 text-lg font-extrabold text-charcoal">No matching restaurants</h3>
          <p className="mt-1 text-sm text-charcoal-muted">
            Try changing your city, clearing the cuisine filter, or toggling Open Now.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {restaurants.map((r) => (
            <RestaurantCard key={r.id} restaurant={r} onSelect={onSelectRestaurant} />
          ))}
        </div>
      )}
    </div>
  );
}
