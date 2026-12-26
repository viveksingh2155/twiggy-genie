/**
 * Name-based generic food photo mapper (Zomato/Swiggy style).
 *
 * Maps every restaurant and dish to a high-resolution, reliable generic food
 * photograph matching its name or cuisine, with deterministic fallback URLs
 * and an inline SVG fallback so every card always renders a crisp object-cover visual.
 */

const FOOD_PHOTOS: Record<string, string[]> = {
  dosa: [
    "https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=900&q=80",
    "https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&w=900&q=80",
  ],
  idli: [
    "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=900&q=80",
  ],
  upma: [
    "https://images.unsplash.com/photo-1606491956689-2ea866880c84?auto=format&fit=crop&w=900&q=80",
  ],
  vada: [
    "https://images.unsplash.com/photo-1626132647523-66f5bf380027?auto=format&fit=crop&w=900&q=80",
  ],
  biryani: [
    "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=900&q=80",
    "https://images.unsplash.com/photo-1589302168068-964664d93dc0?auto=format&fit=crop&w=900&q=80",
    "https://images.unsplash.com/photo-1642821373181-696a54913e93?auto=format&fit=crop&w=900&q=80",
  ],
  paneer: [
    "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=900&q=80",
    "https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?auto=format&fit=crop&w=900&q=80",
  ],
  chicken: [
    "https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=900&q=80",
    "https://images.unsplash.com/photo-1588166524941-3bf61a9c41db?auto=format&fit=crop&w=900&q=80",
    "https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?auto=format&fit=crop&w=900&q=80",
  ],
  mutton: [
    "https://images.unsplash.com/photo-1545247181-516773cae754?auto=format&fit=crop&w=900&q=80",
  ],
  noodles: [
    "https://images.unsplash.com/photo-1612929633738-8fe44f7ec841?auto=format&fit=crop&w=900&q=80",
    "https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=900&q=80",
  ],
  fried_rice: [
    "https://images.unsplash.com/photo-1603133872878-684f208fb84b?auto=format&fit=crop&w=900&q=80",
  ],
  manchurian: [
    "https://images.unsplash.com/photo-1525755662778-989d0524087e?auto=format&fit=crop&w=900&q=80",
  ],
  momos: [
    "https://images.unsplash.com/photo-1534422298391-e4f8c172dddb?auto=format&fit=crop&w=900&q=80",
  ],
  pizza: [
    "https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=900&q=80",
  ],
  burger: [
    "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=900&q=80",
  ],
  thali: [
    "https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=900&q=80",
  ],
  paratha: [
    "https://images.unsplash.com/photo-1626074353765-517a681e40be?auto=format&fit=crop&w=900&q=80",
  ],
  dal: [
    "https://images.unsplash.com/photo-1546833998-877b37c2e5c6?auto=format&fit=crop&w=900&q=80",
  ],
  chole: [
    "https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=900&q=80",
  ],
  rice: [
    "https://images.unsplash.com/photo-1596797038530-2c107229654b?auto=format&fit=crop&w=900&q=80",
  ],
  salad: [
    "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=900&q=80",
    "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=900&q=80",
  ],
  khichdi: [
    "https://images.unsplash.com/photo-1546833998-877b37c2e5c6?auto=format&fit=crop&w=900&q=80",
  ],
  seafood: [
    "https://images.unsplash.com/photo-1559737558-2f5a35f4523b?auto=format&fit=crop&w=900&q=80",
    "https://images.unsplash.com/photo-1565680018434-b513d5e5fd47?auto=format&fit=crop&w=900&q=80",
  ],
  fish: [
    "https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?auto=format&fit=crop&w=900&q=80",
  ],
  crab: [
    "https://images.unsplash.com/photo-1565680018434-b513d5e5fd47?auto=format&fit=crop&w=900&q=80",
  ],
  chaat: [
    "https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=900&q=80",
    "https://images.unsplash.com/photo-1565557623262-b51c2513a641?auto=format&fit=crop&w=900&q=80",
  ],
  pav_bhaji: [
    "https://images.unsplash.com/photo-1606491956689-2ea866880c84?auto=format&fit=crop&w=900&q=80",
  ],
  roll: [
    "https://images.unsplash.com/photo-1626700051175-6818013e1d4f?auto=format&fit=crop&w=900&q=80",
  ],
  egg: [
    "https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=900&q=80",
  ],
  cake: [
    "https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=900&q=80",
    "https://images.unsplash.com/photo-1606313564200-e75d5e30476c?auto=format&fit=crop&w=900&q=80",
  ],
  dessert_indian: [
    "https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=900&q=80",
    "https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=900&q=80",
  ],
  ice_cream: [
    "https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=900&q=80",
  ],
  chai: [
    "https://images.unsplash.com/photo-1571934811356-5cc061b6821f?auto=format&fit=crop&w=900&q=80",
  ],
  coffee: [
    "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=900&q=80",
  ],
  lassi: [
    "https://images.unsplash.com/photo-1571091718767-18b5b1457add?auto=format&fit=crop&w=900&q=80",
  ],
  fallback: [
    "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=900&q=80",
    "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=900&q=80",
  ],
};

function stableHash(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function pickFrom(bucket: string, seed: string): string {
  const arr = FOOD_PHOTOS[bucket] || FOOD_PHOTOS.fallback;
  return arr[stableHash(seed) % arr.length];
}

const KEYWORD_RULES: [RegExp, string][] = [
  [/dosa/i, "dosa"],
  [/idli/i, "idli"],
  [/upma/i, "upma"],
  [/vada\s*pav/i, "burger"],
  [/vada/i, "vada"],
  [/biryani/i, "biryani"],
  [/paneer/i, "paneer"],
  [/rogan\s*josh|mutton/i, "mutton"],
  [/butter\s*chicken|chettinad|kung\s*pao|grilled\s*chicken|chicken/i, "chicken"],
  [/noodle|hakka/i, "noodles"],
  [/fried\s*rice|schezwan/i, "fried_rice"],
  [/manchurian/i, "manchurian"],
  [/momo|dumpling/i, "momos"],
  [/pizza/i, "pizza"],
  [/burger/i, "burger"],
  [/thali/i, "thali"],
  [/paratha/i, "paratha"],
  [/dal\s*makhani|\bdal\b/i, "dal"],
  [/chole|bhature/i, "chole"],
  [/prawn|shrimp/i, "seafood"],
  [/crab/i, "crab"],
  [/fish/i, "fish"],
  [/kathi|roll|wrap/i, "roll"],
  [/pav\s*bhaji|dabeli/i, "pav_bhaji"],
  [/bhel|pani\s*puri|sprouts|chaat/i, "chaat"],
  [/quinoa|salad/i, "salad"],
  [/khichdi/i, "khichdi"],
  [/jeera\s*rice|lemon\s*rice|\brice\b/i, "rice"],
  [/brownie|cake|chocolate/i, "cake"],
  [/gulab\s*jamun|rasmalai|chikki/i, "dessert_indian"],
  [/custard|ice\s*cream|kulfi/i, "ice_cream"],
  [/chai|\btea\b/i, "chai"],
  [/coffee|espresso|latte/i, "coffee"],
  [/lassi|shake/i, "lassi"],
  [/\begg\b/i, "egg"],
];

const CUISINE_BUCKETS: Record<string, string> = {
  "south indian": "dosa",
  "north indian": "paneer",
  biryani: "biryani",
  chinese: "noodles",
  desserts: "cake",
  healthy: "salad",
  seafood: "seafood",
  "street food": "chaat",
};

export function getDishImage(name: string, cuisine?: string): string {
  for (const [regex, bucket] of KEYWORD_RULES) {
    if (regex.test(name)) {
      return pickFrom(bucket, name);
    }
  }
  if (cuisine) {
    const cb = CUISINE_BUCKETS[cuisine.trim().toLowerCase()];
    if (cb) return pickFrom(cb, name);
  }
  return pickFrom("fallback", name);
}

const RESTAURANT_NAME_RULES: [RegExp, string][] = [
  [/\bbiryani\b/i, "biryani"],
  [/\bdosa\b/i, "dosa"],
  [/\btiffin\b/i, "idli"],
  [/\bchaat\b/i, "chaat"],
  [/\bdragon\b/i, "noodles"],
  [/\bcoastal\b|\bocean\b|\bsea\s*food\b/i, "seafood"],
  [/\bgreen\b|\bsalad\b|\bhealthy\b/i, "salad"],
  [/\bgrill\b|\btandoor\b/i, "chicken"],
  [/\bsweet\b|\bbakery\b|\bcake\b|\bdessert\b/i, "cake"],
];

export function getRestaurantImage(name: string, cuisine: string): string {
  // Match specific restaurant name keywords FIRST so e.g. "Biryani Express 31"
  // never shows a cake photo even when the dataset cuisine tag differs.
  for (const [regex, bucket] of RESTAURANT_NAME_RULES) {
    if (regex.test(name)) {
      return pickFrom(bucket, `${name}-rest`);
    }
  }
  const cb = CUISINE_BUCKETS[cuisine.trim().toLowerCase()];
  if (cb) {
    return pickFrom(cb, `${name}-${cuisine}`);
  }
  for (const [regex, bucket] of KEYWORD_RULES) {
    if (regex.test(name)) {
      return pickFrom(bucket, name);
    }
  }
  return pickFrom("fallback", name);
}

export function getFallbackSvgDataUri(label: string): string {
  const safe = (label || "Twiggy").replace(/[<>&"']/g, "").slice(0, 22);
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="800" height="500" viewBox="0 0 800 500">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#FAEB95" />
          <stop offset="55%" stop-color="#F5C46B" />
          <stop offset="100%" stop-color="#E65747" />
        </linearGradient>
      </defs>
      <rect width="800" height="500" fill="url(#g)" />
      <circle cx="400" cy="215" r="78" fill="#FFFDF7" fill-opacity="0.35" />
      <text x="400" y="232" text-anchor="middle" font-family="sans-serif" font-size="64">🍽️</text>
      <text x="400" y="340" text-anchor="middle" font-family="sans-serif" font-size="30" font-weight="700" fill="#1E1E1E">${safe}</text>
    </svg>
  `.trim();
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function handleImageError(
  e: React.SyntheticEvent<HTMLImageElement>,
  label: string
): void {
  const img = e.currentTarget;
  if (img.dataset.fallbackApplied === "true") return;
  img.dataset.fallbackApplied = "true";
  img.src = getFallbackSvgDataUri(label);
}
