'use client';
import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from '@/components/ui/Toast';
import type { FoodDetectionItem, MealScanResult } from './types';
import { FuelcastScannerView } from './components/FuelcastScannerView';
import { FuelcastResultView } from './components/FuelcastResultView';
import { FuelcastDashboardView } from './components/FuelcastDashboardView';

export const INITIAL_MEAL_ITEMS: FoodDetectionItem[] = [
  {
    id: 'chicken-soup',
    name: 'Chicken Vegetable Soup',
    shortName: 'Chicken Vegeta..',
    calories: 180,
    carbs: 18,
    protein: 16,
    fat: 5,
    serving: 'Est. 1 whole 96%',
    confidence: 0.96,
    pinX: 42,
    pinY: 33,
    image: 'https://images.unsplash.com/photo-1547592166-23ac45744acd?w=400&auto=format&fit=crop&q=80',
  },
  {
    id: 'coleslaw-salad',
    name: 'Coleslaw Salad',
    shortName: 'Coleslaw Salad',
    calories: 150,
    carbs: 14,
    protein: 3,
    fat: 5,
    serving: 'Est. 1 whole 93%',
    confidence: 0.93,
    pinX: 25,
    pinY: 48,
    image: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=400&auto=format&fit=crop&q=80',
  },
  {
    id: 'grilled-cutlet',
    name: 'Grilled Cutlet & Mash',
    shortName: 'Cutlet & Mash',
    calories: 480,
    carbs: 52,
    protein: 30,
    fat: 21,
    serving: 'Est. 1 serving 95%',
    confidence: 0.95,
    pinX: 52,
    pinY: 55,
    image: 'https://images.unsplash.com/photo-1432139555190-58524dae6a55?w=400&auto=format&fit=crop&q=80',
  },
  {
    id: 'berry-juice',
    name: 'Fresh Berry Juice',
    shortName: 'Berry Juice',
    calories: 170,
    carbs: 28,
    protein: 2,
    fat: 7,
    serving: 'Est. 1 glass 98%',
    confidence: 0.98,
    pinX: 71,
    pinY: 44,
    image: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?w=400&auto=format&fit=crop&q=80',
  },
];

export default function PhotographyScreen() {
  const router = useRouter();

  // Active Screen: 'scanner' (Screen 1) | 'result' (Screen 2) | 'dashboard' (Screen 3)
  const [activeScreen, setActiveScreen] = useState<'scanner' | 'result' | 'dashboard'>('scanner');

  // Food Items & Detection State
  const [items, setItems] = useState<FoodDetectionItem[]>(INITIAL_MEAL_ITEMS);
  const [selectedItem, setSelectedItem] = useState<FoodDetectionItem | null>(INITIAL_MEAL_ITEMS[0]);
  const [mealPhotoUrl, setMealPhotoUrl] = useState<string>(
    'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=1200&auto=format&fit=crop&q=80'
  );

  // Camera settings
  const [isLiveCamera, setIsLiveCamera] = useState<boolean>(true);
  const [cameraFacing, setCameraFacing] = useState<'user' | 'environment'>('environment');

  // Logged Meals History
  const [loggedMeals, setLoggedMeals] = useState<MealScanResult[]>([]);

  // Navigation handlers
  const handleBack = () => {
    if (activeScreen === 'result') {
      setActiveScreen('scanner');
      return;
    }
    if (activeScreen === 'dashboard') {
      setActiveScreen('scanner');
      return;
    }
    // If in scanner, navigate back to previous origin or /ai
    const origin = typeof window !== 'undefined' ? sessionStorage.getItem('tg_nav_origin') : null;
    if (origin === 'ai') {
      router.push('/ai');
    } else {
      router.back();
    }
  };

  const handleCapture = useCallback(() => {
    setActiveScreen('result');
  }, []);

  const handleLogMeal = useCallback(() => {
    const totalCalories = items.reduce((acc, curr) => acc + curr.calories, 0);
    const totalCarbs = items.reduce((acc, curr) => acc + curr.carbs, 0);
    const totalProtein = items.reduce((acc, curr) => acc + curr.protein, 0);
    const totalFat = items.reduce((acc, curr) => acc + curr.fat, 0);

    const newScan: MealScanResult = {
      id: `meal-${Date.now()}`,
      name: 'Lunch Spread',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      photoUrl: mealPhotoUrl,
      items: [...items],
      totalCalories,
      totalCarbs,
      totalProtein,
      totalFat,
    };

    setLoggedMeals((prev) => [newScan, ...prev]);
    toast.success(`Meal logged successfully: +${totalCalories} kcal! 🔥`);
    setActiveScreen('dashboard');
  }, [items, mealPhotoUrl]);

  const handleUploadImage = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      if (typeof e.target?.result === 'string') {
        setMealPhotoUrl(e.target.result);
        setIsLiveCamera(false);
        toast.info('Meal photo loaded! Analyzing food...');
        setTimeout(() => {
          setActiveScreen('result');
        }, 500);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddItem = (newItem: FoodDetectionItem) => {
    setItems((prev) => [...prev, newItem]);
    toast.success(`Added ${newItem.name}`);
  };

  const handleDeleteItem = (id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
  };

  return (
    <div className="w-full h-full min-h-[100dvh] bg-black text-white">
      {/* ── Screen 1: Fuelcast Live Food Scanner ── */}
      {activeScreen === 'scanner' && (
        <FuelcastScannerView
          items={items}
          selectedItem={selectedItem}
          onSelectItem={setSelectedItem}
          onCapture={handleCapture}
          onBack={handleBack}
          onOpenDashboard={() => setActiveScreen('dashboard')}
          onUploadImage={handleUploadImage}
          isLiveCamera={isLiveCamera}
          setIsLiveCamera={setIsLiveCamera}
          cameraFacing={cameraFacing}
          setCameraFacing={setCameraFacing}
        />
      )}

      {/* ── Screen 2: Fuelcast Scan Result ── */}
      {activeScreen === 'result' && (
        <FuelcastResultView
          items={items}
          mealPhotoUrl={mealPhotoUrl}
          onRetake={() => setActiveScreen('scanner')}
          onLogMeal={handleLogMeal}
          onAddItem={handleAddItem}
          onDeleteItem={handleDeleteItem}
        />
      )}

      {/* ── Screen 3: Fuelcast Dashboard ── */}
      {activeScreen === 'dashboard' && (
        <FuelcastDashboardView
          onOpenScanner={() => setActiveScreen('scanner')}
          loggedMeals={loggedMeals}
          dailyGoalCalories={2100}
          caloriesConsumed={230}
        />
      )}
    </div>
  );
}
