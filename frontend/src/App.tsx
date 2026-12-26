import { useCallback, useEffect, useRef, useState } from "react";
import * as api from "./api";
import type {
  ActiveScreen,
  Cart,
  CatalogMeta,
  DietType,
  Dish,
  Order,
  OrderPreview,
  Restaurant,
  UserProfile,
} from "./types";
import Navbar from "./components/Navbar";
import ProfileModal from "./components/ProfileModal";
import HomePage from "./pages/HomePage";
import MenuPage from "./pages/MenuPage";
import GenieSplitPage from "./pages/GenieSplitPage";
import OrderTrackerPage from "./pages/OrderTrackerPage";

interface Toast {
  id: number;
  message: string;
  tone: "ok" | "warn" | "error";
}

interface NavState {
  screen: ActiveScreen;
  restaurantId: string | null;
  orderId: string | null;
  idx?: number;
}

function buildHash(state: NavState): string {
  if (state.screen === "menu" && state.restaurantId) {
    return `#/menu/${encodeURIComponent(state.restaurantId)}`;
  }
  if (state.screen === "genie") return "#/genie";
  if (state.screen === "tracker") {
    return state.orderId
      ? `#/orders/${encodeURIComponent(state.orderId)}`
      : "#/orders";
  }
  return "#/";
}

function parseHash(hash: string): NavState {
  const cleaned = hash.replace(/^#/, "") || "/";
  const menuMatch = cleaned.match(/^\/menu\/([^/]+)$/);
  if (menuMatch) {
    return { screen: "menu", restaurantId: decodeURIComponent(menuMatch[1]), orderId: null };
  }
  if (cleaned === "/genie") {
    return { screen: "genie", restaurantId: null, orderId: null };
  }
  const orderMatch = cleaned.match(/^\/orders\/([^/]+)$/);
  if (orderMatch) {
    return { screen: "tracker", restaurantId: null, orderId: decodeURIComponent(orderMatch[1]) };
  }
  if (cleaned === "/orders") {
    return { screen: "tracker", restaurantId: null, orderId: null };
  }
  return { screen: "home", restaurantId: null, orderId: null };
}

export default function App() {
  const initialNav = parseHash(window.location.hash);

  const [meta, setMeta] = useState<CatalogMeta | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [selectedCity, setSelectedCity] = useState<string>("Bengaluru");
  const [selectedCuisine, setSelectedCuisine] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [openOnly, setOpenOnly] = useState<boolean>(false);

  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loadingRestaurants, setLoadingRestaurants] = useState<boolean>(true);
  const [backendError, setBackendError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState<number>(0);

  const [activeScreen, setActiveScreen] = useState<ActiveScreen>(initialNav.screen);
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string | null>(initialNav.restaurantId);
  const [selectedRestaurant, setSelectedRestaurant] = useState<Restaurant | null>(null);
  const [cart, setCart] = useState<Cart | null>(null);
  const [preview, setPreview] = useState<OrderPreview | null>(null);
  const [orderCount, setOrderCount] = useState<number>(0);
  const [trackedOrderId, setTrackedOrderId] = useState<string | null>(initialNav.orderId);
  const [geniePrompt, setGeniePrompt] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState<boolean>(false);
  const [toast, setToast] = useState<Toast | null>(null);

  const historyDepthRef = useRef<number>(0);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const navigateTo = useCallback(
    (screen: ActiveScreen, opts?: { restaurant?: Restaurant | null; restaurantId?: string | null; orderId?: string | null; replace?: boolean }) => {
      const nextRestaurantId =
        screen === "menu" ? (opts?.restaurant?.id ?? opts?.restaurantId ?? selectedRestaurantId) : null;
      const nextOrderId =
        screen === "tracker" ? (opts?.orderId ?? null) : null;

      setActiveScreen(screen);
      if (screen === "menu") {
        setSelectedRestaurantId(nextRestaurantId);
        if (opts?.restaurant !== undefined) setSelectedRestaurant(opts.restaurant);
      } else if (screen === "tracker" && opts?.orderId !== undefined) {
        setTrackedOrderId(opts.orderId);
      }

      const nextHash = buildHash({ screen, restaurantId: nextRestaurantId, orderId: nextOrderId });
      if (opts?.replace) {
        const navState: NavState = { screen, restaurantId: nextRestaurantId, orderId: nextOrderId, idx: historyDepthRef.current };
        window.history.replaceState(navState, "", nextHash);
      } else if (window.location.hash !== nextHash) {
        const nextIdx = historyDepthRef.current + 1;
        historyDepthRef.current = nextIdx;
        const navState: NavState = { screen, restaurantId: nextRestaurantId, orderId: nextOrderId, idx: nextIdx };
        window.history.pushState(navState, "", nextHash);
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [selectedRestaurantId]
  );

  const goBack = useCallback(() => {
    if (profileOpen) {
      setProfileOpen(false);
      return;
    }
    if (historyDepthRef.current > 0) {
      window.history.back();
    } else if (activeScreen !== "home") {
      navigateTo("home", { replace: true });
    }
  }, [activeScreen, navigateTo, profileOpen]);

  // Seed initial history entry & listen for browser/trackpad swipe back/forward
  useEffect(() => {
    const startState: NavState = { ...parseHash(window.location.hash), idx: 0 };
    historyDepthRef.current = 0;
    window.history.replaceState(startState, "", buildHash(startState));

    const handlePopState = (event: PopStateEvent) => {
      const state = (event.state as NavState | null) ?? { ...parseHash(window.location.hash), idx: 0 };
      historyDepthRef.current = typeof state.idx === "number" ? state.idx : 0;
      setProfileOpen(false);
      setActiveScreen(state.screen);
      setSelectedRestaurantId(state.restaurantId);
      if (state.orderId !== undefined) setTrackedOrderId(state.orderId);
      if (state.screen === "home") {
        setSelectedRestaurant(null);
      }
      window.scrollTo({ top: 0 });
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // Touch edge swipe-right gesture for mobile/touchscreens to go back
  useEffect(() => {
    const onTouchStart = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (!touch) return;
      if (touch.clientX <= 36) {
        swipeStartRef.current = { x: touch.clientX, y: touch.clientY };
      } else {
        swipeStartRef.current = null;
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      const start = swipeStartRef.current;
      swipeStartRef.current = null;
      if (!start) return;
      const touch = e.changedTouches[0];
      if (!touch) return;
      const dx = touch.clientX - start.x;
      const dy = Math.abs(touch.clientY - start.y);
      if (dx > 75 && dy < 60) {
        goBack();
      }
    };

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, [goBack]);

  const showToast = (message: string, tone: Toast["tone"] = "ok") => {
    const id = Date.now();
    setToast({ id, message, tone });
    setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3800);
  };

  // Bootstrap metadata + isolated user session + cart + orders count
  useEffect(() => {
    (async () => {
      try {
        const [m, session] = await Promise.all([api.fetchMeta(), api.bootstrapSession()]);
        setMeta(m);
        setProfile(session.profile);
        setSelectedCity(session.profile.city || "Bengaluru");
        setBackendError(null);
        const [c, o] = await Promise.all([api.fetchCart(), api.fetchOrders()]);
        setCart(c);
        setOrderCount(o.count);
      } catch {
        setBackendError(
          "Backend API is unreachable on http://127.0.0.1:8000. Start it with: uvicorn backend.main:app --reload --port 8000"
        );
        showToast("Could not connect to backend API on port 8000.", "error");
      }
    })();
  }, [reloadKey]);

  // Fetch restaurants when filters change
  useEffect(() => {
    let active = true;
    setLoadingRestaurants(true);
    const timer = setTimeout(() => {
      api
        .fetchRestaurants({
          city: selectedCity,
          cuisine: selectedCuisine,
          query: searchQuery,
          open_only: openOnly,
          limit: 60,
        })
        .then((res) => {
          if (active) {
            setRestaurants(res.restaurants);
            setBackendError(null);
          }
        })
        .catch(() => {
          if (active) {
            setRestaurants([]);
            setBackendError(
              "Backend API is unreachable on http://127.0.0.1:8000. Start it with: uvicorn backend.main:app --reload --port 8000"
            );
          }
        })
        .finally(() => {
          if (active) setLoadingRestaurants(false);
        });
    }, 150);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [selectedCity, selectedCuisine, searchQuery, openOnly, reloadKey]);

  const handleSaveProfile = async (patch: {
    diet: DietType;
    allergens: string[];
    city: string;
    budget: number | null;
    default_address: string;
  }) => {
    const updated = await api.updateProfile(patch);
    setProfile(updated);
    setSelectedCity(updated.city);
    setPreview(null);
    showToast(`Profile updated: ${updated.diet.toUpperCase()}${updated.allergens.length ? ` (blocking ${updated.allergens.join(", ")})` : ""}`, "ok");
  };

  const handleCityChange = async (city: string) => {
    setSelectedCity(city);
    if (city !== "All" && profile) {
      try {
        const updated = await api.updateProfile({ city });
        setProfile(updated);
      } catch {
        // ignore
      }
    }
  };

  const handleAddDish = async (dish: Dish) => {
    try {
      const res = await api.addToCart(dish.dish_id, 1, false);
      setCart(res.cart);
      setPreview(null);
      showToast(`Added ${dish.name} to cart`, "ok");
    } catch (err) {
      if (err instanceof api.ApiError && err.code === "DIFFERENT_RESTAURANT") {
        const confirmSwitch = window.confirm(
          `${err.message}\n\nReplace your current cart with items from this restaurant?`
        );
        if (confirmSwitch) {
          const res = await api.addToCart(dish.dish_id, 1, true);
          setCart(res.cart);
          setPreview(null);
          showToast(`Cart switched & added ${dish.name}`, "ok");
        }
        return;
      }
      showToast(err instanceof Error ? err.message : "Blocked by guardrail", "warn");
    }
  };

  const handleUpdateQty = async (dishId: string, quantity: number) => {
    try {
      const updated = await api.updateCartItem(dishId, quantity);
      setCart(updated);
      setPreview(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to update cart", "error");
    }
  };

  const handleClearCart = async () => {
    const updated = await api.clearCart();
    setCart(updated);
    setPreview(null);
  };

  const handlePreview = async (promoCode?: string): Promise<OrderPreview | null> => {
    const prev = await api.previewOrder({ promo_code: promoCode });
    setPreview(prev);
    return prev;
  };

  const handlePlaceOrder = async (
    confirmationId: string,
    highValueConfirmed: boolean
  ): Promise<Order | null> => {
    const order = await api.placeOrder({
      confirmation_id: confirmationId,
      high_value_confirmed: highValueConfirmed,
    });
    const [freshCart, ordersRes] = await Promise.all([api.fetchCart(), api.fetchOrders()]);
    setCart(freshCart);
    setPreview(null);
    setOrderCount(ordersRes.count);
    showToast(`Order ${order.order_id} placed!`, "ok");
    return order;
  };

  const handleLaunchGenie = (prompt?: string) => {
    if (prompt) setGeniePrompt(prompt);
    navigateTo("genie");
  };

  return (
    <div className="min-h-screen bg-cream text-charcoal">
      <Navbar
        meta={meta}
        profile={profile}
        selectedCity={selectedCity}
        onCityChange={handleCityChange}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        cartCount={cart?.item_count ?? 0}
        activeScreen={activeScreen}
        onNavigate={(screen) => navigateTo(screen)}
        onOpenProfile={() => setProfileOpen(true)}
        orderCount={orderCount}
      />

      <main>
        {activeScreen === "home" && (
          <HomePage
            meta={meta}
            restaurants={restaurants}
            loading={loadingRestaurants}
            error={backendError}
            onRetry={() => setReloadKey((k) => k + 1)}
            searchQuery={searchQuery}
            onClearSearch={() => setSearchQuery("")}
            selectedCity={selectedCity}
            selectedCuisine={selectedCuisine}
            onCuisineChange={setSelectedCuisine}
            openOnly={openOnly}
            onOpenOnlyChange={setOpenOnly}
            onSelectRestaurant={(r) => navigateTo("menu", { restaurant: r })}
            onLaunchGenie={handleLaunchGenie}
          />
        )}

        {activeScreen === "menu" && selectedRestaurantId && (
          <MenuPage
            restaurantId={selectedRestaurantId}
            initialRestaurant={selectedRestaurant?.id === selectedRestaurantId ? selectedRestaurant : null}
            profile={profile}
            globalSearch={searchQuery}
            onBack={goBack}
            onAddDish={handleAddDish}
            onOpenGenie={handleLaunchGenie}
          />
        )}

        {activeScreen === "genie" && (
          <GenieSplitPage
            profile={profile}
            selectedCity={selectedCity}
            cart={cart}
            preview={preview}
            initialPrompt={geniePrompt}
            onClearInitialPrompt={() => setGeniePrompt(null)}
            onCartSync={(c) => {
              setCart(c);
              setPreview(null);
            }}
            onPreviewSync={setPreview}
            onUpdateQty={handleUpdateQty}
            onClearCart={handleClearCart}
            onPreview={handlePreview}
            onPlaceOrder={handlePlaceOrder}
            onViewOrder={(order) => navigateTo("tracker", { orderId: order.order_id })}
          />
        )}

        {activeScreen === "tracker" && (
          <OrderTrackerPage
            selectedOrderId={trackedOrderId}
            onOrdersUpdated={setOrderCount}
            onBrowseHome={() => navigateTo("home")}
          />
        )}
      </main>

      <ProfileModal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        profile={profile}
        meta={meta}
        onSave={handleSaveProfile}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 animate-fade-in-up rounded-2xl px-4 py-3 text-xs font-extrabold shadow-xl ${
            toast.tone === "ok"
              ? "bg-mint text-charcoal"
              : toast.tone === "warn"
              ? "border border-amberbrand bg-butter text-charcoal"
              : "bg-coral text-white"
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
