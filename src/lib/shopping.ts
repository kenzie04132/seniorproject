import {
  arrayUnion,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { useEffect, useState } from "react";

import { ShoppingListItem } from "@/types/models";
import { pantryCol, shoppingCol } from "./collections";
import { friendlyError } from "./errors";
import { db } from "./firebase";
import { saveChange } from "./offline";
import { capitalize } from "./pantry";
import { guessCategory, listKey, planAddToList, RecipeIngredient } from "./shopping-logic";

export function useShoppingList(uid: string | undefined) {
  const [items, setItems] = useState<ShoppingListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!uid) return;
    const unsubscribe = onSnapshot(
      shoppingCol(uid),
      (snapshot) => {
        setItems(snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as ShoppingListItem));
        setError("");
        setLoading(false);
      },
      (e) => {
        setError(friendlyError(e, "load your shopping list"));
        setLoading(false);
      }
    );
    return unsubscribe;
  }, [uid]);

  return { items, loading, error };
}

function newRow(name: string, measure: string, recipe: { id: string; name: string } | null) {
  return {
    name: capitalize(name.trim()),
    normalizedName: listKey(name),
    quantity: 1,
    unit: "count",
    category: guessCategory(name),
    checked: false,
    measure: measure.trim(),
    sourceRecipeIds: recipe ? [recipe.id] : [],
    sourceRecipeNames: recipe ? [recipe.name] : [],
    createdAt: serverTimestamp(),
  };
}

export async function addMissingToList(
  uid: string,
  recipe: { id: string; name: string },
  missing: RecipeIngredient[],
  currentList: ShoppingListItem[]
) {
  const plan = planAddToList(missing, recipe.id, currentList);
  if (plan.add.length === 0 && plan.merge.length === 0) return { added: 0, merged: 0 };

  const batch = writeBatch(db);
  for (const ing of plan.add) {
    batch.set(doc(shoppingCol(uid)), newRow(ing.name, ing.measure, recipe));
  }
  for (const row of plan.merge) {
    batch.update(doc(shoppingCol(uid), row.id), {
      measure: row.measure,
      sourceRecipeIds: arrayUnion(recipe.id),
      sourceRecipeNames: arrayUnion(recipe.name),
    });
  }
  await saveChange(batch.commit());
  return { added: plan.add.length, merged: plan.merge.length };
}

export async function addItemByName(uid: string, name: string, currentList: ShoppingListItem[]) {
  const key = listKey(name);
  if (currentList.some((item) => !item.checked && item.normalizedName === key)) return false;
  const batch = writeBatch(db);
  batch.set(doc(shoppingCol(uid)), newRow(name, "", null));
  await saveChange(batch.commit());
  return true;
}

export function setChecked(uid: string, id: string, checked: boolean) {
  return saveChange(updateDoc(doc(shoppingCol(uid), id), { checked }));
}

export function deleteShoppingItem(uid: string, id: string) {
  return saveChange(deleteDoc(doc(shoppingCol(uid), id)));
}

export async function clearChecked(uid: string, items: ShoppingListItem[]) {
  const batch = writeBatch(db);
  items.filter((item) => item.checked).forEach((item) => batch.delete(doc(shoppingCol(uid), item.id)));
  await saveChange(batch.commit());
}

export async function clearAll(uid: string, items: ShoppingListItem[]) {
  const batch = writeBatch(db);
  items.forEach((item) => batch.delete(doc(shoppingCol(uid), item.id)));
  await saveChange(batch.commit());
}

export async function moveCheckedToPantry(uid: string, items: ShoppingListItem[]) {
  const checked = items.filter((item) => item.checked);
  const moved: { id: string; name: string }[] = [];
  const batch = writeBatch(db);
  for (const item of checked) {
    const pantryRef = doc(pantryCol(uid));
    moved.push({ id: pantryRef.id, name: capitalize(item.name.trim()) });
    batch.set(pantryRef, {
      name: capitalize(item.name.trim()),
      normalizedName: item.name.trim().toLowerCase(),
      quantity: 1,
      unit: "count",
      category: item.category,
      expirationDate: null,
      barcode: null,
      lowStockThreshold: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.delete(doc(shoppingCol(uid), item.id));
  }
  await saveChange(batch.commit());
  return moved;
}
