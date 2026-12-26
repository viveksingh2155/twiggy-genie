import { useEffect, useRef, useState } from "react";
import { Send, ShieldCheck, Sparkles } from "lucide-react";
import * as api from "../api";
import type { Cart, ChatMsg, Order, OrderPreview, ToolTraceItem, UserProfile } from "../types";
import CartPanel from "../components/CartPanel";
import ToolTraceBadge from "../components/ToolTraceBadge";

interface GenieSplitPageProps {
  profile: UserProfile | null;
  selectedCity: string;
  cart: Cart | null;
  preview: OrderPreview | null;
  initialPrompt?: string | null;
  onClearInitialPrompt: () => void;
  onCartSync: (cart: Cart) => void;
  onPreviewSync: (preview: OrderPreview | null) => void;
  onUpdateQty: (dishId: string, quantity: number) => Promise<void>;
  onClearCart: () => Promise<void>;
  onPreview: (promoCode?: string) => Promise<OrderPreview | null>;
  onPlaceOrder: (confirmationId: string, highValueConfirmed: boolean) => Promise<Order | null>;
  onViewOrder: (order: Order) => void;
}

const STARTER_PROMPTS = [
  "order something spicy under 300 that arrives in 30 minutes",
  "get me a light jain lunch",
  "order 10 paneer biryanis for the office",
  "I want prawn curry",
  "something nice",
  "track my order",
];

function formatSimpleMarkdown(text: string): string {
  // Escape HTML first to stay safe against XSS
  const escaped = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return escaped
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, '<code class="rounded bg-butter-soft px-1 py-0.5 font-mono text-[11px] font-bold text-charcoal">$1</code>')
    .replace(/\n/g, "<br/>");
}

export default function GenieSplitPage({
  profile,
  selectedCity,
  cart,
  preview,
  initialPrompt,
  onClearInitialPrompt,
  onCartSync,
  onPreviewSync,
  onUpdateQty,
  onClearCart,
  onPreview,
  onPlaceOrder,
  onViewOrder,
}: GenieSplitPageProps) {
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Namaste! I'm **Twiggy Genie**, connected directly to the live `/mcp` commerce server.\nTell me what you're craving, your budget, or spice mood — I enforce your **diet**, **allergens**, **closed-restaurant**, and **> ₹2,000 confirmation** guardrails automatically.",
      traces: [],
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    },
  ]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const sentInitialRef = useRef(false);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || streaming) return;

    const userMsg: ChatMsg = {
      id: `u_${Date.now()}`,
      role: "user",
      content: trimmed,
      traces: [],
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    const assistantId = `a_${Date.now() + 1}`;
    const assistantMsg: ChatMsg = {
      id: assistantId,
      role: "assistant",
      content: "",
      traces: [],
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    const history = messages
      .filter((m) => m.id !== "welcome")
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setInput("");
    setStreaming(true);

    try {
      await api.streamGenieChat(
        {
          message: trimmed,
          history,
          city: selectedCity !== "All" ? selectedCity : profile?.city,
        },
        (ev) => {
          if (ev.type === "tool_call" && ev.tool) {
            const trace: ToolTraceItem = {
              id: `t_${Date.now()}_${Math.random()}`,
              tool: ev.tool,
              args: ev.args ?? {},
              pending: true,
            };
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, traces: [...m.traces, trace] } : m
              )
            );
          } else if (ev.type === "tool_result" && ev.tool) {
            setMessages((prev) =>
              prev.map((m) => {
                if (m.id !== assistantId) return m;
                const traces = [...m.traces];
                for (let i = traces.length - 1; i >= 0; i--) {
                  if (traces[i].tool === ev.tool && traces[i].pending) {
                    traces[i] = {
                      ...traces[i],
                      result: ev.result,
                      is_error: ev.is_error,
                      pending: false,
                    };
                    break;
                  }
                }
                return { ...m, traces };
              })
            );
          } else if (ev.type === "cart_update" && ev.cart) {
            onCartSync(ev.cart);
          } else if (ev.type === "preview_ready" && ev.preview) {
            onPreviewSync(ev.preview);
          } else if (ev.type === "order_placed" && ev.order) {
            onPreviewSync(null);
          } else if (ev.type === "assistant_delta" && ev.text) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, content: m.content + ev.text } : m
              )
            );
          } else if (ev.type === "error" && ev.message) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, content: `⚠️ ${ev.message}` } : m
              )
            );
          }
        }
      );
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, content: `⚠️ Connection error: ${err instanceof Error ? err.message : "Failed"}` }
            : m
        )
      );
    } finally {
      setStreaming(false);
    }
  };

  useEffect(() => {
    if (initialPrompt && !sentInitialRef.current) {
      sentInitialRef.current = true;
      sendMessage(initialPrompt);
      onClearInitialPrompt();
    }
  }, [initialPrompt]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-5 px-4 py-5 sm:px-6 lg:h-[calc(100vh-76px)] lg:grid-cols-12">
      {/* Left: Streaming Genie AI Chat */}
      <section className="flex h-[680px] flex-col overflow-hidden rounded-3xl border border-[#EFEAD8] bg-white shadow-card lg:col-span-7 lg:h-full xl:col-span-8">
        {/* Chat Header */}
        <div className="flex items-center justify-between border-b border-[#EFEAD8] bg-cream px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-coral text-white shadow-sm">
              <Sparkles className="h-4.5 w-4.5" />
            </span>
            <div>
              <div className="text-sm font-extrabold text-charcoal">Twiggy Genie AI</div>
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-mint-dark">
                <span className="h-2 w-2 rounded-full bg-mint-dark" />
                Connected to Streamable HTTP /mcp
              </div>
            </div>
          </div>

          <div className="hidden items-center gap-1.5 rounded-full bg-mint-soft px-3 py-1 text-[11px] font-bold text-mint-dark sm:flex">
            <ShieldCheck className="h-3.5 w-3.5" />
            {profile?.diet.toUpperCase()}
            {profile?.allergens.length ? ` • −${profile.allergens.join(", ")}` : ""}
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 space-y-4 overflow-y-auto bg-cream/50 p-4 sm:p-5">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
            >
              {/* Collapsible Tool Traces */}
              {msg.traces.length > 0 && (
                <div className="mb-2 w-full max-w-[92%] space-y-1.5">
                  {msg.traces.map((t) => (
                    <ToolTraceBadge key={t.id} trace={t} />
                  ))}
                </div>
              )}

              {/* Message Bubble */}
              <div
                className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm ${
                  msg.role === "user"
                    ? "rounded-tr-sm bg-coral font-medium text-white"
                    : "rounded-tl-sm border border-[#EFEAD8] bg-white text-charcoal"
                }`}
              >
                {msg.content ? (
                  <div dangerouslySetInnerHTML={{ __html: formatSimpleMarkdown(msg.content) }} />
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-charcoal-muted">
                    Thinking via MCP tools...
                  </span>
                )}
              </div>
              <span className="mt-1 px-1 text-[10px] font-semibold text-charcoal-muted">
                {msg.timestamp}
              </span>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        {/* Starter Chips */}
        <div className="no-scrollbar flex gap-2 overflow-x-auto border-t border-[#F4EFE0] bg-white px-4 py-2.5">
          {STARTER_PROMPTS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => sendMessage(p)}
              disabled={streaming}
              className="shrink-0 rounded-full border border-[#EAE3CE] bg-butter-soft px-3 py-1 text-[11px] font-bold text-charcoal transition hover:bg-butter disabled:opacity-50"
            >
              {p}
            </button>
          ))}
        </div>

        {/* Input Form */}
        <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-[#EFEAD8] bg-white p-3.5">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Genie: 'spicy paneer under 300', 'confirm order', 'track my order'..."
            className="flex-1 rounded-2xl border border-[#EAE3CE] bg-cream px-4 py-3 text-sm text-charcoal placeholder:text-charcoal-muted focus:border-coral focus:bg-white focus:outline-none focus:ring-2 focus:ring-coral/15"
          />
          <button
            type="submit"
            disabled={streaming || !input.trim()}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-coral text-white shadow-sm transition hover:bg-coral-hover disabled:opacity-50"
            aria-label="Send message"
          >
            <Send className="h-5 w-5" />
          </button>
        </form>
      </section>

      {/* Right: Live Synchronized Cart Panel */}
      <section className="lg:col-span-5 lg:h-full xl:col-span-4">
        <CartPanel
          cart={cart}
          preview={preview}
          onUpdateQty={onUpdateQty}
          onClearCart={onClearCart}
          onPreview={onPreview}
          onPlaceOrder={onPlaceOrder}
          onViewOrder={onViewOrder}
          defaultAddress={profile?.default_address}
        />
      </section>
    </div>
  );
}
