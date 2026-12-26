import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Trash2,
} from "lucide-react";
import type { Cart, Order, OrderPreview } from "../types";
import VegIndicator from "./VegIndicator";

interface CartPanelProps {
  cart: Cart | null;
  preview: OrderPreview | null;
  onUpdateQty: (dishId: string, quantity: number) => Promise<void>;
  onClearCart: () => Promise<void>;
  onPreview: (promoCode?: string) => Promise<OrderPreview | null>;
  onPlaceOrder: (confirmationId: string, highValueConfirmed: boolean) => Promise<Order | null>;
  onViewOrder: (order: Order) => void;
  defaultAddress?: string;
}

export default function CartPanel({
  cart,
  preview,
  onUpdateQty,
  onClearCart,
  onPreview,
  onPlaceOrder,
  onViewOrder,
  defaultAddress,
}: CartPanelProps) {
  const [promo, setPromo] = useState("");
  const [busy, setBusy] = useState(false);
  const [hvChecked, setHvChecked] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);

  const handlePreview = async () => {
    setBusy(true);
    setErrorMsg(null);
    setHvChecked(false);
    try {
      await onPreview(promo.trim() || undefined);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not generate preview.");
    } finally {
      setBusy(false);
    }
  };

  const handlePlace = async () => {
    if (!preview) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const order = await onPlaceOrder(
        preview.confirmation_id,
        preview.requires_high_value_confirmation ? hvChecked : false
      );
      if (order) {
        setPlacedOrder(order);
        setHvChecked(false);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Order placement failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-3xl border border-[#EFEAD8] bg-white shadow-card">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#EFEAD8] bg-butter-soft px-5 py-4">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-coral text-white">
            <ShoppingBag className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-extrabold text-charcoal">Live Cart</h2>
            <p className="text-[11px] font-medium text-charcoal-soft">
              {cart?.restaurant_name ? `${cart.restaurant_name} (${cart.restaurant_id})` : "Synced with MCP"}
            </p>
          </div>
        </div>
        {!cart?.empty && (
          <button
            onClick={onClearCart}
            className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-charcoal-muted transition hover:bg-white hover:text-coral"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        )}
      </div>

      {/* Body */}
      <div className="flex-1 space-y-4 overflow-y-auto p-5">
        {placedOrder && (
          <div className="rounded-2xl border border-mint bg-mint-soft p-4">
            <div className="flex items-center gap-2 text-sm font-extrabold text-mint-dark">
              <CheckCircle2 className="h-4 w-4" />
              Order Confirmed!
            </div>
            <p className="mt-1 text-xs text-charcoal-soft">
              <span className="font-mono font-bold">{placedOrder.order_id}</span> • ₹{placedOrder.total.toLocaleString()} • ETA {placedOrder.eta_minutes} min
            </p>
            <button
              onClick={() => onViewOrder(placedOrder)}
              className="mt-3 w-full rounded-xl bg-coral py-2 text-xs font-extrabold text-white hover:bg-coral-hover"
            >
              Track Live Order →
            </button>
          </div>
        )}

        {!cart || cart.empty ? (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-butter-soft text-3xl">
              🛒
            </div>
            <h3 className="mt-4 text-sm font-extrabold text-charcoal">Your cart is empty</h3>
            <p className="mt-1 max-w-xs text-xs text-charcoal-muted">
              Ask Genie to build a safe meal or click <strong>ADD +</strong> on any restaurant menu.
            </p>
          </div>
        ) : (
          <>
            {/* Restaurant ETA Banner */}
            <div className="flex items-center justify-between rounded-2xl bg-mint-soft px-3.5 py-2.5 text-xs font-bold text-mint-dark">
              <span className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                ETA: {cart.eta_minutes ?? 25} min
              </span>
              <span className="rounded-full bg-mint px-2 py-0.5 text-[10px] font-extrabold text-charcoal">
                {cart.restaurant_is_open ? "OPEN" : "CLOSED"}
              </span>
            </div>

            {/* Warnings (High Value / Budget / Closed) */}
            {cart.warnings.map((w, i) => (
              <div
                key={i}
                className="flex items-start gap-2 rounded-2xl border border-amberbrand bg-butter px-3.5 py-2.5 text-xs font-semibold text-charcoal"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-coral" />
                <span>{w}</span>
              </div>
            ))}

            {/* Items */}
            <div className="divide-y divide-[#F4EFE0]">
              {cart.items.map((item) => (
                <div key={item.dish_id} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <VegIndicator vegType={item.veg_type} jainFriendly={item.jain_friendly} />
                      <span className="truncate text-sm font-bold text-charcoal">{item.name}</span>
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-charcoal-muted">
                      <span className="font-mono">{item.dish_id}</span>
                      <span>•</span>
                      <span>₹{item.unit_price} each</span>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <div className="flex items-center rounded-xl border border-coral/30 bg-coral-soft">
                      <button
                        onClick={() => onUpdateQty(item.dish_id, item.quantity - 1)}
                        className="px-2 py-1 text-coral hover:bg-coral/10 rounded-l-xl"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="min-w-[24px] text-center text-xs font-extrabold text-coral">
                        {item.quantity}
                      </span>
                      <button
                        onClick={() => onUpdateQty(item.dish_id, item.quantity + 1)}
                        className="px-2 py-1 text-coral hover:bg-coral/10 rounded-r-xl"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <span className="text-xs font-extrabold text-charcoal">
                      ₹{item.line_total.toLocaleString()}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Promo Input */}
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Tag className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-charcoal-muted" />
                <input
                  value={promo}
                  onChange={(e) => setPromo(e.target.value.toUpperCase())}
                  placeholder="Promo: GENIE50"
                  className="w-full rounded-xl border border-[#EAE3CE] bg-cream py-2 pl-8 pr-3 text-xs font-bold uppercase text-charcoal outline-none focus:border-coral"
                />
              </div>
              <button
                onClick={handlePreview}
                disabled={busy}
                className="rounded-xl bg-amberbrand px-3 py-2 text-xs font-extrabold text-charcoal transition hover:brightness-95"
              >
                Apply
              </button>
            </div>

            {/* Bill Breakdown (Soft Butter Yellow summary tint) */}
            <div className="space-y-1.5 rounded-2xl bg-butter-soft p-4 text-xs">
              <div className="flex justify-between text-charcoal-soft">
                <span>Item Subtotal</span>
                <span className="font-bold text-charcoal">₹{(preview?.subtotal ?? cart.subtotal).toLocaleString()}</span>
              </div>
              {preview && preview.discount > 0 && (
                <div className="flex justify-between text-mint-dark">
                  <span>Promo ({preview.promo_code})</span>
                  <span className="font-bold">−₹{preview.discount.toLocaleString()}</span>
                </div>
              )}
              <div className="flex justify-between text-charcoal-soft">
                <span>Delivery Fee</span>
                <span className="font-bold text-charcoal">
                  {(preview?.delivery_fee ?? cart.delivery_fee) === 0 ? (
                    <span className="text-mint-dark">FREE</span>
                  ) : (
                    `₹${preview?.delivery_fee ?? cart.delivery_fee}`
                  )}
                </span>
              </div>
              <div className="flex justify-between text-charcoal-soft">
                <span>Taxes (GST 5%)</span>
                <span className="font-bold text-charcoal">₹{preview?.taxes ?? cart.taxes}</span>
              </div>
              <div className="flex justify-between border-t border-[#EAE3CE] pt-2 text-sm font-extrabold text-charcoal">
                <span>Grand Total</span>
                <span className="text-coral">₹{(preview?.total ?? cart.total).toLocaleString()}</span>
              </div>
              {defaultAddress && (
                <div className="pt-1 text-[11px] text-charcoal-muted">
                  Delivering to: <span className="font-semibold text-charcoal">{preview?.delivery_address ?? defaultAddress}</span>
                </div>
              )}
            </div>

            {/* Active Confirmation Preview */}
            {preview && (
              <div className="space-y-2.5 rounded-2xl border border-[#D4EDE6] bg-white p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-extrabold text-mint-dark">
                    <ShieldCheck className="h-4 w-4" />
                    Preview Ready (Single-Use)
                  </span>
                  <span className="font-mono text-[10px] text-charcoal-muted">
                    TTL {preview.ttl_seconds}s
                  </span>
                </div>
                <div className="rounded-lg bg-cream px-2.5 py-1.5 font-mono text-[11px] text-charcoal">
                  {preview.confirmation_id}
                </div>

                {preview.requires_high_value_confirmation && (
                  <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-amberbrand bg-butter p-2.5 text-[11px] font-bold text-charcoal">
                    <input
                      type="checkbox"
                      checked={hvChecked}
                      onChange={(e) => setHvChecked(e.target.checked)}
                      className="mt-0.5 accent-coral"
                    />
                    <span>
                      I explicitly confirm this high-value order (&gt; ₹2,000) totaling ₹{preview.total.toLocaleString()}.
                    </span>
                  </label>
                )}
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl border border-coral bg-coral-soft px-3 py-2 text-xs font-bold text-coral">
                {errorMsg}
              </div>
            )}
          </>
        )}
      </div>

      {/* Footer CTA */}
      {!cart?.empty && (
        <div className="border-t border-[#EFEAD8] bg-white p-4">
          {!preview ? (
            <button
              onClick={handlePreview}
              disabled={busy}
              className="w-full rounded-2xl bg-coral py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-coral-hover disabled:opacity-60"
            >
              {busy ? "Validating Order..." : `Preview Order • ₹${cart?.total.toLocaleString()}`}
            </button>
          ) : (
            <div className="space-y-2">
              <button
                onClick={handlePlace}
                disabled={busy || (preview.requires_high_value_confirmation && !hvChecked)}
                className="w-full rounded-2xl bg-coral py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-coral-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy
                  ? "Placing Order..."
                  : preview.requires_high_value_confirmation
                  ? `Confirm High-Value Order • ₹${preview.total.toLocaleString()}`
                  : `Place Order • ₹${preview.total.toLocaleString()}`}
              </button>
              <button
                onClick={handlePreview}
                disabled={busy}
                className="w-full rounded-xl py-1.5 text-[11px] font-bold text-charcoal-muted hover:text-charcoal"
              >
                Refresh confirmation_id
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
