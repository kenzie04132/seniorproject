import { arrayRemove, arrayUnion, onSnapshot, setDoc } from "firebase/firestore";
import { useEffect, useState } from "react";

import { userDoc } from "./collections";
import { Diet } from "./dietary";
import { cachedJson } from "./offline";

export type RecipePreferences = {
  hiddenRecipeIds: string[];
  preferredAreas: string[];
  dietaryPreferences: Diet[];
};

export function useRecipePreferences(uid: string | undefined) {
  const [prefs, setPrefs] = useState<RecipePreferences>({
    hiddenRecipeIds: [],
    preferredAreas: [],
    dietaryPreferences: [],
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!uid) return;
    const unsubscribe = onSnapshot(
      userDoc(uid),
      (snap) => {
        const data = snap.data();
        setPrefs({
          hiddenRecipeIds: data?.hiddenRecipeIds ?? [],
          preferredAreas: data?.preferredAreas ?? [],
          dietaryPreferences: data?.dietaryPreferences ?? [],
        });
        setLoading(false);
      },
      () => setLoading(false)
    );
    return unsubscribe;
  }, [uid]);

  return { prefs, loading };
}

export function hideRecipe(uid: string, recipeId: string) {
  return setDoc(userDoc(uid), { hiddenRecipeIds: arrayUnion(recipeId) }, { merge: true });
}

export function showHiddenRecipes(uid: string) {
  return setDoc(userDoc(uid), { hiddenRecipeIds: [] }, { merge: true });
}

export function togglePreferredArea(uid: string, area: string, selected: boolean) {
  return setDoc(
    userDoc(uid),
    { preferredAreas: selected ? arrayUnion(area) : arrayRemove(area) },
    { merge: true }
  );
}

export function toggleDiet(uid: string, diet: Diet, selected: boolean) {
  return setDoc(
    userDoc(uid),
    { dietaryPreferences: selected ? arrayUnion(diet) : arrayRemove(diet) },
    { merge: true }
  );
}

export function clearPreferredAreas(uid: string) {
  return setDoc(userDoc(uid), { preferredAreas: [] }, { merge: true });
}

export const POPULAR_AREAS = [
  "American", "Mexican", "Italian", "Chinese", "Japanese", "Indian",
  "Thai", "French", "Greek", "Spanish", "British",
];

export async function loadAreas(): Promise<{ popular: string[]; others: string[] }> {
  const data = await cachedJson("https://www.themealdb.com/api/json/v1/1/list.php?a=list");
  const areas = new Set<string>(
    (data.meals ?? [])
      .map((m: { strArea: string }) => m.strArea?.trim())
      .filter((area: string) => area && area !== "Unknown")
  );
  const popular = POPULAR_AREAS.filter((area) => areas.has(area));
  const others = [...areas].filter((area) => !POPULAR_AREAS.includes(area)).sort();
  return { popular, others };
}
