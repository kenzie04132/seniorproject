import { Category, ShoppingListItem } from "@/types/models";
import { pantryHas, simplifyName, STAPLES } from "./matching";

export type RecipeIngredient = { name: string; measure: string };

export function missingForRecipe(ingredients: RecipeIngredient[], pantryNames: string[]): RecipeIngredient[] {
  const seen = new Set<string>();
  const missing: RecipeIngredient[] = [];
  for (const ing of ingredients) {
    const key = listKey(ing.name);
    if (STAPLES.has(key) || seen.has(key) || pantryHas(ing.name, pantryNames)) continue;
    seen.add(key);
    missing.push(ing);
  }
  return missing;
}

export function listKey(name: string) {
  return simplifyName(name);
}

type ListRow = Pick<ShoppingListItem, "id" | "normalizedName" | "checked" | "measure" | "sourceRecipeIds">;

export type AddPlan = {
  add: RecipeIngredient[];
  merge: { id: string; measure: string }[];
  alreadyAdded: number;
};

export function planAddToList(missing: RecipeIngredient[], recipeId: string, list: ListRow[]): AddPlan {
  const open = new Map(list.filter((row) => !row.checked).map((row) => [row.normalizedName, row]));
  const plan: AddPlan = { add: [], merge: [], alreadyAdded: 0 };
  for (const ing of missing) {
    const row = open.get(listKey(ing.name));
    if (!row) plan.add.push(ing);
    else if (row.sourceRecipeIds.includes(recipeId)) plan.alreadyAdded++;
    else plan.merge.push({ id: row.id, measure: combineMeasures(row.measure, ing.measure) });
  }
  return plan;
}

export function combineMeasures(a: string, b: string) {
  return [a.trim(), b.trim()].filter(Boolean).join(" + ");
}

const SECTION_WORDS: Record<Category, string[]> = {
  produce: [
    "onion", "garlic", "tomato", "potato", "carrot", "pepper", "lettuce", "spinach", "lemon", "lime",
    "apple", "banana", "mushroom", "celery", "ginger", "cucumber", "avocado", "parsley", "coriander",
    "cilantro", "basil", "mint", "thyme", "rosemary", "chilli", "chili", "courgette", "zucchini",
    "broccoli", "cabbage", "leek", "shallot", "spring onion", "scallion", "pea", "sweetcorn", "aubergine",
    "eggplant", "berr", "strawberr", "orange", "kale", "squash", "pumpkin", "cauliflower", "fruit",
  ],
  dairy: [
    "milk", "cheese", "butter", "cream", "yogurt", "yoghurt", "egg", "parmesan", "mozzarella", "cheddar",
    "feta", "creme fraiche",
  ],
  meat: [
    "chicken", "beef", "pork", "lamb", "bacon", "sausage", "ham", "turkey", "mince", "steak", "fish",
    "salmon", "tuna", "prawn", "shrimp", "cod", "chorizo",
  ],
  grains: [
    "rice", "pasta", "spaghetti", "noodle", "bread", "flour", "oat", "tortilla", "couscous", "quinoa",
    "penne", "macaroni", "breadcrumb", "lasagne", "bun", "cereal", "egg noodle",
  ],
  canned: [
    "tinned", "canned", "chopped tomato", "bean", "chickpea", "lentil", "stock", "broth", "chicken stock",
    "beef stock", "vegetable stock", "coconut milk", "tomato puree", "tomato paste", "soup",
  ],
  frozen: ["frozen", "ice cream"],
  spices: [
    "salt", "black pepper", "peppercorn", "cumin", "paprika", "cinnamon", "oregano", "turmeric", "curry",
    "chilli powder", "chili powder", "nutmeg", "spice", "seasoning", "bay leaf", "bay leaves", "cardamom",
    "clove", "garam masala", "cayenne",
  ],
  beverages: ["juice", "wine", "beer", "coffee", "tea", "soda"],
  other: [
    "sugar", "honey", "oil", "olive oil", "vinegar", "sauce", "soy sauce", "ketchup", "mayonnaise",
    "mustard", "jam", "peanut butter", "chocolate", "baking powder",
  ],
};

export function guessCategory(name: string): Category {
  const text = ` ${name.toLowerCase().trim()}`;
  let best: Category = "other";
  let bestLength = 0;
  for (const [category, words] of Object.entries(SECTION_WORDS) as [Category, string[]][]) {
    for (const word of words) {
      if (word.length > bestLength && text.includes(` ${word}`)) {
        best = category;
        bestLength = word.length;
      }
    }
  }
  return best;
}

export const STORE_ORDER: Category[] = [
  "produce", "meat", "dairy", "grains", "canned", "frozen", "spices", "beverages", "other",
];

export type ListSection = { title: string; data: ShoppingListItem[] };

export function groupForDisplay(items: ShoppingListItem[], sectionTitle: (c: Category) => string): ListSection[] {
  const byName = (a: ShoppingListItem, b: ShoppingListItem) => a.name.localeCompare(b.name);
  const sections: ListSection[] = STORE_ORDER.map((category) => ({
    title: sectionTitle(category),
    data: items.filter((item) => !item.checked && item.category === category).sort(byName),
  })).filter((section) => section.data.length > 0);

  const checked = items.filter((item) => item.checked).sort(byName);
  if (checked.length > 0) sections.push({ title: "In your cart", data: checked });
  return sections;
}
