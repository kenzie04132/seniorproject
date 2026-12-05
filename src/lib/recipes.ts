import { useEffect, useState } from "react";

import { PantryItem } from "@/types/models";
import { friendlyError } from "./errors";
import {
  byBestMatch,
  MatchedIngredient,
  pantryMatches,
  RankedRecipe,
  scoreRecipe,
  toMealDbName,
  urgencyPoints,
} from "./matching";
import { cachedJson } from "./offline";
import { daysUntil } from "./pantry";
import { RecipePreferences } from "./preferences";
import { isSimpleMeal, simpleMealDetails } from "./simple-meals";

export type { RankedRecipe } from "./matching";

type MealSummary = { idMeal: string; strMeal: string; strMealThumb: string };

const API = "https://www.themealdb.com/api/json/v1/1";

const MAX_INGREDIENTS = 10;

const MAX_RESULTS = 25;

export async function recipesWithIngredient(ingredient: string): Promise<MealSummary[]> {
  const query = encodeURIComponent(ingredient.trim().replace(/\s+/g, "_"));
  const data = await cachedJson(`${API}/filter.php?i=${query}`);
  return data.meals ?? [];
}

export type RecipeDetails = {
  id: string;
  name: string;
  thumbnail: string;
  category: string;
  area: string;
  ingredients: { name: string; measure: string }[];
  steps: string[];
  youtube: string | null;
  source: string | null;
  emoji?: string;
};

export async function getRecipeDetails(id: string): Promise<RecipeDetails | null> {
  if (isSimpleMeal(id)) return simpleMealDetails(id);
  const meal = (await cachedJson(`${API}/lookup.php?i=${encodeURIComponent(id)}`)).meals?.[0];
  if (!meal) return null;

  const ingredients: RecipeDetails["ingredients"] = [];
  for (let n = 1; n <= 20; n++) {
    const name = meal[`strIngredient${n}`]?.trim();
    if (name) ingredients.push({ name, measure: meal[`strMeasure${n}`]?.trim() ?? "" });
  }

  const steps = (meal.strInstructions ?? "")
    .split(/\r?\n/)
    .map((line: string) => line.trim())
    .filter((line: string) => line && !/^step\s*\d+$/i.test(line));

  return {
    id: meal.idMeal,
    name: meal.strMeal,
    thumbnail: meal.strMealThumb,
    category: meal.strCategory ?? "",
    area: meal.strArea ?? "",
    ingredients,
    steps,
    youtube: meal.strYoutube || null,
    source: meal.strSource || null,
  };
}

const LOOKUPS_AT_ONCE = 5;

const detailsCache = new Map<string, RecipeDetails>();

async function detailsWithRetry(id: string): Promise<RecipeDetails | null> {
  const cached = detailsCache.get(id);
  if (cached) return cached;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const details = await getRecipeDetails(id);
      if (details) detailsCache.set(id, details);
      return details;
    } catch {
      if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
  return null;
}

async function recipeIdsFromArea(area: string): Promise<string[]> {
  const data = await cachedJson(`${API}/filter.php?a=${encodeURIComponent(area)}`);
  return (data.meals ?? []).map((meal: MealSummary) => meal.idMeal);
}

async function recipeAreas(areas: string[]): Promise<Map<string, string>> {
  const results = await Promise.allSettled(areas.map((area) => recipeIdsFromArea(area)));
  const map = new Map<string, string>();
  results.forEach((result, i) => {
    if (result.status === "fulfilled") result.value.forEach((id) => map.set(id, areas[i]));
  });
  return map;
}

let knownIngredients: Promise<string[]> | null = null;
function loadKnownIngredients() {
  knownIngredients ??= cachedJson(`${API}/list.php?i=list`)
    .then((data) => (data.meals ?? []).map((m: { strIngredient: string }) => m.strIngredient))
    .catch(() => {
      knownIngredients = null;
      return [];
    });
  return knownIngredients;
}

export async function usablePantryIngredients(items: PantryItem[]) {
  const known = await loadKnownIngredients();
  const soonest = new Map<string, number | null>();
  for (const item of items) {
    const daysLeft = daysUntil(item.expirationDate);
    if (daysLeft !== null && daysLeft < 0) continue;
    const name = toMealDbName(item.name, known);
    if (!soonest.has(name)) soonest.set(name, daysLeft);
  }
  return soonest;
}

export async function searchRecipesForPantry(items: PantryItem[], prefs: RecipePreferences): Promise<RankedRecipe[]> {
  const areaOf = await recipeAreas(prefs.preferredAreas);
  const hidden = new Set(prefs.hiddenRecipeIds);

  const soonest = await usablePantryIngredients(items);
  const pantryNames = [...soonest.keys()];
  const searched = pantryNames.slice(0, MAX_INGREDIENTS);
  if (searched.length === 0) return [];

  const results = await Promise.allSettled(searched.map((name) => recipesWithIngredient(name)));
  if (results.every((result) => result.status === "rejected")) {
    throw new Error("Every recipe search failed");
  }

  const candidates = new Map<string, { meal: MealSummary; matched: MatchedIngredient[] }>();
  results.forEach((result, i) => {
    if (result.status === "rejected") return;
    for (const meal of result.value) {
      if (hidden.has(meal.idMeal)) continue;
      const entry = candidates.get(meal.idMeal) ?? { meal, matched: [] };
      entry.matched.push({ name: searched[i], daysLeft: soonest.get(searched[i]) ?? null });
      candidates.set(meal.idMeal, entry);
    }
  });

  const urgency = (matched: MatchedIngredient[]) => matched.reduce((sum, ing) => sum + urgencyPoints(ing.daysLeft), 0);
  const inArea = (meal: MealSummary) => Number(areaOf.has(meal.idMeal));
  const shortlist = [...candidates.values()]
    .sort(
      (a, b) =>
        inArea(b.meal) - inArea(a.meal) ||
        urgency(b.matched) - urgency(a.matched) ||
        b.matched.length - a.matched.length,
    )
    .slice(0, MAX_RESULTS);

  const ranked: RankedRecipe[] = [];
  for (let i = 0; i < shortlist.length; i += LOOKUPS_AT_ONCE) {
    const batch = shortlist.slice(i, i + LOOKUPS_AT_ONCE);
    const scored = await Promise.all(
      batch.map(async ({ meal, matched }) => {
        const details = await detailsWithRetry(meal.idMeal);
        const ingredients = details ? details.ingredients.map((ing) => ing.name) : matched.map((m) => m.name);
        const used = details ? pantryMatches(ingredients, soonest) : [];
        const allMatched = [...matched, ...used.filter((u) => !matched.some((m) => m.name === u.name))];
        const instructionWords = details ? details.steps.join(" ").split(/\s+/).length : 0;
        return scoreRecipe(
          { id: meal.idMeal, name: meal.strMeal, thumbnail: meal.strMealThumb },
          allMatched,
          ingredients,
          pantryNames,
          areaOf.get(meal.idMeal) ?? null,
          instructionWords,
          !!details,
        );
      }),
    );
    ranked.push(...scored);
  }
  return ranked.sort(byBestMatch);
}

export function useRecipeMatches(items: PantryItem[], prefs: RecipePreferences, waiting: boolean) {
  const [recipes, setRecipes] = useState<RankedRecipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  const key =
    items.map((item) => `${item.name}@${item.expirationDate?.toMillis() ?? ""}`).join("|") +
    `#${prefs.preferredAreas.join(",")}#${prefs.hiddenRecipeIds.join(",")}`;

  useEffect(() => {
    if (waiting) return;
    let cancelled = false;
    setLoading(true);
    searchRecipesForPantry(items, prefs)
      .then((list) => {
        if (cancelled) return;
        setRecipes(list);
        setError("");
      })
      .catch((e) => {
        if (!cancelled) setError(friendlyError(e, "load recipes"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, waiting, attempt]);

  return { recipes, loading, error, retry: () => setAttempt((n) => n + 1) };
}
