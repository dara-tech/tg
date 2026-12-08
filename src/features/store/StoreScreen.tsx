'use client';

import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  Plus,
  Search,
  Trash2,
  X,
  Check,
  Pencil,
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

const ITEM_PREFIX = '[STORE_ITEM]';
const STORE_CHANNEL_KEY = 'tg_store_channel_id_v1';
const STORE_CHANNELS_LIST_KEY = 'tg_store_channels_v1';

export default function StoreScreen() {
  const navigate = useNavigate();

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
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [addOpen, setAddOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<StoreProduct | null>(null);
  const [createStoreOpen, setCreateStoreOpen] = useState(false);
  const [storeTitle, setStoreTitle] = useState('');
  const [storeAbout, setStoreAbout] = useState('');
  const [creatingStore, setCreatingStore] = useState(false);

  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [catInput, setCatInput] = useState('General');
  const [stock, setStock] = useState('10');
  const [desc, setDesc] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [saving, setSaving] = useState(false);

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
        img.src = String(reader.result || '');
      };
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

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    products.forEach((p) => set.add(p.category || 'General'));
    return Array.from(set);
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (category !== 'All' && p.category !== category) return false;
      if (q && !p.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, category, search]);

  const handleSaveProduct = async () => {
    if (!activeStore) {
      setCreateStoreOpen(true);
      return;
    }
    if (!name.trim() || !price.trim()) {
      toast('Name and price are required', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload: Omit<StoreProduct, 'id'> = {
        name: name.trim(),
        price: Number(price) || 0,
        category: catInput.trim() || 'General',
        stock: Number(stock) || 1,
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
      setAddOpen(false);
      setEditingProduct(null);
      setName('');
      setPrice('');
      setDesc('');
      setImageUrl('');
      void loadProducts(activeStore);
    } catch {
      toast('Failed to save product to Telegram', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = async (prod: StoreProduct) => {
    if (!activeStore || !prod.msgId) return;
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
      toast('Product deleted from Telegram', 'info');
    } catch {
      toast('Failed to delete product', 'error');
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-tg-bg text-tg-text overflow-hidden">
      <div className="px-4 pt-3 pb-2.5 safe-top border-b border-tg-border/15 bg-tg-bg/95 backdrop-blur-xl grid grid-cols-3 items-center shrink-0">
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center active:scale-95 transition-transform md:hidden"
            aria-label="Back"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        </div>

        <h1 className="text-[17px] font-bold text-center truncate">Store</h1>

        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={() => {
              if (!activeStore) {
                setCreateStoreOpen(true);
                return;
              }
              setEditingProduct(null);
              setName('');
              setPrice('');
              setCatInput('General');
              setStock('10');
              setDesc('');
              setImageUrl('');
              setAddOpen(true);
            }}
            className="w-9 h-9 rounded-full bg-tg-blue text-white flex items-center justify-center active:scale-95 transition-transform"
            aria-label="Add product"
          >
            <Plus className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="p-4 space-y-3 flex-1 overflow-y-auto scrollbar-hide pb-24 md:pb-6">
        <div className="flex items-center gap-2">
          {stores.length > 0 && (
            <select
              value={activeStore?.id || ''}
              onChange={(e) => {
                setSelectedChannelId(e.target.value);
                localStorage.setItem(STORE_CHANNEL_KEY, e.target.value);
              }}
              className="text-xs bg-tg-surface border border-tg-border/20 rounded-xl px-2.5 py-1.5 text-tg-text max-w-[180px] truncate"
              title="Select Store"
            >
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => setCreateStoreOpen(true)}
            className="px-3 py-1.5 rounded-xl bg-tg-surface border border-tg-border/20 text-xs font-semibold text-tg-text hover:border-tg-blue/40 active:scale-95 transition-transform whitespace-nowrap"
          >
            + Store
          </button>
        </div>

        {activeStore && (
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-tg-text-hint absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search products..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-tg-blue/50"
              />
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide">
              {categories.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCategory(c)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${
                    category === c
                      ? 'bg-tg-blue text-white'
                      : 'bg-tg-surface text-tg-text-secondary hover:text-tg-text'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        )}

        {!activeStore ? (
          <div className="text-center py-12 space-y-2">
            <p className="text-sm font-semibold text-tg-text">No store created yet</p>
            <p className="text-xs text-tg-text-secondary">
              Tap <strong>+ Store</strong> to create your Telegram Store channel.
            </p>
          </div>
        ) : loading ? (
          <div className="text-center py-12 text-xs text-tg-text-hint">
            Loading catalog from Telegram...
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-12 space-y-2">
            <p className="text-sm font-semibold text-tg-text">No products yet</p>
            <p className="text-xs text-tg-text-secondary">
              Tap <strong>+</strong> to post your first product.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {filtered.map((p) => (
              <div
                key={p.id}
                className="rounded-2xl bg-tg-surface border border-tg-border/15 p-3 flex flex-col justify-between gap-2"
              >
                <div className="space-y-1.5">
                  {p.imageUrl && (
                    <img
                      src={p.imageUrl}
                      alt={p.name}
                      className="w-full h-28 object-cover rounded-xl"
                    />
                  )}
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-tg-blue/10 text-tg-blue font-medium">
                      {p.category}
                    </span>
                    <span className="text-[10px] text-tg-text-hint">Stock: {p.stock}</span>
                  </div>
                  <h3 className="text-xs font-bold text-tg-text line-clamp-2">{p.name}</h3>
                  {p.description && (
                    <p className="text-[11px] text-tg-text-secondary line-clamp-2">{p.description}</p>
                  )}
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-tg-border/10">
                  <span className="text-sm font-bold text-tg-blue">${p.price.toFixed(2)}</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProduct(p);
                        setName(p.name);
                        setPrice(String(p.price));
                        setCatInput(p.category);
                        setStock(String(p.stock));
                        setDesc(p.description || '');
                        setImageUrl(p.imageUrl || '');
                        setAddOpen(true);
                      }}
                      className="p-1.5 rounded-lg bg-tg-bg text-tg-text-secondary hover:text-tg-blue"
                      aria-label="Edit"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteProduct(p)}
                      className="p-1.5 rounded-lg bg-tg-bg text-rose-500 hover:bg-rose-500/10"
                      aria-label="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {createStoreOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-tg-bg border border-tg-border/20 p-4 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Create New Store</h2>
              <button type="button" onClick={() => setCreateStoreOpen(false)} aria-label="Close">
                <X className="w-4 h-4 text-tg-text-secondary" />
              </button>
            </div>
            <input
              type="text"
              value={storeTitle}
              onChange={(e) => setStoreTitle(e.target.value)}
              placeholder="Store name (e.g. Dara Shop)"
              className="w-full px-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs"
            />
            <textarea
              value={storeAbout}
              onChange={(e) => setStoreAbout(e.target.value)}
              placeholder="Store description (optional)"
              rows={2}
              className="w-full px-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs"
            />
            <button
              type="button"
              disabled={creatingStore || !storeTitle.trim()}
              onClick={async () => {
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
                    toast(`Created store "${newStore.title}"!`, 'success');
                  }
                  setCreateStoreOpen(false);
                  setStoreTitle('');
                  setStoreAbout('');
                } catch {
                  toast('Failed to create store channel', 'error');
                } finally {
                  setCreatingStore(false);
                }
              }}
              className="w-full py-2.5 rounded-xl bg-tg-blue text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>{creatingStore ? 'Creating...' : 'Create Store'}</span>
            </button>
          </div>
        </div>
      )}

      {addOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-tg-bg border border-tg-border/20 p-4 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">
                {editingProduct ? 'Edit Product' : 'Add Product'}
              </h2>
              <button type="button" onClick={() => setAddOpen(false)} aria-label="Close">
                <X className="w-4 h-4 text-tg-text-secondary" />
              </button>
            </div>
            <label className="block rounded-xl border border-dashed border-tg-border/40 bg-tg-surface/60 overflow-hidden cursor-pointer">
              {imageUrl ? (
                <img src={imageUrl} alt="Product" className="w-full h-28 object-cover" />
              ) : (
                <div className="h-20 flex items-center justify-center text-xs text-tg-text-hint">
                  + Tap to add Product Image
                </div>
              )}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const compressed = await compressImage(file);
                  setImageUrl(compressed);
                }}
              />
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Product name"
              className="w-full px-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="Price ($)"
                className="px-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs"
              />
              <input
                type="text"
                value={catInput}
                onChange={(e) => setCatInput(e.target.value)}
                placeholder="Category"
                className="px-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs"
              />
              <input
                type="number"
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                placeholder="Stock"
                className="px-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs"
              />
            </div>
            <textarea
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="Description (optional)"
              rows={2}
              className="w-full px-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs"
            />
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveProduct()}
              className="w-full py-2.5 rounded-xl bg-tg-blue text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save to Telegram'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
