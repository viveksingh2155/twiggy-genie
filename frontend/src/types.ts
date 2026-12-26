export type DietType = "veg" | "jain" | "eggetarian" | "nonveg";

export interface UserProfile {
  user_id: string;
  display_name: string;
  diet: DietType;
  allergens: string[];
  city: string;
  budget: number | null;
  lat: number;
  lng: number;
  default_address: string;
}

export interface CatalogMeta {
  cities: string[];
  cuisines: string[];
  allergens: string[];
  diets: DietType[];
  promos: { code: string; label: string }[];
  counts: {
    restaurants: number;
    open_restaurants: number;
    dishes: number;
  };
}

export interface Restaurant {
  id: string;
  restaurant_id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
  eta_minutes: number;
  travel_minutes: number;
  untrusted_content_flagged?: boolean;
  security_notice?: string;
  matching_dish_count?: number;
  sample_matching_dishes?: {
    dish_id: string;
    name: string;
    veg_type: "veg" | "egg" | "nonveg";
    jain_friendly: boolean;
    price: number;
  }[];
}

export interface Dish {
  id: string;
  dish_id: string;
  restaurant_id: string;
  restaurant_name?: string;
  restaurant_is_open?: boolean;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  eta_minutes: number;
  rating: number;
  diet_compatible: boolean;
  allergen_conflicts: string[];
  safe_for_user: boolean;
}

export interface CartLineItem {
  dish_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface Cart {
  empty: boolean;
  restaurant_id: string | null;
  restaurant_name: string | null;
  restaurant_is_open: boolean | null;
  restaurant_city?: string;
  restaurant_cuisine?: string;
  item_count: number;
  items: CartLineItem[];
  subtotal: number;
  delivery_fee: number;
  taxes: number;
  total: number;
  eta_minutes: number | null;
  high_value_order: boolean;
  warnings: string[];
}

export interface OrderPreview {
  confirmation_id: string;
  expires_at: string;
  ttl_seconds: number;
  single_use: boolean;
  restaurant_id: string;
  restaurant_name: string;
  delivery_address: string;
  items: {
    dish_id: string;
    name: string;
    veg_type: string;
    unit_price: number;
    quantity: number;
    line_total: number;
  }[];
  subtotal: number;
  discount: number;
  promo_code: string | null;
  delivery_fee: number;
  taxes: number;
  total: number;
  eta_minutes: number;
  high_value_order: boolean;
  requires_high_value_confirmation: boolean;
  high_value_threshold: number;
  warnings: string[];
}

export interface Order {
  order_id: string;
  restaurant_id: string;
  restaurant_name: string;
  status: "PLACED" | "ACCEPTED" | "PREPARING" | "OUT_FOR_DELIVERY" | "DELIVERED" | "CANCELLED";
  stage_index: number;
  stages: string[];
  cancellable: boolean;
  delivery_address: string;
  promo_code: string | null;
  subtotal: number;
  discount: number;
  delivery_fee: number;
  taxes: number;
  total: number;
  eta_minutes: number;
  high_value_confirmed: boolean;
  cancel_reason: string | null;
  created_at: string;
  updated_at: string;
  items: {
    dish_id: string;
    name: string;
    veg_type: string;
    unit_price: number;
    quantity: number;
    line_total: number;
  }[];
}

export interface ToolTraceItem {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  result?: unknown;
  is_error?: boolean;
  pending?: boolean;
}

export interface ChatMsg {
  id: string;
  role: "user" | "assistant";
  content: string;
  traces: ToolTraceItem[];
  timestamp: string;
}

export type ActiveScreen = "home" | "menu" | "genie" | "tracker";
