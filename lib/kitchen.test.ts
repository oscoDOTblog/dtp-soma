import { describe, expect, it } from "vitest";
import {
  Kitchen,
  KitchenAction,
  applyKitchenAction,
  buildShoppingList,
  defaultKitchen,
  matchRecipes,
  pantryKey,
  parseKitchenAction,
} from "./kitchen";
import { Recipe, parseRecipeMarkdown } from "./recipes";

function recipe(title: string, servings: number, ingredients: [string, number | null, string | null, string?][]): Recipe {
  const input = parseRecipeMarkdown(`---\ntitle: ${title}\nservings: ${servings}\n---\n\nCook.\n`);
  return {
    ...input,
    id: title.toLowerCase(),
    ingredients: ingredients.map(([name, quantity, unit, note]) => ({ name, canonical: name, quantity, unit, note: note ?? null })),
    createdAt: "",
    updatedAt: "",
    lastCookedAt: null,
    cookLog: [],
  };
}

const empty: Kitchen = { pantry: [], recipes: [], extras: [], checked: [] };
const run = (kitchen: Kitchen, library: Recipe[], ...actions: KitchenAction[]) =>
  actions.reduce((k, action) => applyKitchenAction(k, action, library), kitchen);

describe("pantryKey", () => {
  it("ignores size and preparation", () => {
    for (const name of ["Large eggs", "eggs, beaten", "Egg"]) expect(pantryKey(name)).toBe("egg");
    expect(pantryKey("day-old cooked rice")).toBe("rice");
    expect(pantryKey("minced garlic cloves")).toBe("garlic");
  });

  it("keeps different foods apart", () => {
    expect(pantryKey("peanut butter")).not.toBe(pantryKey("butter"));
    expect(pantryKey("rice vinegar")).not.toBe(pantryKey("rice"));
    expect(pantryKey("ground beef")).not.toBe(pantryKey("beef"));
    expect(pantryKey("hot sauce")).toBe("hot sauce");
  });
});

describe("buildShoppingList", () => {
  const pasta = recipe("Pasta", 2, [["Tomatoes", 4, "whole"], ["olive oil", 2, "tbsp"], ["milk", 1, "cup"], ["water", 2, "l"]]);
  const salad = recipe("Salad", 4, [["tomato", 2, null], ["olive oil", 3, "tsp"], ["milk", 100, "ml"], ["basil", null, null]]);
  const library = [pasta, salad];

  it("scales, merges plurals, and converts matching units", () => {
    const kitchen = run(
      empty,
      library,
      { type: "list.addRecipe", recipeId: "pasta", servings: 4 },
      { type: "list.addRecipe", recipeId: "salad", servings: 4 },
    );
    const amounts = Object.fromEntries(buildShoppingList(kitchen, library).toBuy.map((l) => [l.key, l.amount]));
    expect(amounts).toEqual({ tomato: "10", "olive oil": "5 tbsp", milk: "2 cup + 100 ml", basil: "" });
  });

  it("shows one name for plurals and both for different kinds", () => {
    const bowls = [
      recipe("A", 1, [["Tomatoes", 1, null], ["brown rice", 1, "cup"]]),
      recipe("B", 1, [["tomato", 1, null], ["white rice", 1, "cup"]]),
    ];
    const kitchen = run(
      empty,
      bowls,
      { type: "list.addRecipe", recipeId: "a", servings: 1 },
      { type: "list.addRecipe", recipeId: "b", servings: 1 },
    );
    expect(buildShoppingList(kitchen, bowls).toBuy.map((l) => l.name)).toEqual(["brown rice / white rice", "Tomatoes"]);
  });

  it("moves pantry items aside and ignores deleted recipes", () => {
    const kitchen = run(
      empty,
      library,
      { type: "pantry.add", names: ["Olive oil"], staple: true },
      { type: "list.addRecipe", recipeId: "pasta", servings: 2 },
      { type: "list.addRecipe", recipeId: "deleted", servings: 2 },
    );
    const list = buildShoppingList(kitchen, library);
    expect(list.have.map((l) => l.key)).toEqual(["olive oil"]);
    expect(list.recipes).toHaveLength(1);
  });

  it("unticks a line when more of it is needed", () => {
    let kitchen = run(empty, library, { type: "list.addRecipe", recipeId: "pasta", servings: 2 });
    const line = buildShoppingList(kitchen, library).toBuy.find((l) => l.key === "tomato")!;
    kitchen = run(kitchen, library, { type: "list.check", id: line.id, checked: true });
    expect(buildShoppingList(kitchen, library).toBuy.find((l) => l.key === "tomato")!.checked).toBe(true);
    kitchen = run(kitchen, library, { type: "list.addRecipe", recipeId: "salad", servings: 4 });
    expect(buildShoppingList(kitchen, library).toBuy.find((l) => l.key === "tomato")!.checked).toBe(false);
  });

  it("finishing puts only ticked things in the pantry", () => {
    let kitchen = run(
      empty,
      library,
      { type: "list.addRecipe", recipeId: "pasta", servings: 2 },
      { type: "list.addExtra", id: "x1", name: "Bread" },
      { type: "list.check", id: "extra:x1", checked: true },
    );
    const tomato = buildShoppingList(kitchen, library).toBuy.find((l) => l.key === "tomato")!;
    kitchen = run(kitchen, library, { type: "list.check", id: tomato.id, checked: true }, { type: "list.finish" });
    expect(kitchen.pantry.map((p) => p.key).sort()).toEqual(["bread", "tomato"]);
    expect([kitchen.recipes, kitchen.extras, kitchen.checked]).toEqual([[], [], []]);
  });
});

describe("matchRecipes", () => {
  it("ranks by what is missing, skipping optional and unlisted ingredients", () => {
    const library = [
      recipe("Omelette", 1, [["large eggs", 3, null], ["salt", null, null], ["chives", 1, "tbsp", "optional"]]),
      recipe("Cake", 8, [["flour", 2, "cup"], ["eggs", 2, null], ["cocoa", 1, "cup"], ["cream", 1, "cup"]]),
      recipe("Mystery", 1, []),
    ];
    const kitchen = run(defaultKitchen(), library, { type: "pantry.add", names: ["Egg"], staple: false });
    const matches = matchRecipes(library, kitchen.pantry);
    expect(matches.map((m) => [m.recipe.title, m.missing])).toEqual([
      ["Omelette", []],
      ["Cake", ["cocoa", "cream"]],
    ]);
  });
});

describe("parseKitchenAction", () => {
  it("accepts good actions and refuses the rest", () => {
    expect(parseKitchenAction({ type: "pantry.add", names: ["  Eggs ", 4, ""] })).toEqual({
      type: "pantry.add",
      names: ["Eggs"],
      staple: false,
    });
    for (const bad of [null, "x", {}, { type: "nope" }, { type: "pantry.add", names: [] }, { type: "list.addRecipe", recipeId: "a", servings: 0 }, { type: "list.addRecipe", recipeId: "a", servings: NaN }]) {
      expect(parseKitchenAction(bad)).toBeNull();
    }
  });
});
