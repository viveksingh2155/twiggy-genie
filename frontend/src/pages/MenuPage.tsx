import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Flame,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
} from "lucide-react";
import * as api from "../api";
import type { Dish, Restaurant, UserProfile } from "../types";
import { getDishImage, getRestaurantImage, handleImageError } from "../utils/imageMapper";
import { DIET_FILTER_META, dishMatchesDietFilter, parseDietSearch } from "../utils/searchParser";
import VegIndicator from "../components/VegIndicator";

interface MenuPageProps {
  restaurantId: string;
  initialRestaurant?: Restaurant | null;
  profile: UserProfile | null;
  globalSearch: string;
  onBack: () => void;
  onAddDish: (dish: Dish) => Promise<void>;
  onOpenGenie: (prompt?: string) => void;
}

export default function MenuPage({
  restaurantId,
  initialRestaurant,
  profile,
  globalSearch,
  onBack,
  onAddDish,
  onOpenGenie,
}: MenuPageProps) {
  const [restaurant, setRestaurant] = useState<Restaurant | null>(initialRestaurant ?? null);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [loading, setLoading] = useState(true);
  const [warning, setWarning] = useState<string | null>(null);

  const [vegFilter, setVegFilter] = useState<string>("all");
  const [jainOnly, setJainOnly] = useState(false);
  const [maxSpice, setMaxSpice] = useState<number>(5);
  const [safeOnly, setSafeOnly] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .fetchMenu(restaurantId)
      .then((res) => {
        if (!active) return;
        setRestaurant(res.restaurant);
        setDishes(res.dishes);
        setWarning(res.warning);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [restaurantId, profile?.diet, profile?.allergens]);

  const parsedSearch = useMemo(() => parseDietSearch(globalSearch), [globalSearch]);
  const searchDietMeta = parsedSearch.dietFilter ? DIET_FILTER_META[parsedSearch.dietFilter] : null;

  const filteredDishes = useMemo(() => {
    const q = parsedSearch.keyword.toLowerCase();
    return dishes.filter((d) => {
      // Strictly separate diet terms typed in search (jain / veg / non veg / egg)
      if (!dishMatchesDietFilter(d, parsedSearch.dietFilter)) return false;
      if (q && !d.name.toLowerCase().includes(q)) return false;
      if (vegFilter !== "all" && d.veg_type !== vegFilter) return false;
      if (jainOnly && !(d.jain_friendly && d.veg_type === "veg")) return false;
      if (d.spice_level > maxSpice) return false;
      if (safeOnly && !d.safe_for_user) return false;
      return true;
    });
  }, [dishes, parsedSearch, vegFilter, jainOnly, maxSpice, safeOnly]);

  const handleAdd = async (dish: Dish) => {
    setAddingId(dish.dish_id);
    try {
      await onAddDish(dish);
    } finally {
      setAddingId(null);
    }
  };

  const bannerUrl = restaurant ? getRestaurantImage(restaurant.name, restaurant.cuisine) : "";

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      <button
        onClick={onBack}
        className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-extrabold text-charcoal shadow-sm ring-1 ring-[#EAE3CE] transition hover:bg-butter-soft"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Restaurants
      </button>

      {/* Hero Banner */}
      {restaurant && (
        <div className="relative overflow-hidden rounded-[2rem] bg-charcoal text-white shadow-card">
          <img
            src={bannerUrl}
            alt={restaurant.name}
            onError={(e) => handleImageError(e, restaurant.name)}
            className={`h-56 w-full object-cover sm:h-72 ${!restaurant.is_open ? "grayscale opacity-70" : "opacity-80"}`}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />

          <div className="absolute bottom-0 left-0 right-0 flex flex-wrap items-end justify-between gap-4 p-6 sm:p-8">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                {restaurant.is_open ? (
                  <span className="rounded-full bg-mint px-3 py-1 text-xs font-extrabold text-charcoal">
                    ● OPEN
                  </span>
                ) : (
                  <span className="rounded-full bg-coral px-3 py-1 text-xs font-extrabold text-white">
                    CLOSED — Ordering Disabled
                  </span>
                )}
                <span className="rounded-full bg-amberbrand px-2.5 py-1 text-xs font-extrabold text-charcoal">
                  <Star className="mr-1 inline h-3.5 w-3.5 fill-charcoal" />
                  {restaurant.rating.toFixed(1)}
                </span>
                <span className="rounded-full bg-white/90 px-2.5 py-1 text-xs font-bold text-charcoal">
                  <Clock className="mr-1 inline h-3.5 w-3.5" />
                  {restaurant.eta_minutes} min
                </span>
                <span className="rounded-full bg-white/20 px-2.5 py-1 font-mono text-xs font-bold text-white backdrop-blur">
                  {restaurant.id}
                </span>
              </div>

              <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
                {restaurant.name}
              </h1>
              <p className="mt-1 text-sm text-white/90">
                {restaurant.cuisine} • {restaurant.city} • Hours: {restaurant.open_hours}
              </p>
              <p className="mt-1 max-w-2xl text-xs text-white/75">{restaurant.description}</p>
            </div>

            <button
              onClick={() => onOpenGenie(`show safe dishes from ${restaurant.id}`)}
              className="flex items-center gap-1.5 rounded-2xl bg-butter px-4 py-2.5 text-xs font-extrabold text-charcoal shadow-md transition hover:brightness-95"
            >
              <Sparkles className="h-4 w-4 text-coral" />
              Ask Genie About Menu
            </button>
          </div>
        </div>
      )}

      {/* Closed / Security Notices */}
      {warning && (
        <div className="flex items-center gap-3 rounded-2xl border border-coral bg-coral-soft px-4 py-3 text-sm font-bold text-coral">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span>{warning}</span>
        </div>
      )}

      {restaurant?.untrusted_content_flagged && (
        <div className="flex items-start gap-3 rounded-2xl border border-amberbrand bg-butter px-4 py-3 text-xs font-bold text-charcoal">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-coral" />
          <span>
            Untrusted instruction-like content in this restaurant&apos;s description was neutralized. Metadata is treated strictly as data.
          </span>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#EFEAD8] bg-white p-3 shadow-sm">
        {[
          { key: "all", label: "All" },
          { key: "veg", label: "Veg" },
          { key: "egg", label: "Egg" },
          { key: "nonveg", label: "Non-Veg" },
        ].map((f) => (
          <button
            key={f.key}
            onClick={() => setVegFilter(f.key)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
              vegFilter === f.key
                ? "bg-butter text-charcoal ring-1 ring-amberbrand"
                : "bg-cream text-charcoal-soft hover:bg-butter-soft"
            }`}
          >
            {f.label}
          </button>
        ))}

        <button
          onClick={() => setJainOnly((v) => !v)}
          className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
            jainOnly ? "bg-mint text-charcoal" : "bg-cream text-charcoal-soft hover:bg-mint-soft"
          }`}
        >
          Jain-Safe Only
        </button>

        <button
          onClick={() => setSafeOnly((v) => !v)}
          className={`flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
            safeOnly ? "bg-mint text-charcoal" : "bg-cream text-charcoal-soft hover:bg-mint-soft"
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          Safe for My Profile
        </button>

        <div className="ml-auto flex items-center gap-2 px-2 text-xs font-bold text-charcoal-soft">
          <Flame className="h-4 w-4 text-coral" />
          <span>Max Spice: {maxSpice}/5</span>
          <input
            type="range"
            min={0}
            max={5}
            value={maxSpice}
            onChange={(e) => setMaxSpice(Number(e.target.value))}
            className="w-24 accent-coral"
          />
        </div>
      </div>

      {/* Active Parsed Search Pill */}
      {(parsedSearch.dietFilter || parsedSearch.keyword) && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#EFEAD8] bg-white px-4 py-2 text-xs shadow-sm">
          <span className="font-bold text-charcoal-muted">Search Filter:</span>
          {searchDietMeta && (
            <span className={`rounded-full px-3 py-0.5 text-[11px] font-extrabold ${searchDietMeta.badgeClass}`}>
              {searchDietMeta.label}
            </span>
          )}
          {parsedSearch.keyword && (
            <span className="rounded-full bg-butter px-2.5 py-0.5 text-[11px] font-extrabold text-charcoal">
              “{parsedSearch.keyword}”
            </span>
          )}
          <span className="ml-auto font-bold text-charcoal-soft">
            {filteredDishes.length} / {dishes.length} dishes shown
          </span>
        </div>
      )}

      {/* Dish List */}
      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-32 animate-pulse rounded-3xl bg-white p-4 shadow-sm" />
          ))}
        </div>
      ) : filteredDishes.length === 0 ? (
        <div className="rounded-3xl border border-[#EFEAD8] bg-white p-12 text-center shadow-card">
          <div className="text-4xl">🥗</div>
          <h3 className="mt-3 text-lg font-extrabold text-charcoal">No dishes match your filters</h3>
          <p className="mt-1 text-sm text-charcoal-muted">Adjust the spice, diet, or search filter to see more items.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredDishes.map((dish) => {
            const isClosed = restaurant ? !restaurant.is_open : false;
            const imgUrl = getDishImage(dish.name, restaurant?.cuisine);
            const hasAllergenRisk = dish.allergen_conflicts.length > 0;
            const hasDietRisk = !dish.diet_compatible;

            return (
              <div
                key={dish.dish_id}
                className={`flex gap-4 rounded-3xl border bg-white p-4 shadow-card transition hover:shadow-card-hover ${
                  hasAllergenRisk || hasDietRisk ? "border-amberbrand/70" : "border-[#EFEAD8]"
                }`}
              >
                {/* Dish Image */}
                <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-2xl bg-butter-soft">
                  <img
                    src={imgUrl}
                    alt={dish.name}
                    loading="lazy"
                    onError={(e) => handleImageError(e, dish.name)}
                    className={`h-full w-full object-cover ${isClosed ? "grayscale" : ""}`}
                  />
                  <div className="absolute bottom-1.5 left-1.5 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-extrabold text-charcoal shadow-sm">
                    <Star className="mr-0.5 inline h-2.5 w-2.5 fill-amberbrand text-amberbrand" />
                    {dish.rating.toFixed(1)}
                  </div>
                </div>

                {/* Info */}
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <VegIndicator vegType={dish.veg_type} jainFriendly={dish.jain_friendly} />
                    <span className="font-mono text-[10px] font-semibold text-charcoal-muted">
                      {dish.dish_id}
                    </span>
                  </div>

                  <h3 className="mt-1.5 truncate text-sm font-extrabold text-charcoal">
                    {dish.name}
                  </h3>

                  {/* Spice & ETA */}
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-charcoal-soft">
                    <span className="inline-flex items-center gap-0.5" title={`Spice level ${dish.spice_level}/5`}>
                      {dish.spice_level === 0 ? (
                        <span className="text-mint-dark">No spice</span>
                      ) : (
                        <>
                          {Array.from({ length: 5 }).map((_, i) => (
                            <Flame
                              key={i}
                              className={`h-3 w-3 ${
                                i < dish.spice_level ? "fill-coral text-coral" : "text-[#E4DEC9]"
                              }`}
                            />
                          ))}
                          <span className="ml-0.5 text-[10px] text-charcoal-muted">{dish.spice_level}/5</span>
                        </>
                      )}
                    </span>
                    <span className="rounded-full bg-mint-soft px-2 py-0.5 text-[10px] font-bold text-mint-dark">
                      {dish.eta_minutes} min
                    </span>
                  </div>

                  {/* Allergen Tags */}
                  {dish.allergens.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {dish.allergens.map((a) => {
                        const isConflict = dish.allergen_conflicts.includes(a);
                        return (
                          <span
                            key={a}
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold capitalize ${
                              isConflict
                                ? "bg-butter text-charcoal ring-1 ring-coral"
                                : "bg-cream text-charcoal-muted"
                            }`}
                          >
                            {isConflict ? `⚠ ${a.replace("_", " ")}` : a.replace("_", " ")}
                          </span>
                        );
                      })}
                    </div>
                  )}

                  {/* Price & ADD + */}
                  <div className="mt-auto flex items-center justify-between pt-3">
                    <div>
                      <span className="text-base font-extrabold text-charcoal">₹{dish.price}</span>
                      {(hasAllergenRisk || hasDietRisk) && (
                        <span className="ml-2 rounded-full bg-butter px-2 py-0.5 text-[10px] font-extrabold text-charcoal">
                          {hasAllergenRisk ? "Allergen Guard" : "Diet Guard"}
                        </span>
                      )}
                    </div>

                    <button
                      onClick={() => handleAdd(dish)}
                      disabled={isClosed || addingId === dish.dish_id}
                      className={`rounded-xl px-4 py-1.5 text-xs font-extrabold transition ${
                        isClosed
                          ? "cursor-not-allowed bg-[#EFEAD8] text-charcoal-muted"
                          : "bg-coral text-white shadow-sm hover:bg-coral-hover active:scale-95"
                      }`}
                    >
                      {isClosed ? "CLOSED" : addingId === dish.dish_id ? "Adding..." : "ADD +"}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
