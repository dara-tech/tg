'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Plus,
  Search,
  SlidersHorizontal,
  X,
  Check,
  Pencil,
  Share2,
  Copy,
  Trash2,
  Package,
  SearchX,
  ImagePlus,
  Store as StoreIcon,
  RefreshCw,
  Send,
} from 'lucide-react';
import { call as mtprotoCall } from '@/core/telegram/mtproto.client';
import { toast } from '@/components/ui/Toast';

interface StoreProduct {
  id: string;
  msgId?: number;
  name: string;
  price: number;
  category: string;
  stock: number;
  description?: string;
  imageUrl?: string;
}

interface StoreChannel {
  id: string;
  channelId: number;
  accessHash: string;
  title: string;
}

type StoreSheet = 'filter' | 'stores' | 'newstore' | 'category' | 'delete' | null;

const ITEM_PREFIX = '[STORE_ITEM]';
const STORE_CHANNEL_KEY = 'tg_store_channel_id_v1';
const STORE_CHANNELS_LIST_KEY = 'tg_store_channels_v1';
const DEFAULT_CATEGORIES = ['General', 'Fashion', 'Food', 'Home', 'Beauty'];
const HAIRLINE = 'border-tg-text-secondary/15';

function formatPostText(p: StoreProduct, storeTitle: string): string {
  const lines = [p.name, `$${p.price.toFixed(2)}${p.category ? ` · ${p.category}` : ''}`];
  if (p.description) lines.push('', p.description);
  lines.push('', storeTitle);
  return lines.join('\n');
}

function getStockMeta(p: StoreProduct) {
  if (p.stock <= 0) {
    return {
      badge: 'Sold out',
      badgeCls: 'text-[#FF6961]',
      pillLabel: 'Sold out',
      pillTextCls: 'text-[#FF6961]',
      dotCls: 'bg-[#FF453A]',
      units: 'Out of stock',
    };
  }
  if (p.stock <= 5) {
    return {
      badge: `Only ${p.stock} left`,
      badgeCls: 'text-[#FFB020]',
      pillLabel: `Only ${p.stock} left`,
      pillTextCls: 'text-[#FFB020]',
      dotCls: 'bg-[#FF9F0A]',
      units: `${p.stock} unit${p.stock === 1 ? '' : 's'}`,
    };
  }
  return {
    badge: '',
    badgeCls: '',
    pillLabel: `In stock · ${p.stock}`,
    pillTextCls: 'text-[#B8B8BD]',
    dotCls: 'bg-[#30D158]',
    units: `${p.stock} unit${p.stock === 1 ? '' : 's'}`,
  };
}

export default function StoreScreen() {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const copiedTimerRef = useRef<number | null>(null);

  const [stores, setStores] = useState<StoreChannel[]>(() => {
    try {
      const raw = localStorage.getItem(STORE_CHANNELS_LIST_KEY);
      return raw ? (JSON.parse(raw) as StoreChannel[]) : [];
    } catch {
      return [];
    }
  });

  const [selectedChannelId, setSelectedChannelId] = useState<string>(
    () => localStorage.getItem(STORE_CHANNEL_KEY) || ''
  );
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sheet, setSheet] = useState<StoreSheet>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<StoreProduct | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [storeTitle, setStoreTitle] = useState('');
  const [storeAbout, setStoreAbout] = useState('');
  const [creatingStore, setCreatingStore] = useState(false);
  const [customCat, setCustomCat] = useState('');

  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [catInput, setCatInput] = useState('General');
  const [stock, setStock] = useState('10');
  const [desc, setDesc] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
    };
  }, []);

  const compressImage = (file: File): Promise<string> =>
    new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxW = 240;
          const scale = Math.min(1, maxW / img.width);
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.55));
        };
        img.onerror = () => resolve('');
        img.src = String(reader.result || '');
      };
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });

  const activeStore = useMemo(
    () => stores.find((s) => s.id === selectedChannelId) || stores[0] || null,
    [stores, selectedChannelId]
  );

  const getInputPeer = (store: StoreChannel) => ({
    _: 'inputPeerChannel',
    channel_id: store.channelId,
    access_hash: store.accessHash,
  });

  const loadProducts = async (store: StoreChannel | null = activeStore) => {
    if (!store) {
      setProducts([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await mtprotoCall<{ messages?: Array<{ id: number; message?: string }> }>(
        'messages.getHistory',
        {
          peer: getInputPeer(store),
          offset_id: 0,
          offset_date: 0,
          add_offset: 0,
          limit: 50,
          max_id: 0,
          min_id: 0,
          hash: 0,
        }
      );
      const parsed: StoreProduct[] = [];
      for (const m of res?.messages || []) {
        if (typeof m.message === 'string' && m.message.startsWith(ITEM_PREFIX)) {
          try {
            const obj = JSON.parse(m.message.slice(ITEM_PREFIX.length).trim()) as Partial<StoreProduct>;
            if (obj.name) {
              parsed.push({
                id: String(m.id),
                msgId: m.id,
                name: obj.name,
                price: Number(obj.price) || 0,
                category: obj.category || 'General',
                stock: Number(obj.stock) ?? 1,
                description: obj.description,
                imageUrl: obj.imageUrl,
              });
            }
          } catch {
            // skip malformed item
          }
        }
      }
      setProducts(parsed);
    } catch {
      toast('Failed to load store items from Telegram', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadProducts(activeStore);
  }, [activeStore?.id]);

  const detailProduct = useMemo(
    () => (detailId ? products.find((p) => p.id === detailId) || null : null),
    [detailId, products]
  );

  useEffect(() => {
    if (detailId && !loading && !products.some((p) => p.id === detailId)) {
      setDetailId(null);
    }
  }, [detailId, loading, products]);

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    products.forEach((p) => set.add(p.category || 'General'));
    return Array.from(set);
  }, [products]);

  const storeCategoryCount = Math.max(0, categories.length - 1);

  const matchesSearch = (p: StoreProduct, q: string) =>
    !q || p.name.toLowerCase().includes(q) || (p.category || 'General').toLowerCase().includes(q);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (category !== 'All' && p.category !== category) return false;
      if (inStockOnly && p.stock <= 0) return false;
      if (!matchesSearch(p, q)) return false;
      return true;
    });
  }, [products, category, search, inStockOnly]);

  const categoryCounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = products.filter(
      (p) => (!inStockOnly || p.stock > 0) && matchesSearch(p, q)
    );
    const counts: Record<string, number> = { All: base.length };
    base.forEach((p) => {
      const c = p.category || 'General';
      counts[c] = (counts[c] || 0) + 1;
    });
    return counts;
  }, [products, inStockOnly, search]);

  const activeFilterCount = (category !== 'All' ? 1 : 0) + (inStockOnly ? 1 : 0);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>(DEFAULT_CATEGORIES);
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    if (catInput.trim()) set.add(catInput.trim());
    return Array.from(set);
  }, [products, catInput]);

  const canSaveForm = !!name.trim() && !!price.trim();

  const resetFormFields = () => {
    setName('');
    setPrice('');
    setCatInput('General');
    setStock('10');
    setDesc('');
    setImageUrl('');
  };

  const resetFilters = () => {
    setSearch('');
    setCategory('All');
    setInStockOnly(false);
  };

  const openNewStoreSheet = () => {
    setStoreTitle('');
    setStoreAbout('');
    setSheet('newstore');
  };

  const openAddForm = () => {
    if (!activeStore) {
      openNewStoreSheet();
      return;
    }
    setEditingProduct(null);
    resetFormFields();
    setFormOpen(true);
  };

  const openEditForm = (p: StoreProduct) => {
    setEditingProduct(p);
    setName(p.name);
    setPrice(String(p.price));
    setCatInput(p.category || 'General');
    setStock(String(p.stock));
    setDesc(p.description || '');
    setImageUrl(p.imageUrl || '');
    setFormOpen(true);
  };

  const closeForm = () => {
    if (saving) return;
    if (sheet === 'category') setSheet(null);
    setFormOpen(false);
    setEditingProduct(null);
  };

  const closeDetail = () => {
    if (deleting) return;
    if (sheet === 'delete') setSheet(null);
    setDetailId(null);
    setCopied(false);
  };

  const handleSelectStore = (id: string) => {
    setSheet(null);
    if (id === activeStore?.id) return;
    setSelectedChannelId(id);
    localStorage.setItem(STORE_CHANNEL_KEY, id);
    resetFilters();
    setDetailId(null);
    setProducts([]);
    setLoading(true);
  };

  const handleImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const compressed = await compressImage(file);
    if (compressed) setImageUrl(compressed);
  };

  const handleSaveProduct = async () => {
    if (!activeStore) {
      openNewStoreSheet();
      return;
    }
    if (!name.trim() || !price.trim()) {
      toast('Name and price are required', 'error');
      return;
    }
    if (saving) return;
    setSaving(true);
    try {
      const payload: Omit<StoreProduct, 'id'> = {
        name: name.trim(),
        price: Number(price) || 0,
        category: catInput.trim() || 'General',
        stock: Math.max(0, Math.floor(Number(stock) || 0)),
        description: desc.trim() || undefined,
        imageUrl: imageUrl || undefined,
      };
      if (editingProduct?.msgId) {
        await mtprotoCall('messages.editMessage', {
          peer: getInputPeer(activeStore),
          id: editingProduct.msgId,
          message: `${ITEM_PREFIX}\n${JSON.stringify(payload)}`,
        });
        toast('Product updated on Telegram!', 'success');
      } else {
        await mtprotoCall('messages.sendMessage', {
          peer: getInputPeer(activeStore),
          message: `${ITEM_PREFIX}\n${JSON.stringify(payload)}`,
          random_id: Math.floor(Math.random() * 1e15),
        });
        toast('Product saved to Telegram!', 'success');
      }
      if (sheet === 'category') setSheet(null);
      setFormOpen(false);
      setEditingProduct(null);
      resetFormFields();
      void loadProducts(activeStore);
    } catch {
      toast('Failed to save product to Telegram', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = async (prod: StoreProduct) => {
    if (!activeStore || !prod.msgId || deleting) return;
    setDeleting(true);
    try {
      await mtprotoCall('channels.deleteMessages', {
        channel: {
          _: 'inputChannel',
          channel_id: activeStore.channelId,
          access_hash: activeStore.accessHash,
        },
        id: [prod.msgId],
      });
      setProducts((prev) => prev.filter((p) => p.id !== prod.id));
      setSheet(null);
      setDetailId(null);
      toast('Product deleted from Telegram', 'info');
    } catch {
      toast('Failed to delete product', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleCreateStore = async () => {
    if (creatingStore || !storeTitle.trim()) return;
    setCreatingStore(true);
    try {
      const res = await mtprotoCall<{
        chats?: Array<{ id: number; access_hash?: string; title?: string }>;
      }>('channels.createChannel', {
        broadcast: true,
        title: storeTitle.trim(),
        about: storeAbout.trim() || 'Telegram Store Catalog',
      });
      const created = res?.chats?.[0];
      if (created?.id && created?.access_hash) {
        const newStore: StoreChannel = {
          id: `c_${created.id}`,
          channelId: created.id,
          accessHash: created.access_hash,
          title: created.title || storeTitle.trim(),
        };
        const nextStores = [newStore, ...stores];
        setStores(nextStores);
        localStorage.setItem(STORE_CHANNELS_LIST_KEY, JSON.stringify(nextStores));
        localStorage.setItem(STORE_CHANNEL_KEY, newStore.id);
        setSelectedChannelId(newStore.id);
        resetFilters();
        setDetailId(null);
        setProducts([]);
        setLoading(true);
        toast(`Created store "${newStore.title}"!`, 'success');
      }
      setSheet(null);
      setStoreTitle('');
      setStoreAbout('');
    } catch {
      toast('Failed to create store channel', 'error');
    } finally {
      setCreatingStore(false);
    }
  };

  const handleShareProduct = async () => {
    if (!detailProduct) return;
    const text = formatPostText(detailProduct, activeStore?.title || 'Store');
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: detailProduct.name, text });
        return;
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      toast('Product post copied', 'success');
    } catch {
      toast('Could not share product', 'error');
    }
  };

  const handleCopyPost = async () => {
    if (!detailProduct) return;
    try {
      await navigator.clipboard.writeText(formatPostText(detailProduct, activeStore?.title || 'Store'));
      setCopied(true);
      toast('Product post copied', 'success');
      if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast('Could not copy product post', 'error');
    }
  };

  const applyCustomCategory = () => {
    const value = customCat.trim();
    if (!value) return;
    setCatInput(value);
    setCustomCat('');
    setSheet(null);
  };

  const sheetLocked = creatingStore || deleting;
  const closeSheet = () => {
    if (!sheetLocked) setSheet(null);
  };

  const detailStock = detailProduct ? getStockMeta(detailProduct) : null;

  const sheetWrapClass =
    'fixed inset-0 z-[170] flex flex-col justify-end bg-black/60 animate-fade-in';
  const sheetPanelClass =
    'relative max-h-[85vh] w-full max-w-md mx-auto overflow-y-auto scrollbar-hide rounded-t-[28px] bg-tg-bg-secondary px-4 pt-2 animate-slide-up';
  const sheetPanelStyle = {
    paddingBottom: 'max(env(safe-area-inset-bottom, 24px), 24px)',
  };

  return (
    <div className="relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-tg-bg text-tg-text">
      {/* Header */}
      <header className="shrink-0 border-b border-tg-border/15 bg-tg-bg/95 backdrop-blur-2xl safe-top">
        <div className="mx-auto grid h-12 w-full max-w-xl grid-cols-[36px_1fr_36px] items-center px-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Back"
            className="grid h-9 w-9 place-items-center rounded-full border border-tg-border/30 bg-tg-bg-secondary text-tg-text transition-all hover:bg-tg-surface active:scale-95 md:hidden cursor-pointer"
          >
            <ChevronLeft className="h-[18px] w-[18px] stroke-[2.3] -ml-0.5" />
          </button>
          <span className="text-center text-[17px] font-bold truncate">Store</span>
          <button
            type="button"
            onClick={openAddForm}
            aria-label="Add product"
            className="grid h-9 w-9 place-items-center justify-self-end rounded-full bg-tg-blue text-white transition-all active:scale-95 cursor-pointer"
          >
            <Plus className="h-[18px] w-[18px] stroke-[2.3]" />
          </button>
        </div>
      </header>

      {!activeStore ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-8 text-center">
          <div className="mb-4 grid h-16 w-16 place-items-center rounded-full bg-tg-bg-secondary">
            <StoreIcon className="h-7 w-7 text-tg-text-hint" />
          </div>
          <p className="text-[15px] font-semibold text-tg-text">No store yet</p>
          <p className="mt-1.5 max-w-[250px] text-xs leading-relaxed text-tg-text-secondary">
            Create a Telegram channel store to post your products.
          </p>
          <button
            type="button"
            onClick={openNewStoreSheet}
            className="mt-5 inline-flex h-10 items-center gap-1.5 rounded-full bg-tg-blue px-5 text-xs font-semibold text-white transition-all active:scale-95 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Create store</span>
          </button>
        </div>
      ) : (
        <>
          {/* Store identity */}
          <div className="mx-auto flex w-full max-w-xl shrink-0 items-center gap-2.5 px-4 pb-3 pt-1.5">
            <div className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-xl bg-tg-bg-secondary text-[15px] font-bold text-tg-text">
              {(activeStore.title.trim()[0] || 'S').toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[15px] font-bold leading-tight tracking-[-0.01em]">
                {activeStore.title}
              </div>
              <div className="mt-0.5 truncate text-[11.5px] font-medium text-tg-text-secondary">
                {products.length} product{products.length === 1 ? '' : 's'} · {storeCategoryCount}{' '}
                {storeCategoryCount === 1 ? 'category' : 'categories'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSheet('stores')}
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-tg-bg-secondary pl-2 pr-2.5 text-xs font-semibold text-tg-blue transition-opacity active:opacity-75 cursor-pointer"
            >
              <ChevronsUpDown className="h-3.5 w-3.5" />
              <span>Switch</span>
            </button>
          </div>

          {/* Search + filter trigger */}
          <div className="mx-auto flex w-full max-w-xl shrink-0 gap-2 px-4">
            <div className="flex h-[38px] min-w-0 flex-1 items-center gap-[7px] rounded-xl bg-tg-bg-secondary px-2.5 text-tg-text-secondary">
              <Search className="h-4 w-4 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search products"
                className="min-w-0 flex-1 bg-transparent p-0 text-[13.5px] font-medium text-tg-text placeholder:font-normal placeholder:text-tg-text-secondary focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full bg-tg-surface text-[#C7C7CC] active:opacity-70 cursor-pointer"
                >
                  <X className="h-3 w-3 stroke-[2.4]" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSheet('filter')}
              aria-label="Filters"
              className={`relative grid h-[38px] w-[38px] shrink-0 place-items-center rounded-xl transition-colors active:opacity-75 cursor-pointer ${
                activeFilterCount > 0
                  ? 'bg-tg-blue/15 text-tg-blue'
                  : 'bg-tg-bg-secondary text-tg-text'
              }`}
            >
              <SlidersHorizontal className="h-[18px] w-[18px]" />
              {activeFilterCount > 0 && (
                <span className="absolute -right-[5px] -top-[5px] grid h-[15px] min-w-[15px] place-items-center rounded-full border-2 border-tg-bg bg-tg-blue px-1 text-[9px] font-bold leading-none text-white">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>

          {/* Active filters + result count */}
          {(category !== 'All' || inStockOnly || filtered.length !== products.length) && (
            <div className="mx-auto w-full max-w-xl shrink-0">
              {(category !== 'All' || inStockOnly) && (
                <div className="flex flex-wrap gap-1.5 px-4 pt-2.5">
                  {category !== 'All' && (
                    <button
                      type="button"
                      onClick={() => setCategory('All')}
                      className="inline-flex h-[26px] items-center gap-0.5 rounded-full bg-tg-blue/15 pl-2.5 pr-1.5 text-[11.5px] font-semibold text-tg-blue active:opacity-70 cursor-pointer"
                    >
                      <span>{category}</span>
                      <X className="h-3 w-3 stroke-[2.4]" />
                    </button>
                  )}
                  {inStockOnly && (
                    <button
                      type="button"
                      onClick={() => setInStockOnly(false)}
                      className="inline-flex h-[26px] items-center gap-0.5 rounded-full bg-tg-blue/15 pl-2.5 pr-1.5 text-[11.5px] font-semibold text-tg-blue active:opacity-70 cursor-pointer"
                    >
                      <span>In stock</span>
                      <X className="h-3 w-3 stroke-[2.4]" />
                    </button>
                  )}
                </div>
              )}
              {filtered.length !== products.length && (
                <div className="px-[18px] pt-2 text-[11px] font-semibold tracking-[0.01em] text-tg-text-hint">
                  {filtered.length} of {products.length} products
                </div>
              )}
            </div>
          )}

          {/* Catalog */}
          <div className="min-h-0 flex-1 overflow-y-auto scrollbar-hide">
            <div className="mx-auto w-full max-w-xl px-4 pb-6 pt-2.5">
              {loading && products.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2.5 py-16 text-tg-text-hint">
                  <RefreshCw className="h-5 w-5 animate-spin" />
                  <span className="text-xs font-medium">Loading catalog from Telegram…</span>
                </div>
              ) : products.length === 0 ? (
                <div className="flex flex-col items-center px-6 pt-12 text-center">
                  <div className="mb-3 grid h-14 w-14 place-items-center rounded-full bg-tg-bg-secondary text-tg-text-hint">
                    <Package className="h-6 w-6" />
                  </div>
                  <p className="text-[15px] font-semibold text-tg-text">No products yet</p>
                  <p className="mt-0.5 max-w-[220px] text-xs leading-relaxed text-tg-text-secondary">
                    Tap + to post your first product to this store.
                  </p>
                  <button
                    type="button"
                    onClick={openAddForm}
                    className="mt-2 px-3 py-1 text-[13px] font-semibold text-tg-blue active:opacity-60 cursor-pointer"
                  >
                    Add product
                  </button>
                </div>
              ) : filtered.length === 0 ? (
                <div className="flex flex-col items-center px-6 pt-12 text-center">
                  <div className="mb-3 grid h-14 w-14 place-items-center rounded-full bg-tg-bg-secondary text-tg-text-hint">
                    <SearchX className="h-6 w-6" />
                  </div>
                  <p className="text-[15px] font-semibold text-tg-text">No matches</p>
                  <p className="mt-0.5 max-w-[220px] text-xs leading-relaxed text-tg-text-secondary">
                    Try another name, or clear the active filters.
                  </p>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="mt-2 px-3 py-1 text-[13px] font-semibold text-tg-blue active:opacity-60 cursor-pointer"
                  >
                    Clear filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3">
                  {filtered.map((p) => {
                    const stockMeta = getStockMeta(p);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setCopied(false);
                          setDetailId(p.id);
                        }}
                        className="flex flex-col gap-[7px] text-left transition-opacity active:opacity-80 cursor-pointer"
                      >
                        <div className="relative aspect-square overflow-hidden rounded-[18px] bg-tg-bg-secondary">
                          {p.imageUrl ? (
                            <img
                              src={p.imageUrl}
                              alt={p.name}
                              loading="lazy"
                              className="block h-full w-full object-cover"
                            />
                          ) : (
                            <span className="absolute inset-0 grid place-items-center text-tg-text-hint">
                              <Package className="h-7 w-7" />
                            </span>
                          )}
                          {stockMeta.badge && (
                            <span
                              className={`absolute left-2 top-2 inline-flex h-[22px] items-center rounded-full bg-black/60 px-2 text-[10.5px] font-semibold backdrop-blur-md ${stockMeta.badgeCls}`}
                            >
                              {stockMeta.badge}
                            </span>
                          )}
                        </div>
                        <div className="line-clamp-2 text-[13px] font-semibold leading-[1.34] tracking-[-0.005em] text-tg-text">
                          {p.name}
                        </div>
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-[13.5px] font-bold tracking-[-0.01em] text-tg-text">
                            ${p.price.toFixed(2)}
                          </span>
                          <span className="truncate text-[11px] font-medium text-tg-text-secondary">
                            {p.category}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Product page overlay */}
      {detailProduct && detailStock && (
        <div className="fixed inset-0 z-[140] flex flex-col bg-tg-bg text-tg-text animate-fade-in">
          <header className="shrink-0 border-b border-tg-border/15 bg-tg-bg/95 backdrop-blur-2xl safe-top">
            <div className="mx-auto flex h-12 w-full max-w-md items-center justify-between px-3">
              <button
                type="button"
                onClick={closeDetail}
                aria-label="Back"
                className="grid h-8 w-8 place-items-center rounded-full border border-tg-border/30 bg-tg-bg-secondary text-tg-text transition-all hover:bg-tg-surface active:scale-95 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4 stroke-[2.5] -ml-0.5" />
              </button>
              <button
                type="button"
                onClick={() => void handleShareProduct()}
                aria-label="Share product"
                className="grid h-8 w-8 place-items-center rounded-full border border-tg-border/30 bg-tg-bg-secondary text-tg-text transition-all hover:bg-tg-surface active:scale-95 cursor-pointer"
              >
                <Share2 className="h-4 w-4" />
              </button>
            </div>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto scrollbar-hide">
            <div className="mx-auto w-full max-w-md px-4 pb-3 pt-2">
              <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-tg-bg-secondary">
                {detailProduct.imageUrl ? (
                  <img
                    src={detailProduct.imageUrl}
                    alt={detailProduct.name}
                    className="block h-full w-full object-cover"
                  />
                ) : (
                  <span className="absolute inset-0 grid place-items-center text-tg-text-hint">
                    <Package className="h-9 w-9" />
                  </span>
                )}
              </div>

              <div className="px-1 pt-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-6 items-center rounded-full bg-tg-blue/15 px-2.5 text-[11px] font-semibold text-tg-blue">
                    {detailProduct.category}
                  </span>
                  <span
                    className={`inline-flex h-6 items-center gap-1.5 rounded-full bg-tg-bg-secondary px-2.5 text-[11px] font-semibold ${detailStock.pillTextCls}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${detailStock.dotCls}`} />
                    {detailStock.pillLabel}
                  </span>
                </div>

                <h2 className="mt-3 text-[22px] font-bold leading-[1.22] tracking-[-0.025em] text-tg-text">
                  {detailProduct.name}
                </h2>
                <div className="mt-1.5 text-[22px] font-bold tracking-[-0.02em] text-tg-text">
                  ${detailProduct.price.toFixed(2)}
                </div>
                {detailProduct.description && (
                  <p className="mt-2.5 text-[13.5px] leading-[1.6] text-tg-text-secondary">
                    {detailProduct.description}
                  </p>
                )}

                <div className="mt-4 overflow-hidden rounded-[18px] bg-tg-bg-secondary">
                  <div className="flex items-center justify-between gap-3 px-3.5 py-3 text-[13px]">
                    <span className="font-medium text-tg-text-secondary">Category</span>
                    <span className="text-right font-medium text-tg-text">
                      {detailProduct.category}
                    </span>
                  </div>
                  <div
                    className={`flex items-center justify-between gap-3 border-t ${HAIRLINE} px-3.5 py-3 text-[13px]`}
                  >
                    <span className="font-medium text-tg-text-secondary">Stock</span>
                    <span className="text-right font-medium text-tg-text">
                      {detailStock.units}
                    </span>
                  </div>
                  <div
                    className={`flex items-center justify-between gap-3 border-t ${HAIRLINE} px-3.5 py-3 text-[13px]`}
                  >
                    <span className="font-medium text-tg-text-secondary">Store</span>
                    <span className="truncate text-right font-medium text-tg-text">
                      {activeStore?.title || 'Store'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSheet('delete')}
                  className="mx-auto mt-3.5 flex w-full items-center justify-center gap-1.5 px-3 py-2 text-[12.5px] font-semibold text-[#FF453A] transition-opacity active:opacity-60 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete product</span>
                </button>
              </div>
            </div>
          </div>

          <div
            className="shrink-0 px-4 pt-2"
            style={{ paddingBottom: 'max(env(safe-area-inset-bottom, 16px), 16px)' }}
          >
            <div className="mx-auto flex w-full max-w-md items-center gap-2.5">
              <button
                type="button"
                onClick={() => openEditForm(detailProduct)}
                aria-label="Edit product"
                className="grid h-[50px] w-[50px] shrink-0 place-items-center rounded-full bg-tg-bg-secondary text-tg-text transition-opacity active:opacity-75 cursor-pointer"
              >
                <Pencil className="h-[18px] w-[18px]" />
              </button>
              <button
                type="button"
                onClick={() => void handleCopyPost()}
                className="flex h-[50px] flex-1 items-center justify-center gap-2 rounded-full bg-tg-blue px-4 text-sm font-bold text-white transition-opacity active:opacity-90 cursor-pointer"
              >
                {copied ? (
                  <Check className="h-[17px] w-[17px] stroke-[2.4]" />
                ) : (
                  <Copy className="h-[17px] w-[17px]" />
                )}
                <span>{copied ? 'Copied' : 'Copy product post'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / edit product overlay */}
      {formOpen && (
        <div className="fixed inset-0 z-[150] flex flex-col bg-tg-bg text-tg-text animate-fade-in">
          <header className="shrink-0 border-b border-tg-border/15 bg-tg-bg/95 backdrop-blur-2xl safe-top">
            <div className="mx-auto grid h-12 w-full max-w-md grid-cols-[76px_1fr_76px] items-center px-3">
              <div className="flex justify-start">
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                  className="-ml-2 h-8 rounded-full px-2 text-[15px] font-medium text-tg-blue transition-opacity active:opacity-60 disabled:opacity-40 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="truncate text-center text-[17px] font-bold">
                {editingProduct ? 'Edit product' : 'New product'}
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void handleSaveProduct()}
                  disabled={saving}
                  className={`-mr-2 h-8 rounded-full px-2 text-[15px] font-medium transition-opacity active:opacity-60 disabled:opacity-40 cursor-pointer ${
                    canSaveForm ? 'text-tg-blue' : 'text-tg-text-hint'
                  }`}
                >
                  Save
                </button>
              </div>
            </div>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto scrollbar-hide px-4 pt-2">
            <div className="mx-auto w-full max-w-md pb-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleImageFile(e)}
              />
              <div className="relative">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label={imageUrl ? 'Replace product photo' : 'Add product photo'}
                  className="relative block aspect-[4/3] w-full overflow-hidden rounded-[22px] bg-tg-bg-secondary transition-opacity active:opacity-90 cursor-pointer"
                >
                  {imageUrl ? (
                    <>
                      <img
                        src={imageUrl}
                        alt="Product photo"
                        className="absolute inset-0 block h-full w-full object-cover"
                      />
                      <span className="absolute bottom-2 right-2 inline-flex h-7 items-center gap-1 rounded-full bg-black/60 px-2.5 text-[11px] font-semibold text-white backdrop-blur-md">
                        <ImagePlus className="h-3.5 w-3.5" />
                        Replace
                      </span>
                    </>
                  ) : (
                    <span className="flex h-full w-full flex-col items-center justify-center">
                      <span className="grid h-[46px] w-[46px] place-items-center rounded-full bg-tg-surface text-tg-blue">
                        <ImagePlus className="h-5 w-5" />
                      </span>
                      <span className="mt-2.5 text-[13px] font-semibold text-tg-text">
                        Add product photo
                      </span>
                      <span className="mt-0.5 text-[11px] text-tg-text-secondary">
                        Square crops look best · JPG or PNG
                      </span>
                    </span>
                  )}
                </button>
                {imageUrl && (
                  <button
                    type="button"
                    onClick={() => setImageUrl('')}
                    aria-label="Remove product photo"
                    className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-black/60 text-white backdrop-blur-md transition-transform active:scale-95 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5 stroke-[2.4]" />
                  </button>
                )}
              </div>

              <div className="mt-3 overflow-hidden rounded-[18px] bg-tg-bg-secondary">
                <div className="px-3.5 pb-[11px] pt-2.5">
                  <label
                    htmlFor="store-product-name"
                    className="mb-0.5 block text-[11px] font-medium text-tg-text-secondary"
                  >
                    Product name
                  </label>
                  <input
                    id="store-product-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Handwoven Krama Scarf"
                    autoComplete="off"
                    className="w-full bg-transparent p-0 text-[14.5px] font-medium leading-[1.4] text-tg-text placeholder:font-normal placeholder:text-tg-text-hint focus:outline-none"
                  />
                </div>
                <div className={`grid grid-cols-2 border-t ${HAIRLINE}`}>
                  <div className="px-3.5 pb-[11px] pt-2.5">
                    <label
                      htmlFor="store-product-price"
                      className="mb-0.5 block text-[11px] font-medium text-tg-text-secondary"
                    >
                      Price
                    </label>
                    <div className="flex items-center gap-1">
                      <span className="text-[14.5px] font-medium text-tg-text-secondary">$</span>
                      <input
                        id="store-product-price"
                        type="text"
                        inputMode="decimal"
                        value={price}
                        onChange={(e) => setPrice(e.target.value)}
                        placeholder="0.00"
                        autoComplete="off"
                        className="w-full min-w-0 bg-transparent p-0 text-[14.5px] font-medium leading-[1.4] text-tg-text placeholder:font-normal placeholder:text-tg-text-hint focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className={`border-l ${HAIRLINE} px-3.5 pb-[11px] pt-2.5`}>
                    <label
                      htmlFor="store-product-stock"
                      className="mb-0.5 block text-[11px] font-medium text-tg-text-secondary"
                    >
                      Stock
                    </label>
                    <input
                      id="store-product-stock"
                      type="text"
                      inputMode="numeric"
                      value={stock}
                      onChange={(e) => setStock(e.target.value)}
                      placeholder="1"
                      autoComplete="off"
                      className="w-full bg-transparent p-0 text-[14.5px] font-medium leading-[1.4] text-tg-text placeholder:font-normal placeholder:text-tg-text-hint focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="mt-3 overflow-hidden rounded-[18px] bg-tg-bg-secondary">
                <button
                  type="button"
                  onClick={() => {
                    setCustomCat('');
                    setSheet('category');
                  }}
                  className="flex w-full items-center justify-between px-3.5 py-[13px] text-left cursor-pointer"
                >
                  <span className="text-sm font-medium text-tg-text">Category</span>
                  <span className="flex items-center gap-0.5 text-sm font-normal text-tg-text-secondary">
                    <span className="max-w-[160px] truncate">{catInput || 'General'}</span>
                    <ChevronRight className="h-4 w-4 text-tg-text-hint" />
                  </span>
                </button>
              </div>

              <div className="mt-3 overflow-hidden rounded-[18px] bg-tg-bg-secondary px-3.5 pb-3 pt-2.5">
                <label
                  htmlFor="store-product-desc"
                  className="mb-0.5 block text-[11px] font-medium text-tg-text-secondary"
                >
                  Description
                </label>
                <textarea
                  id="store-product-desc"
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  rows={3}
                  placeholder="Materials, size, care… (optional)"
                  className="block min-h-[58px] w-full resize-none bg-transparent p-0 text-sm font-medium leading-[1.45] text-tg-text placeholder:font-normal placeholder:text-tg-text-hint focus:outline-none"
                />
              </div>

              <p className="mt-3 flex items-center justify-center gap-1.5 text-[11.5px] font-medium text-tg-text-hint">
                <Send className="h-3 w-3" />
                <span>Saves to {activeStore?.title || 'store'} · Telegram channel</span>
              </p>
            </div>
          </div>

          <div
            className="shrink-0 px-4 pt-1.5"
            style={{ paddingBottom: 'max(env(safe-area-inset-bottom, 16px), 16px)' }}
          >
            <div className="mx-auto w-full max-w-md">
              <button
                type="button"
                onClick={() => void handleSaveProduct()}
                disabled={saving}
                className="flex h-[50px] w-full items-center justify-center gap-2 rounded-full bg-tg-blue px-4 text-sm font-bold text-white transition-opacity active:opacity-90 disabled:opacity-60 cursor-pointer"
              >
                {saving ? (
                  <RefreshCw className="h-[17px] w-[17px] animate-spin" />
                ) : (
                  <Check className="h-[17px] w-[17px] stroke-[2.3]" />
                )}
                <span>{saving ? 'Saving…' : 'Save to Telegram'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filter sheet */}
      {sheet === 'filter' && !formOpen && !detailProduct && (
        <div className={sheetWrapClass} onClick={closeSheet}>
          <div className={sheetPanelClass} style={sheetPanelStyle} onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto mb-3 h-[5px] w-9 rounded-full bg-tg-surface" />
            <h2 className="mb-2.5 text-base font-bold">Filters</h2>
            {categories.map((c, i) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`flex h-[46px] w-full items-center text-left text-sm font-medium ${
                  i > 0 ? `border-t ${HAIRLINE}` : ''
                } ${category === c ? 'text-tg-blue' : 'text-tg-text'} cursor-pointer`}
              >
                <span className="truncate">{c}</span>
                <span className="ml-auto mr-2.5 text-xs font-medium text-tg-text-secondary">
                  {categoryCounts[c] || 0}
                </span>
                {category === c && <Check className="h-4 w-4 shrink-0" />}
              </button>
            ))}
            <div className={`mt-1.5 flex h-[50px] items-center justify-between border-t ${HAIRLINE}`}>
              <span className="text-sm font-medium text-tg-text">In stock only</span>
              <button
                type="button"
                role="switch"
                aria-checked={inStockOnly}
                aria-label="In stock only"
                onClick={() => setInStockOnly((v) => !v)}
                className={`relative h-[27px] w-11 shrink-0 rounded-full transition-colors cursor-pointer ${
                  inStockOnly ? 'bg-tg-blue' : 'bg-tg-surface'
                }`}
              >
                <span
                  className={`absolute left-0.5 top-0.5 h-[23px] w-[23px] rounded-full bg-white transition-transform ${
                    inStockOnly ? 'translate-x-[17px]' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setSheet(null)}
              className="mt-3.5 flex h-[50px] w-full items-center justify-center rounded-full bg-tg-blue px-4 text-sm font-bold text-white transition-opacity active:opacity-90 cursor-pointer"
            >
              Show {filtered.length} product{filtered.length === 1 ? '' : 's'}
            </button>
            <button
              type="button"
              onClick={() => {
                setCategory('All');
                setInStockOnly(false);
                setSheet(null);
              }}
              className="mx-auto mt-2.5 block px-3 py-1 text-[13px] font-medium text-tg-blue transition-opacity active:opacity-60 cursor-pointer"
            >
              Reset
            </button>
          </div>
        </div>
      )}

      {/* Store switcher sheet */}
      {sheet === 'stores' && !formOpen && !detailProduct && (
        <div className={sheetWrapClass} onClick={closeSheet}>
          <div className={sheetPanelClass} style={sheetPanelStyle} onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto mb-3 h-[5px] w-9 rounded-full bg-tg-surface" />
            <h2 className="mb-2.5 text-base font-bold">Your stores</h2>
            {stores.map((s, i) => {
              const isActive = s.id === activeStore?.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => handleSelectStore(s.id)}
                  className={`flex h-[46px] w-full items-center gap-2 text-left text-sm font-medium ${
                    i > 0 ? `border-t ${HAIRLINE}` : ''
                  } ${isActive ? 'text-tg-blue' : 'text-tg-text'} cursor-pointer`}
                >
                  <span className="truncate">{s.title}</span>
                  {isActive && (
                    <span className="ml-auto mr-2.5 shrink-0 text-xs font-medium text-tg-text-secondary">
                      {products.length} product{products.length === 1 ? '' : 's'}
                    </span>
                  )}
                  {isActive && <Check className="h-4 w-4 shrink-0" />}
                </button>
              );
            })}
            <button
              type="button"
              onClick={openNewStoreSheet}
              className={`flex h-[46px] w-full items-center gap-2 text-left text-sm font-medium text-tg-blue cursor-pointer ${
                stores.length > 0 ? `border-t ${HAIRLINE}` : ''
              }`}
            >
              <Plus className="h-4 w-4" />
              <span>New store</span>
            </button>
          </div>
        </div>
      )}

      {/* New store sheet */}
      {sheet === 'newstore' && !formOpen && !detailProduct && (
        <div className={sheetWrapClass} onClick={closeSheet}>
          <div className={sheetPanelClass} style={sheetPanelStyle} onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto mb-3 h-[5px] w-9 rounded-full bg-tg-surface" />
            <h2 className="mb-3 text-base font-bold">New store</h2>
            <div className="overflow-hidden rounded-[18px] bg-tg-surface">
              <div className="px-3.5 pb-[11px] pt-2.5">
                <label
                  htmlFor="store-new-title"
                  className="mb-0.5 block text-[11px] font-medium text-tg-text-secondary"
                >
                  Store name
                </label>
                <input
                  id="store-new-title"
                  type="text"
                  value={storeTitle}
                  onChange={(e) => setStoreTitle(e.target.value)}
                  placeholder="e.g. Dara Shop"
                  autoComplete="off"
                  className="w-full bg-transparent p-0 text-[14.5px] font-medium leading-[1.4] text-tg-text placeholder:font-normal placeholder:text-tg-text-hint focus:outline-none"
                />
              </div>
              <div className={`border-t ${HAIRLINE} px-3.5 pb-[11px] pt-2.5`}>
                <label
                  htmlFor="store-new-about"
                  className="mb-0.5 block text-[11px] font-medium text-tg-text-secondary"
                >
                  Description (optional)
                </label>
                <input
                  id="store-new-about"
                  type="text"
                  value={storeAbout}
                  onChange={(e) => setStoreAbout(e.target.value)}
                  placeholder="What do you sell?"
                  autoComplete="off"
                  className="w-full bg-transparent p-0 text-[14.5px] font-medium leading-[1.4] text-tg-text placeholder:font-normal placeholder:text-tg-text-hint focus:outline-none"
                />
              </div>
            </div>
            <button
              type="button"
              disabled={creatingStore || !storeTitle.trim()}
              onClick={() => void handleCreateStore()}
              className="mt-3.5 flex h-[50px] w-full items-center justify-center gap-2 rounded-full bg-tg-blue px-4 text-sm font-bold text-white transition-opacity active:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {creatingStore ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-[17px] w-[17px] stroke-[2.3]" />
              )}
              <span>{creatingStore ? 'Creating…' : 'Create store'}</span>
            </button>
            <button
              type="button"
              onClick={() => setSheet('stores')}
              className="mx-auto mt-2.5 block px-3 py-1 text-[13px] font-medium text-tg-text-secondary transition-opacity active:opacity-60 cursor-pointer"
            >
              Back to stores
            </button>
          </div>
        </div>
      )}

      {/* Category sheet */}
      {sheet === 'category' && formOpen && (
        <div className={sheetWrapClass} onClick={closeSheet}>
          <div className={sheetPanelClass} style={sheetPanelStyle} onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto mb-3 h-[5px] w-9 rounded-full bg-tg-surface" />
            <h2 className="mb-2.5 text-base font-bold">Category</h2>
            {categoryOptions.map((c, i) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setCatInput(c);
                  setSheet(null);
                }}
                className={`flex h-[46px] w-full items-center text-left text-sm font-medium ${
                  i > 0 ? `border-t ${HAIRLINE}` : ''
                } ${catInput === c ? 'text-tg-blue' : 'text-tg-text'} cursor-pointer`}
              >
                <span className="truncate">{c}</span>
                {catInput === c && <Check className="ml-auto h-4 w-4 shrink-0" />}
              </button>
            ))}
            <div className={`mt-1 border-t ${HAIRLINE} pt-3`}>
              <label
                htmlFor="store-custom-category"
                className="mb-1.5 block text-[11px] font-medium text-tg-text-secondary"
              >
                Custom category
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="store-custom-category"
                  type="text"
                  value={customCat}
                  onChange={(e) => setCustomCat(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      applyCustomCategory();
                    }
                  }}
                  placeholder="e.g. Handmade"
                  autoComplete="off"
                  className="h-10 min-w-0 flex-1 rounded-xl bg-tg-surface px-3 text-sm font-medium text-tg-text placeholder:font-normal placeholder:text-tg-text-hint focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!customCat.trim()}
                  onClick={applyCustomCategory}
                  className="h-10 shrink-0 rounded-full bg-tg-blue px-4 text-xs font-semibold text-white transition-opacity active:opacity-90 disabled:opacity-40 cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setCustomCat('');
                setSheet(null);
              }}
              className="mx-auto mt-3 block px-3 py-1 text-sm font-medium text-tg-text-secondary transition-opacity active:opacity-60 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Delete confirmation sheet */}
      {sheet === 'delete' && detailProduct && (
        <div className={sheetWrapClass} onClick={closeSheet}>
          <div className={sheetPanelClass} style={sheetPanelStyle} onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto mb-3 h-[5px] w-9 rounded-full bg-tg-surface" />
            <h2 className="mb-1.5 text-base font-bold">Delete product?</h2>
            <p className="mb-3.5 text-[13px] leading-relaxed text-tg-text-secondary">
              “{detailProduct.name}” will be removed from this store and its Telegram channel post
              will be deleted.
            </p>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleDeleteProduct(detailProduct)}
              className="flex h-[50px] w-full items-center justify-center gap-2 rounded-full bg-[#FF453A] px-4 text-sm font-bold text-white transition-opacity active:opacity-90 disabled:opacity-60 cursor-pointer"
            >
              {deleting ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              <span>{deleting ? 'Deleting…' : 'Delete product'}</span>
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => setSheet(null)}
              className="mx-auto mt-2.5 block px-3 py-1 text-sm font-medium text-tg-text transition-opacity active:opacity-60 disabled:opacity-40 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
