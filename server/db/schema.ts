/**
 * Database Schema Definition for MegaMarket Turso SQLite Database
 *
 * Tables:
 * - users, vendors, reports, email_codes
 * - categories: id, name, slug
 * - products: id, vendor_id, category_id, title, slug, description, price_kes, original_price_kes, stock, is_active, is_featured, created_at, updated_at
 * - product_images: id, product_id, position, mime, data, size_bytes
 */

export const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL COLLATE NOCASE,
    phone TEXT,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('customer', 'vendor', 'admin')),
    email_verified INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS vendors (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    shop_name TEXT NOT NULL,
    description TEXT,
    logo TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'suspended')),
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS reports (
    id TEXT PRIMARY KEY,
    reference_number TEXT UNIQUE NOT NULL,
    report_type TEXT NOT NULL CHECK(report_type IN ('counterfeit', 'wrong_item', 'vendor_behaviour', 'copyright_complaint', 'other')),
    target_id TEXT,
    description TEXT NOT NULL,
    contact_email TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'investigating', 'resolved', 'dismissed')),
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS email_codes (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    purpose TEXT NOT NULL CHECK(purpose IN ('verify', 'login')),
    code_hash TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    used_at TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    vendor_id TEXT NOT NULL,
    category_id TEXT NOT NULL,
    title TEXT NOT NULL,
    slug TEXT NOT NULL,
    description TEXT NOT NULL,
    price_kes INTEGER NOT NULL CHECK(price_kes > 0),
    original_price_kes INTEGER NULL,
    stock INTEGER NOT NULL DEFAULT 0 CHECK(stock >= 0),
    is_active INTEGER NOT NULL DEFAULT 1,
    is_featured INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES categories(id)
  )`,
  `CREATE TABLE IF NOT EXISTS product_images (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL,
    position INTEGER NOT NULL,
    mime TEXT NOT NULL,
    data BLOB NOT NULL,
    size_bytes INTEGER NOT NULL,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)`,
  `CREATE INDEX IF NOT EXISTS idx_vendors_user_id ON vendors(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_reports_ref ON reports(reference_number)`,
  `CREATE INDEX IF NOT EXISTS idx_email_codes_user_purpose ON email_codes(user_id, purpose)`,
  `CREATE INDEX IF NOT EXISTS idx_products_vendor_id ON products(vendor_id)`,
  `CREATE INDEX IF NOT EXISTS idx_products_category_id ON products(category_id)`,
  `CREATE INDEX IF NOT EXISTS idx_products_is_active ON products(is_active)`,
  `CREATE INDEX IF NOT EXISTS idx_product_images_product_pos ON product_images(product_id, position)`
];

export interface DbUser {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  password_hash: string;
  role: 'customer' | 'vendor' | 'admin';
  email_verified: number;
  created_at: string;
}

export interface DbEmailCode {
  id: string;
  user_id: string;
  purpose: 'verify' | 'login';
  code_hash: string;
  expires_at: string;
  attempts: number;
  used_at: string | null;
  created_at: string;
}

export interface DbVendor {
  id: string;
  user_id: string;
  shop_name: string;
  description: string | null;
  logo: string | null;
  status: 'pending' | 'approved' | 'suspended';
  created_at: string;
}

export interface DbReport {
  id: string;
  reference_number: string;
  report_type: 'counterfeit' | 'wrong_item' | 'vendor_behaviour' | 'copyright_complaint' | 'other';
  target_id: string | null;
  description: string;
  contact_email: string;
  status: 'open' | 'investigating' | 'resolved' | 'dismissed';
  created_at: string;
}

export interface DbCategory {
  id: string;
  name: string;
  slug: string;
}

export interface DbProduct {
  id: string;
  vendor_id: string;
  category_id: string;
  title: string;
  slug: string;
  description: string;
  price_kes: number;
  original_price_kes: number | null;
  stock: number;
  is_active: number;
  is_featured: number;
  created_at: string;
  updated_at: string;
}

export interface DbProductWithMeta extends DbProduct {
  vendor_name: string;
  vendor_status: 'pending' | 'approved' | 'suspended';
  category_name: string;
  category_slug: string;
  image_positions: string | null;
}

export interface DbProductImage {
  id: string;
  product_id: string;
  position: number;
  mime: string;
  data: Uint8Array | ArrayBuffer;
  size_bytes: number;
}
