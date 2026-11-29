'use client';
import { useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Edit2,
  Plus,
  Flame,
  Check,
  Trash2,
  X,
  Sparkles,
} from 'lucide-react';
import type { FoodDetectionItem } from '../types';

interface FuelcastResultViewProps {
  items: FoodDetectionItem[];
  mealPhotoUrl?: string;
  onRetake: () => void;
  onLogMeal: () => void;
  onAddItem: (item: FoodDetectionItem) => void;
  onDeleteItem: (id: string) => void;
}

export function FuelcastResultView({
  items,
  mealPhotoUrl = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=1200&auto=format&fit=crop&q=80',
  onRetake,
  onLogMeal,
  onAddItem,
  onDeleteItem,
}: FuelcastResultViewProps) {
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [newItemName, setNewItemName] = useState<string>('');
  const [newItemKcal, setNewItemKcal] = useState<string>('220');
  const [newItemCarbs, setNewItemCarbs] = useState<string>('24');
  const [newItemPro, setNewItemPro] = useState<string>('18');
  const [newItemFat, setNewItemFat] = useState<string>('8');

  // Compute Total Nutrition
  const totalCalories = items.reduce((acc, curr) => acc + curr.calories, 0);
  const totalCarbs = items.reduce((acc, curr) => acc + curr.carbs, 0);
  const totalProtein = items.reduce((acc, curr) => acc + curr.protein, 0);
  const totalFat = items.reduce((acc, curr) => acc + curr.fat, 0);

  const totalMacroGrams = totalCarbs + totalProtein + totalFat || 1;
  const carbsPct = Math.round((totalCarbs / totalMacroGrams) * 100);
  const proPct = Math.round((totalProtein / totalMacroGrams) * 100);
  const fatPct = Math.max(0, 100 - carbsPct - proPct);

  const handleCreateCustomItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim()) return;

    const created: FoodDetectionItem = {
      id: `custom-${Date.now()}`,
      name: newItemName.trim(),
      shortName: newItemName.trim().slice(0, 14),
      calories: parseInt(newItemKcal, 10) || 150,
      carbs: parseInt(newItemCarbs, 10) || 10,
      protein: parseInt(newItemPro, 10) || 10,
      fat: parseInt(newItemFat, 10) || 5,
      serving: 'Est. 1 serving 95%',
      confidence: 0.95,
      pinX: 50,
      pinY: 50,
      image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=400&auto=format&fit=crop&q=80',
    };

    onAddItem(created);
    setNewItemName('');
    setShowAddModal(false);
  };

  return (
    <div className="w-full min-h-[100dvh] bg-black text-white flex flex-col select-none">
      {/* ── Top Bar ── */}
      <div className="safe-top px-4 pt-3 pb-2.5 flex items-center justify-between border-b border-white/10 sticky top-0 bg-black/95 backdrop-blur-xl z-20">
        <button
          onClick={onRetake}
          className="flex items-center gap-2 text-white active:opacity-70 transition-opacity"
        >
          <ArrowLeft className="w-5 h-5" />
          <span className="text-base font-bold tracking-tight">Scan Result</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            onClick={onRetake}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs font-semibold hover:bg-white/15 active:scale-95 transition-all"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Retake</span>
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs font-semibold hover:bg-white/15 active:scale-95 transition-all"
          >
            <Edit2 className="w-3.5 h-3.5" />
            <span>Edit</span>
          </button>
        </div>
      </div>

      {/* ── Content Body ── */}
      <div className="flex-1 px-4 py-4 space-y-5 max-w-lg mx-auto w-full pb-28">
        {/* Scanned Meal Photo with Badge */}
        <div className="relative w-full h-52 rounded-3xl overflow-hidden border border-white/15 shadow-2xl">
          <img
            src={mealPhotoUrl}
            alt="Scanned Meal"
            className="w-full h-full object-cover"
          />
          <div className="absolute top-3 left-3 bg-black/75 backdrop-blur-md border border-white/20 px-3 py-1 rounded-full text-xs font-bold text-white shadow-lg flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>{items.length} Items Detected</span>
          </div>
        </div>

        {/* ── Detected Items Section ── */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white tracking-tight">
              Detected Items
            </h2>
            <button
              onClick={() => setShowAddModal(true)}
              className="flex items-center gap-1 px-3 py-1 rounded-full border border-[#ff5c00] text-[#ff5c00] text-xs font-bold hover:bg-[#ff5c00]/10 active:scale-95 transition-all"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Item</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {items.map((item) => (
              <div
                key={item.id}
                className="bg-[#1c1c1e] border border-white/10 rounded-2xl p-3 flex flex-col justify-between relative group shadow-sm hover:border-white/20 transition-all"
              >
                <div className="flex items-start gap-2.5">
                  <img
                    src={item.image}
                    alt={item.name}
                    className="w-10 h-10 rounded-xl object-cover shrink-0 border border-white/10"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-white truncate leading-tight">
                      {item.shortName || item.name}
                    </p>
                    <p className="text-xs text-white/70 font-semibold mt-0.5">
                      {item.calories} kcal
                    </p>
                  </div>
                </div>

                <div className="mt-2.5 pt-2 border-t border-white/5 space-y-1.5">
                  <span className="text-[10px] text-white/50 block font-medium truncate">
                    {item.serving}
                  </span>

                  {/* Micro Macros */}
                  <div className="flex items-center gap-1.5 text-[9px] font-medium">
                    <span className="flex items-center gap-0.5 text-white/80">
                      <span className="w-1 h-2 rounded-full bg-[#ff5c00]" />
                      Carb {item.carbs}g
                    </span>
                    <span className="flex items-center gap-0.5 text-white/80">
                      <span className="w-1 h-2 rounded-full bg-[#8b5cf6]" />
                      Pro {item.protein}g
                    </span>
                    <span className="flex items-center gap-0.5 text-white/80">
                      <span className="w-1 h-2 rounded-full bg-[#06b6d4]" />
                      Fat {item.fat}g
                    </span>
                  </div>
                </div>

                {/* Quick remove button */}
                {items.length > 1 && (
                  <button
                    onClick={() => onDeleteItem(item.id)}
                    className="absolute top-2 right-2 p-1 rounded-full text-white/30 hover:text-rose-400 opacity-0 group-hover:opacity-100 transition-opacity"
                    title="Remove item"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* ── Total Meal Card ── */}
        <div className="bg-[#1c1c1e] border border-white/10 rounded-3xl p-5 shadow-xl space-y-4">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-orange-500/20 text-orange-500 flex items-center justify-center shrink-0">
                <Flame className="w-5 h-5 fill-current" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Total Meal</h3>
                <p className="text-[11px] text-white/60">
                  Estimated nutrition for this meal.
                </p>
              </div>
            </div>

            <div className="text-right">
              <span className="text-xl font-extrabold text-white tracking-tight">
                {totalCalories} kcal
              </span>
            </div>
          </div>

          {/* Segmented Colored Macro Progress Bar */}
          <div className="w-full h-3 rounded-full bg-white/10 overflow-hidden flex shadow-inner">
            <div
              style={{ width: `${carbsPct}%` }}
              className="h-full bg-[#ff5c00] transition-all"
              title={`Carbs: ${totalCarbs}g`}
            />
            <div
              style={{ width: `${proPct}%` }}
              className="h-full bg-[#8b5cf6] transition-all"
              title={`Protein: ${totalProtein}g`}
            />
            <div
              style={{ width: `${fatPct}%` }}
              className="h-full bg-[#06b6d4] transition-all"
              title={`Fat: ${totalFat}g`}
            />
          </div>

          {/* Macro Breakdown Row */}
          <div className="flex items-center justify-between text-xs font-semibold pt-1">
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-3 rounded-full bg-[#ff5c00]" />
              <span className="text-white/70">Carbs</span>
              <span className="text-white font-bold">{totalCarbs}g</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-3 rounded-full bg-[#8b5cf6]" />
              <span className="text-white/70">Protein</span>
              <span className="text-white font-bold">{totalProtein}g</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-3 rounded-full bg-[#06b6d4]" />
              <span className="text-white/70">Fat</span>
              <span className="text-white font-bold">{totalFat}g</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Bottom Sticky CTA Button ── */}
      <div className="fixed bottom-0 left-0 right-0 p-4 safe-bottom bg-gradient-to-t from-black via-black/90 to-transparent z-30 flex justify-center">
        <div className="max-w-lg w-full">
          <button
            onClick={onLogMeal}
            className="w-full py-4 rounded-full bg-[#ff5c00] hover:bg-[#ff6e1a] text-white font-extrabold text-base shadow-xl shadow-orange-500/25 active:scale-98 transition-all flex items-center justify-center gap-2"
          >
            <span>Log This Meal</span>
          </button>
        </div>
      </div>

      {/* ── Add Custom Food Item Modal ── */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateCustomItem}
            className="bg-[#1c1c1e] border border-white/15 rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Add Custom Food Item</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-white/70 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-white/70 block mb-1 font-semibold">Food Name</label>
                <input
                  type="text"
                  required
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  placeholder="e.g. Avocado Sourdough Toast"
                  className="w-full bg-white/5 border border-white/15 rounded-xl px-3 py-2 text-white placeholder:text-white/40 focus:outline-none focus:border-orange-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-white/70 block mb-1 font-semibold">Calories (kcal)</label>
                  <input
                    type="number"
                    value={newItemKcal}
                    onChange={(e) => setNewItemKcal(e.target.value)}
                    className="w-full bg-white/5 border border-white/15 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="text-white/70 block mb-1 font-semibold">Carbs (g)</label>
                  <input
                    type="number"
                    value={newItemCarbs}
                    onChange={(e) => setNewItemCarbs(e.target.value)}
                    className="w-full bg-white/5 border border-white/15 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="text-white/70 block mb-1 font-semibold">Protein (g)</label>
                  <input
                    type="number"
                    value={newItemPro}
                    onChange={(e) => setNewItemPro(e.target.value)}
                    className="w-full bg-white/5 border border-white/15 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="text-white/70 block mb-1 font-semibold">Fat (g)</label>
                  <input
                    type="number"
                    value={newItemFat}
                    onChange={(e) => setNewItemFat(e.target.value)}
                    className="w-full bg-white/5 border border-white/15 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-orange-500"
                  />
                </div>
              </div>
            </div>

            <div className="pt-2 flex gap-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="flex-1 py-3 rounded-2xl bg-white/10 text-white font-bold text-xs hover:bg-white/15"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-3 rounded-2xl bg-[#ff5c00] text-white font-bold text-xs hover:bg-[#ff6e1a]"
              >
                Add Item
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
