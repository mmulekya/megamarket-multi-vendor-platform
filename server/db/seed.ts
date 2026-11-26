import bcrypt from 'bcryptjs';
import { dbHelpers, initDatabaseSchema } from './database.ts';
import type { DbCategory } from './schema.ts';
import { generateSeedProductPng } from '../utils/seedImages.ts';
import type { SeedMotif } from '../utils/seedImages.ts';

export const SEED_CATEGORIES: DbCategory[] = [
  { id: 'cat-1', name: 'Phones & Tablets', slug: 'phones-tablets' },
  { id: 'cat-2', name: 'Laptops & Computers', slug: 'laptops-computers' },
  { id: 'cat-3', name: 'African Fashion & Wear', slug: 'african-fashion' },
  { id: 'cat-4', name: 'Supermarket & Groceries', slug: 'groceries' },
  { id: 'cat-5', name: 'Home & Living', slug: 'home-living' },
  { id: 'cat-6', name: 'Beauty & Skincare', slug: 'beauty-skincare' },
];

interface SeedProductSpec {
  id: string;
  categoryId: string;
  title: string;
  slug: string;
  description: string;
  priceKes: number;
  originalPriceKes: number | null;
  stock: number;
  isFeatured: number;
  motif: SeedMotif;
  paletteA: [string, string, string];
  paletteB?: [string, string, string];
}

const SAMPLE_PRODUCTS: SeedProductSpec[] = [
  {
    id: 'prod_seed_01',
    categoryId: 'cat-1',
    title: 'Samsung Galaxy A55 5G (256GB / 8GB RAM)',
    slug: 'samsung-galaxy-a55-5g-256gb',
    description:
      'Super AMOLED 120Hz display, 50MP OIS triple camera, 5000mAh fast-charging battery, and official East Africa warranty.',
    priceKes: 48500,
    originalPriceKes: 56000,
    stock: 14,
    isFeatured: 1,
    motif: 'phone',
    paletteA: ['#FFF7ED', '#1D4ED8', '#0F172A'],
    paletteB: ['#EFF6FF', '#F97316', '#1E293B'],
  },
  {
    id: 'prod_seed_02',
    categoryId: 'cat-1',
    title: 'Redmi Pad SE 11-Inch Wi-Fi Tablet (128GB)',
    slug: 'redmi-pad-se-11-tablet',
    description:
      'Crisp 11-inch FHD+ eye-care display, quad stereo speakers with Dolby Atmos, and all-day 8000mAh battery for study and streaming.',
    priceKes: 24900,
    originalPriceKes: 28500,
    stock: 9,
    isFeatured: 1,
    motif: 'tablet',
    paletteA: ['#F8FAFC', '#0EA5E9', '#312E81'],
  },
  {
    id: 'prod_seed_03',
    categoryId: 'cat-2',
    title: 'HP Pavilion 15 Laptop (Core i7, 16GB RAM, 512GB SSD)',
    slug: 'hp-pavilion-15-core-i7',
    description:
      'Slim aluminium chassis, 15.6-inch Full HD anti-glare screen, backlit keyboard, and rapid NVMe storage built for university and business work.',
    priceKes: 89000,
    originalPriceKes: 98000,
    stock: 4,
    isFeatured: 1,
    motif: 'laptop',
    paletteA: ['#F1F5F9', '#2563EB', '#38BDF8'],
    paletteB: ['#FFF7ED', '#EA580C', '#0F172A'],
  },
  {
    id: 'prod_seed_04',
    categoryId: 'cat-2',
    title: 'Sony WH-1000XM5 Wireless Noise-Cancelling Headphones',
    slug: 'sony-wh-1000xm5-headphones',
    description:
      'Industry-leading dual-processor active noise cancellation, 30-hour battery life, crystal-clear hands-free calls, and multipoint Bluetooth.',
    priceKes: 34500,
    originalPriceKes: 41000,
    stock: 12,
    isFeatured: 1,
    motif: 'headphones',
    paletteA: ['#FEF2F2', '#1E293B', '#F97316'],
  },
  {
    id: 'prod_seed_05',
    categoryId: 'cat-1',
    title: 'Amazfit GTS 4 Mini Smart Fitness Watch',
    slug: 'amazfit-gts-4-mini-watch',
    description:
      'AMOLED Always-On display, built-in GPS, 24-hour heart rate and SpO2 tracking, 5 ATM water resistance, and 15-day battery endurance.',
    priceKes: 12800,
    originalPriceKes: 15500,
    stock: 5,
    isFeatured: 0,
    motif: 'watch',
    paletteA: ['#F0FDF4', '#059669', '#0F172A'],
  },
  {
    id: 'prod_seed_06',
    categoryId: 'cat-3',
    title: 'Kitenge Tailored Casual Shirt (100% Cotton)',
    slug: 'kitenge-tailored-casual-shirt',
    description:
      'Handcrafted in Nairobi from breathable 100% East African wax-print cotton with reinforced collar stitching and vibrant geometric print.',
    priceKes: 2800,
    originalPriceKes: 3500,
    stock: 22,
    isFeatured: 1,
    motif: 'shirt',
    paletteA: ['#FFFBEB', '#D97706', '#047857'],
    paletteB: ['#FEF2F2', '#B91C1C', '#F59E0B'],
  },
  {
    id: 'prod_seed_07',
    categoryId: 'cat-3',
    title: 'Kiondo Woven Leather-Trim Tote Bag',
    slug: 'kiondo-woven-leather-tote',
    description:
      'Authentic Kenyan sisal kiondo handwoven by artisan cooperatives, finished with genuine leather straps and an interior zip pocket.',
    priceKes: 3600,
    originalPriceKes: null,
    stock: 8,
    isFeatured: 0,
    motif: 'bag',
    paletteA: ['#FFF7ED', '#9A3412', '#F59E0B'],
  },
  {
    id: 'prod_seed_08',
    categoryId: 'cat-4',
    title: 'Nyeri Single-Origin AA Roasted Coffee (500g)',
    slug: 'nyeri-aa-roasted-coffee-500g',
    description:
      'High-altitude Kenyan AA whole-bean coffee from Nyeri County with bright blackcurrant, citrus, and dark cocoa tasting notes.',
    priceKes: 1450,
    originalPriceKes: 1750,
    stock: 35,
    isFeatured: 1,
    motif: 'coffee',
    paletteA: ['#FEF3C7', '#78350F', '#D97706'],
  },
  {
    id: 'prod_seed_09',
    categoryId: 'cat-4',
    title: 'Laikipia Pure Raw Acacia & Wildflower Honey (1kg)',
    slug: 'laikipia-raw-wildflower-honey-1kg',
    description:
      'Unfiltered, cold-extracted raw honey harvested by smallholder beekeepers in Laikipia. Sealed in food-grade glass jar.',
    priceKes: 1200,
    originalPriceKes: null,
    stock: 19,
    isFeatured: 0,
    motif: 'bottle',
    paletteA: ['#FFFBEB', '#F59E0B', '#B45309'],
  },
  {
    id: 'prod_seed_10',
    categoryId: 'cat-5',
    title: 'Solar Rechargeable LED Desk & Study Lamp',
    slug: 'solar-led-desk-study-lamp',
    description:
      'Three-level dimmable warm LED reading lamp with integrated solar panel charging, USB-C backup port, and 18-hour cordless runtime.',
    priceKes: 2950,
    originalPriceKes: 3800,
    stock: 3,
    isFeatured: 0,
    motif: 'lamp',
    paletteA: ['#F8FAFC', '#F97316', '#FBBF24'],
  },
  {
    id: 'prod_seed_11',
    categoryId: 'cat-5',
    title: 'Hand-Loomed Swahili Cotton Throw Cushion Set (Pair)',
    slug: 'swahili-cotton-cushion-set',
    description:
      'Set of two 45x45cm breathable kikoi-weave cushion covers with plush hypoallergenic inserts in warm coastal tones.',
    priceKes: 2400,
    originalPriceKes: null,
    stock: 16,
    isFeatured: 0,
    motif: 'pillow',
    paletteA: ['#ECFDF5', '#0D9488', '#F59E0B'],
  },
  {
    id: 'prod_seed_12',
    categoryId: 'cat-6',
    title: 'Nili Botanics Cold-Pressed Moringa & Vitamin C Serum (50ml)',
    slug: 'moringa-vitamin-c-glow-serum',
    description:
      'Lightweight East African moringa seed oil blended with stabilized Vitamin C and hyaluronic acid for daily hydration and radiance.',
    priceKes: 1950,
    originalPriceKes: 2500,
    stock: 28,
    isFeatured: 1,
    motif: 'serum',
    paletteA: ['#ECFDF5', '#10B981', '#F59E0B'],
    paletteB: ['#FFF7ED', '#059669', '#D97706'],
  },
];

/**
 * Seed Database with Initial Accounts, Categories, and Sample Products.
 *
 * Accounts are created/synchronized strictly from environment Secrets:
 * - Root Administrator: ADMIN_EMAIL (default: admin@megamarket.co.ke) & ADMIN_PASSWORD (min 8 chars)
 * - Demo Vendor: vendor@megamarket.co.ke & DEMO_VENDOR_PASSWORD (min 8 chars)
 * - Demo Customer: customer@megamarket.co.ke & DEMO_CUSTOMER_PASSWORD (min 8 chars)
 *
 * Security Guarantee: Never embed default passwords in code or print passwords/hashes/tokens in logs.
 */
export async function seedDatabase(): Promise<void> {
  await initDatabaseSchema();

  const isProduction = process.env.NODE_ENV === 'production';

  // 1. Seed or Sync Administrator
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@megamarket.co.ke').toLowerCase().trim();
  const adminPassword = process.env.ADMIN_PASSWORD?.trim() || '';

  if (!adminPassword || adminPassword.length < 8) {
    console.warn(
      `[Seed] Skipping administrator seeding${isProduction ? ' in production' : ''}: ADMIN_PASSWORD must be set (minimum 8 characters).`
    );
  } else {
    const adminById = await dbHelpers.findUserById('usr_admin_root');
    const adminByEmail = await dbHelpers.findUserByEmail(adminEmail);
    const targetAdmin = adminById || adminByEmail;

    if (!targetAdmin) {
      const adminHash = await bcrypt.hash(adminPassword, 10);
      await dbHelpers.insertUser({
        id: 'usr_admin_root',
        name: 'Platform Administrator',
        email: adminEmail,
        phone: '+254 700 000 000',
        password_hash: adminHash,
        role: 'admin',
        email_verified: 1,
        created_at: new Date().toISOString(),
      });
      console.log('[Seed] Root Administrator created with configured email.');
    } else {
      const passwordMatches = await bcrypt.compare(adminPassword, targetAdmin.password_hash);
      if (!passwordMatches) {
        const newHash = await bcrypt.hash(adminPassword, 10);
        await dbHelpers.updateUserPassword(targetAdmin.id, newHash);
        console.log('[Seed] Administrator credentials synchronized with environment configuration.');
      }

      if (targetAdmin.email.toLowerCase() !== adminEmail) {
        await dbHelpers.updateUserEmail(targetAdmin.id, adminEmail);
        console.log('[Seed] Administrator email synchronized with environment.');
      }

      if (Number(targetAdmin.email_verified) !== 1) {
        await dbHelpers.markUserEmailVerified(targetAdmin.id);
      }

      if (!targetAdmin.phone || !String(targetAdmin.phone).trim()) {
        await dbHelpers.updateUserPhone(targetAdmin.id, '+254 700 000 000');
      }
    }
  }

  // 2. Seed or Sync Demo Vendor
  const vendorEmail = 'vendor@megamarket.co.ke';
  const vendorPassword = process.env.DEMO_VENDOR_PASSWORD?.trim() || '';

  if (!vendorPassword || vendorPassword.length < 8) {
    console.warn('[Seed] Skipping demo vendor account: DEMO_VENDOR_PASSWORD is not set (minimum 8 characters).');
  } else {
    const existingVendorUser =
      (await dbHelpers.findUserByEmail(vendorEmail)) || (await dbHelpers.findUserById('usr_vendor_demo'));

    if (!existingVendorUser) {
      const vendorHash = await bcrypt.hash(vendorPassword, 10);
      const vendorUserId = 'usr_vendor_demo';

      await dbHelpers.insertUser({
        id: vendorUserId,
        name: 'Juma Omondi',
        email: vendorEmail,
        phone: '+254 712 345 678',
        password_hash: vendorHash,
        role: 'vendor',
        email_verified: 1,
        created_at: new Date().toISOString(),
      });

      const existingVendorStore = await dbHelpers.findVendorById('vnd_demo_tech');
      if (!existingVendorStore) {
        await dbHelpers.insertVendor({
          id: 'vnd_demo_tech',
          user_id: vendorUserId,
          shop_name: 'Nairobi Tech & Gadgets',
          description:
            'Authentic consumer electronics, smartphone accessories, fashion, and lifestyle goods across East Africa.',
          logo: '',
          status: 'approved',
          created_at: new Date().toISOString(),
        });
      }
      console.log('[Seed] Demo Vendor verified.');
    } else {
      const vendorPasswordMatches = await bcrypt.compare(vendorPassword, existingVendorUser.password_hash);
      if (!vendorPasswordMatches) {
        const newVendorHash = await bcrypt.hash(vendorPassword, 10);
        await dbHelpers.updateUserPassword(existingVendorUser.id, newVendorHash);
        console.log('[Seed] Demo Vendor credentials synchronized with environment configuration.');
      }

      if (Number(existingVendorUser.email_verified) !== 1) {
        await dbHelpers.markUserEmailVerified(existingVendorUser.id);
      }
      if (!existingVendorUser.phone || !String(existingVendorUser.phone).trim()) {
        await dbHelpers.updateUserPhone(existingVendorUser.id, '+254 712 345 678');
      }
    }
  }

  // 3. Seed or Sync Demo Customer
  const customerEmail = 'customer@megamarket.co.ke';
  const customerPassword = process.env.DEMO_CUSTOMER_PASSWORD?.trim() || '';

  if (!customerPassword || customerPassword.length < 8) {
    console.warn('[Seed] Skipping demo customer account: DEMO_CUSTOMER_PASSWORD is not set (minimum 8 characters).');
  } else {
    const existingCustomer =
      (await dbHelpers.findUserByEmail(customerEmail)) || (await dbHelpers.findUserById('usr_customer_demo'));

    if (!existingCustomer) {
      const customerHash = await bcrypt.hash(customerPassword, 10);
      await dbHelpers.insertUser({
        id: 'usr_customer_demo',
        name: 'Wanjiku Kamau',
        email: customerEmail,
        phone: '+254 711 234 567',
        password_hash: customerHash,
        role: 'customer',
        email_verified: 1,
        created_at: new Date().toISOString(),
      });
      console.log('[Seed] Demo Customer verified.');
    } else {
      const customerPasswordMatches = await bcrypt.compare(customerPassword, existingCustomer.password_hash);
      if (!customerPasswordMatches) {
        const newCustomerHash = await bcrypt.hash(customerPassword, 10);
        await dbHelpers.updateUserPassword(existingCustomer.id, newCustomerHash);
        console.log('[Seed] Demo Customer credentials synchronized with environment configuration.');
      }

      if (Number(existingCustomer.email_verified) !== 1) {
        await dbHelpers.markUserEmailVerified(existingCustomer.id);
      }
      if (!existingCustomer.phone || !String(existingCustomer.phone).trim()) {
        await dbHelpers.updateUserPhone(existingCustomer.id, '+254 711 234 567');
      }
    }
  }

  // 4. Seed Marketplace Categories
  for (const cat of SEED_CATEGORIES) {
    await dbHelpers.insertCategory(cat);
  }

  // 5. Seed Initial Products (only when products table is completely empty)
  const existingProductCount = await dbHelpers.countProducts();
  if (existingProductCount === 0) {
    const demoVendor = await dbHelpers.findVendorById('vnd_demo_tech');
    const approvedVendor =
      demoVendor && demoVendor.status === 'approved'
        ? demoVendor
        : await dbHelpers.findApprovedVendor();

    if (!approvedVendor) {
      console.warn('[Seed] Skipping initial sample products: no approved vendor store found.');
    } else {
      const baseTime = Date.now() - SAMPLE_PRODUCTS.length * 3600 * 1000;
      for (let i = 0; i < SAMPLE_PRODUCTS.length; i++) {
        const spec = SAMPLE_PRODUCTS[i];
        const ts = new Date(baseTime + i * 3600 * 1000).toISOString();
        const imgBuf0 = generateSeedProductPng(spec.motif, ...spec.paletteA);
        const images = [
          {
            id: `pimg_${spec.id}_0`,
            position: 0,
            mime: 'image/png',
            buffer: imgBuf0,
            sizeBytes: imgBuf0.length,
          },
        ];

        if (spec.paletteB) {
          const imgBuf1 = generateSeedProductPng(spec.motif, ...spec.paletteB);
          images.push({
            id: `pimg_${spec.id}_1`,
            position: 1,
            mime: 'image/png',
            buffer: imgBuf1,
            sizeBytes: imgBuf1.length,
          });
        }

        await dbHelpers.createProductWithImages(
          {
            id: spec.id,
            vendor_id: approvedVendor.id,
            category_id: spec.categoryId,
            title: spec.title,
            slug: spec.slug,
            description: spec.description,
            price_kes: spec.priceKes,
            original_price_kes: spec.originalPriceKes,
            stock: spec.stock,
            is_active: 1,
            is_featured: spec.isFeatured,
            created_at: ts,
            updated_at: ts,
          },
          images
        );
      }
      console.log(`[Seed] Seeded ${SAMPLE_PRODUCTS.length} sample products with database images.`);
    }
  }
}
