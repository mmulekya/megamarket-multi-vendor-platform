import React, { useState, useEffect } from 'react';
import { useStore } from '../../context/StoreContext';
import type { VendorProductImagePayload } from '../../context/StoreContext';
import { OrderStatus, Product } from '../../types';
import { compressProductImage } from '../../utils/imageCompressor';
import {
  Store,
  Package,
  Plus,
  DollarSign,
  TrendingUp,
  ShoppingBag,
  Edit2,
  Trash2,
  Eye,
  EyeOff,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Upload,
  Save,
  Sparkles,
  Loader2,
  LogOut,
  ArrowLeft,
  X,
  RefreshCw,
} from 'lucide-react';

interface VendorDashboardProps {
  onBackToStore?: () => void;
}

interface EditablePhotoSlot {
  key: string;
  previewUrl: string;
  existingPosition?: number;
  dataUrl?: string;
  sizeBytes?: number;
  dimensions?: string;
}

export const VendorDashboard: React.FC<VendorDashboardProps> = ({ onBackToStore }) => {
  const {
    currentUser,
    currentVendor,
    vendorProducts,
    isVendorProductsLoading,
    vendorProductsError,
    refreshVendorProducts,
    categories,
    addProduct,
    updateProduct,
    deleteProduct,
    toggleProductActive,
    getVendorOrders,
    updateOrderItemStatus,
    formatPrice,
    updateVendorProfile,
    createVendorProfileForCurrentUser,
    loginWithEmail,
    isCurrentUserRootAdmin,
    promptLogout,
    showToast,
  } = useStore();

  const [activeTab, setActiveTab] = useState<'products' | 'orders' | 'profile'>('products');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Real vendor onboarding form state (when user has not launched a store yet)
  const [onboardingForm, setOnboardingForm] = useState({
    storeName: '',
    description: '',
    phone: currentUser?.phoneNumber || '+254 7',
    city: 'Nairobi',
    logo: '',
  });
  const [vendorSignInEmail, setVendorSignInEmail] = useState('');
  const [vendorSignInPassword, setVendorSignInPassword] = useState('');
  const [onboardingMessage, setOnboardingMessage] = useState<string | null>(null);

  // Form State for Add / Edit Product
  const [productForm, setProductForm] = useState({
    title: '',
    categoryId: categories[0]?.id || 'cat-1',
    description: '',
    price: 1500,
    originalPrice: '' as string | number,
    stock: 10,
    isActive: true,
    isFeatured: false,
  });
  const [photoSlots, setPhotoSlots] = useState<EditablePhotoSlot[]>([]);
  const [isProcessingPhotos, setIsProcessingPhotos] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Store Profile Form State
  const [profileForm, setProfileForm] = useState({
    storeName: currentVendor?.storeName || '',
    description: currentVendor?.description || '',
    logo: currentVendor?.logo || '',
    phone: currentVendor?.phone || '',
    city: currentVendor?.city || '',
  });

  useEffect(() => {
    if (currentVendor) {
      setProfileForm({
        storeName: currentVendor.storeName || '',
        description: currentVendor.description || '',
        logo: currentVendor.logo || '',
        phone: currentVendor.phone || '',
        city: currentVendor.city || '',
      });
    }
  }, [currentVendor?.id]);

  useEffect(() => {
    if (currentUser?.role === 'vendor' && currentVendor?.status === 'approved') {
      void refreshVendorProducts();
    }
  }, [currentUser?.role, currentVendor?.id, currentVendor?.status]);

  const notify = (text: string, type: 'success' | 'error' = 'success') => {
    setFeedbackBanner({ type, text });
    showToast(text);
    window.setTimeout(() => {
      setFeedbackBanner((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  };

  const handleCreateRealStore = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onboardingForm.storeName.trim()) {
      setOnboardingMessage('Please enter a store name.');
      return;
    }
    const res = createVendorProfileForCurrentUser(onboardingForm);
    setOnboardingMessage(res.message);
    showToast(res.message);
  };

  const handleVendorEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorSignInEmail.trim() || !vendorSignInPassword) return;
    const res = await loginWithEmail(vendorSignInEmail.trim(), vendorSignInPassword);
    if (!res.success) {
      setOnboardingMessage(res.message);
    }
  };

  if (!currentVendor) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8 space-y-8 animate-in fade-in duration-200">
        {/* Welcome Banner */}
        <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white rounded-3xl p-6 sm:p-8 shadow-lg border border-blue-800/60 relative overflow-hidden">
          <div className="relative z-10 flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-800/80 text-blue-200 text-xs font-bold uppercase tracking-wider border border-blue-700">
                <Store className="w-3.5 h-3.5 text-blue-300" />
                Vendor Room • Real Merchant Onboarding
              </div>
              <h1 className="text-2xl sm:text-3xl font-black">Launch Your Verified Merchant Store</h1>
              <p className="text-blue-100 text-xs sm:text-sm max-w-xl leading-relaxed">
                This space is exclusively dedicated for real merchants to register, list real inventory, receive M-Pesa orders, and start selling.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onBackToStore && (
                <button
                  type="button"
                  onClick={onBackToStore}
                  aria-label="Back to store"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 text-xs font-bold transition-colors min-h-[44px]"
                >
                  <ArrowLeft className="w-4 h-4 shrink-0" />
                  <span>Back to store</span>
                </button>
              )}
              <button
                type="button"
                onClick={promptLogout}
                aria-label="Log out"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors min-h-[44px]"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Log out</span>
              </button>
            </div>
          </div>
        </div>

        {isCurrentUserRootAdmin && (
          <div className="p-4 bg-purple-50 rounded-2xl border border-purple-200 text-purple-950 flex items-start gap-3 text-xs">
            <CheckCircle2 className="w-5 h-5 text-purple-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <span className="font-bold text-purple-900">Administrator Session</span>
              <p className="text-purple-800 leading-relaxed">
                You are logged in as the platform administrator. Real merchants who sign up will appear in your Admin Panel for approval.
              </p>
            </div>
          </div>
        )}

        {onboardingMessage && (
          <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs font-semibold">
            {onboardingMessage}
          </div>
        )}

        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-blue-600" />
              Set Up Your Real Merchant Store
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Enter your store details to launch your seller space. Your application will be submitted to the administrator for approval.
            </p>
          </div>

          <form onSubmit={handleCreateRealStore} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Store / Brand Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Rift Valley Organic Teas"
                  value={onboardingForm.storeName}
                  onChange={(e) =>
                    setOnboardingForm({ ...onboardingForm, storeName: e.target.value })
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:border-blue-500 outline-none text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Location / City *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Nairobi CBD / Eldoret / Mombasa"
                  value={onboardingForm.city}
                  onChange={(e) =>
                    setOnboardingForm({ ...onboardingForm, city: e.target.value })
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:border-blue-500 outline-none text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Business Contact Phone *
                </label>
                <input
                  type="tel"
                  required
                  placeholder="+254 7..."
                  value={onboardingForm.phone}
                  onChange={(e) =>
                    setOnboardingForm({ ...onboardingForm, phone: e.target.value })
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:border-blue-500 outline-none font-mono text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Store Description & Dispatch Location *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Describe your merchandise and dispatch location..."
                  value={onboardingForm.description}
                  onChange={(e) =>
                    setOnboardingForm({ ...onboardingForm, description: e.target.value })
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:border-blue-500 outline-none text-xs"
                />
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition-all shadow-md flex items-center justify-center gap-2 text-xs"
              >
                <Store className="w-4 h-4" />
                <span>Launch Real Merchant Store</span>
              </button>
            </div>
          </form>

          {/* Existing Real Vendor Sign-In */}
          <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <span className="text-slate-500">Already registered as a real vendor?</span>
            <form onSubmit={handleVendorEmailSignIn} className="flex flex-wrap items-center gap-2">
              <input
                type="email"
                required
                placeholder="Enter vendor email..."
                value={vendorSignInEmail}
                onChange={(e) => setVendorSignInEmail(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-300 focus:border-blue-500 outline-none text-xs min-h-[38px]"
              />
              <input
                type="password"
                required
                placeholder="Password..."
                value={vendorSignInPassword}
                onChange={(e) => setVendorSignInPassword(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-300 focus:border-blue-500 outline-none text-xs min-h-[38px]"
              />
              <button
                type="submit"
                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl whitespace-nowrap transition-colors min-h-[38px]"
              >
                Sign In
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const vendorOrderRecords = getVendorOrders(currentVendor.id);

  const totalRevenue = vendorOrderRecords.reduce((sum, record) => {
    return (
      sum +
      record.items.reduce((itemSum, item) => itemSum + item.price * item.quantity, 0)
    );
  }, 0);

  const totalItemsSold = vendorOrderRecords.reduce((sum, record) => {
    return sum + record.items.reduce((itemSum, item) => itemSum + item.quantity, 0);
  }, 0);

  const handleOpenAdd = () => {
    setEditingProduct(null);
    setProductForm({
      title: '',
      categoryId: categories[0]?.id || 'cat-1',
      description: '',
      price: 1500,
      originalPrice: '',
      stock: 10,
      isActive: true,
      isFeatured: false,
    });
    setPhotoSlots([]);
    setPhotoError(null);
    setFormError(null);
    setIsAddModalOpen(true);
  };

  const handleOpenEdit = (p: Product) => {
    setEditingProduct(p);
    setProductForm({
      title: p.title,
      categoryId: p.categoryId || categories[0]?.id || 'cat-1',
      description: p.description,
      price: p.price,
      originalPrice: p.originalPrice ?? '',
      stock: p.stock,
      isActive: p.isActive,
      isFeatured: Boolean(p.isFeatured),
    });

    const existingUrls = p.images && p.images.length > 0 ? p.images : p.image ? [p.image] : [];
    setPhotoSlots(
      existingUrls.slice(0, 4).map((url, idx) => {
        const match = url.match(/\/images\/(\d+)$/);
        const existingPosition = match ? Number(match[1]) : idx;
        return {
          key: `existing-${p.id}-${existingPosition}-${idx}`,
          previewUrl: url,
          existingPosition,
        };
      })
    );
    setPhotoError(null);
    setFormError(null);
    setIsAddModalOpen(true);
  };

  const handlePhotoFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setPhotoError(null);
    const remainingSlots = 4 - photoSlots.length;
    if (remainingSlots <= 0) {
      setPhotoError('You can attach at most 4 photos per product.');
      e.target.value = '';
      return;
    }

    const picked = Array.from(files).slice(0, remainingSlots);
    if (files.length > remainingSlots) {
      setPhotoError(`Only ${remainingSlots} more photo(s) allowed (maximum 4 per product).`);
    }

    setIsProcessingPhotos(true);
    try {
      const compressedList: EditablePhotoSlot[] = [];
      for (const file of picked) {
        const result = await compressProductImage(file);
        compressedList.push({
          key: `upload-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          previewUrl: result.dataUrl,
          dataUrl: result.dataUrl,
          sizeBytes: result.sizeBytes,
          dimensions: result.dimensions,
        });
      }
      setPhotoSlots((prev) => [...prev, ...compressedList].slice(0, 4));
    } catch (err: any) {
      setPhotoError(err?.message || 'Could not process one of the selected images.');
    } finally {
      setIsProcessingPhotos(false);
      e.target.value = '';
    }
  };

  const handleRemovePhotoSlot = (slotKey: string) => {
    setPhotoSlots((prev) => prev.filter((item) => item.key !== slotKey));
  };

  const [isGeneratingAiCopy, setIsGeneratingAiCopy] = useState(false);

  const handleGenerateAiCopy = async () => {
    if (!productForm.title.trim()) {
      setFormError('Please enter a product title first so AI can generate the description.');
      return;
    }
    setIsGeneratingAiCopy(true);
    setFormError(null);
    try {
      const cat = categories.find((c) => c.id === productForm.categoryId);
      const res = await fetch('/api/gemini/generate-description', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: productForm.title,
          categoryName: cat?.name || 'General Goods',
          bulletPoints: productForm.description || '',
        }),
      });
      if (!res.ok) throw new Error('AI generation failed');
      const data = await res.json();
      if (data.description) {
        setProductForm((prev) => ({
          ...prev,
          description: data.description,
        }));
      }
    } catch {
      setFormError('Could not generate AI description right now. You can type it manually.');
    } finally {
      setIsGeneratingAiCopy(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (photoSlots.length < 1 || photoSlots.length > 4) {
      setFormError('Please attach between 1 and 4 product photos (JPEG, PNG, or WebP).');
      return;
    }

    const numericPrice = Math.round(Number(productForm.price));
    if (!Number.isInteger(numericPrice) || numericPrice <= 0) {
      setFormError('Selling price must be a positive whole number in KES.');
      return;
    }

    const origRaw = String(productForm.originalPrice ?? '').trim();
    const numericOriginal = origRaw ? Math.round(Number(origRaw)) : null;

    const imagesPayload: VendorProductImagePayload[] = photoSlots.map((slot) =>
      slot.dataUrl
        ? { dataUrl: slot.dataUrl }
        : { existingPosition: slot.existingPosition ?? 0 }
    );

    setIsSavingProduct(true);
    try {
      const payload = {
        title: productForm.title.trim(),
        categoryId: productForm.categoryId,
        description: productForm.description.trim(),
        price: numericPrice,
        originalPrice: numericOriginal && numericOriginal > numericPrice ? numericOriginal : null,
        stock: Math.max(0, Math.round(Number(productForm.stock) || 0)),
        isActive: productForm.isActive,
        isFeatured: productForm.isFeatured,
        images: imagesPayload,
      };

      const res = editingProduct
        ? await updateProduct(editingProduct.id, payload)
        : await addProduct(payload);

      if (!res.success) {
        setFormError(res.message);
        return;
      }

      setIsAddModalOpen(false);
      notify(res.message, 'success');
    } finally {
      setIsSavingProduct(false);
    }
  };

  const handleToggleActive = async (productId: string) => {
    setBusyProductId(productId);
    try {
      const res = await toggleProductActive(productId);
      notify(res.message, res.success ? 'success' : 'error');
    } finally {
      setBusyProductId(null);
    }
  };

  const handleConfirmDelete = async (productId: string) => {
    setBusyProductId(productId);
    try {
      const res = await deleteProduct(productId);
      setConfirmDeleteId(null);
      notify(res.message, res.success ? 'success' : 'error');
    } finally {
      setBusyProductId(null);
    }
  };

  const handleUpdateProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateVendorProfile(currentVendor.id, profileForm);
    notify('Shop profile updated successfully!', 'success');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      {/* Status Banner */}
      {currentVendor.status === 'pending' && (
        <div className="p-4 bg-amber-50 rounded-2xl border border-amber-300 text-amber-950 flex items-start gap-3">
          <Clock className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <div className="font-bold text-sm text-amber-900">
              Store Pending Approval by the Administrator
            </div>
            <p>
              Your store is registered and under review. Once the administrator approves your store in the Admin Panel, you can publish products live to the public storefront.
            </p>
          </div>
        </div>
      )}

      {currentVendor.status === 'suspended' && (
        <div className="p-4 bg-rose-50 rounded-2xl border border-rose-300 text-rose-950 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <div className="font-bold text-sm text-rose-900">Merchant Account Suspended</div>
            <p>
              This shop has been suspended by the platform administrator. Active listings are hidden from customer searches.
            </p>
          </div>
        </div>
      )}

      {feedbackBanner && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            feedbackBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{feedbackBanner.text}</span>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="p-1 rounded-lg hover:bg-black/5"
            aria-label="Close message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Header Card */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {currentVendor.logo ? (
            <img
              src={currentVendor.logo}
              alt={currentVendor.storeName}
              className="w-16 h-16 rounded-2xl object-cover border border-slate-200 bg-slate-50 shadow-xs"
            />
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shrink-0">
              <Store className="w-7 h-7" />
            </div>
          )}
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-extrabold text-slate-900">
                {currentVendor.storeName}
              </h1>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                  currentVendor.status === 'approved'
                    ? 'bg-emerald-100 text-emerald-800'
                    : currentVendor.status === 'pending'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-rose-100 text-rose-800'
                }`}
              >
                {currentVendor.status}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Managed by {currentUser?.fullName || 'Vendor'} ({currentUser?.email || ''}) • {currentVendor.city}
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto md:justify-end">
          {onBackToStore && (
            <button
              type="button"
              onClick={onBackToStore}
              aria-label="Back to store"
              className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 min-h-[44px]"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>Back to store</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleOpenAdd}
            disabled={currentVendor.status !== 'approved'}
            className="flex-1 md:flex-initial px-4 py-2.5 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-md shadow-orange-600/20 transition-all flex items-center justify-center gap-1.5 min-h-[44px]"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Add New Product</span>
          </button>
          <button
            type="button"
            onClick={promptLogout}
            aria-label="Log out"
            className="px-3.5 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 min-h-[44px]"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Log out</span>
          </button>
        </div>
      </div>

      {/* Metric Cards Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <div className="text-xs font-medium text-slate-500 flex items-center justify-between">
            <span>Store Revenue</span>
            <DollarSign className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-extrabold text-slate-900">
            {formatPrice(totalRevenue)}
          </div>
          <span className="text-[10px] text-slate-400">Strictly isolated to your items</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <div className="text-xs font-medium text-slate-500 flex items-center justify-between">
            <span>Products Listed</span>
            <Package className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-xl font-extrabold text-slate-900">
            {vendorProducts.length}
          </div>
          <span className="text-[10px] text-slate-400">
            {vendorProducts.filter((p) => p.isActive).length} active on store
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <div className="text-xs font-medium text-slate-500 flex items-center justify-between">
            <span>Items Sold</span>
            <TrendingUp className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-xl font-extrabold text-slate-900">
            {totalItemsSold}
          </div>
          <span className="text-[10px] text-slate-400">Across customer orders</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <div className="text-xs font-medium text-slate-500 flex items-center justify-between">
            <span>Orders Handled</span>
            <ShoppingBag className="w-4 h-4 text-orange-600" />
          </div>
          <div className="text-xl font-extrabold text-slate-900">
            {vendorOrderRecords.length}
          </div>
          <span className="text-[10px] text-slate-400">Containing your items</span>
        </div>
      </div>

      {/* Tabs Header */}
      <div className="flex border-b border-slate-200 gap-6 text-sm font-semibold">
        <button
          type="button"
          onClick={() => setActiveTab('products')}
          className={`pb-3 transition-colors flex items-center gap-2 ${
            activeTab === 'products'
              ? 'border-b-2 border-orange-600 text-orange-600'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Package className="w-4 h-4" />
          <span>Product Catalog ({vendorProducts.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('orders')}
          className={`pb-3 transition-colors flex items-center gap-2 ${
            activeTab === 'orders'
              ? 'border-b-2 border-orange-600 text-orange-600'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <ShoppingBag className="w-4 h-4" />
          <span>Fulfillment Orders ({vendorOrderRecords.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('profile')}
          className={`pb-3 transition-colors flex items-center gap-2 ${
            activeTab === 'profile'
              ? 'border-b-2 border-orange-600 text-orange-600'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Store className="w-4 h-4" />
          <span>Shop Profile Settings</span>
        </button>
      </div>

      {/* TAB 1: Product Inventory Table */}
      {activeTab === 'products' && (
        <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-sm text-slate-900">Inventory Management (Database)</h3>
              <p className="text-xs text-slate-500">
                All products and photos are saved directly to Turso for your approved store.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void refreshVendorProducts()}
                disabled={isVendorProductsLoading}
                className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isVendorProductsLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={handleOpenAdd}
                disabled={currentVendor.status !== 'approved'}
                className="text-xs bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Item</span>
              </button>
            </div>
          </div>

          {vendorProductsError && (
            <div className="p-4 bg-rose-50 border-b border-rose-200 text-xs text-rose-800">
              {vendorProductsError}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-3">Category</th>
                  <th className="py-3 px-3">Price</th>
                  <th className="py-3 px-3">Stock</th>
                  <th className="py-3 px-3">Photos</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {isVendorProductsLoading ? (
                  <tr>
                    <td colSpan={7} className="text-center py-10 text-slate-400">
                      <Loader2 className="w-5 h-5 animate-spin inline-block mr-2" />
                      Loading your product catalog...
                    </td>
                  </tr>
                ) : vendorProducts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-10 text-slate-400">
                      No products in catalog yet. Click &quot;Add New Product&quot; to start selling.
                    </td>
                  </tr>
                ) : (
                  vendorProducts.map((p) => {
                    const photoCount = p.images?.length || (p.image ? 1 : 0);
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            {p.image ? (
                              <img
                                src={p.image}
                                alt={p.title}
                                className="w-10 h-10 rounded-lg object-cover bg-slate-100 border border-slate-200 flex-shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 flex-shrink-0">
                                <Package className="w-4 h-4" />
                              </div>
                            )}
                            <div className="min-w-0 max-w-xs">
                              <span className="font-bold text-slate-900 block truncate">
                                {p.title}
                              </span>
                              <span className="text-[10px] text-slate-400 font-mono">
                                ID: {p.id}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span className="bg-slate-100 px-2 py-0.5 rounded text-[11px] font-medium text-slate-700">
                            {p.categoryName}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-bold text-slate-900">
                          {formatPrice(p.price)}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`font-semibold ${
                              p.stock <= 5 ? 'text-orange-600' : 'text-emerald-700'
                            }`}
                          >
                            {p.stock} units
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <span className="text-[10px] font-mono text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded">
                            {photoCount} {photoCount === 1 ? 'photo' : 'photos'}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <button
                            type="button"
                            disabled={busyProductId === p.id}
                            onClick={() => void handleToggleActive(p.id)}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 ${
                              p.isActive
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {p.isActive ? (
                              <>
                                <Eye className="w-3 h-3" /> Active
                              </>
                            ) : (
                              <>
                                <EyeOff className="w-3 h-3" /> Inactive
                              </>
                            )}
                          </button>
                        </td>
                        <td className="py-3 px-4 text-right space-x-1">
                          {confirmDeleteId === p.id ? (
                            <span className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={busyProductId === p.id}
                                onClick={() => void handleConfirmDelete(p.id)}
                                className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded text-[10px] font-bold"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 bg-slate-200 text-slate-700 rounded text-[10px] font-bold"
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(p)}
                                className="p-1.5 text-slate-500 hover:text-blue-600 rounded-lg hover:bg-slate-100 transition-colors"
                                title="Edit Product"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(p.id)}
                                className="p-1.5 text-slate-500 hover:text-rose-600 rounded-lg hover:bg-slate-100 transition-colors"
                                title="Delete Product"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: Vendor Orders Table */}
      {activeTab === 'orders' && (
        <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs space-y-4 p-5">
          <div>
            <h3 className="font-bold text-sm text-slate-900">Store Order Fulfillment</h3>
            <p className="text-xs text-slate-500">
              You only see order items assigned to your store.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-3">Order Ref</th>
                  <th className="py-3 px-3">Customer & Address</th>
                  <th className="py-3 px-3">Your Store Items</th>
                  <th className="py-3 px-3">Item Subtotal</th>
                  <th className="py-3 px-3">Fulfillment Status</th>
                  <th className="py-3 px-3 text-right">Update Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {vendorOrderRecords.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-10 text-slate-400">
                      No orders placed for this vendor yet.
                    </td>
                  </tr>
                ) : (
                  vendorOrderRecords.map(({ order, items }) => (
                    <tr key={order.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-3 align-top">
                        <span className="font-bold text-slate-900 block">{order.orderNumber}</span>
                        <span className="text-[10px] text-slate-400">
                          {new Date(order.createdAt).toLocaleDateString()}
                        </span>
                      </td>
                      <td className="py-3 px-3 align-top max-w-xs">
                        <span className="font-medium text-slate-800 block">
                          {order.customerName}
                        </span>
                        <span className="text-[11px] text-slate-500 block truncate">
                          {order.shippingAddress}, {order.city}
                        </span>
                      </td>
                      <td className="py-3 px-3 align-top space-y-1.5">
                        {items.map((item) => (
                          <div key={item.id} className="flex items-center gap-2">
                            {item.productImage ? (
                              <img
                                src={item.productImage}
                                alt=""
                                className="w-8 h-8 rounded object-cover flex-shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded bg-slate-100 flex items-center justify-center text-slate-400 shrink-0">
                                <Package className="w-4 h-4" />
                              </div>
                            )}
                            <div className="truncate">
                              <span className="font-semibold block truncate">
                                {item.productTitle}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                Qty: {item.quantity} × {formatPrice(item.price)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </td>
                      <td className="py-3 px-3 align-top font-bold text-slate-900">
                        {formatPrice(
                          items.reduce((sum, item) => sum + item.price * item.quantity, 0)
                        )}
                      </td>
                      <td className="py-3 px-3 align-top space-y-1">
                        {items.map((item) => (
                          <span
                            key={item.id}
                            className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800"
                          >
                            {item.status}
                          </span>
                        ))}
                      </td>
                      <td className="py-3 px-3 align-top text-right space-y-1">
                        {items.map((item) => (
                          <select
                            key={item.id}
                            value={item.status}
                            onChange={(e) => {
                              const res = updateOrderItemStatus(
                                order.id,
                                item.id,
                                e.target.value as OrderStatus
                              );
                              if (!res.success) notify(res.message, 'error');
                            }}
                            className="bg-slate-100 border border-slate-300 rounded px-2 py-1 text-[11px] font-medium outline-none focus:border-orange-500"
                          >
                            <option value="Pending">Pending</option>
                            <option value="Processing">Processing</option>
                            <option value="Shipped">Shipped</option>
                            <option value="Delivered">Delivered</option>
                            <option value="Cancelled">Cancelled</option>
                          </select>
                        ))}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: Shop Profile Settings */}
      {activeTab === 'profile' && (
        <form
          onSubmit={handleUpdateProfile}
          className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs max-w-2xl space-y-4"
        >
          <div>
            <h3 className="font-bold text-sm text-slate-900">Edit Shop Profile</h3>
            <p className="text-xs text-slate-500">
              Customize your storefront branding, description, and contact info.
            </p>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Store Name</label>
              <input
                type="text"
                required
                value={profileForm.storeName}
                onChange={(e) => setProfileForm({ ...profileForm, storeName: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:border-orange-500 outline-none"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Store Description</label>
              <textarea
                rows={3}
                required
                value={profileForm.description}
                onChange={(e) => setProfileForm({ ...profileForm, description: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:border-orange-500 outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Phone Number</label>
                <input
                  type="text"
                  required
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:border-orange-500 outline-none font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">City / Region</label>
                <input
                  type="text"
                  required
                  value={profileForm.city}
                  onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:border-orange-500 outline-none"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="submit"
              className="px-5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold shadow-md transition-all flex items-center gap-1.5 min-h-[44px]"
            >
              <Save className="w-4 h-4" />
              <span>Save Profile</span>
            </button>

            <button
              type="button"
              onClick={promptLogout}
              aria-label="Log out"
              className="px-4 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 min-h-[44px]"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Log out</span>
            </button>
          </div>
        </form>
      )}

      {/* Add / Edit Product Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-xl p-6 shadow-2xl border border-slate-200 space-y-4 animate-in zoom-in-95 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-extrabold text-base text-slate-900">
                {editingProduct ? 'Edit Product' : 'Add New Product to Catalog'}
              </h3>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 font-semibold">
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveProduct} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Product Title * (3–120 characters)
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={120}
                  value={productForm.title}
                  onChange={(e) => setProductForm({ ...productForm, title: e.target.value })}
                  placeholder="e.g. 50W Solar Panel with Battery Pack"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:border-orange-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category *</label>
                  <select
                    value={productForm.categoryId}
                    onChange={(e) =>
                      setProductForm({ ...productForm, categoryId: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:border-orange-500 outline-none"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Stock Quantity *</label>
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    required
                    value={productForm.stock}
                    onChange={(e) =>
                      setProductForm({ ...productForm, stock: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:border-orange-500 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Selling Price (KES) *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={productForm.price}
                    onChange={(e) =>
                      setProductForm({ ...productForm, price: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:border-orange-500 outline-none font-semibold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Original Price (Optional Strikethrough)
                  </label>
                  <input
                    type="number"
                    min={0}
                    placeholder="Optional higher price"
                    value={productForm.originalPrice}
                    onChange={(e) =>
                      setProductForm({ ...productForm, originalPrice: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:border-orange-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700">Description * (max 2000 chars)</label>
                  <button
                    type="button"
                    onClick={handleGenerateAiCopy}
                    disabled={isGeneratingAiCopy || !productForm.title.trim()}
                    className="text-[11px] font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 px-2.5 py-1 rounded-lg flex items-center gap-1.5 transition-colors disabled:opacity-40"
                  >
                    {isGeneratingAiCopy ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin text-purple-600" />
                        <span>Generating Copy...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3 h-3 text-amber-500" />
                        <span>AI Auto-Write</span>
                      </>
                    )}
                  </button>
                </div>
                <textarea
                  rows={3}
                  required
                  maxLength={2000}
                  value={productForm.description}
                  onChange={(e) => setProductForm({ ...productForm, description: e.target.value })}
                  placeholder="Detail the specifications, materials, warranty, or origin..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:border-orange-500 outline-none"
                />
              </div>

              {/* Multi-Photo Real File Upload (1 to 4 JPEG/PNG/WebP photos, auto-compressed <= 400KB) */}
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-bold text-slate-800 block">
                      Product Photos * ({photoSlots.length}/4)
                    </span>
                    <span className="text-[10px] text-slate-500">
                      Upload 1 to 4 real JPEG, PNG, or WebP files. Auto-resized under 1000px &amp; 400 KB.
                    </span>
                  </div>
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer transition-colors shrink-0">
                    {isProcessingPhotos ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>{isProcessingPhotos ? 'Compressing...' : 'Choose Photos'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      disabled={isProcessingPhotos || photoSlots.length >= 4}
                      onChange={handlePhotoFilesSelected}
                      className="hidden"
                    />
                  </label>
                </div>

                {photoError && (
                  <p className="text-[11px] font-semibold text-rose-700 bg-rose-50 px-2.5 py-1.5 rounded-lg border border-rose-200">
                    {photoError}
                  </p>
                )}

                {photoSlots.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {photoSlots.map((slot, idx) => (
                      <div
                        key={slot.key}
                        className="relative rounded-xl overflow-hidden border border-slate-200 bg-white aspect-square group"
                      >
                        <img
                          src={slot.previewUrl}
                          alt={`Upload preview ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        {idx === 0 && (
                          <span className="absolute bottom-1.5 left-1.5 bg-orange-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded">
                            Primary
                          </span>
                        )}
                        {slot.sizeBytes && (
                          <span className="absolute top-1.5 left-1.5 bg-slate-900/75 text-white text-[9px] font-mono px-1.5 py-0.5 rounded">
                            {Math.round(slot.sizeBytes / 1024)}KB
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemovePhotoSlot(slot.key)}
                          aria-label={`Remove photo ${idx + 1}`}
                          className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center shadow"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={productForm.isActive}
                    onChange={(e) => setProductForm({ ...productForm, isActive: e.target.checked })}
                    className="rounded text-orange-600 focus:ring-orange-500"
                  />
                  <span>Active and visible in storefront</span>
                </label>

                <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={productForm.isFeatured}
                    onChange={(e) =>
                      setProductForm({ ...productForm, isFeatured: e.target.checked })
                    }
                    className="rounded text-orange-600 focus:ring-orange-500"
                  />
                  <span>Mark as Featured</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingProduct || isProcessingPhotos}
                  className="px-5 py-2 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white rounded-xl font-bold shadow-md flex items-center gap-1.5"
                >
                  {isSavingProduct && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {isSavingProduct
                      ? 'Saving...'
                      : editingProduct
                      ? 'Save Changes'
                      : 'Add to Inventory'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
