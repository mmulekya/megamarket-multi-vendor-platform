import { Router } from 'express';
import type { Request, Response } from 'express';
import { randomBytes } from 'node:crypto';
import { dbHelpers } from '../db/database.ts';
import { requireAuth, requireRole, requireApprovedVendor } from '../middleware/auth.ts';
import {
  MAX_PRODUCT_IMAGES,
  parseAndValidateUploadedImage,
} from '../utils/imageValidation.ts';
import type { ProductImageWriteInput } from '../db/database.ts';
import { mapDbProductToApi } from './products.ts';

export const vendorRouter = Router();

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function containsHtmlTags(str: string): boolean {
  return /<\/?[a-z][^>]*>/i.test(str);
}

function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70);
  return base || 'product';
}

function toBuffer(rawData: unknown): Buffer {
  if (rawData instanceof Uint8Array || Buffer.isBuffer(rawData)) {
    return Buffer.from(rawData);
  }
  if (rawData instanceof ArrayBuffer) {
    return Buffer.from(new Uint8Array(rawData));
  }
  if (typeof rawData === 'string') {
    return Buffer.from(rawData, 'base64');
  }
  return Buffer.alloc(0);
}

// Protect all vendor routes with requireAuth
vendorRouter.use(requireAuth);

/**
 * GET /api/vendor/profile
 * Get logged-in vendor profile. Scoped strictly to req.user.vendorId from verified session.
 */
vendorRouter.get('/profile', requireRole('vendor', 'admin'), async (req: Request, res: Response) => {
  try {
    const sessionVendorId = req.user?.vendorId;
    if (!sessionVendorId) {
      return res.status(404).json({ error: 'Vendor profile not found.' });
    }

    const vendor = await dbHelpers.findVendorById(sessionVendorId);
    if (!vendor) {
      return res.status(404).json({ error: 'Vendor profile not found.' });
    }

    return res.json({ vendor });
  } catch (error: any) {
    console.error('Error fetching vendor profile:', error?.message || 'DB error');
    return res.status(500).json({ error: 'Failed to retrieve vendor profile.' });
  }
});

/**
 * PATCH /api/vendor/profile
 * Update logged-in vendor profile. Scoped strictly to req.user.vendorId from session.
 */
vendorRouter.patch('/profile', requireRole('vendor', 'admin'), async (req: Request, res: Response) => {
  try {
    const sessionVendorId = req.user?.vendorId;
    if (!sessionVendorId) {
      return res.status(404).json({ error: 'Vendor store not found.' });
    }

    const vendor = await dbHelpers.findVendorById(sessionVendorId);
    if (!vendor) {
      return res.status(404).json({ error: 'Vendor store not found.' });
    }

    const { shopName, description } = req.body;

    const newShopName =
      typeof shopName === 'string' && shopName.trim()
        ? escapeHtml(shopName.trim().slice(0, 100))
        : vendor.shop_name;

    const newDescription =
      typeof description === 'string'
        ? escapeHtml(description.trim().slice(0, 500))
        : vendor.description;

    await dbHelpers.updateVendorProfile(
      sessionVendorId,
      newShopName,
      newDescription,
      vendor.logo || ''
    );

    return res.json({
      success: true,
      message: 'Vendor profile updated successfully.',
      vendor: {
        ...vendor,
        shop_name: newShopName,
        description: newDescription,
        logo: vendor.logo || '',
      },
    });
  } catch (error: any) {
    console.error('Error updating vendor profile:', error?.message || 'DB error');
    return res.status(500).json({ error: 'Failed to update vendor profile.' });
  }
});

/**
 * GET /api/vendor/products
 * List strictly this approved vendor's products (active and inactive).
 */
vendorRouter.get(
  '/products',
  requireRole('vendor'),
  requireApprovedVendor,
  async (req: Request, res: Response) => {
    try {
      const sessionVendorId = req.user?.vendorId;
      if (!sessionVendorId) {
        return res.status(403).json({ error: 'No vendor store associated with this account.' });
      }

      const rows = await dbHelpers.listVendorProducts(sessionVendorId);
      return res.json({
        products: rows.map(mapDbProductToApi),
      });
    } catch (error: any) {
      console.error('Error listing vendor products:', error?.message || 'DB error');
      return res.status(500).json({ error: 'Failed to load vendor products.' });
    }
  }
);

/**
 * POST /api/vendor/products
 * Create a new product with 1 to 4 verified binary images (max 400 KB each) stored in DB.
 */
vendorRouter.post(
  '/products',
  requireRole('vendor'),
  requireApprovedVendor,
  async (req: Request, res: Response) => {
    try {
      const sessionVendorId = req.user?.vendorId;
      if (!sessionVendorId) {
        return res.status(403).json({ error: 'No vendor store associated with this account.' });
      }

      const {
        title,
        description,
        price,
        originalPrice,
        stock,
        categoryId,
        isActive,
        isFeatured,
        images,
      } = req.body;

      if (typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 120) {
        return res.status(400).json({
          error: 'Product title must be between 3 and 120 characters.',
        });
      }
      if (containsHtmlTags(title)) {
        return res.status(400).json({ error: 'Product title cannot contain HTML tags.' });
      }

      const cleanDesc = typeof description === 'string' ? description.trim() : '';
      if (cleanDesc.length > 2000) {
        return res.status(400).json({
          error: 'Product description cannot exceed 2000 characters.',
        });
      }
      if (containsHtmlTags(cleanDesc)) {
        return res.status(400).json({ error: 'Product description cannot contain HTML tags.' });
      }

      const parsedPrice = Number(price);
      if (!Number.isInteger(parsedPrice) || parsedPrice <= 0 || parsedPrice > 100_000_000) {
        return res.status(400).json({
          error: 'Price must be a positive whole number in KES.',
        });
      }

      let parsedOriginalPrice: number | null = null;
      if (originalPrice !== undefined && originalPrice !== null && originalPrice !== '') {
        const orig = Number(originalPrice);
        if (!Number.isInteger(orig) || orig <= 0 || orig > 100_000_000) {
          return res.status(400).json({
            error: 'Original price must be a positive whole number in KES.',
          });
        }
        parsedOriginalPrice = orig > parsedPrice ? orig : null;
      }

      const parsedStock = Number(stock);
      if (!Number.isInteger(parsedStock) || parsedStock < 0 || parsedStock > 100_000) {
        return res.status(400).json({
          error: 'Stock must be a whole number of 0 or more.',
        });
      }

      if (typeof categoryId !== 'string' || !categoryId.trim()) {
        return res.status(400).json({ error: 'A valid category is required.' });
      }
      const category = await dbHelpers.findCategoryByIdOrSlug(categoryId.trim());
      if (!category) {
        return res.status(400).json({ error: 'Selected category does not exist.' });
      }

      if (!Array.isArray(images) || images.length < 1 || images.length > MAX_PRODUCT_IMAGES) {
        return res.status(400).json({
          error: `Please upload between 1 and ${MAX_PRODUCT_IMAGES} product images (JPEG, PNG, or WebP up to 400 KB each).`,
        });
      }

      const productId = `prod_${Date.now()}_${randomBytes(3).toString('hex')}`;
      const imageRows: ProductImageWriteInput[] = [];

      for (let idx = 0; idx < images.length; idx++) {
        const entry = images[idx];
        const rawPayload =
          typeof entry === 'string'
            ? entry
            : entry && typeof entry.dataUrl === 'string'
            ? entry.dataUrl
            : '';
        const checked = parseAndValidateUploadedImage(rawPayload);
        if (!checked.ok) {
          return res.status(400).json({ error: `Image ${idx + 1}: ${checked.error}` });
        }
        imageRows.push({
          id: `pimg_${productId}_${idx}_${randomBytes(2).toString('hex')}`,
          position: idx,
          mime: checked.mime,
          buffer: checked.buffer,
          sizeBytes: checked.sizeBytes,
        });
      }

      const now = new Date().toISOString();
      const cleanTitle = title.trim();

      await dbHelpers.createProductWithImages(
        {
          id: productId,
          vendor_id: sessionVendorId,
          category_id: category.id,
          title: cleanTitle,
          slug: `${slugifyTitle(cleanTitle)}-${productId.slice(-6)}`,
          description: cleanDesc,
          price_kes: parsedPrice,
          original_price_kes: parsedOriginalPrice,
          stock: parsedStock,
          is_active: isActive === false ? 0 : 1,
          is_featured: isFeatured === true ? 1 : 0,
          created_at: now,
          updated_at: now,
        },
        imageRows
      );

      const created = await dbHelpers.findVendorProductById(productId, sessionVendorId);
      return res.status(201).json({
        success: true,
        message: 'Product added to your store catalog.',
        product: created ? mapDbProductToApi(created) : null,
      });
    } catch (error: any) {
      console.error('Error creating vendor product:', error?.message || 'DB error');
      return res.status(500).json({ error: 'Failed to save product.' });
    }
  }
);

/**
 * PUT /api/vendor/products/:id
 * Update an existing product owned by this approved vendor. Returns 404 if owned by another vendor.
 */
vendorRouter.put(
  '/products/:id',
  requireRole('vendor'),
  requireApprovedVendor,
  async (req: Request, res: Response) => {
    try {
      const sessionVendorId = req.user?.vendorId;
      const productId = String(req.params.id || '').trim();
      if (!sessionVendorId || !productId) {
        return res.status(404).json({ error: 'Product not found.' });
      }

      const existingProduct = await dbHelpers.findVendorProductById(productId, sessionVendorId);
      if (!existingProduct) {
        return res.status(404).json({ error: 'Product not found.' });
      }

      const {
        title,
        description,
        price,
        originalPrice,
        stock,
        categoryId,
        isActive,
        isFeatured,
        images,
      } = req.body;

      if (typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 120) {
        return res.status(400).json({
          error: 'Product title must be between 3 and 120 characters.',
        });
      }
      if (containsHtmlTags(title)) {
        return res.status(400).json({ error: 'Product title cannot contain HTML tags.' });
      }

      const cleanDesc = typeof description === 'string' ? description.trim() : '';
      if (cleanDesc.length > 2000) {
        return res.status(400).json({
          error: 'Product description cannot exceed 2000 characters.',
        });
      }
      if (containsHtmlTags(cleanDesc)) {
        return res.status(400).json({ error: 'Product description cannot contain HTML tags.' });
      }

      const parsedPrice = Number(price);
      if (!Number.isInteger(parsedPrice) || parsedPrice <= 0 || parsedPrice > 100_000_000) {
        return res.status(400).json({
          error: 'Price must be a positive whole number in KES.',
        });
      }

      let parsedOriginalPrice: number | null = null;
      if (originalPrice !== undefined && originalPrice !== null && originalPrice !== '') {
        const orig = Number(originalPrice);
        if (!Number.isInteger(orig) || orig <= 0 || orig > 100_000_000) {
          return res.status(400).json({
            error: 'Original price must be a positive whole number in KES.',
          });
        }
        parsedOriginalPrice = orig > parsedPrice ? orig : null;
      }

      const parsedStock = Number(stock);
      if (!Number.isInteger(parsedStock) || parsedStock < 0 || parsedStock > 100_000) {
        return res.status(400).json({
          error: 'Stock must be a whole number of 0 or more.',
        });
      }

      if (typeof categoryId !== 'string' || !categoryId.trim()) {
        return res.status(400).json({ error: 'A valid category is required.' });
      }
      const category = await dbHelpers.findCategoryByIdOrSlug(categoryId.trim());
      if (!category) {
        return res.status(400).json({ error: 'Selected category does not exist.' });
      }

      let replacementImages: ProductImageWriteInput[] | undefined;
      if (images !== undefined) {
        if (!Array.isArray(images) || images.length < 1 || images.length > MAX_PRODUCT_IMAGES) {
          return res.status(400).json({
            error: `Products must have between 1 and ${MAX_PRODUCT_IMAGES} images.`,
          });
        }

        const existingRawImages = await dbHelpers.getProductImagesRaw(productId);
        const byPosition = new Map(existingRawImages.map((img) => [Number(img.position), img]));

        replacementImages = [];
        for (let idx = 0; idx < images.length; idx++) {
          const entry = images[idx];
          if (entry && typeof entry === 'object' && typeof entry.existingPosition === 'number') {
            const kept = byPosition.get(entry.existingPosition);
            if (!kept) {
              return res.status(400).json({
                error: `Image ${idx + 1}: Referenced existing image position does not exist.`,
              });
            }
            const buf = toBuffer(kept.data);
            replacementImages.push({
              id: `pimg_${productId}_${idx}_${randomBytes(2).toString('hex')}`,
              position: idx,
              mime: String(kept.mime),
              buffer: buf,
              sizeBytes: buf.length,
            });
          } else {
            const rawPayload =
              typeof entry === 'string'
                ? entry
                : entry && typeof entry.dataUrl === 'string'
                ? entry.dataUrl
                : '';
            const checked = parseAndValidateUploadedImage(rawPayload);
            if (!checked.ok) {
              return res.status(400).json({ error: `Image ${idx + 1}: ${checked.error}` });
            }
            replacementImages.push({
              id: `pimg_${productId}_${idx}_${randomBytes(2).toString('hex')}`,
              position: idx,
              mime: checked.mime,
              buffer: checked.buffer,
              sizeBytes: checked.sizeBytes,
            });
          }
        }
      }

      const now = new Date().toISOString();
      const cleanTitle = title.trim();

      const updated = await dbHelpers.updateVendorProductWithImages(
        productId,
        sessionVendorId,
        {
          category_id: category.id,
          title: cleanTitle,
          slug: `${slugifyTitle(cleanTitle)}-${productId.slice(-6)}`,
          description: cleanDesc,
          price_kes: parsedPrice,
          original_price_kes: parsedOriginalPrice,
          stock: parsedStock,
          is_active: typeof isActive === 'boolean' ? (isActive ? 1 : 0) : Number(existingProduct.is_active),
          is_featured:
            typeof isFeatured === 'boolean' ? (isFeatured ? 1 : 0) : Number(existingProduct.is_featured),
          updated_at: now,
        },
        replacementImages
      );

      if (!updated) {
        return res.status(404).json({ error: 'Product not found.' });
      }

      const fresh = await dbHelpers.findVendorProductById(productId, sessionVendorId);
      return res.json({
        success: true,
        message: 'Product updated successfully.',
        product: fresh ? mapDbProductToApi(fresh) : null,
      });
    } catch (error: any) {
      console.error('Error updating vendor product:', error?.message || 'DB error');
      return res.status(500).json({ error: 'Failed to update product.' });
    }
  }
);

/**
 * PATCH /api/vendor/products/:id/active
 * Toggle product active state (owned by req.user.vendorId).
 */
vendorRouter.patch(
  '/products/:id/active',
  requireRole('vendor'),
  requireApprovedVendor,
  async (req: Request, res: Response) => {
    try {
      const sessionVendorId = req.user?.vendorId;
      const productId = String(req.params.id || '').trim();
      const { isActive } = req.body;

      if (!sessionVendorId || !productId) {
        return res.status(404).json({ error: 'Product not found.' });
      }

      if (typeof isActive !== 'boolean') {
        return res.status(400).json({ error: 'isActive boolean is required.' });
      }

      const updated = await dbHelpers.setVendorProductActive(
        productId,
        sessionVendorId,
        isActive,
        new Date().toISOString()
      );

      if (!updated) {
        return res.status(404).json({ error: 'Product not found.' });
      }

      const fresh = await dbHelpers.findVendorProductById(productId, sessionVendorId);
      return res.json({
        success: true,
        message: isActive ? 'Product is now active on the store.' : 'Product hidden from the store.',
        product: fresh ? mapDbProductToApi(fresh) : null,
      });
    } catch (error: any) {
      console.error('Error toggling product visibility:', error?.message || 'DB error');
      return res.status(500).json({ error: 'Failed to update product visibility.' });
    }
  }
);

/**
 * DELETE /api/vendor/products/:id
 * Delete product owned by req.user.vendorId. Returns 404 if owned by another vendor.
 */
vendorRouter.delete(
  '/products/:id',
  requireRole('vendor'),
  requireApprovedVendor,
  async (req: Request, res: Response) => {
    try {
      const sessionVendorId = req.user?.vendorId;
      const productId = String(req.params.id || '').trim();
      if (!sessionVendorId || !productId) {
        return res.status(404).json({ error: 'Product not found.' });
      }

      const deleted = await dbHelpers.deleteVendorProduct(productId, sessionVendorId);
      if (!deleted) {
        return res.status(404).json({ error: 'Product not found.' });
      }

      return res.json({
        success: true,
        message: 'Product permanently deleted from your catalog.',
      });
    } catch (error: any) {
      console.error('Error deleting vendor product:', error?.message || 'DB error');
      return res.status(500).json({ error: 'Failed to delete product.' });
    }
  }
);

/**
 * GET /api/vendor/:id
 * Lookup vendor by ID: Return 404 if the logged-in vendor tries to access another vendor's record
 */
vendorRouter.get('/:id', requireRole('vendor', 'admin'), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const sessionVendorId = req.user?.vendorId;

    // Non-admin vendors cannot inspect other vendors' private records; return 404
    if (req.user?.role !== 'admin' && sessionVendorId !== id) {
      return res.status(404).json({ error: 'Vendor not found.' });
    }

    const vendor = await dbHelpers.findVendorById(id);
    if (!vendor) {
      return res.status(404).json({ error: 'Vendor not found.' });
    }

    return res.json({ vendor });
  } catch (error: any) {
    console.error('Error finding vendor by ID:', error?.message || 'DB error');
    return res.status(500).json({ error: 'Failed to retrieve vendor.' });
  }
});
