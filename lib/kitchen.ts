import { Recipe, canonicalizeIngredientName, formatQuantity, normalizeIngredientName, scaleIngredients } from "./recipes";

export interface PantryItem {
  key: string;
  name: string;
  /** Staples such as salt and oil count as always in stock. */
  staple: boolean;
}

export interface ShoppingRecipe {
  recipeId: string;
  servings: number;
}

export interface ShoppingExtra {
  id: string;
  name: string;
}

export interface Kitchen {
  pantry: PantryItem[];
  recipes: ShoppingRecipe[];
  extras: ShoppingExtra[];
  /** Ids of ticked list lines. An id includes the amount, so it unticks when more is needed. */
  checked: string[];
}

const DEFAULT_STAPLES = ["Salt", "Pepper", "Olive oil", "Vegetable oil", "Sugar", "Flour"];

export function defaultKitchen(): Kitchen {
  return {
    pantry: DEFAULT_STAPLES.map((name) => ({ key: pantryKey(name), name, staple: true })),
    recipes: [],
    extras: [],
    checked: [],
  };
}

/**
 * Words that describe an ingredient's size or state, not which ingredient it
 * is. Words that also name products ("hot sauce", "crushed tomatoes") stay out.
 */
const DESCRIPTORS = new Set(
  (
    "fresh freshly large medium small ripe cooked uncooked leftover chopped diced minced sliced " +
    "grated shredded ground peeled pitted trimmed halved cubed finely roughly thinly coarsely " +
    "boneless skinless softened melted beaten toasted rinsed drained packed"
  ).split(" "),
);
const GROUND_MEAT = /^ground (beef|pork|turkey|chicken|lamb|veal|meat)\b/;

/**
 * What an ingredient is matched on. "Large eggs" and "eggs, beaten" are both
 * "egg". Matching is exact after that on purpose: having butter should never
 * count as having peanut butter.
 */
export function pantryKey(name: string): string {
  const canonical = canonicalizeIngredientName(name).replace(/^day old /, "");
  if (GROUND_MEAT.test(canonical)) return canonical;
  return canonicalizeIngredientName(withoutDescriptors(canonical));
}

function withoutDescriptors(name: string): string {
  return name.split(" ").filter((word) => !DESCRIPTORS.has(word)).join(" ") || name;
}

/* ---- Amounts ---- */

interface UnitInfo {
  family: string;
  /** Size in the family's smallest unit. */
  factor: number;
  label: string;
}

const UNITS: Record<string, UnitInfo> = {};

function defineUnit(family: string, factor: number, label: string, ...aliases: string[]): void {
  for (const name of [label, ...aliases]) UNITS[name] = { family, factor, label };
}

defineUnit("us-volume", 1, "tsp", "teaspoon");
defineUnit("us-volume", 3, "tbsp", "tablespoon", "tbs");
defineUnit("us-volume", 48, "cup", "c");
defineUnit("ml", 1, "ml", "milliliter", "millilitre");
defineUnit("ml", 1000, "l", "liter", "litre");
defineUnit("g", 1, "g", "gram", "gr");
defineUnit("g", 1000, "kg", "kilogram", "kilo");
defineUnit("oz", 1, "oz", "ounce");
defineUnit("oz", 16, "lb", "pound", "lbs");
defineUnit("count", 1, "", "whole", "piece", "pc", "each");

function unitInfo(unit: string | null): UnitInfo {
  const raw = (unit ?? "").toLowerCase().replace(/\./g, "").trim();
  const singular = raw.length > 2 && raw.endsWith("s") && !raw.endsWith("ss") ? raw.slice(0, -1) : raw;
  return UNITS[raw] ?? UNITS[singular] ?? { family: `other:${singular}`, factor: 1, label: singular };
}

function formatAmount(family: string, total: number, label: string): string {
  let value = total;
  let unit = label;
  if (family === "us-volume") {
    // Below a cup, only quarter cups read well. "5 tbsp" beats "0.31 cup".
    if (total >= 48 || (total >= 12 && total % 12 === 0)) [value, unit] = [total / 48, "cup"];
    else if (total >= 3) [value, unit] = [total / 3, "tbsp"];
    else unit = "tsp";
  } else if (family === "ml" || family === "g") {
    const big = family === "ml" ? "l" : "kg";
    if (total >= 1000) [value, unit] = [total / 1000, big];
    else unit = family;
  } else if (family === "oz") {
    if (total >= 16) [value, unit] = [total / 16, "lb"];
    else unit = "oz";
  }
  return `${formatQuantity(value)}${unit ? ` ${unit}` : ""}`;
}

/* ---- Shopping list ---- */

export interface ShoppingLine {
  id: string;
  key: string;
  name: string;
  /** Combined amount, such as "3 tbsp" or "2 cup + 100 ml". Empty when no recipe gives one. */
  amount: string;
  /** Titles of the recipes that need it. */
  usedIn: string[];
  checked: boolean;
  inPantry: boolean;
}

export interface ShoppingList {
  recipes: { id: string; title: string; servings: number }[];
  toBuy: ShoppingLine[];
  /** Needed, but already in the pantry. */
  have: ShoppingLine[];
  extras: (ShoppingExtra & { checked: boolean })[];
}

const NEVER_BOUGHT = new Set(["water", "ice water", "boiling water", "pasta water", "ice"]);

/** Combine every chosen recipe, scaled to its servings, into one list. */
export function buildShoppingList(kitchen: Kitchen, library: Recipe[]): ShoppingList {
  const byId = new Map(library.map((recipe) => [recipe.id, recipe]));
  const pantry = new Set(kitchen.pantry.map((item) => item.key));
  const checked = new Set(kitchen.checked);
  const recipes: ShoppingList["recipes"] = [];
  const groups = new Map<
    string,
    { names: string[]; usedIn: string[]; totals: Map<string, { total: number; label: string }> }
  >();

  for (const { recipeId, servings } of kitchen.recipes) {
    const recipe = byId.get(recipeId);
    if (!recipe) continue; // deleted since it was added
    recipes.push({ id: recipe.id, title: recipe.title, servings });
    for (const ing of scaleIngredients(recipe.ingredients, recipe.servings, servings)) {
      const key = pantryKey(ing.name);
      if (!key || NEVER_BOUGHT.has(key)) continue;
      let group = groups.get(key);
      if (!group) groups.set(key, (group = { names: [], usedIn: [], totals: new Map() }));
      const name = ing.name.trim();
      // "Tomatoes" and "tomato" need one name; "brown rice" and "white rice" need both.
      const sameName = (other: string) =>
        withoutDescriptors(normalizeIngredientName(other)) === withoutDescriptors(normalizeIngredientName(name));
      if (!group.names.some(sameName)) group.names.push(name);
      if (!group.usedIn.includes(recipe.title)) group.usedIn.push(recipe.title);
      if (ing.quantity !== null) {
        const unit = unitInfo(ing.unit);
        const total = group.totals.get(unit.family) ?? { total: 0, label: unit.label };
        total.total += ing.quantity * unit.factor;
        group.totals.set(unit.family, total);
      }
    }
  }

  const lines: ShoppingLine[] = Array.from(groups, ([key, group]) => {
    const amount = Array.from(group.totals, ([family, t]) => formatAmount(family, t.total, t.label)).join(" + ");
    const id = `${key}|${amount}`;
    return {
      id,
      key,
      name: group.names.join(" / "),
      amount,
      usedIn: group.usedIn,
      checked: checked.has(id),
      inPantry: pantry.has(key),
    };
  }).sort((a, b) => a.name.localeCompare(b.name));

  return {
    recipes,
    toBuy: lines.filter((line) => !line.inPantry),
    have: lines.filter((line) => line.inPantry),
    extras: kitchen.extras.map((extra) => ({ ...extra, checked: checked.has(`extra:${extra.id}`) })),
  };
}

/* ---- What can I make? ---- */

export interface RecipeMatch {
  recipe: Recipe;
  have: number;
  total: number;
  missing: string[];
}

function isOptional(note: string | null, name: string): boolean {
  return /\boptional\b/i.test(`${note ?? ""} ${name}`);
}

/** Recipes by how few ingredients you would still need. Ones without an ingredient list are left out. */
export function matchRecipes(library: Recipe[], pantry: PantryItem[]): RecipeMatch[] {
  const stocked = new Set(pantry.map((item) => item.key));
  const matches: RecipeMatch[] = [];
  for (const recipe of library) {
    const needed = new Map<string, string>();
    for (const ing of recipe.ingredients) {
      const key = pantryKey(ing.name);
      if (!key || NEVER_BOUGHT.has(key) || isOptional(ing.note, ing.name)) continue;
      if (!needed.has(key)) needed.set(key, ing.name);
    }
    if (needed.size === 0) continue;
    const missing = Array.from(needed).filter(([key]) => !stocked.has(key)).map(([, name]) => name);
    matches.push({ recipe, have: needed.size - missing.length, total: needed.size, missing });
  }
  return matches.sort(
    (a, b) =>
      a.missing.length - b.missing.length ||
      b.total - a.total ||
      a.recipe.title.localeCompare(b.recipe.title),
  );
}

/* ---- Changes ---- */

export type KitchenAction =
  | { type: "pantry.add"; names: string[]; staple: boolean }
  | { type: "pantry.remove"; key: string }
  | { type: "pantry.staple"; key: string; staple: boolean }
  | { type: "list.addRecipe"; recipeId: string; servings: number }
  | { type: "list.removeRecipe"; recipeId: string }
  | { type: "list.check"; id: string; checked: boolean }
  | { type: "list.addExtra"; id: string; name: string }
  | { type: "list.removeExtra"; id: string }
  /** Move everything ticked into the pantry and empty the list. */
  | { type: "list.finish" }
  | { type: "list.clear" };

const MAX_NAME = 80;

function cleanName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.replace(/\s+/g, " ").trim().slice(0, MAX_NAME);
  return name || null;
}

/** Check an action that came over the network. Null when it makes no sense. */
export function parseKitchenAction(value: unknown): KitchenAction | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  const id = typeof v.id === "string" && v.id.length <= 300 ? v.id : null;
  const key = typeof v.key === "string" && v.key ? v.key : null;
  const recipeId = typeof v.recipeId === "string" && v.recipeId ? v.recipeId : null;
  switch (v.type) {
    case "pantry.add": {
      if (!Array.isArray(v.names)) return null;
      const names = v.names.slice(0, 100).map(cleanName).filter((n): n is string => n !== null);
      return names.length > 0 ? { type: v.type, names, staple: v.staple === true } : null;
    }
    case "pantry.remove":
      return key ? { type: v.type, key } : null;
    case "pantry.staple":
      return key ? { type: v.type, key, staple: v.staple === true } : null;
    case "list.addRecipe": {
      const servings = v.servings;
      if (!recipeId || typeof servings !== "number" || !(servings > 0 && servings <= 100)) return null;
      return { type: v.type, recipeId, servings };
    }
    case "list.removeRecipe":
      return recipeId ? { type: v.type, recipeId } : null;
    case "list.check":
      return id ? { type: v.type, id, checked: v.checked === true } : null;
    case "list.addExtra": {
      const name = cleanName(v.name);
      return id && name ? { type: v.type, id, name } : null;
    }
    case "list.removeExtra":
      return id ? { type: v.type, id } : null;
    case "list.finish":
    case "list.clear":
      return { type: v.type };
    default:
      return null;
  }
}

function addToPantry(pantry: PantryItem[], names: string[], staple: boolean): PantryItem[] {
  const next = [...pantry];
  for (const name of names) {
    const key = pantryKey(name);
    if (!key) continue;
    const at = next.findIndex((item) => item.key === key);
    if (at < 0) next.push({ key, name, staple });
    else if (staple) next[at] = { ...next[at], staple };
  }
  return next;
}

/** Apply one change. `library` is needed to know what the ticked lines are. */
export function applyKitchenAction(kitchen: Kitchen, action: KitchenAction, library: Recipe[]): Kitchen {
  switch (action.type) {
    case "pantry.add":
      return { ...kitchen, pantry: addToPantry(kitchen.pantry, action.names, action.staple) };
    case "pantry.remove":
      return { ...kitchen, pantry: kitchen.pantry.filter((item) => item.key !== action.key) };
    case "pantry.staple":
      return {
        ...kitchen,
        pantry: kitchen.pantry.map((item) =>
          item.key === action.key ? { ...item, staple: action.staple } : item,
        ),
      };
    case "list.addRecipe": {
      const entry = { recipeId: action.recipeId, servings: action.servings };
      const exists = kitchen.recipes.some((r) => r.recipeId === action.recipeId);
      return {
        ...kitchen,
        recipes: exists
          ? kitchen.recipes.map((r) => (r.recipeId === action.recipeId ? entry : r))
          : [...kitchen.recipes, entry],
      };
    }
    case "list.removeRecipe":
      return { ...kitchen, recipes: kitchen.recipes.filter((r) => r.recipeId !== action.recipeId) };
    case "list.check": {
      const others = kitchen.checked.filter((id) => id !== action.id);
      return { ...kitchen, checked: action.checked ? [...others, action.id] : others };
    }
    case "list.addExtra":
      if (kitchen.extras.some((extra) => extra.id === action.id)) return kitchen;
      return { ...kitchen, extras: [...kitchen.extras, { id: action.id, name: action.name }] };
    case "list.removeExtra":
      return {
        ...kitchen,
        extras: kitchen.extras.filter((extra) => extra.id !== action.id),
        checked: kitchen.checked.filter((id) => id !== `extra:${action.id}`),
      };
    case "list.finish": {
      const list = buildShoppingList(kitchen, library);
      const bought = [...list.toBuy, ...list.extras].filter((line) => line.checked).map((line) => line.name.split(" / ")[0]);
      return { pantry: addToPantry(kitchen.pantry, bought, false), recipes: [], extras: [], checked: [] };
    }
    case "list.clear":
      return { ...kitchen, recipes: [], extras: [], checked: [] };
  }
}
