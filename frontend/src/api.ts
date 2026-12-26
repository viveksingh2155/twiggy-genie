import type {
  Cart,
  CatalogMeta,
  DietType,
  Dish,
  Order,
  OrderPreview,
  Restaurant,
  UserProfile,
} from "./types";

const API_BASE = ((import.meta as any).env?.VITE_API_BASE_URL || "").replace(/\/+$/, "");
const TOKEN_STORAGE_KEY = "twiggy_genie_token";

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    // ignore storage errors
  }
}

export class ApiError extends Error {
  code: string;
  status: number;
  payload: Record<string, unknown>;

  constructor(message: string, code: string, status: number, payload: Record<string, unknown>) {
    super(message);
    this.code = code;
    this.status = status;
    this.payload = payload;
  }
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const authToken = token !== undefined ? token : getStoredToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (authToken) {
    headers["Authorization"] = `Bearer ${authToken}`;
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  let data: unknown = {};
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }

  if (!res.ok) {
    const obj = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
    const detail = (obj.detail && typeof obj.detail === "object" ? obj.detail : obj) as Record<string, unknown>;
    throw new ApiError(
      String(detail.message || obj.message || `Request failed (${res.status})`),
      String(detail.code || obj.code || "API_ERROR"),
      res.status,
      detail
    );
  }
  return data as T;
}

export async function fetchMeta(): Promise<CatalogMeta> {
  return apiFetch<CatalogMeta>("/api/meta", {}, null);
}

export async function bootstrapSession(defaults?: {
  diet?: DietType;
  allergens?: string[];
  city?: string;
  budget?: number | null;
}): Promise<{ token: string; user_id: string; profile: UserProfile }> {
  const existing = getStoredToken();
  if (existing) {
    try {
      const profile = await apiFetch<UserProfile>("/api/me", {}, existing);
      return { token: existing, user_id: profile.user_id, profile };
    } catch {
      // token stale, mint a fresh session
    }
  }

  const created = await apiFetch<{ token: string; user_id: string; profile: UserProfile }>(
    "/api/auth/session",
    {
      method: "POST",
      body: JSON.stringify({
        diet: defaults?.diet ?? "veg",
        allergens: defaults?.allergens ?? [],
        city: defaults?.city ?? "Bengaluru",
        budget: defaults?.budget ?? null,
        display_name: "Foodie",
      }),
    },
    null
  );
  setStoredToken(created.token);
  return created;
}

export async function updateProfile(patch: Partial<{
  diet: DietType;
  allergens: string[];
  city: string;
  budget: number | null;
  default_address: string;
}>): Promise<UserProfile> {
  return apiFetch<UserProfile>("/api/me", {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export async function fetchRestaurants(params: {
  query?: string;
  city?: string;
  cuisine?: string;
  open_only?: boolean;
  limit?: number;
}): Promise<{ count: number; restaurants: Restaurant[] }> {
  const qs = new URLSearchParams();
  if (params.query) qs.set("query", params.query);
  if (params.city && params.city !== "All") qs.set("city", params.city);
  if (params.cuisine && params.cuisine !== "All") qs.set("cuisine", params.cuisine);
  if (params.open_only) qs.set("open_only", "true");
  qs.set("limit", String(params.limit ?? 60));
  return apiFetch(`/api/restaurants?${qs.toString()}`);
}

export async function fetchMenu(
  restaurantId: string,
  params?: {
    query?: string;
    veg_type?: string;
    jain_friendly?: boolean;
    max_spice?: number;
    respect_profile?: boolean;
  }
): Promise<{ restaurant: Restaurant; count: number; dishes: Dish[]; warning: string | null }> {
  const qs = new URLSearchParams();
  if (params?.query) qs.set("query", params.query);
  if (params?.veg_type && params.veg_type !== "all") qs.set("veg_type", params.veg_type);
  if (params?.jain_friendly) qs.set("jain_friendly", "true");
  if (params?.max_spice !== undefined) qs.set("max_spice", String(params.max_spice));
  if (params?.respect_profile) qs.set("respect_profile", "true");
  const queryStr = qs.toString();
  return apiFetch(`/api/restaurants/${encodeURIComponent(restaurantId)}/menu${queryStr ? `?${queryStr}` : ""}`);
}

export async function fetchCart(): Promise<Cart> {
  return apiFetch<Cart>("/api/cart");
}

export async function addToCart(
  dishId: string,
  quantity = 1,
  clearIfDifferentRestaurant = false
): Promise<{ added: Record<string, unknown>; cart: Cart }> {
  return apiFetch("/api/cart/items", {
    method: "POST",
    body: JSON.stringify({
      dish_id: dishId,
      quantity,
      clear_if_different_restaurant: clearIfDifferentRestaurant,
    }),
  });
}

export async function updateCartItem(dishId: string, quantity: number): Promise<Cart> {
  return apiFetch<Cart>(`/api/cart/items/${encodeURIComponent(dishId)}`, {
    method: "PATCH",
    body: JSON.stringify({ quantity }),
  });
}

export async function clearCart(): Promise<Cart> {
  return apiFetch<Cart>("/api/cart", { method: "DELETE" });
}

export async function previewOrder(params?: {
  delivery_address?: string;
  promo_code?: string;
}): Promise<OrderPreview> {
  return apiFetch<OrderPreview>("/api/orders/preview", {
    method: "POST",
    body: JSON.stringify(params ?? {}),
  });
}

export async function placeOrder(params: {
  confirmation_id: string;
  high_value_confirmed?: boolean;
  delivery_address?: string;
}): Promise<Order> {
  return apiFetch<Order>("/api/orders", {
    method: "POST",
    body: JSON.stringify(params),
  });
}

export async function fetchOrders(): Promise<{ count: number; latest_order: Order | null; orders: Order[] }> {
  return apiFetch("/api/orders");
}

export async function fetchOrderById(orderId: string): Promise<Order> {
  return apiFetch<Order>(`/api/orders/${encodeURIComponent(orderId)}`);
}

export async function cancelOrder(orderId: string, reason?: string): Promise<Order> {
  return apiFetch<Order>(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}

export async function advanceOrder(orderId: string): Promise<Order> {
  return apiFetch<Order>(`/api/orders/${encodeURIComponent(orderId)}/advance`, {
    method: "POST",
  });
}

export interface ChatStreamEvent {
  type: "status" | "tool_call" | "tool_result" | "cart_update" | "preview_ready" | "order_placed" | "assistant_delta" | "done" | "error";
  message?: string;
  tool?: string;
  args?: Record<string, unknown>;
  result?: unknown;
  is_error?: boolean;
  cart?: Cart;
  preview?: OrderPreview;
  order?: Order;
  text?: string;
  meta?: Record<string, unknown>;
}

export async function streamGenieChat(
  params: {
    message: string;
    history: { role: string; content: string }[];
    city?: string;
  },
  onEvent: (event: ChatStreamEvent) => void
): Promise<void> {
  const token = getStoredToken();
  const res = await fetch(`${API_BASE}/api/chat/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(params),
  });

  if (!res.ok || !res.body) {
    throw new Error(`Chat stream failed (${res.status})`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n\n");
    buffer = parts.pop() ?? "";
    for (const part of parts) {
      const line = part
        .split("\n")
        .find((l) => l.startsWith("data:"));
      if (!line) continue;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr) continue;
      try {
        const parsed = JSON.parse(jsonStr) as ChatStreamEvent;
        onEvent(parsed);
      } catch {
        // skip malformed chunk
      }
    }
  }
}
