import { Router } from 'express';
import type { Request, Response } from 'express';
import { dbHelpers } from '../db/database.ts';
import type { DbProductWithMeta } from '../db/schema.ts';

export const categoriesRouter = Router();
export const productsRouter = Router();

const CATEGORY_ICON_BY_SLUG: Record<string, string> = {
  'phones-tablets': 'Smartphone',
  'laptops-computers': 'Laptop',
  'african-fashion': 'Shirt',
  groceries: 'Apple',
  'home-living': 'Home',
  'beauty-skincare': 'Sparkles',
};

const SERVABLE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function mapDbProductToApi(row: DbProductWithMeta) {
  const positions = (row.image_positions ? String(row.image_positions).split(',') : [])
    .map((p) => Number(p.trim()))
    .filter((n) => Number.isInteger(n) && n >= 0)
    .sort((a, b) => a - b);

  const images = positions.map((pos) => `/api/products/${encodeURIComponent(String(row.id))}/images/${pos}`);
  const primaryImage = images[0] || '';

  return {
    id: String(row.id),
    vendorId: String(row.vendor_id),
    vendorName: String(row.vendor_name || 'Verified Merchant'),
    categoryId: String(row.category_id),
    categoryName: String(row.category_name || 'General'),
    categorySlug: String(row.category_slug || ''),
    title: String(row.title),
    slug: String(row.slug),
    description: String(row.description || ''),
    price: Number(row.price_kes),
    originalPrice:
      row.original_price_kes !== null && row.original_price_kes !== undefined
        ? Number(row.original_price_kes)
        : undefined,
    stock: Number(row.stock),
    isActive: Number(row.is_active) === 1,
    isFeatured: Number(row.is_featured) === 1,
    image: primaryImage,
    images,
    rating: 5.0,
    reviewCount: 0,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

/**
 * GET /api/categories
 * Publicly returns marketplace categories and active approved product counts.
 */
categoriesRouter.get('/', async (_req: Request, res: Response) => {
  try {
    const rows = await dbHelpers.getAllCategoriesWithCounts();
    const categories = rows.map((row) => ({
      id: String(row.id),
      name: String(row.name),
      slug: String(row.slug),
      icon: CATEGORY_ICON_BY_SLUG[String(row.slug)] || 'Tag',
      image: '',
      itemCount: Number(row.item_count || 0),
    }));

    return res.json({ categories });
  } catch (error: any) {
    console.error('Error loading categories:', error?.message || 'DB error');
    return res.status(500).json({ error: 'Failed to load marketplace categories.' });
  }
});

/**
 * GET /api/products
 * Public storefront listing: strictly active products from approved vendors.
 * Supports q, category, vendorId, minPrice, maxPrice, sort, featured, flash, page, pageSize.
 */
productsRouter.get('/', async (req: Request, res: Response) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : undefined;
    const category = typeof req.query.category === 'string' ? req.query.category.slice(0, 80) : undefined;
    const vendorId = typeof req.query.vendorId === 'string' ? req.query.vendorId.slice(0, 80) : undefined;

    const minPriceRaw = typeof req.query.minPrice === 'string' ? Number(req.query.minPrice) : undefined;
    const maxPriceRaw = typeof req.query.maxPrice === 'string' ? Number(req.query.maxPrice) : undefined;
    const minPrice =
      minPriceRaw !== undefined && Number.isFinite(minPriceRaw) && minPriceRaw >= 0
        ? Math.floor(minPriceRaw)
        : undefined;
    const maxPrice =
      maxPriceRaw !== undefined && Number.isFinite(maxPriceRaw) && maxPriceRaw > 0
        ? Math.floor(maxPriceRaw)
        : undefined;

    const sortRaw = typeof req.query.sort === 'string' ? req.query.sort : 'newest';
    const sort: 'newest' | 'price_asc' | 'price_desc' =
      sortRaw === 'price_asc' || sortRaw === 'price_desc' ? sortRaw : 'newest';

    const featuredOnly = req.query.featured === '1' || req.query.featured === 'true';
    const flashOnly = req.query.flash === '1' || req.query.flash === 'true';

    const pageRaw = Number(req.query.page);
    const page = Number.isInteger(pageRaw) && pageRaw >= 1 ? pageRaw : 1;

    const pageSizeRaw = Number(req.query.pageSize);
    const pageSize =
      Number.isInteger(pageSizeRaw) && pageSizeRaw >= 1 ? Math.min(24, pageSizeRaw) : 24;

    const { rows, total } = await dbHelpers.listPublicProducts({
      q,
      category,
      vendorId,
      minPrice,
      maxPrice,
      sort,
      featuredOnly,
      flashOnly,
      page,
      pageSize,
    });

    const products = rows.map(mapDbProductToApi);
    const hasMore = page * pageSize < total;

    return res.json({
      products,
      total,
      page,
      pageSize,
      hasMore,
    });
  } catch (error: any) {
    console.error('Error listing public products:', error?.message || 'DB error');
    return res.status(500).json({ error: 'Failed to load marketplace products.' });
  }
});

/**
 * GET /api/products/:id/images/:position
 * Serves stored product image bytes from SQLite/Turso with strict MIME & nosniff headers.
 */
productsRouter.get('/:id/images/:position', async (req: Request, res: Response) => {
  try {
    const productId = String(req.params.id || '').trim();
    const posNum = Number(req.params.position);

    if (!productId || !Number.isInteger(posNum) || posNum < 0 || posNum > 3) {
      return res.status(404).type('text/plain').send('Not Found');
    }

    const record = await dbHelpers.findProductImageForServing(productId, posNum);
    if (!record) {
      return res.status(404).type('text/plain').send('Not Found');
    }

    const isPubliclyVisible = record.isActive === 1 && record.vendorStatus === 'approved';
    if (!isPubliclyVisible) {
      const isAdmin = req.user?.role === 'admin';
      const isOwningVendor = Boolean(req.user?.vendorId && req.user.vendorId === record.vendorId);
      if (!isAdmin && !isOwningVendor) {
        return res.status(404).type('text/plain').send('Not Found');
      }
    }

    const rawData: unknown = record.image.data;
    const buffer =
      rawData instanceof Uint8Array || Buffer.isBuffer(rawData)
        ? Buffer.from(rawData)
        : rawData instanceof ArrayBuffer
        ? Buffer.from(new Uint8Array(rawData))
        : typeof rawData === 'string'
        ? Buffer.from(rawData, 'base64')
        : Buffer.alloc(0);

    if (buffer.length === 0) {
      return res.status(404).type('text/plain').send('Not Found');
    }

    const safeMime = SERVABLE_MIMES.has(record.image.mime)
      ? record.image.mime
      : 'application/octet-stream';

    res.setHeader('Content-Type', safeMime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Cache-Control',
      isPubliclyVisible ? 'public, max-age=86400' : 'private, no-store'
    );
    return res.status(200).send(buffer);
  } catch (error: any) {
    console.error('Error serving product image:', error?.message || 'DB error');
    return res.status(500).type('text/plain').send('Error loading image');
  }
});

/**
 * GET /api/products/:id
 * Single public product detail (only active products from approved vendors).
 */
productsRouter.get('/:id', async (req: Request, res: Response) => {
  try {
    const productId = String(req.params.id || '').trim();
    if (!productId) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    const row = await dbHelpers.findPublicProductById(productId);
    if (!row) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    return res.json({ product: mapDbProductToApi(row) });
  } catch (error: any) {
    console.error('Error loading product:', error?.message || 'DB error');
    return res.status(500).json({ error: 'Failed to load product.' });
  }
});
