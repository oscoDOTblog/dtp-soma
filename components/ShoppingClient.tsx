"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Kitchen, ShoppingLine, buildShoppingList } from "@/lib/kitchen";
import { type Recipe, formatQuantity } from "@/lib/recipes";
import PageHead from "./PageHead";
import { useKitchen } from "./useKitchen";

export default function ShoppingClient({ initial, library }: { initial: Kitchen; library: Recipe[] }) {
  const { kitchen, dispatch, error } = useKitchen(initial, library);
  const [extra, setExtra] = useState("");
  const list = useMemo(() => buildShoppingList(kitchen, library), [kitchen, library]);

  const available = library
    .filter((recipe) => recipe.ingredients.length > 0 && !list.recipes.some((r) => r.id === recipe.id))
    .sort((a, b) => a.title.localeCompare(b.title));
  const lineCount = list.toBuy.length + list.extras.length;
  const ticked = [...list.toBuy, ...list.extras].filter((line) => line.checked).length;
  const isEmpty = list.recipes.length === 0 && list.extras.length === 0;

  function addExtra(event: React.FormEvent): void {
    event.preventDefault();
    const name = extra.trim();
    if (!name) return;
    dispatch({ type: "list.addExtra", id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, name });
    setExtra("");
  }

  function line(item: ShoppingLine) {
    return (
      <li key={item.id}>
        <label>
          <input
            type="checkbox"
            checked={item.checked}
            onChange={(e) => dispatch({ type: "list.check", id: item.id, checked: e.target.checked })}
          />
          <span className={item.checked ? "done" : undefined}>
            {item.amount && <b>{item.amount} </b>}
            {item.name}
            <span className="card-meta list-used">{item.usedIn.join(", ")}</span>
          </span>
        </label>
      </li>
    );
  }

  return (
    <div>
      <PageHead
        eyebrow={isEmpty ? "Nothing planned" : `${lineCount - ticked} left to buy`}
        title="Shopping list"
        sub="Pick recipes and Soma adds up what to buy."
      />

      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}

      <div className="detail-grid">
        <section className="panel" aria-labelledby="list-recipes">
          <h2 id="list-recipes">Recipes</h2>
          {list.recipes.length > 0 && (
            <ul className="list-recipes">
              {list.recipes.map((recipe) => {
                const setServings = (servings: number) =>
                  dispatch({ type: "list.addRecipe", recipeId: recipe.id, servings });
                return (
                  <li key={recipe.id}>
                    <Link href={`/recipes/${recipe.id}`}>{recipe.title}</Link>
                    <div className="serving-stepper">
                      <button
                        type="button"
                        className="btn btn-small"
                        aria-label={`Fewer servings of ${recipe.title}`}
                        disabled={recipe.servings <= 1}
                        onClick={() => setServings(Math.max(1, recipe.servings - 1))}
                      >
                        −
                      </button>
                      <b aria-live="polite">{formatQuantity(recipe.servings)}</b>
                      <span>{recipe.servings === 1 ? "serving" : "servings"}</span>
                      <button
                        type="button"
                        className="btn btn-small"
                        aria-label={`More servings of ${recipe.title}`}
                        disabled={recipe.servings >= 24}
                        onClick={() => setServings(Math.min(24, recipe.servings + 1))}
                      >
                        +
                      </button>
                      <button
                        type="button"
                        className="btn btn-small btn-quiet"
                        aria-label={`Remove ${recipe.title} from the list`}
                        onClick={() => dispatch({ type: "list.removeRecipe", recipeId: recipe.id })}
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {available.length > 0 ? (
            <div className="field">
              <label htmlFor="add-recipe">Add a recipe</label>
              <select
                id="add-recipe"
                value=""
                onChange={(e) => {
                  const recipe = library.find((r) => r.id === e.target.value);
                  if (recipe) dispatch({ type: "list.addRecipe", recipeId: recipe.id, servings: recipe.servings });
                }}
              >
                <option value="">Choose a recipe…</option>
                {available.map((recipe) => (
                  <option key={recipe.id} value={recipe.id}>
                    {recipe.title}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            list.recipes.length === 0 && <p className="card-meta">No recipes with an ingredient list yet.</p>
          )}
        </section>

        <section className="panel" aria-labelledby="list-buy">
          <h2 id="list-buy">To buy</h2>
          {lineCount === 0 && (
            <p className="card-meta">
              {isEmpty
                ? "Nothing here yet. Add a recipe, or type something below."
                : "You already have everything for these recipes."}
            </p>
          )}
          <ul className="checklist">
            {list.toBuy.map(line)}
            {list.extras.map((item) => (
              <li key={item.id} className="list-extra">
                <label>
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={(e) => dispatch({ type: "list.check", id: `extra:${item.id}`, checked: e.target.checked })}
                  />
                  <span className={item.checked ? "done" : undefined}>{item.name}</span>
                </label>
                <button
                  type="button"
                  className="btn btn-small btn-quiet"
                  aria-label={`Remove ${item.name}`}
                  onClick={() => dispatch({ type: "list.removeExtra", id: item.id })}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
          <form className="add-row" onSubmit={addExtra}>
            <input
              className="search-input"
              type="text"
              maxLength={80}
              placeholder="Something else, like paper towels"
              aria-label="Add something else to buy"
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
            />
            <button type="submit" className="btn">
              Add
            </button>
          </form>

          {list.have.length > 0 && (
            <details className="list-have">
              <summary>Already in your pantry ({list.have.length})</summary>
              <ul>
                {list.have.map((item) => (
                  <li key={item.id}>
                    <span>
                      {item.amount && <b>{item.amount} </b>}
                      {item.name}
                    </span>
                    <button
                      type="button"
                      className="btn btn-small btn-quiet"
                      aria-label={`I am out of ${item.name}`}
                      onClick={() => dispatch({ type: "pantry.remove", key: item.key })}
                    >
                      I’m out
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}

          {!isEmpty && (
            <div className="toolbar-row list-end">
              <button
                type="button"
                className="btn btn-primary"
                disabled={ticked === 0}
                onClick={() => {
                  const left = lineCount - ticked;
                  const warning = `${left} ${left === 1 ? "item is" : "items are"} not ticked and will be dropped from the list. Finish anyway?`;
                  if (left === 0 || window.confirm(warning)) dispatch({ type: "list.finish" });
                }}
              >
                Finish shopping
              </button>
              <button
                type="button"
                className="btn btn-quiet"
                onClick={() => {
                  if (window.confirm("Clear the whole list?")) dispatch({ type: "list.clear" });
                }}
              >
                Clear list
              </button>
              <span className="card-meta">Finishing moves ticked items into your pantry.</span>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
