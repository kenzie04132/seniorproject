import { doc, getDocs, serverTimestamp, Timestamp, writeBatch } from "firebase/firestore";

import { Category, Unit } from "@/types/models";
import { pantryCol } from "./collections";
import { db } from "./firebase";

type SampleItem = {
  name: string;
  quantity: number;
  unit: Unit;
  category: Category;
  daysFromToday: number | null;
};

export const SAMPLE_PANTRY: SampleItem[] = [
  { name: "Milk", quantity: 1, unit: "l", category: "dairy", daysFromToday: -2 },
  { name: "Lettuce", quantity: 1, unit: "count", category: "produce", daysFromToday: -1 },

  { name: "Chicken Breast", quantity: 1, unit: "lb", category: "meat", daysFromToday: 0 },
  { name: "Spinach", quantity: 200, unit: "g", category: "produce", daysFromToday: 1 },
  { name: "Mushrooms", quantity: 8, unit: "oz", category: "produce", daysFromToday: 2 },

  { name: "Minced Beef", quantity: 1, unit: "lb", category: "meat", daysFromToday: 3 },
  { name: "Tomatoes", quantity: 4, unit: "count", category: "produce", daysFromToday: 4 },
  { name: "Cheddar Cheese", quantity: 8, unit: "oz", category: "dairy", daysFromToday: 6 },
  { name: "Tyson Chicken Breast", quantity: 2, unit: "lb", category: "frozen", daysFromToday: 7 },

  { name: "Eggs", quantity: 12, unit: "count", category: "dairy", daysFromToday: 14 },
  { name: "Carrots", quantity: 1, unit: "lb", category: "produce", daysFromToday: 21 },
  { name: "Potatoes", quantity: 5, unit: "lb", category: "produce", daysFromToday: 30 },
  { name: "Onion", quantity: 3, unit: "count", category: "produce", daysFromToday: 30 },
  { name: "Chopped Tomatoes", quantity: 2, unit: "count", category: "canned", daysFromToday: 365 },

  { name: "Rice", quantity: 2, unit: "kg", category: "grains", daysFromToday: null },
  { name: "Spaghetti", quantity: 1, unit: "lb", category: "grains", daysFromToday: null },
  { name: "Garlic", quantity: 1, unit: "count", category: "spices", daysFromToday: null },
  { name: "Olive Oil", quantity: 500, unit: "ml", category: "other", daysFromToday: null },
];

function daysFromNow(days: number) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return Timestamp.fromDate(date);
}

export async function loadTestPantry(uid: string) {
  const batch = writeBatch(db);
  for (const sample of SAMPLE_PANTRY) {
    const ref = doc(pantryCol(uid));
    batch.set(ref, {
      name: sample.name,
      normalizedName: sample.name.toLowerCase(),
      quantity: sample.quantity,
      unit: sample.unit,
      category: sample.category,
      expirationDate: sample.daysFromToday === null ? null : daysFromNow(sample.daysFromToday),
      barcode: null,
      lowStockThreshold: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
}

export async function clearPantry(uid: string) {
  const snapshot = await getDocs(pantryCol(uid));
  const batch = writeBatch(db);
  snapshot.docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();
}
