import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';

// Database & Seed
import { seedDatabase } from './server/db/index.ts';

// Middlewares
import { authenticateSession, sessionSecretProblem } from './server/middleware/auth.ts';
import { dbConfigProblem } from './server/db/database.ts';
import { generalApiRateLimiter } from './server/middleware/rateLimiter.ts';

// Modular Route Handlers
import { authRouter } from './server/routes/auth.ts';
import { adminRouter } from './server/routes/admin.ts';
import { vendorRouter } from './server/routes/vendor.ts';
import { ordersRouter } from './server/routes/orders.ts';
import { geminiRouter } from './server/routes/gemini.ts';
import { contactRouter } from './server/routes/contact.ts';
import { securityRouter } from './server/routes/security.ts';
import { reportsRouter } from './server/routes/reports.ts';
import { ratesRouter } from './server/routes/rates.ts';
import { categoriesRouter, productsRouter } from './server/routes/products.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Startup state. The server starts listening immediately (so Cloud Run sees a healthy container),
// then prepares the database in the background. While not "ready", /api answers 503.
let appState: 'starting' | 'ready' | 'error' = 'starting';

// 1. Trust proxy for accurate IP rate-limiting behind reverse proxies (Cloud Run)
app.set('trust proxy', 1);

// 2. Disable X-Powered-By header
app.disable('x-powered-by');

// 3. Security Headers via Helmet
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: isProduction ? ["'self'"] : ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'https:'],
        fontSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        // Allow this app to be framed only by itself and the AI Studio preview (override with FRAME_ANCESTORS, space-separated)
        frameAncestors: (process.env.FRAME_ANCESTORS
          ? process.env.FRAME_ANCESTORS.split(/\s+/).filter(Boolean)
          : ["'self'", 'https://aistudio.google.com', 'https://*.google.com', 'https://*.googleusercontent.com', 'https://*.usercontent.goog']),
      },
    },
    // X-Frame-Options would override the frame-ancestors list above, so it is disabled (CSP frame-ancestors replaces it)
    xFrameOptions: false,
    xContentTypeOptions: true,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
      preload: true,
    },
    xPoweredBy: false,
  })
);

// 4. File Exposure Prevention: Return a real 404 for dotfiles, source files, or internal dirs
const BLOCKED_EXTENSIONS = ['.env', '.map', '.ts', '.sqlite'];
const BLOCKED_PREFIXES = ['/server', '/src', '/node_modules', '/.git'];

// Production only: in development Vite must be able to serve /src, /node_modules and dot paths, or the preview stays black.
if (isProduction) app.use((req: Request, res: Response, next: NextFunction) => {
  const urlPath = req.path;
  const segments = urlPath.split('/').filter(Boolean);
  const hasDotSegment = segments.some((s) => s.startsWith('.'));
  const hasBlockedExt = BLOCKED_EXTENSIONS.some((ext) => urlPath.toLowerCase().endsWith(ext));
  const hasBlockedPrefix = BLOCKED_PREFIXES.some(
    (prefix) => urlPath.startsWith(prefix) || urlPath.startsWith(`/${prefix}`)
  );

  if (hasDotSegment || hasBlockedExt || hasBlockedPrefix) {
    return res.status(404).type('text/plain').send('Not Found');
  }
  next();
});

// 5. Body Parsing with strict size limits (3mb for vendor image uploads, 100kb everywhere else)
app.use('/api/vendor/products', express.json({ limit: '3mb' }));
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));
app.use(cookieParser());

// 6. CSRF and Origin Protection: Verify Origin / Referer matches app's own host for mutating requests
app.use((req: Request, res: Response, next: NextFunction) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }

  const host = req.get('host');
  const origin = req.headers.origin;
  const referer = req.headers.referer;

  if (!origin && !referer) {
    return res.status(403).json({ error: 'Forbidden: Missing Origin or Referer header.' });
  }

  let sourceHost: string | null = null;
  if (origin) {
    try {
      sourceHost = new URL(origin).host;
    } catch {
      return res.status(403).json({ error: 'Forbidden: Invalid Origin header.' });
    }
  } else if (referer) {
    try {
      sourceHost = new URL(referer).host;
    } catch {
      return res.status(403).json({ error: 'Forbidden: Invalid Referer header.' });
    }
  }

  // Hosts this app may legitimately be served from: the Host header, the host forwarded by a proxy
  // (Cloud Run / AI Studio preview), and any extra hosts listed in ALLOWED_ORIGINS (comma separated).
  const forwardedHost = (req.get('x-forwarded-host') || '').split(',')[0].trim();
  const extraHosts = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)
    .map((o) => {
      try {
        return new URL(o.includes('://') ? o : `https://${o}`).host.toLowerCase();
      } catch {
        return '';
      }
    });
  const allowedHosts = [host, forwardedHost, ...extraHosts]
    .filter((h): h is string => Boolean(h))
    .map((h) => h.toLowerCase());

  if (!sourceHost || !allowedHosts.includes(sourceHost.toLowerCase())) {
    return res.status(403).json({ error: 'Forbidden: Cross-origin request rejected.' });
  }

  next();
});

// 6b. Readiness gate: no API request touches the database until startup finished successfully
app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  if (req.path === '/health') {
    return res.status(appState === 'error' ? 503 : 200).json({ status: appState });
  }
  if (appState !== 'ready') {
    return res.status(503).json({
      error: appState === 'starting'
        ? 'The server is starting up. Please try again in a moment.'
        : 'The server is not configured correctly. Please try again later.',
    });
  }
  next();
});

// 7. General API Rate Limiting (300 requests per 15 minutes per IP)
app.use('/api', generalApiRateLimiter);

// 8. Authenticate session from HTTP-Only cookie or Authorization header on every request
app.use(authenticateSession);

// 9. Mount Modular API Routes
app.use('/api/auth', authRouter);
app.use('/api/admin', adminRouter);
app.use('/api/vendor', vendorRouter);
app.use('/api/orders', ordersRouter);
app.use('/api/gemini', geminiRouter);
app.use('/api/contact', contactRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/security', securityRouter);
app.use('/api/system', securityRouter);
app.use('/api/rates', ratesRouter);
app.use('/api/categories', categoriesRouter);
app.use('/api/products', productsRouter);

// 10. Frontend Serving: In production serve ONLY the dist folder with real 404 handling
if (!isProduction) {
  const { createServer: createViteServer } = await import('vite');
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'spa',
  });
  app.use(vite.middlewares);
} else {
  const distPath = path.resolve(__dirname, 'dist');
  app.use(express.static(distPath, { index: false }));
  app.get('*', (_req: Request, res: Response) => {
    res.sendFile(path.resolve(distPath, 'index.html'));
  });
}

// 11. Global Error Handler: Returns generic message without exposing stack traces
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  // Never log sensitive data (passwords, tokens, cookies, secrets)
  console.error('Unhandled server error:', err?.message || 'Server error');
  return res.status(err?.status || 500).json({
    error: 'An internal server error occurred. Please try again later.',
  });
});

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Prepares the database (tables + seed accounts) after the server is already listening
async function initializeInBackground(): Promise<void> {
  const problems: string[] = [];
  if (isProduction && sessionSecretProblem) problems.push('SESSION_SECRET must be at least 32 characters');
  if (dbConfigProblem) problems.push(dbConfigProblem);
  if (problems.length > 0) {
    appState = 'error';
    console.error(`Startup blocked by configuration: ${problems.join('; ')}. The API stays disabled (503) until this is fixed in Secrets and the app is restarted.`);
    return;
  }

  const maxAttempts = 5;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await seedDatabase(); // creates tables if missing, then ensures admin, demo vendor and demo customer
      appState = 'ready';
      console.log('Hosted Turso database connected; security hardening active.');
      return;
    } catch (error) {
      console.error(`Database setup failed (attempt ${attempt} of ${maxAttempts}):`, error instanceof Error ? error.message : 'unknown error');
      if (attempt < maxAttempts) await sleep(attempt * 3000);
    }
  }
  appState = 'error';
  console.error('Could not connect to or set up the Turso database. Check that TURSO_DATABASE_URL starts with libsql:// and that TURSO_AUTH_TOKEN is complete and not expired. The API stays disabled (503).');
}

function startServer(): void {
  // Listen FIRST so the platform's health check passes, then prepare the database
  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `MegaMarket Server running on port ${PORT} (mode: ${isProduction ? 'production' : 'development'})`
    );
    void initializeInBackground();
  });
}

startServer();
