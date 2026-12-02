# DirectRoots 2.1 — Application Security & Cryptographic Audit Report

**Audit Date**: March 11, 2026 / November 6, 2026  
**Auditor**: Senior Application Security Engineer  
**Classification**: Production Security Review  
**Project**: DirectRoots 2.1  
**Scope**: Authentication, Authorization (RBAC), Payments & Cryptography, File Upload Security, Injection Defense, Rate Limiting, and Data Privacy  

---

## 1. Executive Summary

A comprehensive application security audit of **DirectRoots 2.1** was conducted to verify compliance with OWASP Top 10 standards, cryptographic integrity, and secure multi-tenant commerce boundaries.

**Key Findings**:
- **Zero Raw Secrets**: Automated scanning confirmed no private keys, production tokens, or unmasked secrets are committed to source control.
- **Timing-Safe Cryptography**: Razorpay HMAC-SHA256 signature verification utilizes `crypto.timingSafeEqual` to eliminate timing-attack vulnerabilities.
- **Strict Role-Based Access Control**: Sensitive producer and administrator actions enforce session authorization on the server.
- **Upload File Signature Verification**: Image uploads inspect magic bytes (file signatures) to prevent malicious executable/SVG uploads.
- **SQL Injection Defense**: Raw SQL queries exclusively use `Prisma.sql` tagged template literals, preventing query concatenation exploits.

---

## 2. Cryptography & Payment Security Audit

### 2.1 Razorpay Payment Flow Architecture
DirectRoots 2.1 implements a dual payment system:
1. **Cash on Delivery (COD)**: Handled via `/api/payments/cod`. Order status transitions to `PENDING` with payment status `PENDING`, awaiting physical fulfillment and producer confirmation.
2. **Razorpay Gateway**: Integrated in **TEST MODE ONLY** (`RAZORPAY_KEY_ID="rzp_test_..."`). Zero live charges are executed.

### 2.2 Signature Verification & Timing-Attack Immunity
- **Endpoint**: `POST /api/payments/razorpay/verify`
- **Algorithm**: HMAC-SHA256 calculated over `${razorpay_order_id}|${razorpay_payment_id}` using `RAZORPAY_KEY_SECRET`.
- **Implementation**:
  ```ts
  const expected = createHmac("sha256", secret)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest()
  const received = Buffer.from(razorpay_signature, "hex")

  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    return NextResponse.json({ error: "Payment signature verification failed." }, { status: 400 })
  }
  ```
- **Audit Assessment**: **SECURE**.
  - Buffer length equality is checked prior to comparison to prevent length exceptions.
  - `timingSafeEqual` ensures constant-time execution, neutralizing side-channel timing attacks.
  - Payment record status transitions to `AUTHORIZED`. The application correctly documents that order fulfillment requires final capture/webhook confirmation.

### 2.3 Webhook Reconciliation & Idempotency
- **Endpoint**: `POST /api/payments/razorpay/webhook`
- **Verification**: `req.headers.get("x-razorpay-signature")` is verified against `RAZORPAY_WEBHOOK_SECRET` over the raw request body.
- **Event Handling**:
  - `payment.captured`: Sets payment status to `CAPTURED` and records `providerPaymentId`.
  - `payment.failed`: Sets payment status to `FAILED` (unless already captured).
- **Audit Assessment**: **SECURE**.
  - Webhook processing does not trust client state.
  - Multiple deliveries of the same event update idempotent database states without duplicate billing.

---

## 3. Authentication & Role-Based Access Control (RBAC)

### 3.1 Authentication Mechanism
- Managed by `NextAuth.js` (`app/api/auth/[...nextauth]/route.ts`).
- Uses JWT strategy with server-side signing (`NEXTAUTH_SECRET`).
- Supports both Credentials provider (bcrypt password hashing with salt rounds) and Google OAuth (optional, skips gracefully if credentials are not configured).

### 3.2 Role Hierarchy & Enforcement
The system supports four distinct roles:
1. `CUSTOMER`: Can browse marketplace, maintain personal cart, place orders, view personal order history, and join community group orders.
2. `FARMER`: Can list agricultural products, manage farm inventory, publish surplus rescue offers, access delivery route optimization, and manage incoming orders.
3. `ARTISAN`: Can list handcrafted goods and textiles, manage craft inventory, and access seller delivery tools.
4. `ADMIN`: Can access platform overview statistics, manage all platform users, view and update any order status, and inspect catalog products.

### 3.3 Authorization Enforcement Audit
Every sensitive API endpoint verifies authorization server-side:
- `/api/admin/*`: Enforces `session.user.role === "ADMIN"` via `checkAdmin()` helper. Unauthorized requests receive `HTTP 403 Forbidden`.
- `/api/farmer/*`: Enforces `role === "FARMER" || role === "ARTISAN" || role === "ADMIN"`. Unauthorized requests receive `HTTP 401` or `HTTP 403`.
- `/api/route-optimize`: Derives `farmerId` strictly from `session.user.id`—never from untrusted client query parameters.
- `/api/orders`: Only authenticated users can place orders. User ID is extracted strictly from `session.user.id`.

---

## 4. Injection & Input Validation Audit

### 4.1 SQL Injection Defense
- Primary ORM: Prisma Client with parameterized models.
- Raw SQL Usage: `app/api/products/route.ts` employs PostgreSQL spatial math (`acos(...)`) for distance sorting within the 50km radius.
- **Verification**:
  - The query utilizes `prisma.$queryRaw<RawProductRow[]>\`...\`` with tagged template literals.
  - Dynamic filters use `Prisma.sql` fragments.
  - Clauses are joined via `Prisma.join(conditions, ' AND ')`.
  - Dangerous functions like `$queryRawUnsafe` are **strictly absent**.
  - **Verdict**: **SECURE**. SQL parameters are bound safely by the database driver.

### 4.2 Cross-Site Scripting (XSS) & Input Sanitization
- Voice input (`app/api/voice-intent/route.ts`):
  - User transcript is bounded to a maximum of 500 characters (`slice(0, 500)`).
  - Quotes are escaped prior to JSON prompt assembly (`replace(/"/g, '\\"')`).
  - Strict intent whitelist check (`allowedIntents.includes(...)`) prevents prompt injection from forcing unauthorized navigation.
- React JSX auto-escaping prevents reflected and stored XSS across all rendered templates.

---

## 5. File Upload Security Audit

- **Endpoint**: `POST /api/upload`
- **File Constraints**:
  - Allowed MIME types: `image/jpeg`, `image/png`, `image/webp`.
  - Max File Size: 4 MB (`4 * 1024 * 1024` bytes).
  - Authentication Requirement: Must be logged in as `FARMER`, `ARTISAN`, or `ADMIN`.
- **Magic Byte Verification**:
  - Validates binary file headers:
    - JPEG: `0xFF, 0xD8, 0xFF`
    - PNG: `0x89, 0x50, 0x4E, 0x47`
    - WebP: `RIFF....WEBP`
  - Rejects disguised SVG files, polyglots, and executable payloads before uploading to Cloudinary or storage.
- **Verdict**: **SECURE**.

---

## 6. Rate Limiting & Denial-of-Service Defense

- **Implementation**: `lib/rate-limit.ts` implements an in-memory sliding window rate limiter.
- **Protected Endpoints**:
  - `/api/auth/register`: 5 registrations / hour per IP.
  - `/api/voice-intent`: 20 queries / minute per user/IP.
  - `/api/upload`: 10 uploads / minute per user/IP.
  - `/api/geocode`: 30 lookups / minute per user/IP.
- **Behavior Under Abuse**: Returns `HTTP 429 Too Many Requests` with a dynamic `retryAfter` response header.
- **Periodic Cleanup**: Background interval evicts expired window entries every 5 minutes to prevent memory leaks.

---

## 7. Privacy & Geolocation Protection

1. **Farmer & Producer Privacy**: Public product listings and detail pages display only the general town/district level location (e.g., `"Bidar, Karnataka"`). Detailed street addresses and centimeter GPS pins are withheld from unauthenticated users.
2. **Customer Privacy**: Delivery coordinates and addresses are strictly scoped to the customer and the delivering producer for active orders.
3. **Registration Safeguards**: Old unconfirmed default coordinates (`17.91331, 77.53011`) are detected via `hasConfirmedLocation()` and excluded from public routing calculations.

---

## 8. Summary of Security Audit Checklist

| Security Control | Verification Method | Status |
| :--- | :--- | :---: |
| Hardcoded Credentials Scan | Automated Regex Code Scan | **PASS** |
| Razorpay HMAC Signature Check | SHA-256 with `crypto.timingSafeEqual` | **PASS** |
| Razorpay Webhook Authentication | Header signature check over raw body | **PASS** |
| Replay & Tamper Defense | Payload tampering rejection tests | **PASS** |
| SQL Injection Prevention | Prisma parameterized `$queryRaw` | **PASS** |
| Session & Role Authorization | Server-side `getServerSession` checks | **PASS** |
| Rate Limiting Engine | IP-isolated sliding window tests | **PASS** |
| File Upload Magic Bytes Check | Binary header validation | **PASS** |
| Geolocation Coordinate Privacy | Address split sanitization | **PASS** |
| Input Boundary Length Limits | Transcripts capped at 500 chars | **PASS** |

**Conclusion**: DirectRoots 2.1 demonstrates robust adherence to web application security best practices with zero critical or high vulnerabilities.
