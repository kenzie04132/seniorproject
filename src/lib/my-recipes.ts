import { addDoc, deleteDoc, doc, getDoc, onSnapshot, serverTimestamp, updateDoc } from "firebase/firestore";
import { useEffect, useState } from "react";

import { UserRecipe } from "@/types/models";
import { myRecipesCol } from "./collections";
import { saveChange } from "./offline";
import type { RecipeDetails } from "./recipes";

const PREFIX = "my-";
export const MY_RECIPE_EMOJI = "📖";

export type NewUserRecipe = Omit<UserRecipe, "id" | "createdAt" | "updatedAt">;

export function isMyRecipe(id: string) {
  return id.startsWith(PREFIX);
}
export function toScreenId(firestoreId: string) {
  return PREFIX + firestoreId;
}
export function toFirestoreId(screenId: string) {
  return screenId.slice(PREFIX.length);
}

export function useMyRecipes(uid: string | undefined) {
  const [recipes, setRecipes] = useState<UserRecipe[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!uid) return;
    const unsubscribe = onSnapshot(
      myRecipesCol(uid),
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as UserRecipe);
        setRecipes(list.sort((a, b) => a.name.localeCompare(b.name)));
        setLoading(false);
      },
      () => setLoading(false)
    );
    return unsubscribe;
  }, [uid]);

  return { recipes, loading };
}

export async function getMyRecipe(uid: string, firestoreId: string) {
  const snap = await getDoc(doc(myRecipesCol(uid), firestoreId));
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as UserRecipe) : null;
}

export function toRecipeDetails(recipe: UserRecipe): RecipeDetails {
  return {
    id: toScreenId(recipe.id),
    name: recipe.name,
    thumbnail: "",
    emoji: MY_RECIPE_EMOJI,
    category: "My recipe",
    area: "",
    ingredients: recipe.ingredients,
    steps: recipe.steps,
    youtube: null,
    source: recipe.sourceUrl,
  };
}

export function addMyRecipe(uid: string, recipe: NewUserRecipe) {
  return saveChange(
    addDoc(myRecipesCol(uid), { ...recipe, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
  );
}

export function updateMyRecipe(uid: string, firestoreId: string, recipe: NewUserRecipe) {
  return saveChange(updateDoc(doc(myRecipesCol(uid), firestoreId), { ...recipe, updatedAt: serverTimestamp() }));
}

export function deleteMyRecipe(uid: string, firestoreId: string) {
  return saveChange(deleteDoc(doc(myRecipesCol(uid), firestoreId)));
}

export function checkRecipeForm(form: {
  name: string;
  link: string;
  ingredients: { name: string; measure: string }[];
  stepsText: string;
}): { error: string } | { recipe: NewUserRecipe } {
  const name = form.name.trim();
  const link = form.link.trim();
  const ingredients = form.ingredients
    .map((ing) => ({ name: ing.name.trim(), measure: ing.measure.trim() }))
    .filter((ing) => ing.name);
  const steps = parseStepLines(form.stepsText);

  if (!name) return { error: "Give your recipe a name." };
  if (link && !/^https?:\/\/\S+\.\S+/i.test(link)) {
    return { error: "The link should start with https://, for example https://www.allrecipes.com/..." };
  }
  if (ingredients.length === 0) {
    return { error: "Add at least one ingredient, so SmartPantry can match it with your pantry." };
  }
  if (steps.length === 0 && !link) {
    return { error: "Add the steps, or a link to the recipe online." };
  }
  return { recipe: { name, sourceUrl: link || null, ingredients, steps } };
}

const UNIT_WORDS = new Set(
  (
    "cup cups c tbsp tbsps tablespoon tablespoons tbs tsp tsps teaspoon teaspoons oz ounce ounces " +
    "lb lbs pound pounds g gram grams kg ml l liter liters litre litres pint pints quart quarts " +
    "clove cloves can cans jar jars package packages pkg packet packets stick sticks slice slices " +
    "pinch pinches dash dashes handful handfuls splash bunch bunches piece pieces large medium small whole"
  ).split(" ")
);

const NUMBER = /^(\d+([.,]\d+)?|\d*[½⅓⅔¼¾⅛]|\d+\/\d+|\d+-\d+)$/;

const AMOUNT_ONLY = new Set(["pinch", "dash", "handful", "splash"]);

const PREP_WORDS = new Set(
  (
    "very ripe melted softened fresh freshly chopped diced minced sliced grated shredded beaten " +
    "peeled cooked finely roughly thinly crushed packed cold warm room-temperature unsalted salted"
  ).split(" ")
);

export function parseIngredientLines(text: string): { measure: string; name: string }[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^[\s•\-*▢□☐✓·–]+/, "").trim())
    .filter((line) => line && !/^ingredients:?$/i.test(line))
    .map((line) => {
      const words = line.replace(/\([^)]*\)/g, " ").split(/\s+/).filter(Boolean);
      const amount: string[] = [];
      const lower = (word: string) => word.toLowerCase().replace(/[.,]$/, "");
      while (words.length > 1) {
        const word = lower(words[0]);
        const isNumber = NUMBER.test(word);
        const isRange = amount.length > 0 && (word === "to" || word === "or") && NUMBER.test(lower(words[1]));
        const isUnit = UNIT_WORDS.has(word) && (amount.length > 0 || AMOUNT_ONLY.has(word));
        const isPrep = PREP_WORDS.has(word);
        if (!isNumber && !isRange && !isUnit && !isPrep && !AMOUNT_ONLY.has(word)) break;
        amount.push(words.shift()!);
      }
      let name = words.join(" ").split(",")[0].trim();
      name = name.replace(/^of\s+/i, "").replace(/\s+to taste$/i, "");
      return { measure: amount.join(" "), name };
    })
    .filter((row) => row.name);
}

export function parseStepLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) =>
      line
        .trim()
        .replace(/^[•\-*▢□☐✓·–]+\s*/, "")
        .replace(/^step\s*\d+\s*[:.)-]?\s*/i, "")
        .replace(/^\d+\s*[.):-]\s*/, "")
        .trim()
    )
    .filter((line) => line && !/^\d+$/.test(line) && !/^(instructions|directions|method):?$/i.test(line));
}
