'use client';

import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  X,
  Check,
  Store,
  Send,
  Pencil,
} from 'lucide-react';
import { call as mtprotoCall } from '@/core/telegram/mtproto.client';
import { useDialogsStore } from '@/store/dialogs.store';
import { toast } from '@/components/ui/Toast';

interface StoreProduct {
  id: string;
  msgId?: number;
  name: string;
  price: number;
  category: string;
  stock: number;
  description?: string;
}

const ITEM_PREFIX = '[STORE_ITEM]';
const STORE_CHANNEL_KEY = 'tg_store_channel_id_v1';

export default function StoreScreen() {
  const navigate = useNavigate();
  const dialogs = useDialogsStore((s) => s.dialogs);

  const [selectedChannelId, setSelectedChannelId] = useState<string>(
    () => localStorage.getItem(STORE_CHANNEL_KEY) || 'self'
  );
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'admin' | 'shop'>('admin');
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
  const [saving, setSaving] = useState(false);

  const channels = useMemo(
    () => dialogs.filter((d) => d.peerType === 'channel' || d.peerType === 'chat'),
    [dialogs]
  );

  const getInputPeer = (id: string) => {
    if (id === 'self') return { _: 'inputPeerSelf' };
    const d = dialogs.find((x) => x.id === id);
    if (!d) return { _: 'inputPeerSelf' };
    if (d.peerType === 'channel') {
      return { _: 'inputPeerChannel', channel_id: d.peerId, access_hash: d.accessHash };
    }
    return { _: 'inputPeerChat', chat_id: d.peerId };
  };

  const loadProducts = async (channelId = selectedChannelId) => {
    setLoading(true);
    try {
      const peer = getInputPeer(channelId);
      const res = await mtprotoCall<{ messages?: Array<{ id: number; message?: string }> }>(
        'messages.getHistory',
        {
          peer,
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
    void loadProducts(selectedChannelId);
  }, [selectedChannelId]);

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

  const cartItems = useMemo(() => {
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([id, qty]) => {
        const prod = products.find((p) => p.id === id);
        return prod ? { prod, qty } : null;
      })
      .filter(Boolean) as Array<{ prod: StoreProduct; qty: number }>;
  }, [cart, products]);

  const cartTotal = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.prod.price * item.qty, 0),
    [cartItems]
  );

  const cartCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.qty, 0),
    [cartItems]
  );

  const handleAddProduct = async () => {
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
      };
      if (editingProduct?.msgId) {
        await mtprotoCall('messages.editMessage', {
          peer: getInputPeer(selectedChannelId),
          id: editingProduct.msgId,
          message: `${ITEM_PREFIX}\n${JSON.stringify(payload)}`,
        });
        toast('Product updated on Telegram!', 'success');
      } else {
        await mtprotoCall('messages.sendMessage', {
          peer: getInputPeer(selectedChannelId),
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
      void loadProducts(selectedChannelId);
    } catch {
      toast('Failed to post product to Telegram', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = async (prod: StoreProduct) => {
    if (!prod.msgId) return;
    try {
      const peer = getInputPeer(selectedChannelId);
      if (peer._ === 'inputPeerChannel') {
        await mtprotoCall('channels.deleteMessages', {
          channel: { _: 'inputChannel', channel_id: peer.channel_id, access_hash: peer.access_hash },
          id: [prod.msgId],
        });
      } else {
        await mtprotoCall('messages.deleteMessages', {
          id: [prod.msgId],
          revoke: true,
        });
      }
      setProducts((prev) => prev.filter((p) => p.id !== prod.id));
      toast('Product deleted from Telegram', 'info');
    } catch {
      toast('Failed to delete product', 'error');
    }
  };

  const handleCheckout = async () => {
    if (cartItems.length === 0) return;
    try {
      const lines = cartItems.map(
        ({ prod, qty }) => `• ${prod.name} x${qty} = $${(prod.price * qty).toFixed(2)}`
      );
      const orderText = `🛍️ New Store Order\n${lines.join('\n')}\n\nTotal: $${cartTotal.toFixed(2)}`;
      await mtprotoCall('messages.sendMessage', {
        peer: { _: 'inputPeerSelf' },
        message: orderText,
        random_id: Math.floor(Math.random() * 1e15),
      });
      toast('Order sent to Saved Messages!', 'success');
      setCart({});
      setCartOpen(false);
    } catch {
      toast('Failed to send order', 'error');
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-tg-bg text-tg-text overflow-hidden">
      <div className="px-4 pt-3 pb-2.5 safe-top border-b border-tg-border/15 bg-tg-bg/95 backdrop-blur-xl flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center active:scale-95 transition-transform md:hidden"
            aria-label="Back"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <Store className="w-5 h-5 text-tg-blue shrink-0" />
          <span className="text-[17px] font-bold truncate">Telegram Store</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setEditingProduct(null);
              setName('');
              setPrice('');
              setCatInput('General');
              setStock('10');
              setDesc('');
              setAddOpen(true);
            }}
            className="px-3 py-1.5 rounded-xl bg-tg-blue text-white text-xs font-semibold flex items-center gap-1 active:scale-95 transition-transform"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>

          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="relative w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center active:scale-95 transition-transform"
            aria-label="Cart"
          >
            <ShoppingBag className="w-4 h-4" />
            {cartCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-tg-blue text-white text-[10px] font-bold flex items-center justify-center">
                {cartCount}
              </span>
            )}
          </button>
        </div>
      </div>

      <div className="p-4 space-y-3 flex-1 overflow-y-auto scrollbar-hide pb-24 md:pb-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <select
              value={selectedChannelId}
              onChange={(e) => {
                setSelectedChannelId(e.target.value);
                localStorage.setItem(STORE_CHANNEL_KEY, e.target.value);
              }}
              className="text-xs bg-tg-surface border border-tg-border/20 rounded-xl px-2.5 py-1.5 text-tg-text max-w-[170px] truncate"
              title="Select Telegram backend channel"
            >
              <option value="self">Saved Messages</option>
              {channels.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setCreateStoreOpen(true)}
              className="px-2.5 py-1.5 rounded-xl bg-tg-surface border border-tg-border/20 text-xs font-semibold text-tg-text hover:border-tg-blue/40 active:scale-95 transition-transform whitespace-nowrap"
              title="Create new Telegram Store channel"
            >
              + Store
            </button>
          </div>

          <div className="flex bg-tg-surface rounded-xl p-0.5 border border-tg-border/15">
            <button
              type="button"
              onClick={() => setViewMode('admin')}
              className={`px-3 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                viewMode === 'admin' ? 'bg-tg-blue text-white' : 'text-tg-text-secondary'
              }`}
            >
              Admin
            </button>
            <button
              type="button"
              onClick={() => setViewMode('shop')}
              className={`px-3 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                viewMode === 'shop' ? 'bg-tg-blue text-white' : 'text-tg-text-secondary'
              }`}
            >
              Shop
            </button>
          </div>
        </div>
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

        {loading ? (
          <div className="text-center py-12 text-xs text-tg-text-hint">
            Loading catalog from Telegram...
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-12 space-y-2">
            <p className="text-sm font-semibold text-tg-text">No products yet</p>
            <p className="text-xs text-tg-text-secondary">
              Click <strong>+ Add</strong> to post your first product to Telegram.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {filtered.map((p) => (
              <div
                key={p.id}
                className="rounded-2xl bg-tg-surface border border-tg-border/15 p-3 flex flex-col justify-between gap-2"
              >
                <div className="space-y-1">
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
                  {viewMode === 'admin' ? (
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
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setCart((prev) => ({ ...prev, [p.id]: (prev[p.id] || 0) + 1 }))
                      }
                      className="px-2.5 py-1 rounded-xl bg-tg-blue/15 hover:bg-tg-blue text-tg-blue hover:text-white text-[11px] font-semibold transition-colors"
                    >
                      + Cart
                    </button>
                  )}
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
              <h2 className="text-sm font-bold">Create New Store (Telegram Channel)</h2>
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
                  const res = await mtprotoCall<{ chats?: Array<{ id: number; access_hash?: string; title?: string }> }>(
                    'channels.createChannel',
                    {
                      broadcast: true,
                      title: storeTitle.trim(),
                      about: storeAbout.trim() || 'Telegram Store Catalog',
                    }
                  );
                  const created = res?.chats?.[0];
                  if (created?.id) {
                    const newId = `c_${created.id}`;
                    localStorage.setItem(STORE_CHANNEL_KEY, newId);
                    setSelectedChannelId(newId);
                    toast(`Created store "${storeTitle.trim()}"!`, 'success');
                  } else {
                    toast('Store channel created! Refreshing...', 'success');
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
              <h2 className="text-sm font-bold">Add Product to Telegram</h2>
              <button type="button" onClick={() => setAddOpen(false)} aria-label="Close">
                <X className="w-4 h-4 text-tg-text-secondary" />
              </button>
            </div>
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
              onClick={() => void handleAddProduct()}
              className="w-full py-2.5 rounded-xl bg-tg-blue text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>{saving ? 'Posting...' : 'Save to Telegram'}</span>
            </button>
          </div>
        </div>
      )}

      {cartOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-tg-bg border border-tg-border/20 p-4 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Shopping Cart ({cartCount})</h2>
              <button type="button" onClick={() => setCartOpen(false)} aria-label="Close">
                <X className="w-4 h-4 text-tg-text-secondary" />
              </button>
            </div>
            {cartItems.length === 0 ? (
              <p className="text-xs text-tg-text-hint py-6 text-center">Your cart is empty.</p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {cartItems.map(({ prod, qty }) => (
                  <div
                    key={prod.id}
                    className="flex items-center justify-between gap-2 p-2 rounded-xl bg-tg-surface"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{prod.name}</p>
                      <p className="text-[11px] text-tg-text-secondary">
                        ${prod.price.toFixed(2)} × {qty}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setCart((prev) => {
                          const next = { ...prev };
                          delete next[prod.id];
                          return next;
                        })
                      }
                      className="p-1 text-rose-500"
                      aria-label="Remove"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-center justify-between pt-2 border-t border-tg-border/15">
              <span className="text-xs font-semibold">Total</span>
              <span className="text-sm font-bold text-tg-blue">${cartTotal.toFixed(2)}</span>
            </div>
            <button
              type="button"
              disabled={cartItems.length === 0}
              onClick={() => void handleCheckout()}
              className="w-full py-2.5 rounded-xl bg-tg-blue text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>Checkout to Telegram</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
