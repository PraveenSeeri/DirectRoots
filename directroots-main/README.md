# DirectRoots 🌱

**DirectRoots** is a hyperlocal marketplace platform connecting consumers directly with regional farmers and rural artisans. By cutting out intermediaries, DirectRoots ensures fair prices for producers and fresh, authentic produce and handmade crafts for consumers, while optimizing delivery routes to lower transport costs and carbon emissions.

---

## 🌟 Key Features

- **Hyperlocal Discovery**: Strict 50 km local service radius calculation using the Haversine formula directly in PostgreSQL queries.
- **Multi-Role RBAC**: Dedicated experiences for `CUSTOMER`, `FARMER`, `ARTISAN`, and `ADMIN`.
- **Authoritative Server Pricing**: Unified server-side calculation for subtotals, standard delivery fees (₹40), and free delivery thresholds (₹500+).
- **Grouped Delivery Routing**: Traveling Salesperson Problem (TSP) road-network optimization via OSRM with cost and CO₂ footprint estimates (0.15 kg CO₂/km).
- **Voice Navigation**: Multi-lingual voice navigation supporting both English and Kannada (`kn-IN`) speech recognition and synthesis.
- **Pay on Delivery (COD)**: Transparent order tracking clearly identifying payment pending status until physical fulfillment.

---

## 🛠️ Architecture & Tech Stack

- **Framework**: [Next.js](https://nextjs.org/) (App Router, Server Actions, API routes)
- **Language**: [TypeScript](https://www.typescriptlang.org/)
- **ORM & Database**: [Prisma](https://www.prisma.io/) with [Neon PostgreSQL](https://neon.tech/)
- **Authentication**: [NextAuth.js](https://next-auth.js.org/) (Credentials & Google OAuth)
- **Styling & UI**: [Tailwind CSS](https://tailwindcss.com/), Radix UI, Lucide Icons, Sonner toasts
- **Maps & Geolocation**: [Leaflet](https://leafletjs.com/), OpenStreetMap Nominatim, OSRM (Open Source Routing Machine)
- **AI Intent Parsing**: Google Gemini Flash (with rate-limiting and safe fallback)

---

## 📋 Environment Variables

Create a `.env` file in the root directory:

```env
# Neon PostgreSQL Connection URL
DATABASE_URL="postgresql://user:password@ep-example.neon.tech/neondb?sslmode=require"

# NextAuth Configuration
NEXTAUTH_URL="http://localhost:3000"
NEXTAUTH_SECRET="your-generated-random-32-byte-secret"

# Seed Admin Configuration (Optional Override)
SEED_ADMIN_PASSWORD="YourSecureAdminPasswordHere"

# Optional External Integrations
GOOGLE_CLIENT_ID=""
GOOGLE_CLIENT_SECRET=""
GEMINI_API_KEY=""
```

> ⚠️ **Note**: If `GOOGLE_CLIENT_ID` or `GOOGLE_CLIENT_SECRET` are omitted or set to placeholders, Google OAuth is automatically skipped gracefully, allowing password-based authentication to function without errors.

---

## 🚀 Getting Started

### 1. Installation

```bash
git clone https://github.com/Bhavani178/directroots.git
cd directroots
npm install
```

### 2. Database Migration & Client Generation

```bash
# Push schema directly or run migrations
npm run db:push
# or
npm run db:migrate
```

### 3. Database Seeding

To populate initial categories, regional farmers, authentic products, and the administrator account:

```bash
npm run db:seed
```

### 4. Running the Development Server

```bash
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000) to view the marketplace.

---

## 🧪 Testing & Verification

DirectRoots includes dedicated automated test suites for system health, business logic, cryptographic verification, OWASP security controls, and stress benchmarks:

```bash
# 1. Run static TypeScript type check (0 errors required)
npx tsc --noEmit

# 2. Run ESLint static code analysis (0 errors, 0 warnings required)
npx eslint .

# 3. Run full system health & domain logic test suite
npm test

# 4. Run OWASP security & cryptographic HMAC audit suite
npm run test:security

# 5. Run performance, latency & scalability stress benchmarks
npm run test:stress

# 6. Execute full production build (52 routes compiled via Turbopack)
npm run build
```

Detailed audit and QA reports are available:
- **Test Results**: [`PROJECT_TEST_REPORT.md`](PROJECT_TEST_REPORT.md)
- **Bug Fix Log**: [`BUG_FIXES.md`](BUG_FIXES.md)
- **Security Audit**: [`SECURITY_AUDIT_REPORT.md`](SECURITY_AUDIT_REPORT.md)
- **External Dependencies & Operational Guide**: [`REMAINING_ISSUES.md`](REMAINING_ISSUES.md)

---

## 🔒 Security Hardening

- **Session & Privilege Protection**: Client session role overrides are explicitly rejected. All authorization decisions query the database or trusted server session.
- **Upload Security**: Uploads are restricted to authenticated producers and admins. Only JPEG, PNG, and WebP files under 4MB are allowed, verified via file signature magic bytes (banning active SVG or script payloads).
- **Cart & Pricing Invariants**: Quantities must be positive integers ($1 \le q \le 100$). Price and delivery calculations are strictly server-side.
- **Privacy Protections**: Exact homeowner coordinates and private addresses are excluded from public marketplace API responses.
- **Rate Limiting**: Sliding-window in-memory rate limiters protect registration, uploads, voice intent, and geocoding endpoints.

---

## 📄 License

Private & Proprietary. DirectRoots.

---

## 🌿 DirectRoots 2.0 — Innovation Studio

DirectRoots 2.0 adds an integrated innovation workspace at `/innovation` while retaining the existing marketplace, accounts, orders, farmer dashboard, maps and delivery routing.

### Included modules

1. **AI Harvest Intelligence** — crop-plan capture, expected harvest date and quantity planning. These are farmer-entered planning estimates, not agronomic yield predictions.
2. **AI Smart Price Advisor** — transparent cost-plus calculation for break-even cost, suggested price and estimated margin. Gemini can be used to explain recommendations in a future enhancement; the calculation itself is deterministic.
3. **QR Farm Traceability** — product batch record, QR preview and public `/trace/[batchCode]` lookup. The public page shows producer-entered records and does not certify food safety or origin independently.
4. **Surplus Rescue Marketplace** — producer-only surplus publishing through `/api/innovation/surplus` and public browsing at `/surplus-rescue`.
5. **AI Voice-Based Farmer Assistant** — browser speech-to-text (English India / Kannada where supported) plus a Gemini structured draft endpoint. The assistant never publishes or changes a listing automatically.
6. **Community Group Ordering** — shared-route planning worksheet and distance comparison. The current module is a planning estimator; it does not yet merge live customer orders or dispatch delivery jobs.
7. **AI Personalized Shopping Assistant** — Gemini-powered basket ideas from budget, household size and preferences. Suggestions are not live stock or price guarantees.
8. **AI Recipe-to-Cart** — recipe ingredient generation and matching against the existing product API; matched products can be sent to the existing cart. Review cart quantities before checkout.

### DirectRoots 2.0 setup

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env` and configure `DATABASE_URL`, `NEXTAUTH_URL`, and `NEXTAUTH_SECRET`.
3. Add `GEMINI_API_KEY` to enable Gemini shopping, recipe and voice draft generation. The rest of the app remains usable without it, with AI modules showing a configuration notice.
4. Apply the added `InnovationRecord` table and generate Prisma Client:

   ```bash
   npx prisma db push
   npx prisma generate
   ```

5. Start the app with `npm run dev` and open `http://localhost:3000/innovation`.

### Persistence and demo behaviour

- Innovation records are saved in browser local storage for a quick, sign-in-free walkthrough.
- Signed-in users can save feature records to PostgreSQL using the `InnovationRecord` table.
- Surplus offers are publicly visible only after a signed-in producer publishes them. Public pages expose only offer details and producer display name/farm name, not private addresses.
- QR images are rendered using the QR Server image endpoint; an internet connection is needed to display the QR graphic. The public trace page is served by this application.
- Gemini calls are made server-side; the API key is never sent to the browser.

### Suggested test order

1. `/innovation` overview and navigation
2. Harvest Intelligence — save a crop plan
3. Smart Price Advisor — verify cost + margin arithmetic
4. QR Traceability — create a batch and open its QR URL after saving to the database
5. Surplus Rescue — publish as a FARMER/ARTISAN and open `/surplus-rescue` in a customer session
6. Voice Assistant — test typed requests first, then microphone permissions and Kannada recognition
7. Group Ordering — change route inputs and verify the distance comparison
8. Shopping Assistant — test with Gemini configured and unconfigured
9. Recipe-to-Cart — generate ingredients, match live products, then inspect `/cart` before checkout

### Current MVP boundaries

The innovation modules are an integrated first release, not a claim of production-certified agronomy or a fully automated supply-chain network. Crop estimates are planning inputs; market prices are not fetched from a live mandi feed; QR records are producer-entered; group delivery is a route-planning estimate and does not yet create/merge orders; and AI recommendations must be reviewed by the user. These boundaries are shown in the UI so demo users do not mistake estimates for verified facts.

---

## DirectRoots 2.1 — Production integration foundation

The 2.1 upgrade adds real service adapters and transactional workflows. A feature is only live when its required environment variables, database migration, provider configuration and deployment checks are complete.

### Live integrations and workflows

- **Market prices:** `GET /api/market-prices?commodity=Tomato&state=Karnataka&district=Bidar` reads AGMARKNET's Government of India Open Data resource. If `DATA_GOV_IN_API_KEY` is missing, the API clearly reports that live data is not configured and never substitutes fabricated prices.
- **Farm weather:** `GET /api/weather?lat=17.9104&lon=77.5199` retrieves a 7-day forecast from Open-Meteo. The Harvest Intelligence panel accepts farm coordinates and displays temperature, precipitation probability and rainfall. This is planning context, not an agronomic yield model.
- **Traceability timeline:** producers can publish a batch in Innovation Studio and add `HARVESTED`, `PACKED`, `QUALITY_CHECK`, `DISPATCHED` and `RECEIVED` events. Events are stored with producer ownership and displayed on the public `/trace/[batchCode]` page. All records remain producer-entered; this is not FSSAI, organic or government certification.
- **Surplus reservations:** surplus listings now have dedicated database records and quantity reservations. Reservation decrements available quantity atomically. Payment, collection and producer confirmation remain a separate step; this is not an escrow or completed sale.
- **Community group orders:** `/community-orders` supports group creation, member quantity commitments and creator-controlled close. Closing creates one pending customer order per member and decrements product stock in a serializable transaction. It does not yet combine addresses into one optimized dispatch route.
- **Payments:** order pages expose Razorpay checkout and Cash on Delivery. Razorpay order creation and signature verification are server-side. Configure the Razorpay webhook at `/api/payments/razorpay/webhook`; the webhook secret verifies `payment.captured` and `payment.failed` events. A client callback alone is never treated as final capture. Test with Razorpay Test Mode before enabling live keys.
- **AI catalogue grounding:** Gemini shopping and recipe prompts receive a live catalogue snapshot (product IDs, listed prices and stock). The checkout remains authoritative because stock and prices can change.
- **Voice:** browser speech recognition remains the free speech-to-text path; speech synthesis can read the assistant response. Browser and language support varies, so typed input remains available.

### Additional environment variables

```env
DATA_GOV_IN_API_KEY=""
RAZORPAY_KEY_ID=""
RAZORPAY_KEY_SECRET=""
RAZORPAY_WEBHOOK_SECRET=""
```

Use Razorpay Test Mode credentials locally. Keep all secret values on the server and never prefix them with `NEXT_PUBLIC_`.

### Apply the 2.1 database changes

Back up your PostgreSQL database first, then run:

```bash
npx prisma db push
npx prisma generate
npm run dev
```

For a production deployment, use reviewed Prisma migrations rather than relying on `db push` as a deployment strategy. Run the migration against a staging database first.

### Production launch checklist

1. Configure PostgreSQL backups, TLS, connection pooling and production migration workflow.
2. Add `DATA_GOV_IN_API_KEY`; verify market responses against the official data source and its latest arrival date.
3. Configure Razorpay Test Mode, the webhook URL and webhook secret; test successful, failed, duplicate and delayed webhook events before enabling Live Mode.
4. Confirm Open-Meteo terms, request limits and farm coordinate consent.
5. Test producer/customer role permissions, cross-account access, quantity races, expired offers, duplicate payment callbacks and stock changes.
6. Configure rate limiting at the edge, structured logs, monitoring, alerting, backups and a privacy/retention policy.
7. Have agricultural domain experts validate any crop-specific recommendations before presenting them as agronomic advice. No validated yield prediction model is included.

**Not yet represented as completed:** independent batch certification, escrow/refunds, automated group-route dispatch, payment reconciliation/refunds beyond the captured/failed webhook events, a validated yield model, and production-grade speech recognition across all Indian languages. These require additional provider contracts, domain validation and end-to-end deployment testing.
