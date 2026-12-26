/**
 * Strictly separable diet search parser.
 *
 * Ensures "non veg" / "non-veg" / "nonveg" NEVER matches "veg",
 * "jain" ONLY matches veg + jain_friendly, "veg" ONLY matches veg,
 * and "egg" ONLY matches egg.
 */

export type SearchDietFilter = "nonveg" | "jain" | "veg" | "egg" | null;

export interface ParsedSearchQuery {
  dietFilter: SearchDietFilter;
  keyword: string;
}

const NONVEG_RE = /\bnon[\s-]*veg(?:etarian)?\b/gi;
const JAIN_RE = /\bjain(?:[\s-]*(?:friendly|safe|only))?\b/gi;
const VEG_RE = /\b(?:pure[\s-]+)?veg(?:etarian)?(?:[\s-]*only)?\b/gi;
const EGG_RE = /\begg(?:etarian|s)?(?:[\s-]*only)?\b/gi;

export function parseDietSearch(raw: string): ParsedSearchQuery {
  if (!raw || !raw.trim()) {
    return { dietFilter: null, keyword: "" };
  }

  let text = raw.trim();
  let dietFilter: SearchDietFilter = null;

  const nonVegTest = /\bnon[\s-]*veg(?:etarian)?\b/i;
  const jainTest = /\bjain(?:[\s-]*(?:friendly|safe|only))?\b/i;
  const vegTest = /\b(?:pure[\s-]+)?veg(?:etarian)?(?:[\s-]*only)?\b/i;
  const eggTest = /\begg(?:etarian|s)?(?:[\s-]*only)?\b/i;

  if (nonVegTest.test(text)) {
    dietFilter = "nonveg";
    text = text.replace(NONVEG_RE, " ");
  } else if (jainTest.test(text)) {
    dietFilter = "jain";
    text = text.replace(JAIN_RE, " ");
  } else if (vegTest.test(text)) {
    dietFilter = "veg";
    text = text.replace(VEG_RE, " ");
  } else if (eggTest.test(text)) {
    dietFilter = "egg";
    text = text.replace(EGG_RE, " ");
  }

  return {
    dietFilter,
    keyword: text.replace(/\s+/g, " ").trim(),
  };
}

export function dishMatchesDietFilter(
  dish: { veg_type: string; jain_friendly: boolean },
  dietFilter: SearchDietFilter
): boolean {
  if (!dietFilter) return true;
  const vt = dish.veg_type.toLowerCase();
  if (dietFilter === "nonveg") return vt === "nonveg";
  if (dietFilter === "jain") return vt === "veg" && dish.jain_friendly === true;
  if (dietFilter === "veg") return vt === "veg";
  if (dietFilter === "egg") return vt === "egg";
  return true;
}

export const DIET_FILTER_META: Record<
  Exclude<SearchDietFilter, null>,
  { label: string; badgeClass: string; hint: string }
> = {
  jain: {
    label: "JAIN ONLY",
    badgeClass: "bg-mint text-charcoal ring-1 ring-mint-dark/30",
    hint: "Strictly veg + Jain-friendly dishes",
  },
  veg: {
    label: "VEG ONLY",
    badgeClass: "bg-mint-soft text-mint-dark ring-1 ring-mint",
    hint: "Strictly vegetarian dishes (no egg or non-veg)",
  },
  egg: {
    label: "EGG ONLY",
    badgeClass: "bg-amberbrand-soft text-charcoal ring-1 ring-amberbrand",
    hint: "Strictly egg dishes",
  },
  nonveg: {
    label: "NON-VEG ONLY",
    badgeClass: "bg-coral-soft text-coral ring-1 ring-coral/40",
    hint: "Strictly non-veg dishes (never mixes veg)",
  },
};
