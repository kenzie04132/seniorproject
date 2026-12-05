import { Timestamp } from "firebase/firestore";

export type Unit =
  | "count" | "g" | "kg" | "oz" | "lb"
  | "ml" | "l" | "cup" | "tbsp" | "tsp";

export type Category =
  | "produce" | "dairy" | "meat" | "grains"
  | "canned" | "frozen" | "spices" | "beverages" | "other";

export type UserProfile = {
  uid: string;
  email: string;
  displayName: string | null;
  dietaryPreferences: string[];
  hiddenRecipeIds?: string[];
  preferredAreas?: string[];
  createdAt: Timestamp;
};

export type PantryItem = {
  id: string;
  name: string;
  normalizedName: string;
  quantity: number;
  unit: Unit;
  category: Category;
  expirationDate: Timestamp | null;
  barcode: string | null;
  lowStockThreshold: number | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export type ShoppingListItem = {
  id: string;
  name: string;
  normalizedName: string;
  quantity: number;
  unit: Unit;
  category: Category;
  checked: boolean;
  measure: string;
  sourceRecipeIds: string[];
  sourceRecipeNames: string[];
  createdAt: Timestamp;
};

export type UserRecipe = {
  id: string;
  name: string;
  sourceUrl: string | null;
  ingredients: { name: string; measure: string }[];
  steps: string[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export type NewPantryItem = Omit<PantryItem, "id" | "createdAt" | "updatedAt">;
export type NewShoppingListItem = Omit<ShoppingListItem, "id" | "createdAt">;