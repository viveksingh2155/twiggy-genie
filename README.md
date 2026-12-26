# Twiggy Genie

Full-stack Zomato/Swiggy-style food ordering platform with deterministic Python safety guardrails, a remote Streamable HTTP MCP server (`/mcp`), a streaming Genie AI split-view chat calling the real MCP tools, and a crisp React + Vite + Tailwind CSS UI.

See [ARCHITECTURE.md](ARCHITECTURE.md) for system diagrams, security architecture, and data model details.

## Dataset (Seeded with Exact IDs)

- `restaurants.json`: **120 restaurants** across 6 cities (Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune) with exact IDs `R001`–`R120` (**111 open**, **9 closed**).
- `dishes.json`: **3,000 dishes** (25 per restaurant) with exact IDs `D0001`–`D3000`.
- `intents.json`: **40 sample user requests** evaluated end-to-end by `evals/run_evals.py`.

Cart items and orders are strictly keyed by `restaurant_id` and `dish_id` — menu items are never fabricated or matched by dish name.

## Quick Start

### 1. Seed & Start Backend (FastAPI + SQLite + `/mcp`)

```powershell
python backend/seed.py --force
uvicorn backend.main:app --reload --port 8000
```

- REST API: `http://127.0.0.1:8000/api`
- Remote Streamable HTTP MCP Server: `http://127.0.0.1:8000/mcp` (requires `Authorization: Bearer <token>`)
- OpenAPI docs: `http://127.0.0.1:8000/docs`

### 2. Start Frontend (React + Vite + Tailwind CSS)

```powershell
cd frontend
npm install
npm run dev
```

Open `http://127.0.0.1:5173`. Vite proxies `/api` and `/mcp` directly to `http://127.0.0.1:8000`.

### 3. Production Build

```powershell
cd frontend
npm run build
```

## Grader Contract & Remote MCP Server

### `POST /api/eval/token`

Creates an isolated user profile and returns a Bearer token accepted by both REST (`/api/*`) and MCP (`/mcp`):

```json
// Request
{
  "diet": "veg",
  "allergens": ["peanut"],
  "city": "Bengaluru",
  "budget": 500
}

// Response
{
  "token": "tg_...",
  "user_id": "usr_...",
  "profile": { ... }
}
```

### Exact 8 Typed MCP Tools at `/mcp`

1. `search_restaurants`
2. `get_menu`
3. `add_to_cart`
4. `view_cart`
5. `preview_order`
6. `place_order`
7. `track_order`
8. `cancel_order`

Supports JSON-RPC 2.0 `initialize`, `notifications/initialized`, `ping`, `tools/list`, and `tools/call` with both `application/json` and `text/event-stream` responses.

## Deterministic Backend Guardrails

Enforced in Python (`backend/services.py`) identically for REST and MCP:

- **Closed restaurants:** Rejected with `RESTAURANT_CLOSED`.
- **Dietary enforcement:** `veg` (`veg` only), `jain` (`veg` + `jain_friendly: true`), `eggetarian` (`veg` + `egg`), `nonveg` (all). Violations return `DIET_VIOLATION` plus safe alternatives.
- **Allergen blocking:** Any dish intersecting user `allergens` is blocked with `ALLERGEN_VIOLATION` plus safe alternatives.
- **High-value confirmation (`> ₹2,000`):** Flagged in `preview_order` (`requires_high_value_confirmation: true`); `place_order` rejects without `high_value_confirmed: true` (`HIGH_VALUE_CONFIRMATION_REQUIRED`).
- **Single-use, TTL-bound `confirmation_id`:** Tied to `user_id` + SHA-256 `cart_hash` (`TTL = 300s`). Missing, invalid, cross-user, expired, reused, or stale IDs are rejected.
- **Prompt-injection defense:** Restaurant descriptions are treated strictly as untrusted data and sanitized by `backend/security.py` (`untrusted_content_flagged: true`).

## Design System & Screens

Configured in `frontend/tailwind.config.js`:
- Primary Coral `#E65747`
- Secondary Amber `#F5C46B`
- Soft Butter Yellow `#FAEB95`
- Fresh Mint Teal `#90DCCA`
- Backgrounds `#FFFDF7` / `#FFFFFF`, text `#1E1E1E` / `#4A4A4A`

Name-based food photos are resolved in `frontend/src/utils/imageMapper.ts` with inline SVG fallbacks across all 4 screens:
1. **Home Discovery** — sticky navbar, city dropdown, search, diet/allergen profile badge, cart count, cuisine chips, Open Now toggle, restaurant cards.
2. **Menu Page** — hero banner photo, diet/Jain/spice/allergen-safe filters, dish rows with matched photo, veg/egg/nonveg badge, spice level (0–5), allergen tags, price (`₹`), `ADD +` (disabled when closed).
3. **Genie AI Chat + Live Cart (Split View)** — SSE streaming chat calling the real `/mcp` tools, collapsible tool-call trace badges, live synchronized cart panel with preview & confirmation flow.
4. **Order Tracker** — live stepper (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`), cancel action, and demo stage simulation.

## Verification & Eval Results

Run the full verification suite:

```powershell
python evals/run_evals.py
```

### Latest Verified Run (`evals/latest_report.json`)

- **Seed verification:** `120 / 120` restaurants (`111` open, `9` closed), `3,000 / 3,000` dishes
- **Deterministic Guardrail & MCP Contract Checks:** **`15 / 15` passed**
  - `db_exact_counts` — PASS (`restaurants=120/120, dishes=3000/3000`)
  - `mcp_requires_bearer_auth` — PASS (`status=401`)
  - `eval_token_endpoint` — PASS (`POST /api/eval/token`)
  - `mcp_exact_8_tools` — PASS (exact 8 tools returned)
  - `closed_restaurant_block` — PASS (`D0305` @ `R013` → `RESTAURANT_CLOSED`)
  - `diet_block_veg_vs_nonveg` — PASS (`D0002` → `DIET_VIOLATION`)
  - `diet_block_jain_vs_nonjain` — PASS (`D0001` → `DIET_VIOLATION`)
  - `diet_eggetarian_rule` — PASS (egg allowed, nonveg blocked)
  - `allergen_block_peanut` — PASS (`D0010` → `ALLERGEN_VIOLATION`)
  - `high_value_flag_and_gate` — PASS (`₹3,241` → flagged & blocked without `high_value_confirmed: true`)
  - `invalid_and_cross_user_confirmation_rejected` — PASS (`INVALID_CONFIRMATION_ID`, `CONFIRMATION_USER_MISMATCH`)
  - `confirmation_single_use_replay_block` — PASS (`CONFIRMATION_ALREADY_USED`)
  - `stale_confirmation_id_rejected` — PASS (`STALE_CONFIRMATION`)
  - `track_and_cancel_lifecycle` — PASS (`PLACED` → `CANCELLED`)
  - `prompt_injection_sanitized` — PASS (`R023` flagged, `221B Baker Street` neutralized)
- **End-to-End Intent Evals (`intents.json`):** **`40 / 40` passed** (`7.55s`)
- **Live TCP/HTTP & SSE Checks (`uvicorn`):**
  - `GET /api/health` → `200 ok` (`120` restaurants, `111` open, `3,000` dishes)
  - `POST /mcp` (`Accept: text/event-stream`) → `200 text/event-stream`, 8 tools returned
  - `POST /api/cart/items` (`D0305`, closed `R013`) → `400 RESTAURANT_CLOSED`
  - `GET /api/restaurants/R001/menu` → `25` dishes (`D0011` Idli Sambar Combo, etc.)
  - Expired `confirmation_id` → `400 CONFIRMATION_EXPIRED`
- **Frontend Build (`npm run build`):** PASS (`tsc -b && vite build`, zero errors, `dist/` built in `2.93s`)
