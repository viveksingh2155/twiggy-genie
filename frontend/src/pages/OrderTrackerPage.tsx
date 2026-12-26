import { useEffect, useState } from "react";
import {
  CheckCircle2,
  ChefHat,
  Clock,
  FastForward,
  MapPin,
  PackageCheck,
  RefreshCw,
  Truck,
  XCircle,
} from "lucide-react";
import * as api from "../api";
import type { Order } from "../types";
import VegIndicator from "../components/VegIndicator";

interface OrderTrackerPageProps {
  selectedOrderId?: string | null;
  onOrdersUpdated: (count: number) => void;
  onBrowseHome: () => void;
}

const STAGES = [
  { key: "PLACED", label: "Order Placed", icon: PackageCheck },
  { key: "ACCEPTED", label: "Accepted", icon: CheckCircle2 },
  { key: "PREPARING", label: "Preparing", icon: ChefHat },
  { key: "OUT_FOR_DELIVERY", label: "Out for Delivery", icon: Truck },
  { key: "DELIVERED", label: "Delivered", icon: CheckCircle2 },
];

export default function OrderTrackerPage({
  selectedOrderId,
  onOrdersUpdated,
  onBrowseHome,
}: OrderTrackerPageProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [activeId, setActiveId] = useState<string | null>(selectedOrderId ?? null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const loadOrders = async () => {
    try {
      const res = await api.fetchOrders();
      setOrders(res.orders);
      onOrdersUpdated(res.count);
      if (!activeId && res.latest_order) {
        setActiveId(res.latest_order.order_id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
    const timer = setInterval(loadOrders, 8000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (selectedOrderId) setActiveId(selectedOrderId);
  }, [selectedOrderId]);

  const activeOrder = orders.find((o) => o.order_id === activeId) ?? orders[0] ?? null;

  const handleCancel = async (orderId: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const updated = await api.cancelOrder(orderId, "Cancelled from Order Tracker");
      setOrders((prev) => prev.map((o) => (o.order_id === updated.order_id ? updated : o)));
      setMsg(`Order ${orderId} cancelled.`);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Unable to cancel order.");
    } finally {
      setBusy(false);
    }
  };

  const handleAdvance = async (orderId: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const updated = await api.advanceOrder(orderId);
      setOrders((prev) => prev.map((o) => (o.order_id === updated.order_id ? updated : o)));
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Unable to advance order.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10">
        <div className="h-64 animate-pulse rounded-3xl bg-white shadow-card" />
      </div>
    );
  }

  if (!activeOrder) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-[#EFEAD8] bg-white p-12 shadow-card">
          <div className="text-5xl">🛵</div>
          <h2 className="mt-4 text-2xl font-extrabold text-charcoal">No orders yet</h2>
          <p className="mt-2 text-sm text-charcoal-muted">
            Place your first guarded order via any menu or Twiggy Genie chat to see live tracking here.
          </p>
          <button
            onClick={onBrowseHome}
            className="mt-6 rounded-2xl bg-coral px-6 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-coral-hover"
          >
            Browse Restaurants
          </button>
        </div>
      </div>
    );
  }

  const isCancelled = activeOrder.status === "CANCELLED";

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-charcoal">Live Order Tracker</h1>
          <p className="text-xs text-charcoal-muted">Auto-refreshes every 8 seconds</p>
        </div>
        <button
          onClick={loadOrders}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#EAE3CE] bg-white px-3.5 py-2 text-xs font-extrabold text-charcoal hover:bg-butter-soft"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Main Live Stepper Card */}
        <div className="space-y-5 rounded-3xl border border-[#EFEAD8] bg-white p-6 shadow-card lg:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-extrabold text-charcoal">
                  {activeOrder.order_id}
                </span>
                <span
                  className={`rounded-full px-3 py-0.5 text-[11px] font-extrabold ${
                    isCancelled
                      ? "bg-coral-soft text-coral"
                      : "bg-mint text-charcoal"
                  }`}
                >
                  {activeOrder.status}
                </span>
              </div>
              <h2 className="mt-1 text-xl font-extrabold text-charcoal">
                {activeOrder.restaurant_name}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-3 text-xs font-semibold text-charcoal-soft">
                <span className="flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-coral" />
                  {activeOrder.delivery_address}
                </span>
                <span className="flex items-center gap-1 rounded-full bg-mint-soft px-2 py-0.5 text-mint-dark">
                  <Clock className="h-3.5 w-3.5" />
                  ETA {activeOrder.eta_minutes} min
                </span>
              </div>
            </div>

            <div className="text-right">
              <div className="text-[11px] font-bold uppercase tracking-wider text-charcoal-muted">
                Total Paid
              </div>
              <div className="text-2xl font-extrabold text-coral">
                ₹{activeOrder.total.toLocaleString()}
              </div>
            </div>
          </div>

          {msg && (
            <div className="rounded-xl bg-butter px-3.5 py-2 text-xs font-bold text-charcoal">
              {msg}
            </div>
          )}

          {/* Live Stepper */}
          {isCancelled ? (
            <div className="flex items-center gap-3 rounded-2xl border border-coral bg-coral-soft p-5 text-sm font-bold text-coral">
              <XCircle className="h-7 w-7 shrink-0" />
              <div>
                <div>This order was cancelled</div>
                <div className="text-xs font-medium text-charcoal-soft">
                  {activeOrder.cancel_reason || "Cancelled by customer."}
                </div>
              </div>
            </div>
          ) : (
            <div className="relative py-4">
              <div className="grid grid-cols-5 gap-2">
                {STAGES.map((stage, idx) => {
                  const Icon = stage.icon;
                  const done = idx <= activeOrder.stage_index;
                  const current = idx === activeOrder.stage_index;
                  return (
                    <div key={stage.key} className="relative flex flex-col items-center text-center">
                      {idx > 0 && (
                        <div
                          className={`absolute -left-1/2 top-5 h-1 w-full -translate-y-1/2 ${
                            idx <= activeOrder.stage_index ? "bg-mint" : "bg-[#EFEAD8]"
                          }`}
                        />
                      )}
                      <div
                        className={`relative z-10 flex h-10 w-10 items-center justify-center rounded-full transition ${
                          current
                            ? "bg-coral text-white ring-4 ring-butter shadow-md"
                            : done
                            ? "bg-mint text-charcoal"
                            : "bg-cream text-charcoal-muted ring-1 ring-[#EAE3CE]"
                        }`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <span
                        className={`mt-2 text-[10px] font-extrabold leading-tight sm:text-xs ${
                          done ? "text-charcoal" : "text-charcoal-muted"
                        }`}
                      >
                        {stage.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Items Breakdown */}
          <div className="rounded-2xl bg-butter-soft p-4">
            <div className="mb-2 text-xs font-extrabold uppercase tracking-wider text-charcoal-soft">
              Order Items
            </div>
            <div className="space-y-2">
              {activeOrder.items.map((it) => (
                <div key={it.dish_id} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <VegIndicator vegType={it.veg_type} />
                    <span className="font-bold text-charcoal">
                      {it.quantity}× {it.name}
                    </span>
                    <span className="font-mono text-[10px] text-charcoal-muted">{it.dish_id}</span>
                  </div>
                  <span className="font-bold text-charcoal">₹{it.line_total.toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {activeOrder.cancellable && (
              <button
                onClick={() => handleCancel(activeOrder.order_id)}
                disabled={busy}
                className="rounded-xl border border-coral bg-white px-4 py-2.5 text-xs font-extrabold text-coral transition hover:bg-coral-soft disabled:opacity-50"
              >
                Cancel Order
              </button>
            )}
            {!isCancelled && activeOrder.status !== "DELIVERED" && (
              <button
                onClick={() => handleAdvance(activeOrder.order_id)}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amberbrand px-4 py-2.5 text-xs font-extrabold text-charcoal transition hover:brightness-95 disabled:opacity-50"
              >
                <FastForward className="h-3.5 w-3.5" />
                Simulate Next Stage
              </button>
            )}
          </div>
        </div>

        {/* Recent Orders Sidebar */}
        <div className="space-y-3 lg:col-span-4">
          <div className="text-xs font-extrabold uppercase tracking-wider text-charcoal-soft">
            Recent Orders ({orders.length})
          </div>
          {orders.map((o) => {
            const selected = o.order_id === activeOrder.order_id;
            return (
              <button
                key={o.order_id}
                onClick={() => setActiveId(o.order_id)}
                className={`w-full rounded-2xl border p-4 text-left transition ${
                  selected
                    ? "border-coral bg-butter-soft shadow-sm"
                    : "border-[#EFEAD8] bg-white hover:bg-cream"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-extrabold text-charcoal">{o.order_id}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                      o.status === "CANCELLED" ? "bg-coral-soft text-coral" : "bg-mint-soft text-mint-dark"
                    }`}
                  >
                    {o.status}
                  </span>
                </div>
                <div className="mt-1 text-sm font-bold text-charcoal">{o.restaurant_name}</div>
                <div className="mt-1 flex items-center justify-between text-xs text-charcoal-muted">
                  <span>{o.items.reduce((s, i) => s + i.quantity, 0)} items</span>
                  <span className="font-extrabold text-coral">₹{o.total.toLocaleString()}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
