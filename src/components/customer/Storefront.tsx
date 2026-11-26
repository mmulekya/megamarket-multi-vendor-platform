import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useStore } from '../../context/StoreContext';
import { Product } from '../../types';
import {
  Flame,
  Star,
  Plus,
  SlidersHorizontal,
  ArrowUpDown,
  Check,
  ShieldCheck,
  Store,
  Tag,
  Zap,
  Clock,
  Sparkles,
  ChevronRight,
  Package,
  Smartphone,
  Laptop,
  Shirt,
  Apple,
  Home,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';

interface StorefrontProps {
  onSelectProduct: (product: Product) => void;
  selectedCategory: string | null;
  setSelectedCategory: (slug: string | null) => void;
  searchQuery: string;
}

function CategoryIcon({ iconName }: { iconName: string }) {
  switch (iconName) {
    case 'Smartphone':
      return <Smartphone className="w-6 h-6 text-orange-600" />;
    case 'Laptop':
      return <Laptop className="w-6 h-6 text-blue-600" />;
    case 'Shirt':
      return <Shirt className="w-6 h-6 text-amber-600" />;
    case 'Apple':
      return <Apple className="w-6 h-6 text-emerald-600" />;
    case 'Home':
      return <Home className="w-6 h-6 text-indigo-600" />;
    case 'Sparkles':
      return <Sparkles className="w-6 h-6 text-rose-600" />;
    default:
      return <Tag className="w-6 h-6 text-orange-600" />;
  }
}

interface ProductImageThumbProps {
  src: string;
  alt: string;
  className?: string;
}

const ProductImageThumb: React.FC<ProductImageThumbProps> = ({ src, alt, className = '' }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div className={`w-full h-full flex items-center justify-center bg-slate-100 text-slate-400 ${className}`}>
        <Package className="w-10 h-10" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      className={className}
      loading="lazy"
    />
  );
};

export const Storefront: React.FC<StorefrontProps> = ({
  onSelectProduct,
  selectedCategory,
  setSelectedCategory,
  searchQuery,
}) => {
  const {
    publicProducts,
    totalProducts,
    hasMoreProducts,
    isProductsLoading,
    productsError,
    loadPublicProducts,
    categories,
    vendors,
    addToCart,
    formatPrice,
  } = useStore();

  const [sortBy, setSortBy] = useState<'newest' | 'price_asc' | 'price_desc' | 'rating'>('newest');
  const [priceRange, setPriceRange] = useState<{ min: number; max: number }>({ min: 0, max: 200000 });
  const [minRating, setMinRating] = useState<number>(0);
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [selectedVendorFilter, setSelectedVendorFilter] = useState<string | null>(null);
  const [addedAnimationId, setAddedAnimationId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const isFirstMountRef = useRef(true);

  const serverSort: 'newest' | 'price_asc' | 'price_desc' =
    sortBy === 'price_asc' || sortBy === 'price_desc' ? sortBy : 'newest';

  // Reload from backend when category, search query, or sort order changes
  useEffect(() => {
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      return;
    }

    const timer = window.setTimeout(() => {
      setCurrentPage(1);
      void loadPublicProducts(
        {
          q: searchQuery.trim() || undefined,
          category: selectedCategory || undefined,
          vendorId: selectedVendorFilter || undefined,
          sort: serverSort,
          page: 1,
          pageSize: 24,
        },
        false
      );
    }, 200);

    return () => window.clearTimeout(timer);
  }, [selectedCategory, searchQuery, selectedVendorFilter, serverSort]);

  const handleLoadMore = async () => {
    if (isLoadingMore || !hasMoreProducts) return;
    const nextPage = currentPage + 1;
    setIsLoadingMore(true);
    try {
      await loadPublicProducts(
        {
          q: searchQuery.trim() || undefined,
          category: selectedCategory || undefined,
          vendorId: selectedVendorFilter || undefined,
          sort: serverSort,
          page: nextPage,
          pageSize: 24,
        },
        true
      );
      setCurrentPage(nextPage);
    } finally {
      setIsLoadingMore(false);
    }
  };

  const activeCategory = useMemo(() => {
    return categories.find((c) => c.slug === selectedCategory || c.id === selectedCategory);
  }, [categories, selectedCategory]);

  // Flash sales & featured sections derived from live DB products
  const flashSaleProducts = useMemo(() => {
    return publicProducts
      .filter((p) => p.originalPrice && p.originalPrice > p.price && p.stock > 0)
      .slice(0, 5);
  }, [publicProducts]);

  const featuredProducts = useMemo(() => {
    return publicProducts.filter((p) => p.isFeatured).slice(0, 5);
  }, [publicProducts]);

  const heroFlashDeal = flashSaleProducts[0] || publicProducts[0] || null;

  // Client-side refinement on top of paginated DB catalog
  const filteredProducts = useMemo(() => {
    return publicProducts
      .filter((product) => {
        if (selectedCategory) {
          const matchesCat =
            product.categorySlug === selectedCategory ||
            product.categoryId === selectedCategory ||
            (activeCategory && product.categoryId === activeCategory.id);
          if (!matchesCat) return false;
        }

        if (selectedVendorFilter && product.vendorId !== selectedVendorFilter) {
          return false;
        }

        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchTitle = product.title.toLowerCase().includes(q);
          const matchDesc = product.description.toLowerCase().includes(q);
          const matchCat = product.categoryName.toLowerCase().includes(q);
          const matchVendor = product.vendorName.toLowerCase().includes(q);
          if (!matchTitle && !matchDesc && !matchCat && !matchVendor) return false;
        }

        if (product.price < priceRange.min || product.price > priceRange.max) {
          return false;
        }

        if (minRating > 0 && product.rating < minRating) {
          return false;
        }

        if (onlyInStock && product.stock <= 0) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'price_asc') return a.price - b.price;
        if (sortBy === 'price_desc') return b.price - a.price;
        if (sortBy === 'rating') return b.rating - a.rating;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [
    publicProducts,
    selectedCategory,
    activeCategory,
    selectedVendorFilter,
    searchQuery,
    priceRange,
    minRating,
    onlyInStock,
    sortBy,
  ]);

  const handleAddToCart = (e: React.MouseEvent, product: Product) => {
    e.stopPropagation();
    addToCart(product, 1);
    setAddedAnimationId(product.id);
    window.setTimeout(() => setAddedAnimationId(null), 1200);
  };

  const approvedVendors = vendors.filter((v) => v.status === 'approved');

  const renderProductCard = (product: Product) => {
    const hasDiscount = Boolean(product.originalPrice && product.originalPrice > product.price);
    const discountPct = hasDiscount
      ? Math.round(((product.originalPrice! - product.price) / product.originalPrice!) * 100)
      : 0;

    const isLowStock = product.stock > 0 && product.stock <= 5;
    const isOutOfStock = product.stock <= 0;

    return (
      <div
        key={product.id}
        onClick={() => onSelectProduct(product)}
        className="group bg-white rounded-2xl border border-slate-200 hover:border-orange-300 hover:shadow-lg transition-all duration-200 overflow-hidden flex flex-col cursor-pointer"
      >
        {/* Image & Badges */}
        <div className="relative aspect-square overflow-hidden bg-slate-100">
          <ProductImageThumb
            src={product.image}
            alt={product.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />

          {hasDiscount && (
            <span className="absolute top-2.5 left-2.5 bg-rose-600 text-white font-extrabold text-[11px] px-2 py-0.5 rounded-md shadow-xs">
              -{discountPct}%
            </span>
          )}

          {isOutOfStock && (
            <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center">
              <span className="bg-rose-600 text-white font-bold text-xs px-3 py-1 rounded-full uppercase tracking-wider">
                Out of Stock
              </span>
            </div>
          )}
        </div>

        {/* Card Body */}
        <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between space-y-2.5">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px]">
              <span className="text-slate-400 font-medium truncate">{product.categoryName}</span>
              <span className="text-blue-700 font-semibold bg-blue-50 px-1.5 py-0.5 rounded flex items-center gap-1 shrink-0 max-w-[110px]">
                <Store className="w-2.5 h-2.5 shrink-0" />
                <span className="truncate">{product.vendorName}</span>
              </span>
            </div>

            <h3 className="text-xs sm:text-sm font-semibold text-slate-800 line-clamp-2 leading-snug group-hover:text-orange-600 transition-colors min-h-[2.25rem]">
              {product.title}
            </h3>

            <div className="flex items-center gap-1.5 text-xs">
              <div className="flex items-center text-amber-500">
                <Star className="w-3.5 h-3.5 fill-current" />
                <span className="ml-1 font-bold text-slate-800">{product.rating.toFixed(1)}</span>
              </div>
              <span className="text-slate-400 text-[11px]">({product.reviewCount})</span>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-sm sm:text-base font-extrabold text-slate-900">
                {formatPrice(product.price)}
              </span>
              {hasDiscount && (
                <span className="text-[11px] sm:text-xs text-slate-400 line-through">
                  {formatPrice(product.originalPrice!)}
                </span>
              )}
            </div>

            {isLowStock && (
              <span className="inline-block text-[10px] font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded mt-1">
                Low stock ({product.stock} left)
              </span>
            )}

            <button
              type="button"
              onClick={(e) => handleAddToCart(e, product)}
              disabled={isOutOfStock}
              className={`w-full mt-2.5 py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-xs min-h-[38px] ${
                addedAnimationId === product.id
                  ? 'bg-emerald-600 text-white'
                  : isOutOfStock
                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                  : 'bg-orange-600 hover:bg-orange-700 text-white'
              }`}
            >
              {addedAnimationId === product.id ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Added to Cart!</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add to Cart</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-8">
      {/* Hero Banner Section */}
      {!selectedCategory && !searchQuery && (
        <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-slate-900 via-slate-800 to-orange-950 text-white shadow-xl">
          <div className="relative p-6 sm:p-10 md:p-12 flex flex-col md:flex-row items-center justify-between gap-8">
            <div className="max-w-xl space-y-4 text-center md:text-left">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/20 text-orange-400 border border-orange-500/30 text-xs font-semibold uppercase tracking-wider">
                <Flame className="w-3.5 h-3.5 text-orange-400" />
                East Africa Mega Marketplace
              </div>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-tight">
                Shop Direct from Verified <span className="text-orange-500">Kenyan Merchants</span>
              </h1>
              <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
                Electronics, handcrafted African fashion, and fresh East African goods delivered
                with fast M-Pesa checkout.
              </p>
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('phones-tablets')}
                  className="px-5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl font-bold text-sm shadow-lg shadow-orange-600/30 transition-all flex items-center gap-2"
                >
                  <Zap className="w-4 h-4" />
                  Explore Tech Deals
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedCategory('african-fashion')}
                  className="px-5 py-2.5 bg-white/10 hover:bg-white/20 text-white rounded-xl font-semibold text-sm backdrop-blur transition-all"
                >
                  African Artisans & Wear
                </button>
              </div>
            </div>

            {/* Live Flash Deal Hero Widget (Strictly sourced from DB) */}
            <div className="w-full md:w-80 bg-white/10 backdrop-blur-md p-5 rounded-2xl border border-white/20 text-white space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
                  <Clock className="w-4 h-4 text-amber-300" />
                  Flash Deal Spotlight
                </span>
                <span className="text-[10px] bg-rose-600 px-2 py-0.5 rounded-full font-bold">
                  Limited Offer
                </span>
              </div>

              {heroFlashDeal ? (
                <button
                  type="button"
                  onClick={() => onSelectProduct(heroFlashDeal)}
                  className="w-full text-left flex items-center gap-3 bg-black/30 hover:bg-black/40 p-2.5 rounded-xl border border-white/10 transition-colors"
                >
                  <div className="w-16 h-16 rounded-lg overflow-hidden shrink-0 bg-slate-800">
                    <ProductImageThumb
                      src={heroFlashDeal.image}
                      alt={heroFlashDeal.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{heroFlashDeal.title}</div>
                    <div className="text-[11px] text-slate-300 truncate">{heroFlashDeal.vendorName}</div>
                    <div className="text-amber-400 font-extrabold text-sm">
                      {formatPrice(heroFlashDeal.price)}
                    </div>
                    {heroFlashDeal.originalPrice && heroFlashDeal.originalPrice > heroFlashDeal.price && (
                      <div className="text-[10px] text-slate-400 line-through">
                        {formatPrice(heroFlashDeal.originalPrice)}
                      </div>
                    )}
                  </div>
                </button>
              ) : (
                <div className="flex items-center gap-3 bg-black/30 p-3 rounded-xl border border-white/10 text-xs text-slate-300">
                  <Package className="w-8 h-8 text-orange-400 shrink-0" />
                  <span>Verified merchant deals load directly from our marketplace catalog.</span>
                </div>
              )}

              <div className="text-[11px] text-slate-300 text-center flex items-center justify-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>Verified East African Merchants & Doorstep Delivery</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Top Categories Section */}
      {!selectedCategory && !searchQuery && categories.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Tag className="w-4 h-4 text-orange-600" />
              Top Categories
            </h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.slug)}
                className="group p-3.5 bg-white hover:bg-orange-50 rounded-2xl border border-slate-200 hover:border-orange-300 transition-all text-center flex flex-col items-center gap-2 shadow-xs"
              >
                <div className="w-12 h-12 rounded-2xl bg-slate-100 group-hover:bg-white flex items-center justify-center group-hover:scale-105 transition-transform border border-slate-200/70">
                  <CategoryIcon iconName={cat.icon} />
                </div>
                <span className="text-xs font-bold text-slate-800 group-hover:text-orange-700 leading-tight">
                  {cat.name}
                </span>
                <span className="text-[10px] text-slate-500">
                  {cat.itemCount ?? 0} {(cat.itemCount ?? 0) === 1 ? 'item' : 'items'}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Flash Sales Shelf */}
      {!selectedCategory && !searchQuery && flashSaleProducts.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between bg-rose-600 text-white px-4 py-2.5 rounded-2xl shadow-xs">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-300" />
              <h2 className="text-sm sm:text-base font-extrabold tracking-tight">Flash Sales</h2>
            </div>
            <span className="text-[11px] font-semibold text-rose-100">
              Verified Discounts Live Now
            </span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
            {flashSaleProducts.map(renderProductCard)}
          </div>
        </section>
      )}

      {/* Featured Products Shelf */}
      {!selectedCategory && !searchQuery && featuredProducts.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-orange-600" />
              Featured Picks
            </h2>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
            {featuredProducts.map(renderProductCard)}
          </div>
        </section>
      )}

      {/* Error State with Retry */}
      {productsError && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-900">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{productsError}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadPublicProducts({ page: 1, pageSize: 24 }, false)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold self-start sm:self-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Filter and Controls Toolbar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-slate-900">
              {selectedCategory
                ? activeCategory?.name || 'Category'
                : searchQuery
                ? `Results for "${searchQuery}"`
                : 'New Arrivals & All Products'}
            </span>
            <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-medium">
              {filteredProducts.length} of {totalProducts || filteredProducts.length} items
            </span>
            {selectedCategory && (
              <button
                type="button"
                onClick={() => setSelectedCategory(null)}
                className="text-xs text-orange-600 hover:underline font-semibold ml-2"
              >
                Clear filter
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {approvedVendors.length > 0 && (
              <select
                value={selectedVendorFilter || ''}
                onChange={(e) => setSelectedVendorFilter(e.target.value || null)}
                className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 outline-none focus:border-orange-500"
              >
                <option value="">All Approved Vendors</option>
                {approvedVendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.storeName}
                  </option>
                ))}
              </select>
            )}

            <select
              value={minRating}
              onChange={(e) => setMinRating(Number(e.target.value))}
              aria-label="Minimum rating"
              className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 outline-none focus:border-orange-500"
            >
              <option value={0}>Any Rating</option>
              <option value={4}>4★ & up</option>
              <option value={4.5}>4.5★ & up</option>
            </select>

            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 outline-none focus:border-orange-500 font-medium"
              >
                <option value="newest">Newest Arrivals</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
                <option value="rating">Highest Rated</option>
              </select>
            </div>

            <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyInStock}
                onChange={(e) => setOnlyInStock(e.target.checked)}
                className="rounded text-orange-600 focus:ring-orange-500"
              />
              <span>In Stock Only</span>
            </label>
          </div>
        </div>

        {/* Price Filter Row */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
            <span>Price Filter:</span>
            <span className="font-semibold text-slate-800">
              {formatPrice(priceRange.min)} - {formatPrice(priceRange.max)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPriceRange({ min: 0, max: 3000 })}
              className={`px-2 py-1 rounded text-[11px] ${
                priceRange.max === 3000
                  ? 'bg-orange-100 text-orange-700 font-bold'
                  : 'bg-slate-100 hover:bg-slate-200'
              }`}
            >
              Under {formatPrice(3000)}
            </button>
            <button
              type="button"
              onClick={() => setPriceRange({ min: 3000, max: 25000 })}
              className={`px-2 py-1 rounded text-[11px] ${
                priceRange.min === 3000 && priceRange.max === 25000
                  ? 'bg-orange-100 text-orange-700 font-bold'
                  : 'bg-slate-100 hover:bg-slate-200'
              }`}
            >
              {formatPrice(3000)} - {formatPrice(25000)}
            </button>
            <button
              type="button"
              onClick={() => setPriceRange({ min: 25000, max: 200000 })}
              className={`px-2 py-1 rounded text-[11px] ${
                priceRange.min === 25000
                  ? 'bg-orange-100 text-orange-700 font-bold'
                  : 'bg-slate-100 hover:bg-slate-200'
              }`}
            >
              Over {formatPrice(25000)}
            </button>
            <button
              type="button"
              onClick={() => setPriceRange({ min: 0, max: 200000 })}
              className="text-[11px] text-slate-400 hover:text-slate-600 underline"
            >
              Reset
            </button>
          </div>
        </div>
      </div>

      {/* Products Grid */}
      {isProductsLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
          {Array.from({ length: 10 }).map((_, idx) => (
            <div
              key={idx}
              className="bg-white rounded-2xl border border-slate-200 overflow-hidden animate-pulse"
            >
              <div className="aspect-square bg-slate-200" />
              <div className="p-4 space-y-2.5">
                <div className="h-3 bg-slate-200 rounded w-1/2" />
                <div className="h-4 bg-slate-200 rounded w-5/6" />
                <div className="h-4 bg-slate-200 rounded w-2/3" />
                <div className="h-8 bg-slate-200 rounded-xl w-full mt-2" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="bg-white rounded-3xl p-10 sm:p-12 text-center border border-slate-200 space-y-3">
          <div className="w-16 h-16 rounded-full bg-orange-100 text-orange-600 flex items-center justify-center mx-auto">
            <Store className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-bold text-slate-900">No matching products found</h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            {publicProducts.length === 0
              ? 'No active products are currently published by approved vendors. Check back soon or list items from the Vendor Room.'
              : 'Try adjusting your search terms, clearing category filters, or expanding the price range.'}
          </p>
          {(selectedCategory || selectedVendorFilter || minRating > 0 || onlyInStock || priceRange.min > 0 || priceRange.max < 200000) && (
            <button
              type="button"
              onClick={() => {
                setSelectedCategory(null);
                setSelectedVendorFilter(null);
                setPriceRange({ min: 0, max: 200000 });
                setMinRating(0);
                setOnlyInStock(false);
              }}
              className="px-4 py-2 bg-orange-600 text-white rounded-xl text-xs font-bold hover:bg-orange-700 transition-colors"
            >
              Reset All Filters
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
            {filteredProducts.map(renderProductCard)}
          </div>

          {hasMoreProducts && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={isLoadingMore}
                className="px-6 py-2.5 bg-white hover:bg-orange-50 text-slate-800 hover:text-orange-700 border border-slate-300 hover:border-orange-300 rounded-xl text-xs font-bold shadow-xs transition-colors flex items-center gap-2 min-h-[44px] disabled:opacity-60"
              >
                <span>{isLoadingMore ? 'Loading products...' : 'Load more products'}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
