import { Clock, ShieldAlert, Star } from "lucide-react";
import type { Restaurant } from "../types";
import { getRestaurantImage, handleImageError } from "../utils/imageMapper";

interface RestaurantCardProps {
  restaurant: Restaurant;
  onSelect: (restaurant: Restaurant) => void;
}

export default function RestaurantCard({ restaurant, onSelect }: RestaurantCardProps) {
  const coverUrl = getRestaurantImage(restaurant.name, restaurant.cuisine);
  const priceSymbols = "₹".repeat(Math.max(1, Math.min(4, restaurant.price_band)));

  return (
    <button
      onClick={() => onSelect(restaurant)}
      className="group flex flex-col overflow-hidden rounded-3xl border border-[#EFEAD8] bg-white text-left shadow-card transition duration-200 hover:-translate-y-1 hover:shadow-card-hover"
    >
      {/* Cover Image */}
      <div className="relative h-44 w-full overflow-hidden bg-butter-soft">
        <img
          src={coverUrl}
          alt={restaurant.name}
          loading="lazy"
          onError={(e) => handleImageError(e, restaurant.name)}
          className={`h-full w-full object-cover transition duration-500 group-hover:scale-105 ${
            !restaurant.is_open ? "grayscale" : ""
          }`}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/10" />

        {/* Open / Closed Status Pill */}
        <div className="absolute left-3 top-3 flex items-center gap-1.5">
          {restaurant.is_open ? (
            <span className="rounded-full bg-mint px-2.5 py-1 text-[11px] font-extrabold text-charcoal shadow-sm">
              ● OPEN
            </span>
          ) : (
            <span className="rounded-full bg-charcoal/85 px-2.5 py-1 text-[11px] font-extrabold text-white shadow-sm">
              CLOSED
            </span>
          )}
          {restaurant.untrusted_content_flagged && (
            <span
              title="Untrusted description content was sanitized"
              className="flex items-center gap-1 rounded-full bg-butter px-2 py-1 text-[10px] font-bold text-charcoal shadow-sm"
            >
              <ShieldAlert className="h-3 w-3 text-coral" />
              Sanitized
            </span>
          )}
        </div>

        {/* ETA Pill */}
        <div className="absolute bottom-3 left-3 flex items-center gap-1 rounded-full bg-mint/95 px-2.5 py-1 text-[11px] font-bold text-charcoal shadow-sm">
          <Clock className="h-3 w-3" />
          {restaurant.eta_minutes} min
        </div>

        {/* Rating Badge */}
        <div className="absolute bottom-3 right-3 flex items-center gap-1 rounded-full bg-amberbrand px-2.5 py-1 text-xs font-extrabold text-charcoal shadow-sm">
          <Star className="h-3.5 w-3.5 fill-charcoal text-charcoal" />
          {restaurant.rating.toFixed(1)}
        </div>
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-1 text-base font-extrabold text-charcoal group-hover:text-coral">
            {restaurant.name}
          </h3>
          <span className="shrink-0 rounded-lg bg-cream px-2 py-0.5 text-[11px] font-bold text-charcoal-muted">
            {restaurant.id}
          </span>
        </div>

        <div className="mt-1 flex items-center justify-between text-xs font-semibold text-charcoal-soft">
          <span>
            {restaurant.cuisine} • {restaurant.city}
          </span>
          <span className="text-amberbrand font-extrabold">{priceSymbols}</span>
        </div>

        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-charcoal-muted">
          {restaurant.description}
        </p>

        {restaurant.sample_matching_dishes && restaurant.sample_matching_dishes.length > 0 && (
          <div className="mt-2.5 space-y-1.5 rounded-2xl bg-cream p-2.5">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-charcoal-muted">
              {restaurant.matching_dish_count ?? restaurant.sample_matching_dishes.length} matching dish
              {(restaurant.matching_dish_count ?? restaurant.sample_matching_dishes.length) === 1 ? "" : "es"}
            </div>
            <div className="flex flex-wrap gap-1">
              {restaurant.sample_matching_dishes.slice(0, 3).map((d) => (
                <span
                  key={d.dish_id}
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    d.veg_type === "nonveg"
                      ? "bg-coral-soft text-coral"
                      : d.veg_type === "egg"
                      ? "bg-amberbrand-soft text-charcoal"
                      : d.jain_friendly
                      ? "bg-mint-soft text-mint-dark"
                      : "bg-butter-soft text-charcoal"
                  }`}
                >
                  {d.name} · ₹{d.price}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="mt-auto flex items-center justify-between border-t border-[#F4EFE0] pt-3 text-[11px] font-semibold text-charcoal-muted">
          <span>Hours: {restaurant.open_hours}</span>
          <span className="font-bold text-coral group-hover:underline">View Menu →</span>
        </div>
      </div>
    </button>
  );
}
