import matter from "gray-matter";

/** One structured ingredient line. */
export interface Ingredient {
  /** Display name, e.g. "day-old cooked rice". */
  name: string;
  /** Normalized name used for search and future pantry matching. */
  canonical: string;
  quantity: number | null;
  unit: string | null;
  note: string | null;
}

/** One time the recipe was cooked. Lives in the database, not in the Markdown. */
export interface CookEntry {
  id: string;
  cookedAt: string;
  /** 1 to 5, or null when not rated. */
  rating: number | null;
  note: string | null;
}

/** A recipe as stored and exchanged by the app. */
export interface Recipe {
  id: string;
  title: string;
  description: string;
  tags: string[];
  categories: string[];
  /** Web address of a photo of the finished dish. */
  image: string | null;
  /** Where the recipe came from: a web address, or plain text like a book title. */
  source: string | null;
  prepMinutes: number | null;
  cookMinutes: number | null;
  servings: number;
  ingredients: Ingredient[];
  /** Markdown body below the frontmatter (instructions, notes, ...). */
  bodyMarkdown: string;
  /** Original full Markdown source, frontmatter included. */
  sourceMarkdown: string;
  favorite: boolean;
  createdAt: string;
  updatedAt: string;
  lastCookedAt: string | null;
  /** Newest first. */
  cookLog: CookEntry[];
}

export type RecipeInput = Omit<Recipe, "id" | "createdAt" | "updatedAt" | "lastCookedAt" | "cookLog"> & {
  id?: string;
};

/** Field-level problem found while parsing or validating recipe Markdown. */
export interface RecipeIssue {
  field: string;
  message: string;
}

export class RecipeParseError extends Error {
  issues: RecipeIssue[];
  constructor(issues: RecipeIssue[]) {
    super(issues.map((i) => `${i.field}: ${i.message}`).join("; "));
    this.name = "RecipeParseError";
    this.issues = issues;
  }
}

/** Conservative synonym map so pantry-adjacent names resolve together later. */
const SYNONYMS: Record<string, string> = {
  "green onions": "green onion",
  "spring onions": "green onion",
  "scallions": "green onion",
  "spring onion": "green onion",
  "green onion": "green onion",
  "cherry tomatoes": "cherry tomato",
  "roma tomatoes": "tomato",
  "red onion": "onion",
  "yellow onion": "onion",
  "white onion": "onion",
  "sweet onion": "onion",
  "red pepper": "bell pepper",
  "green pepper": "bell pepper",
  "yellow pepper": "bell pepper",
  "capsicum": "bell pepper",
  "coriander leaves": "cilantro",
  "coriander": "cilantro",
  "chickpeas": "chickpea",
  "garbanzo beans": "chickpea",
  "garbanzo bean": "chickpea",
  "all-purpose flour": "flour",
  "plain flour": "flour",
  "granulated sugar": "sugar",
  "brown rice": "rice",
  "white rice": "rice",
  "jasmine rice": "rice",
  "basmati rice": "rice",
  "extra virgin olive oil": "olive oil",
  "evoo": "olive oil",
  "sea salt": "salt",
  "kosher salt": "salt",
  "black pepper": "pepper",
  "ground black pepper": "pepper",
  "spring water": "water",
  "unsalted butter": "butter",
  "russet potatoes": "potato",
  "yukon gold potatoes": "potato",
  "sweet potatoes": "sweet potato",
  "cloves garlic": "garlic",
  "garlic cloves": "garlic",
};

/** Plurals that the ending rules below would get wrong. */
const IRREGULAR_SINGULARS: Record<string, string> = {
  leaves: "leaf",
  loaves: "loaf",
  halves: "half",
  cookies: "cookie",
  brownies: "brownie",
  smoothies: "smoothie",
  chilies: "chili",
  chillies: "chili",
  chilis: "chili",
  kiwis: "kiwi",
  molasses: "molasses",
  hummus: "hummus",
};

function singularizeWord(word: string): string {
  if (IRREGULAR_SINGULARS[word]) return IRREGULAR_SINGULARS[word];
  if (word.length <= 3 || !word.endsWith("s") || /(ss|us|is)$/.test(word)) return word;
  if (word.endsWith("ies")) return word.length > 4 ? word.slice(0, -3) + "y" : word;
  // tomatoes, radishes, peaches, boxes
  if (/(o|sh|ch|x|ss)es$/.test(word)) return word.slice(0, -2);
  return word.slice(0, -1);
}

/** Lowercase, drop punctuation, and singularize the last word. */
export function normalizeIngredientName(raw: string): string {
  const words = raw
    .toLowerCase()
    .replace(/[._/#!?$%^&*;:{}=\-`~()\[\]"',]/g, " ")
    .trim()
    .split(/\s+/);
  words[words.length - 1] = singularizeWord(words[words.length - 1]);
  return words.join(" ");
}

/** Synonyms again, with their own names normalized so either form is found. */
const NORMALIZED_SYNONYMS = new Map(
  Object.entries(SYNONYMS).map(([name, canonical]) => [normalizeIngredientName(name), canonical]),
);

/**
 * Conservative canonicalization: normalize, then resolve a small synonym map.
 * Anything unknown passes through in normalized form, so it still has a
 * stable key for the shopping list and pantry matching.
 */
export function canonicalizeIngredientName(raw: string): string {
  const normalized = normalizeIngredientName(raw);
  return NORMALIZED_SYNONYMS.get(normalized) ?? normalized;
}

/**
 * Turn what someone typed or pasted into a safe http(s) address, or null.
 * A bare "example.com/pasta" gets https:// in front.
 */
export function toWebUrl(value: string | null | undefined): string | null {
  const text = value?.trim();
  if (!text || /\s/.test(text)) return null;
  const candidate = /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(:\d+)?([/?#]|$)/i.test(text) ? `https://${text}` : text;
  try {
    const url = new URL(candidate);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

/** How to show a recipe's source: a link with its site name, or plain text. */
export function describeSource(source: string | null): { label: string; href: string | null } | null {
  if (!source?.trim()) return null;
  const href = toWebUrl(source);
  if (!href) return { label: source.trim(), href: null };
  return { label: new URL(href).hostname.replace(/^www\./, ""), href };
}

export function slugifyTitle(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
  return slug || "untitled-recipe";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toStringArray(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  if (!value.every((v) => typeof v === "string")) return null;
  return (value as string[]).map((s) => s.trim()).filter(Boolean);
}

function toOptionalNonNegativeInt(value: unknown): number | null | "invalid" {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return "invalid";
  return Math.round(value);
}

/**
 * Parse recipe Markdown with YAML frontmatter (see plan section 3) into a
 * RecipeInput. Throws RecipeParseError listing every problem found.
 */
function isFrontmatterLike(line: string): boolean {
  const text = line.trim();
  return text === "" || text.startsWith("- ") || text.includes(":");
}

/**
 * AI agents often wrap the answer in code fences, add a line of intro text,
 * or close the frontmatter with `***` instead of `---`. Normalize those
 * shapes so a correct-looking recipe imports first try. A `***` line is only
 * treated as the close when everything above it looks like frontmatter, so a
 * horizontal rule in the method body is left alone.
 */
function normalizeAgentMarkdown(source: string): string {
  let text = source.replace(/^\uFEFF/, "").trim();
  const fence = text.match(/^```[\w-]*\s*\n([\s\S]*?)\n```\s*$/);
  if (fence) text = fence[1].trim();
  const lines = text.split("\n");
  if (lines[0].trim() !== "---") {
    const start = lines.findIndex((line) => line.trim() === "---");
    if (start > 0) return lines.slice(start).join("\n");
    return text;
  }
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line === "---") return text;
    if ((line === "***" || line === "...") && lines.slice(1, i).every(isFrontmatterLike)) {
      lines[i] = "---";
      return lines.join("\n");
    }
  }
  return text;
}

export function parseRecipeMarkdown(source: string): RecipeInput {
  const issues: RecipeIssue[] = [];
  let parsed: matter.GrayMatterFile<string>;
  try {
    parsed = matter(normalizeAgentMarkdown(source));
  } catch (error) {
    const detail = error instanceof Error ? error.message.split("\n")[0].slice(0, 160) : "";
    throw new RecipeParseError([
      {
        field: "frontmatter",
        message: detail ? `Frontmatter is not valid YAML (${detail}).` : "Frontmatter is not valid YAML.",
      },
    ]);
  }

  const data = parsed.data ?? {};
  if (!isRecord(data)) {
    throw new RecipeParseError([{ field: "frontmatter", message: "Frontmatter must be a mapping." }]);
  }

  const title = typeof data.title === "string" ? data.title.trim() : "";
  if (!title) issues.push({ field: "title", message: "A title is required." });

  let servings = 2;
  if (data.servings !== undefined && data.servings !== null && data.servings !== "") {
    if (typeof data.servings !== "number" || !Number.isFinite(data.servings) || data.servings <= 0) {
      issues.push({ field: "servings", message: "Servings must be a number greater than 0." });
    } else {
      servings = data.servings;
    }
  }

  const prepMinutes = toOptionalNonNegativeInt(data.prepMinutes);
  if (prepMinutes === "invalid") {
    issues.push({ field: "prepMinutes", message: "prepMinutes must be a number 0 or greater." });
  }
  const cookMinutes = toOptionalNonNegativeInt(data.cookMinutes);
  if (cookMinutes === "invalid") {
    issues.push({ field: "cookMinutes", message: "cookMinutes must be a number 0 or greater." });
  }

  let tags: string[] = [];
  if (data.tags !== undefined) {
    const t = toStringArray(data.tags);
    if (t === null) issues.push({ field: "tags", message: "Tags must be a list of strings." });
    else tags = t.map((s) => s.toLowerCase());
  }
  let categories: string[] = [];
  if (data.categories !== undefined) {
    const c = toStringArray(data.categories);
    if (c === null) issues.push({ field: "categories", message: "Categories must be a list of strings." });
    else categories = c.map((s) => s.toLowerCase());
  }

  let ingredients: Ingredient[] = [];
  if (data.ingredients !== undefined) {
    if (!Array.isArray(data.ingredients)) {
      issues.push({ field: "ingredients", message: "Ingredients must be a list." });
    } else {
      data.ingredients.forEach((raw: unknown, index: number) => {
        if (typeof raw === "string") {
          const name = raw.trim();
          if (!name) return;
          ingredients.push({ name, canonical: canonicalizeIngredientName(name), quantity: null, unit: null, note: null });
          return;
        }
        if (!isRecord(raw)) {
          issues.push({ field: `ingredients[${index}]`, message: "Each ingredient must be a name or a mapping with a name." });
          return;
        }
        const name = typeof raw.name === "string" ? raw.name.trim() : "";
        if (!name) {
          issues.push({ field: `ingredients[${index}].name`, message: "Ingredient name is required." });
          return;
        }
        let quantity: number | null = null;
        if (raw.quantity !== undefined && raw.quantity !== null && raw.quantity !== "") {
          if (typeof raw.quantity !== "number" || !Number.isFinite(raw.quantity) || raw.quantity < 0) {
            issues.push({ field: `ingredients[${index}].quantity`, message: "Quantity must be a number 0 or greater." });
          } else {
            quantity = raw.quantity;
          }
        }
        const unit = typeof raw.unit === "string" && raw.unit.trim() ? raw.unit.trim() : null;
        const note = typeof raw.note === "string" && raw.note.trim() ? raw.note.trim() : null;
        ingredients.push({ name, canonical: canonicalizeIngredientName(name), quantity, unit, note });
      });
    }
  }

  let image: string | null = null;
  if (typeof data.image === "string" && data.image.trim()) {
    image = toWebUrl(data.image);
    if (!image) issues.push({ field: "image", message: "The photo must be a web address starting with https://." });
  }
  const rawSource = typeof data.source === "string" ? data.source.trim() : "";
  const recipeSource = rawSource ? toWebUrl(rawSource) ?? rawSource : null;

  if (issues.length > 0) throw new RecipeParseError(issues);

  const description = typeof data.description === "string" ? data.description.trim() : "";
  const favorite = data.favorite === true;
  const id = typeof data.id === "string" && data.id.trim() ? data.id.trim() : slugifyTitle(title);

  return {
    id,
    title,
    description,
    tags,
    categories,
    image,
    source: recipeSource,
    prepMinutes: prepMinutes === "invalid" ? null : prepMinutes,
    cookMinutes: cookMinutes === "invalid" ? null : cookMinutes,
    servings,
    ingredients,
    bodyMarkdown: parsed.content.trim() + "\n",
    sourceMarkdown: source,
    favorite,
  };
}

/** Serialize a recipe back to canonical Markdown with YAML frontmatter. */
export function serializeRecipeMarkdown(recipe: RecipeInput): string {
  const lines: string[] = ["---"];
  lines.push(`id: ${recipe.id}`);
  lines.push(`title: ${JSON.stringify(recipe.title)}`);
  if (recipe.description) lines.push(`description: ${JSON.stringify(recipe.description)}`);
  if (recipe.tags.length > 0) {
    lines.push("tags:");
    for (const t of recipe.tags) lines.push(`  - ${t}`);
  }
  if (recipe.categories.length > 0) {
    lines.push("categories:");
    for (const c of recipe.categories) lines.push(`  - ${c}`);
  }
  if (recipe.image) lines.push(`image: ${JSON.stringify(recipe.image)}`);
  if (recipe.source) lines.push(`source: ${JSON.stringify(recipe.source)}`);
  if (recipe.prepMinutes !== null) lines.push(`prepMinutes: ${recipe.prepMinutes}`);
  if (recipe.cookMinutes !== null) lines.push(`cookMinutes: ${recipe.cookMinutes}`);
  lines.push(`servings: ${recipe.servings}`);
  lines.push(`favorite: ${recipe.favorite}`);
  if (recipe.ingredients.length > 0) {
    lines.push("ingredients:");
    for (const ing of recipe.ingredients) {
      lines.push(`  - name: ${JSON.stringify(ing.name)}`);
      if (ing.quantity !== null) lines.push(`    quantity: ${ing.quantity}`);
      if (ing.unit) lines.push(`    unit: ${JSON.stringify(ing.unit)}`);
      if (ing.note) lines.push(`    note: ${JSON.stringify(ing.note)}`);
    }
  }
  lines.push("---");
  lines.push("");
  lines.push(recipe.bodyMarkdown.trimEnd() + "\n");
  return lines.join("\n");
}

/**
 * The favorite button changes the database, not the saved Markdown. Bring the
 * Markdown in line so exporting or editing it does not undo the favorite.
 */
export function withFavorite(source: string, favorite: boolean): string {
  const text = normalizeAgentMarkdown(source);
  const lines = text.split("\n");
  if (lines[0]?.trim() !== "---") return source;
  const close = lines.findIndex((line, i) => i > 0 && line.trim() === "---");
  if (close < 0) return source;
  const at = lines.findIndex((line, i) => i > 0 && i < close && /^favorite\s*:/.test(line));
  const current = at > 0 && /^favorite\s*:\s*true\b/i.test(lines[at]);
  if (current === favorite) return source;
  if (at > 0) lines[at] = `favorite: ${favorite}`;
  else lines.splice(close, 0, `favorite: ${favorite}`);
  return lines.join("\n");
}

/** Format a scaled quantity without noisy floating-point tails. */
export function formatQuantity(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  if (Number.isInteger(rounded)) return String(rounded);
  return String(rounded).replace(/0+$/, "").replace(/\.$/, "");
}

/**
 * Scale structured ingredient quantities to a target serving count.
 * Free-form Markdown text is never rewritten — only numeric quantities.
 */
export function scaleIngredients(ingredients: Ingredient[], baseServings: number, targetServings: number): Ingredient[] {
  if (baseServings <= 0 || targetServings <= 0) return ingredients;
  const factor = targetServings / baseServings;
  return ingredients.map((ing) => ({
    ...ing,
    quantity: ing.quantity === null ? null : Math.round(ing.quantity * factor * 100) / 100,
  }));
}

export function totalMinutes(recipe: Pick<Recipe, "prepMinutes" | "cookMinutes">): number | null {
  if (recipe.prepMinutes === null && recipe.cookMinutes === null) return null;
  return (recipe.prepMinutes ?? 0) + (recipe.cookMinutes ?? 0);
}

/** Case-insensitive match across title, tags, categories, and ingredients. */
export function matchesQuery(recipe: Pick<Recipe, "title" | "tags" | "categories" | "ingredients">, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (recipe.title.toLowerCase().includes(q)) return true;
  if (recipe.tags.some((t) => t.toLowerCase().includes(q))) return true;
  if (recipe.categories.some((c) => c.toLowerCase().includes(q))) return true;
  return recipe.ingredients.some(
    (ing) => ing.name.toLowerCase().includes(q) || ing.canonical.toLowerCase().includes(q),
  );
}
