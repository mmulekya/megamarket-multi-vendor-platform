import { createClient } from '@libsql/client/web';
import type { Client, InValue } from '@libsql/client/web';
import dotenv from 'dotenv';
import { SCHEMA_STATEMENTS } from './schema.ts';
import type {
  DbUser,
  DbVendor,
  DbReport,
  DbEmailCode,
  DbCategory,
  DbProduct,
  DbProductWithMeta,
  DbProductImage,
} from './schema.ts';

dotenv.config();

/**
 * Initialize connection to hosted Turso database.
 */
export let dbConfigProblem: string | null = null;

function initializeTursoClient(): Client {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim();

  if (!url || !authToken) {
    const missing = [!url ? 'TURSO_DATABASE_URL' : '', !authToken ? 'TURSO_AUTH_TOKEN' : ''].filter(Boolean).join(' and ');
    dbConfigProblem = `Missing required environment variable: ${missing}`;
    console.error(`Configuration Error: ${dbConfigProblem}. Set it in your Secrets.`);
    return createClient({ url: url || 'libsql://not-configured.invalid', authToken: authToken || 'not-configured' });
  }

  return createClient({ url, authToken });
}

export const db: Client = initializeTursoClient();

function escapeSqlLike(raw: string): string {
  return raw.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

/**
 * Run database schema migrations with CREATE TABLE IF NOT EXISTS on startup.
 */
export async function initDatabaseSchema(): Promise<void> {
  for (const statement of SCHEMA_STATEMENTS) {
    await db.execute(statement);
  }

  // Safely add users.email_verified if migrating an existing users table and mark existing users verified
  const userCols = await db.execute('PRAGMA table_info(users)');
  const hasEmailVerified = userCols.rows.some((row) => String(row.name) === 'email_verified');
  if (!hasEmailVerified) {
    await db.execute('ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0');
    await db.execute('UPDATE users SET email_verified = 1');
  }

  // Safely add optional users.phone column if missing
  const hasPhone = userCols.rows.some((row) => String(row.name) === 'phone');
  if (!hasPhone) {
    await db.execute('ALTER TABLE users ADD COLUMN phone TEXT');
  }

  // Ensure existing Turso reports tables allow 'copyright_complaint' in report_type CHECK constraint
  const tableInfo = await db.execute({
    sql: "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'reports'",
    args: [],
  });
  const createSql = String(tableInfo.rows[0]?.sql || '');
  if (createSql && !createSql.includes('copyright_complaint')) {
    await db.batch(
      [
        `CREATE TABLE IF NOT EXISTS reports_migrated (
          id TEXT PRIMARY KEY,
          reference_number TEXT UNIQUE NOT NULL,
          report_type TEXT NOT NULL CHECK(report_type IN ('counterfeit', 'wrong_item', 'vendor_behaviour', 'copyright_complaint', 'other')),
          target_id TEXT,
          description TEXT NOT NULL,
          contact_email TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'investigating', 'resolved', 'dismissed')),
          created_at TEXT NOT NULL
        )`,
        `INSERT INTO reports_migrated (id, reference_number, report_type, target_id, description, contact_email, status, created_at)
         SELECT id, reference_number, report_type, target_id, description, contact_email, status, created_at FROM reports`,
        `DROP TABLE reports`,
        `ALTER TABLE reports_migrated RENAME TO reports`,
        `CREATE INDEX IF NOT EXISTS idx_reports_ref ON reports(reference_number)`,
      ],
      'write'
    );
  }
}

export interface ProductQueryOptions {
  q?: string;
  category?: string;
  vendorId?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: 'newest' | 'price_asc' | 'price_desc';
  featuredOnly?: boolean;
  flashOnly?: boolean;
  page: number;
  pageSize: number;
}

export interface ProductImageWriteInput {
  id: string;
  position: number;
  mime: string;
  buffer: Buffer;
  sizeBytes: number;
}

/**
 * Async Database Helper Functions (Parameterized queries only)
 */
export const dbHelpers = {
  async findUserByEmail(email: string): Promise<DbUser | null> {
    const result = await db.execute({
      sql: 'SELECT * FROM users WHERE LOWER(email) = LOWER(?)',
      args: [email.trim()],
    });
    if (result.rows.length === 0) return null;
    return result.rows[0] as unknown as DbUser;
  },

  async findUserById(id: string): Promise<DbUser | null> {
    const result = await db.execute({
      sql: 'SELECT * FROM users WHERE id = ?',
      args: [id],
    });
    if (result.rows.length === 0) return null;
    return result.rows[0] as unknown as DbUser;
  },

  async insertUser(user: DbUser): Promise<void> {
    await db.execute({
      sql: 'INSERT OR IGNORE INTO users (id, name, email, phone, password_hash, role, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      args: [
        user.id,
        user.name,
        user.email.toLowerCase().trim(),
        user.phone ?? null,
        user.password_hash,
        user.role,
        user.email_verified ?? 0,
        user.created_at,
      ],
    });
  },

  async markUserEmailVerified(userId: string): Promise<void> {
    await db.execute({
      sql: 'UPDATE users SET email_verified = 1 WHERE id = ?',
      args: [userId],
    });
  },

  async updateUserPhone(userId: string, phone: string): Promise<void> {
    await db.execute({
      sql: 'UPDATE users SET phone = ? WHERE id = ?',
      args: [phone, userId],
    });
  },

  async updateUserPassword(userId: string, passwordHash: string): Promise<void> {
    await db.execute({
      sql: 'UPDATE users SET password_hash = ? WHERE id = ?',
      args: [passwordHash, userId],
    });
  },

  async updateUserEmail(userId: string, email: string): Promise<void> {
    await db.execute({
      sql: 'UPDATE users SET email = ? WHERE id = ?',
      args: [email.toLowerCase().trim(), userId],
    });
  },

  async registerUserAndVendor(user: DbUser, vendor?: DbVendor): Promise<void> {
    if (vendor) {
      await db.batch([
        {
          sql: 'INSERT INTO users (id, name, email, phone, password_hash, role, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          args: [
            user.id,
            user.name,
            user.email.toLowerCase().trim(),
            user.phone ?? null,
            user.password_hash,
            user.role,
            user.email_verified ?? 0,
            user.created_at,
          ],
        },
        {
          sql: 'INSERT INTO vendors (id, user_id, shop_name, description, logo, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
          args: [
            vendor.id,
            vendor.user_id,
            vendor.shop_name,
            vendor.description || null,
            vendor.logo || null,
            vendor.status,
            vendor.created_at,
          ],
        },
      ], 'write');
    } else {
      await this.insertUser(user);
    }
  },

  async findVendorByUserId(userId: string): Promise<DbVendor | null> {
    const result = await db.execute({
      sql: 'SELECT * FROM vendors WHERE user_id = ?',
      args: [userId],
    });
    if (result.rows.length === 0) return null;
    return result.rows[0] as unknown as DbVendor;
  },

  async findVendorById(id: string): Promise<DbVendor | null> {
    const result = await db.execute({
      sql: 'SELECT * FROM vendors WHERE id = ?',
      args: [id],
    });
    if (result.rows.length === 0) return null;
    return result.rows[0] as unknown as DbVendor;
  },

  async insertVendor(vendor: DbVendor): Promise<void> {
    await db.execute({
      sql: 'INSERT OR IGNORE INTO vendors (id, user_id, shop_name, description, logo, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      args: [
        vendor.id,
        vendor.user_id,
        vendor.shop_name,
        vendor.description || null,
        vendor.logo || null,
        vendor.status,
        vendor.created_at,
      ],
    });
  },

  async updateVendorStatus(vendorId: string, status: 'pending' | 'approved' | 'suspended'): Promise<void> {
    await db.execute({
      sql: 'UPDATE vendors SET status = ? WHERE id = ?',
      args: [status, vendorId],
    });
  },

  async updateVendorProfile(
    vendorId: string,
    shopName: string,
    description: string | null,
    logo: string | null
  ): Promise<void> {
    await db.execute({
      sql: 'UPDATE vendors SET shop_name = ?, description = ?, logo = ? WHERE id = ?',
      args: [shopName, description, logo, vendorId],
    });
  },

  async deleteVendor(vendorId: string): Promise<void> {
    await db.execute({
      sql: 'DELETE FROM vendors WHERE id = ?',
      args: [vendorId],
    });
  },

  async getAllUsers(): Promise<
    (Omit<DbUser, 'password_hash'> & {
      vendorId: string | null;
      shopName: string | null;
      vendorStatus: 'pending' | 'approved' | 'suspended' | null;
    })[]
  > {
    const result = await db.execute(`
      SELECT
        u.id,
        u.name,
        u.email,
        u.phone,
        u.role,
        u.email_verified,
        u.created_at,
        v.id AS vendorId,
        v.shop_name AS shopName,
        v.status AS vendorStatus
      FROM users u
      LEFT JOIN vendors v ON v.user_id = u.id
      ORDER BY u.created_at DESC
    `);
    return result.rows as unknown as (Omit<DbUser, 'password_hash'> & {
      vendorId: string | null;
      shopName: string | null;
      vendorStatus: 'pending' | 'approved' | 'suspended' | null;
    })[];
  },

  async deleteUser(userId: string): Promise<void> {
    await db.batch([
      { sql: 'DELETE FROM vendors WHERE user_id = ?', args: [userId] },
      { sql: 'DELETE FROM users WHERE id = ?', args: [userId] },
    ], 'write');
  },

  async getAllVendors(): Promise<(DbVendor & { owner_name?: string; owner_email?: string; owner_phone?: string | null })[]> {
    const result = await db.execute(`
      SELECT v.*, u.name as owner_name, u.email as owner_email, u.phone as owner_phone
      FROM vendors v
      LEFT JOIN users u ON v.user_id = u.id
      ORDER BY v.created_at DESC
    `);
    return result.rows as unknown as (DbVendor & { owner_name?: string; owner_email?: string; owner_phone?: string | null })[];
  },

  async insertReport(report: DbReport): Promise<void> {
    await db.execute({
      sql: `INSERT INTO reports (id, reference_number, report_type, target_id, description, contact_email, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        report.id,
        report.reference_number,
        report.report_type,
        report.target_id || null,
        report.description,
        report.contact_email,
        report.status || 'open',
        report.created_at,
      ],
    });
  },

  async getAllReports(): Promise<DbReport[]> {
    const result = await db.execute('SELECT * FROM reports ORDER BY created_at DESC');
    return result.rows as unknown as DbReport[];
  },

  async updateReportStatus(
    reportId: string,
    status: 'open' | 'investigating' | 'resolved' | 'dismissed'
  ): Promise<void> {
    await db.execute({
      sql: 'UPDATE reports SET status = ? WHERE id = ?',
      args: [status, reportId],
    });
  },

  async createEmailCode(record: DbEmailCode): Promise<void> {
    await db.batch(
      [
        {
          sql: 'UPDATE email_codes SET used_at = ? WHERE user_id = ? AND purpose = ? AND used_at IS NULL',
          args: [record.created_at, record.user_id, record.purpose],
        },
        {
          sql: `INSERT INTO email_codes (id, user_id, purpose, code_hash, expires_at, attempts, used_at, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            record.id,
            record.user_id,
            record.purpose,
            record.code_hash,
            record.expires_at,
            record.attempts,
            record.used_at,
            record.created_at,
          ],
        },
      ],
      'write'
    );
  },

  async findLatestActiveEmailCode(
    userId: string,
    purpose: 'verify' | 'login'
  ): Promise<DbEmailCode | null> {
    const result = await db.execute({
      sql: 'SELECT * FROM email_codes WHERE user_id = ? AND purpose = ? AND used_at IS NULL ORDER BY created_at DESC LIMIT 1',
      args: [userId, purpose],
    });
    if (result.rows.length === 0) return null;
    return result.rows[0] as unknown as DbEmailCode;
  },

  async findLatestEmailCodeByUser(
    userId: string,
    purpose: 'verify' | 'login'
  ): Promise<DbEmailCode | null> {
    const result = await db.execute({
      sql: 'SELECT * FROM email_codes WHERE user_id = ? AND purpose = ? ORDER BY created_at DESC LIMIT 1',
      args: [userId, purpose],
    });
    if (result.rows.length === 0) return null;
    return result.rows[0] as unknown as DbEmailCode;
  },

  async incrementEmailCodeAttempt(
    codeId: string,
    newAttempts: number,
    invalidateAt?: string
  ): Promise<void> {
    if (invalidateAt) {
      await db.execute({
        sql: 'UPDATE email_codes SET attempts = ?, used_at = ? WHERE id = ?',
        args: [newAttempts, invalidateAt, codeId],
      });
    } else {
      await db.execute({
        sql: 'UPDATE email_codes SET attempts = ? WHERE id = ?',
        args: [newAttempts, codeId],
      });
    }
  },

  async invalidateEmailCode(codeId: string, usedAt: string): Promise<void> {
    await db.execute({
      sql: 'UPDATE email_codes SET used_at = ? WHERE id = ?',
      args: [usedAt, codeId],
    });
  },

  async markEmailCodeUsedAndVerifyUser(
    codeId: string,
    userId: string,
    usedAt: string
  ): Promise<void> {
    await db.batch(
      [
        {
          sql: 'UPDATE email_codes SET used_at = ? WHERE id = ?',
          args: [usedAt, codeId],
        },
        {
          sql: 'UPDATE users SET email_verified = 1 WHERE id = ?',
          args: [userId],
        },
      ],
      'write'
    );
  },

  // --- Categories ---
  async insertCategory(cat: DbCategory): Promise<void> {
    await db.execute({
      sql: 'INSERT OR IGNORE INTO categories (id, name, slug) VALUES (?, ?, ?)',
      args: [cat.id, cat.name, cat.slug],
    });
  },

  async getAllCategoriesWithCounts(): Promise<Array<DbCategory & { item_count: number }>> {
    const result = await db.execute(`
      SELECT
        c.id,
        c.name,
        c.slug,
        COUNT(CASE WHEN p.is_active = 1 AND v.status = 'approved' THEN 1 END) AS item_count
      FROM categories c
      LEFT JOIN products p ON p.category_id = c.id
      LEFT JOIN vendors v ON p.vendor_id = v.id
      GROUP BY c.id, c.name, c.slug
      ORDER BY c.id ASC
    `);
    return result.rows as unknown as Array<DbCategory & { item_count: number }>;
  },

  async findCategoryByIdOrSlug(idOrSlug: string): Promise<DbCategory | null> {
    const result = await db.execute({
      sql: 'SELECT id, name, slug FROM categories WHERE id = ? OR slug = ? LIMIT 1',
      args: [idOrSlug, idOrSlug],
    });
    if (result.rows.length === 0) return null;
    return result.rows[0] as unknown as DbCategory;
  },

  // --- Products & Images ---
  async countProducts(): Promise<number> {
    const result = await db.execute('SELECT COUNT(*) AS cnt FROM products');
    return Number(result.rows[0]?.cnt || 0);
  },

  async findApprovedVendor(): Promise<DbVendor | null> {
    const result = await db.execute(
      "SELECT * FROM vendors WHERE status = 'approved' ORDER BY created_at ASC LIMIT 1"
    );
    if (result.rows.length === 0) return null;
    return result.rows[0] as unknown as DbVendor;
  },

  async listPublicProducts(opts: ProductQueryOptions): Promise<{ rows: DbProductWithMeta[]; total: number }> {
    const conditions: string[] = ['p.is_active = 1', "v.status = 'approved'"];
    const args: InValue[] = [];

    if (opts.q && opts.q.trim()) {
      const pattern = `%${escapeSqlLike(opts.q.trim().toLowerCase())}%`;
      conditions.push(
        "(LOWER(p.title) LIKE ? ESCAPE '\\' OR LOWER(p.description) LIKE ? ESCAPE '\\' OR LOWER(c.name) LIKE ? ESCAPE '\\' OR LOWER(v.shop_name) LIKE ? ESCAPE '\\')"
      );
      args.push(pattern, pattern, pattern, pattern);
    }

    if (opts.category && opts.category.trim()) {
      conditions.push('(c.slug = ? OR c.id = ?)');
      args.push(opts.category.trim(), opts.category.trim());
    }

    if (opts.vendorId && opts.vendorId.trim()) {
      conditions.push('p.vendor_id = ?');
      args.push(opts.vendorId.trim());
    }

    if (typeof opts.minPrice === 'number' && Number.isFinite(opts.minPrice) && opts.minPrice > 0) {
      conditions.push('p.price_kes >= ?');
      args.push(Math.floor(opts.minPrice));
    }

    if (typeof opts.maxPrice === 'number' && Number.isFinite(opts.maxPrice) && opts.maxPrice > 0) {
      conditions.push('p.price_kes <= ?');
      args.push(Math.floor(opts.maxPrice));
    }

    if (opts.featuredOnly) {
      conditions.push('p.is_featured = 1');
    }

    if (opts.flashOnly) {
      conditions.push('p.original_price_kes IS NOT NULL AND p.original_price_kes > p.price_kes');
    }

    const whereClause = conditions.join(' AND ');

    const countResult = await db.execute({
      sql: `
        SELECT COUNT(*) AS total
        FROM products p
        INNER JOIN vendors v ON p.vendor_id = v.id
        INNER JOIN categories c ON p.category_id = c.id
        WHERE ${whereClause}
      `,
      args,
    });
    const total = Number(countResult.rows[0]?.total || 0);

    let orderClause = 'p.created_at DESC';
    if (opts.sort === 'price_asc') {
      orderClause = 'p.price_kes ASC, p.created_at DESC';
    } else if (opts.sort === 'price_desc') {
      orderClause = 'p.price_kes DESC, p.created_at DESC';
    }

    const offset = (opts.page - 1) * opts.pageSize;

    const rowsResult = await db.execute({
      sql: `
        SELECT
          p.*,
          v.shop_name AS vendor_name,
          v.status AS vendor_status,
          c.name AS category_name,
          c.slug AS category_slug,
          (
            SELECT GROUP_CONCAT(pi.position)
            FROM (
              SELECT position FROM product_images WHERE product_id = p.id ORDER BY position ASC
            ) pi
          ) AS image_positions
        FROM products p
        INNER JOIN vendors v ON p.vendor_id = v.id
        INNER JOIN categories c ON p.category_id = c.id
        WHERE ${whereClause}
        ORDER BY ${orderClause}
        LIMIT ? OFFSET ?
      `,
      args: [...args, opts.pageSize, offset],
    });

    return {
      rows: rowsResult.rows as unknown as DbProductWithMeta[],
      total,
    };
  },

  async findPublicProductById(productId: string): Promise<DbProductWithMeta | null> {
    const result = await db.execute({
      sql: `
        SELECT
          p.*,
          v.shop_name AS vendor_name,
          v.status AS vendor_status,
          c.name AS category_name,
          c.slug AS category_slug,
          (
            SELECT GROUP_CONCAT(pi.position)
            FROM (
              SELECT position FROM product_images WHERE product_id = p.id ORDER BY position ASC
            ) pi
          ) AS image_positions
        FROM products p
        INNER JOIN vendors v ON p.vendor_id = v.id
        INNER JOIN categories c ON p.category_id = c.id
        WHERE p.id = ? AND p.is_active = 1 AND v.status = 'approved'
        LIMIT 1
      `,
      args: [productId],
    });
    if (result.rows.length === 0) return null;
    return result.rows[0] as unknown as DbProductWithMeta;
  },

  async findProductByIdForQuote(productId: string): Promise<DbProduct | null> {
    const result = await db.execute({
      sql: `
        SELECT p.*
        FROM products p
        INNER JOIN vendors v ON p.vendor_id = v.id
        WHERE p.id = ? AND p.is_active = 1 AND v.status = 'approved'
        LIMIT 1
      `,
      args: [productId],
    });
    if (result.rows.length === 0) return null;
    return result.rows[0] as unknown as DbProduct;
  },

  async findProductImageForServing(
    productId: string,
    position: number
  ): Promise<{
    image: DbProductImage;
    vendorId: string;
    vendorStatus: string;
    isActive: number;
  } | null> {
    const result = await db.execute({
      sql: `
        SELECT
          pi.id,
          pi.product_id,
          pi.position,
          pi.mime,
          pi.data,
          pi.size_bytes,
          p.vendor_id,
          p.is_active,
          v.status AS vendor_status
        FROM product_images pi
        INNER JOIN products p ON pi.product_id = p.id
        INNER JOIN vendors v ON p.vendor_id = v.id
        WHERE pi.product_id = ? AND pi.position = ?
        LIMIT 1
      `,
      args: [productId, position],
    });
    if (result.rows.length === 0) return null;
    const row = result.rows[0] as any;
    return {
      image: {
        id: String(row.id),
        product_id: String(row.product_id),
        position: Number(row.position),
        mime: String(row.mime),
        data: row.data,
        size_bytes: Number(row.size_bytes),
      },
      vendorId: String(row.vendor_id),
      vendorStatus: String(row.vendor_status),
      isActive: Number(row.is_active),
    };
  },

  async listVendorProducts(vendorId: string): Promise<DbProductWithMeta[]> {
    const result = await db.execute({
      sql: `
        SELECT
          p.*,
          v.shop_name AS vendor_name,
          v.status AS vendor_status,
          c.name AS category_name,
          c.slug AS category_slug,
          (
            SELECT GROUP_CONCAT(pi.position)
            FROM (
              SELECT position FROM product_images WHERE product_id = p.id ORDER BY position ASC
            ) pi
          ) AS image_positions
        FROM products p
        INNER JOIN vendors v ON p.vendor_id = v.id
        INNER JOIN categories c ON p.category_id = c.id
        WHERE p.vendor_id = ?
        ORDER BY p.created_at DESC
      `,
      args: [vendorId],
    });
    return result.rows as unknown as DbProductWithMeta[];
  },

  async findVendorProductById(productId: string, vendorId: string): Promise<DbProductWithMeta | null> {
    const result = await db.execute({
      sql: `
        SELECT
          p.*,
          v.shop_name AS vendor_name,
          v.status AS vendor_status,
          c.name AS category_name,
          c.slug AS category_slug,
          (
            SELECT GROUP_CONCAT(pi.position)
            FROM (
              SELECT position FROM product_images WHERE product_id = p.id ORDER BY position ASC
            ) pi
          ) AS image_positions
        FROM products p
        INNER JOIN vendors v ON p.vendor_id = v.id
        INNER JOIN categories c ON p.category_id = c.id
        WHERE p.id = ? AND p.vendor_id = ?
        LIMIT 1
      `,
      args: [productId, vendorId],
    });
    if (result.rows.length === 0) return null;
    return result.rows[0] as unknown as DbProductWithMeta;
  },

  async getProductImagesRaw(productId: string): Promise<DbProductImage[]> {
    const result = await db.execute({
      sql: 'SELECT * FROM product_images WHERE product_id = ? ORDER BY position ASC',
      args: [productId],
    });
    return result.rows as unknown as DbProductImage[];
  },

  async createProductWithImages(product: DbProduct, images: ProductImageWriteInput[]): Promise<void> {
    const statements: Array<{ sql: string; args: InValue[] }> = [
      {
        sql: `INSERT INTO products (
                id, vendor_id, category_id, title, slug, description,
                price_kes, original_price_kes, stock, is_active, is_featured, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          product.id,
          product.vendor_id,
          product.category_id,
          product.title,
          product.slug,
          product.description,
          product.price_kes,
          product.original_price_kes,
          product.stock,
          product.is_active,
          product.is_featured,
          product.created_at,
          product.updated_at,
        ],
      },
      ...images.map((img) => ({
        sql: `INSERT INTO product_images (id, product_id, position, mime, data, size_bytes)
              VALUES (?, ?, ?, ?, ?, ?)`,
        args: [img.id, product.id, img.position, img.mime, new Uint8Array(img.buffer), img.sizeBytes] as InValue[],
      })),
    ];

    await db.batch(statements, 'write');
  },

  async updateVendorProductWithImages(
    productId: string,
    vendorId: string,
    updates: {
      category_id: string;
      title: string;
      slug: string;
      description: string;
      price_kes: number;
      original_price_kes: number | null;
      stock: number;
      is_active: number;
      is_featured: number;
      updated_at: string;
    },
    newImages?: ProductImageWriteInput[]
  ): Promise<boolean> {
    const existing = await this.findVendorProductById(productId, vendorId);
    if (!existing) return false;

    const statements: Array<{ sql: string; args: InValue[] }> = [
      {
        sql: `UPDATE products
              SET category_id = ?, title = ?, slug = ?, description = ?,
                  price_kes = ?, original_price_kes = ?, stock = ?,
                  is_active = ?, is_featured = ?, updated_at = ?
              WHERE id = ? AND vendor_id = ?`,
        args: [
          updates.category_id,
          updates.title,
          updates.slug,
          updates.description,
          updates.price_kes,
          updates.original_price_kes,
          updates.stock,
          updates.is_active,
          updates.is_featured,
          updates.updated_at,
          productId,
          vendorId,
        ],
      },
    ];

    if (newImages && newImages.length > 0) {
      statements.push({
        sql: 'DELETE FROM product_images WHERE product_id = ?',
        args: [productId],
      });
      for (const img of newImages) {
        statements.push({
          sql: `INSERT INTO product_images (id, product_id, position, mime, data, size_bytes)
                VALUES (?, ?, ?, ?, ?, ?)`,
          args: [img.id, productId, img.position, img.mime, new Uint8Array(img.buffer), img.sizeBytes],
        });
      }
    }

    await db.batch(statements, 'write');
    return true;
  },

  async setVendorProductActive(
    productId: string,
    vendorId: string,
    isActive: boolean,
    updatedAt: string
  ): Promise<boolean> {
    const result = await db.execute({
      sql: 'UPDATE products SET is_active = ?, updated_at = ? WHERE id = ? AND vendor_id = ?',
      args: [isActive ? 1 : 0, updatedAt, productId, vendorId],
    });
    return (result.rowsAffected || 0) > 0;
  },

  async deleteVendorProduct(productId: string, vendorId: string): Promise<boolean> {
    const existing = await this.findVendorProductById(productId, vendorId);
    if (!existing) return false;

    await db.batch(
      [
        { sql: 'DELETE FROM product_images WHERE product_id = ?', args: [productId] },
        { sql: 'DELETE FROM products WHERE id = ? AND vendor_id = ?', args: [productId, vendorId] },
      ],
      'write'
    );
    return true;
  },
};
