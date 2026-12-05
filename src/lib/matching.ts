export type MatchedIngredient = {
  name: string;
  daysLeft: number | null;
};

export type RankedRecipe = {
  id: string;
  name: string;
  thumbnail: string;
  emoji?: string;
  matchedIngredients: MatchedIngredient[];
  haveCount: number;
  totalCount: number;
  missingIngredients: string[];
  ingredients: string[];
  difficulty: Difficulty;
  preferredArea: string | null;
  ingredientsKnown: boolean;
  score: number;
};

export const STAPLES = new Set(["salt", "pepper", "black pepper", "water"]);

export type Difficulty = "Easy" | "Medium" | "Hard";

export function recipeDifficulty(ingredientCount: number, instructionWords: number): Difficulty {
  if (instructionWords === 0) return "Medium";
  if (ingredientCount <= 8 && instructionWords <= 150) return "Easy";
  if (ingredientCount >= 13 || instructionWords > 350) return "Hard";
  return "Medium";
}

export function urgencyPoints(daysLeft: number | null) {
  if (daysLeft === null) return 1;
  if (daysLeft <= 1) return 5;
  if (daysLeft <= 3) return 4;
  if (daysLeft <= 7) return 3;
  if (daysLeft <= 14) return 2;
  return 1;
}

const DESCRIBING_WORDS = new Set([
  "lean", "fresh", "large", "small", "medium", "extra", "virgin", "boneless", "skinless",
  "organic", "ripe", "raw", "whole", "free-range", "unsalted",
]);

export function simplifyName(name: string) {
  const words = name.toLowerCase().trim().split(/\s+/);
  while (words.length > 1 && DESCRIBING_WORDS.has(words[0])) words.shift();
  const last = words.pop() ?? "";
  let single = last;
  if (last.endsWith("oes")) single = last.slice(0, -2);
  else if (last.endsWith("s") && !last.endsWith("ss")) single = last.slice(0, -1);
  return [...words, single].join(" ");
}

function containsWords(big: string, small: string) {
  return ` ${big} `.includes(` ${small} `);
}

export function toMealDbName(pantryName: string, knownIngredients: string[]) {
  const name = simplifyName(pantryName);
  let best = "";
  for (const known of knownIngredients) {
    const simple = simplifyName(known);
    if (containsWords(name, simple) && simple.length > best.length) best = known.toLowerCase();
  }
  return best || pantryName.toLowerCase().trim();
}

export function pantryHas(recipeIngredient: string, pantryNames: string[]) {
  const wanted = simplifyName(recipeIngredient);
  return pantryNames.some((name) => containsWords(simplifyName(name), wanted));
}

export function pantryMatches(recipeIngredients: string[], soonest: Map<string, number | null>): MatchedIngredient[] {
  const pantryNames = [...soonest.keys()];
  const matched: MatchedIngredient[] = [];
  for (const ing of recipeIngredients) {
    const pantryName = pantryNames.find((name) => pantryHas(ing, [name]));
    if (pantryName && !matched.some((m) => m.name === pantryName)) {
      matched.push({ name: pantryName, daysLeft: soonest.get(pantryName) ?? null });
    }
  }
  return matched;
}

export function scoreRecipe(
  recipe: { id: string; name: string; thumbnail: string; emoji?: string },
  matchedIngredients: MatchedIngredient[],
  recipeIngredients: string[],
  pantryNames: string[],
  preferredArea: string | null = null,
  instructionWords = 0,
  ingredientsKnown = true,
): RankedRecipe {
  const counted = recipeIngredients.filter((ing) => !STAPLES.has(simplifyName(ing)));
  const missingIngredients = counted.filter((ing) => !pantryHas(ing, pantryNames));
  const totalCount = Math.max(counted.length, matchedIngredients.length);
  const haveCount = Math.max(totalCount - missingIngredients.length, matchedIngredients.length);

  const urgency = matchedIngredients.reduce((sum, ing) => sum + urgencyPoints(ing.daysLeft), 0);
  const coverageBonus = totalCount === 0 || !ingredientsKnown ? 0 : 3 * (haveCount / totalCount);

  return {
    ...recipe,
    matchedIngredients: [...matchedIngredients].sort((a, b) => (a.daysLeft ?? Infinity) - (b.daysLeft ?? Infinity)),
    haveCount,
    totalCount,
    missingIngredients,
    ingredients: recipeIngredients,
    difficulty: recipeDifficulty(counted.length, instructionWords),
    preferredArea,
    ingredientsKnown,
    score: Math.round((urgency + coverageBonus) * 10) / 10,
  };
}

export function byBestMatch(a: RankedRecipe, b: RankedRecipe) {
  return (
    Number(!!b.preferredArea) - Number(!!a.preferredArea) ||
    b.score - a.score ||
    b.haveCount / b.totalCount - a.haveCount / a.totalCount ||
    a.name.localeCompare(b.name)
  );
}
