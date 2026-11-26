# MegaMarket Multi-Vendor E-Commerce Platform

A multi-vendor e-commerce web application featuring server-side role protection, tenant isolation, HTTP-only session authentication, email verification, database-backed product catalog & images, and persistent cloud storage backed by **Turso (hosted libSQL / SQLite)**. Built with React 19, TypeScript, Tailwind CSS, Express, and `@libsql/client/web`.

> **Data Scope**: Users, email verification codes, vendor stores, categories, products, product images, and customer reports live in your hosted **Turso database**. Customer orders and newly posted reviews are currently stored in temporary in-memory state.

---

## 🗄️ Turso Database Setup

1. Install the Turso CLI and sign in:
   ```bash
   curl -sSfL https://get.tur.so/install.sh | bash
   turso auth login
   ```
2. Create a database and retrieve its URL and token:
   ```bash
   turso db create megamarket
   turso db show megamarket --url
   turso db tokens create megamarket
   ```

---

## 🔐 Secrets & Environment Variables

Configure these environment variables in your hosting provider's Secrets panel or in a local `.env` file (never commit `.env` or real passwords):

| Variable | Required | Description |
| :--- | :---: | :--- |
| `TURSO_DATABASE_URL` | **Yes** | Hosted Turso connection URL starting with `libsql://` |
| `TURSO_AUTH_TOKEN` | **Yes** | Turso auth token generated with `turso db tokens create` |
| `SESSION_SECRET` | **Yes** (>= 32 chars in prod) | Signs HTTP-only `mm_session` cookies and HMAC verification codes |
| `ADMIN_EMAIL` | **Yes** | Seed administrator email address |
| `ADMIN_PASSWORD` | **Yes** (>= 8 chars) | Seed administrator password |
| `DEMO_VENDOR_PASSWORD` | Optional (>= 8 chars) | Seed password for `vendor@megamarket.co.ke` (skipped with a warning if omitted) |
| `DEMO_CUSTOMER_PASSWORD` | Optional (>= 8 chars) | Seed password for `customer@megamarket.co.ke` (skipped with a warning if omitted) |
| `BREVO_API_KEY` | Optional | Brevo transactional email API key for verification codes |
| `MAIL_FROM_EMAIL` | Optional | Verified sender email address for Brevo |
| `MAIL_FROM_NAME` | Optional | Sender display name (defaults to `MegaMarket`) |
| `MAIL_DEBUG` | Optional | Set `true` outside production to log verification codes for testing |
| `GEMINI_API_KEY` | Optional | Google Gemini API key for server-side AI features |
| `FRAME_ANCESTORS` | Optional | Space-separated CSP `frame-ancestors` overrides |
| `ALLOWED_ORIGINS` | Optional | Comma-separated extra hosts allowed by CSRF origin verification |

> To share test accounts with lecturers or reviewers, provide the passwords set in your Secrets privately rather than storing them in the repository.

---

## 🚀 Running the Project

```bash
npm install
cp .env.example .env   # Fill in your secrets locally
npm run dev            # Development server on port 3000 (0.0.0.0)
npm run lint           # TypeScript type check (tsc --noEmit)
npm run build          # Production client bundle (dist/)
NODE_ENV=production node server.ts
```

---

## 🛡️ Security Summary

1. **Security Headers (Helmet)**: CSP restricts `default-src 'self'`, `script-src`, `style-src`, `img-src 'self' data: https:`, `font-src 'self' data:`, `connect-src 'self'`, with HSTS (`max-age=31536000`), `Referrer-Policy: strict-origin-when-cross-origin`, `X-Content-Type-Options: nosniff`, and `X-Powered-By` disabled.
2. **Sessions & CSRF**: `mm_session` cookies are `httpOnly`, `sameSite: 'lax'`, `secure` in production, 7-day expiry, and never exposed in JSON responses. Mutating requests verify `Origin`/`Referer` against the host.
3. **Database-Backed Product Catalog & Image Validation**: Product uploads require an authenticated, approved vendor (`requireAuth`, `requireRole('vendor')`, `requireApprovedVendor`), validate magic bytes for JPEG/PNG/WebP (max 400 KB, max 4 images), store binary images in Turso, and scope edits/deletes strictly to `vendor_id = req.user.vendorId` (returning HTTP `404` for cross-vendor IDs).
4. **Rate Limiting & Server Pricing**: IP-based sliding-window limiters protect auth, contact, and report endpoints; `/api/orders/calculate-quote` reads authoritative product prices from Turso.
