"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Kitchen, PantryItem, RecipeMatch, matchRecipes } from "@/lib/kitchen";
import type { Recipe } from "@/lib/recipes";
import RecipePhoto from "./RecipePhoto";
import { useKitchen } from "./useKitchen";

export default function PantryClient({ initial, library }: { initial: Kitchen; library: Recipe[] }) {
  const { kitchen, dispatch, error } = useKitchen(initial, library);
  const [text, setText] = useState("");
  const [staple, setStaple] = useState(false);
  const matches = useMemo(() => matchRecipes(library, kitchen.pantry), [library, kitchen.pantry]);

  const byName = (a: PantryItem, b: PantryItem) => a.name.localeCompare(b.name);
  const items = kitchen.pantry.filter((item) => !item.staple).sort(byName);
  const staples = kitchen.pantry.filter((item) => item.staple).sort(byName);
  const anyPhotos = library.some((recipe) => recipe.image);
  const onList = new Set(kitchen.recipes.map((r) => r.recipeId));

  const groups = [
    { title: "Ready to cook", matches: matches.filter((m) => m.missing.length === 0) },
    { title: "Missing one or two things", matches: matches.filter((m) => m.missing.length === 1 || m.missing.length === 2) },
    { title: "Needs a shop", matches: matches.filter((m) => m.missing.length > 2) },
  ].filter((group) => group.matches.length > 0);
  const skipped = library.length - matches.length;

  function add(event: React.FormEvent): void {
    event.preventDefault();
    const names = text.split(/[,\n]/).map((name) => name.trim()).filter(Boolean);
    if (names.length === 0) return;
    dispatch({ type: "pantry.add", names, staple });
    setText("");
  }

  function pantryList(list: PantryItem[]) {
    return (
      <ul className="pantry-items">
        {list.map((item) => (
          <li key={item.key} className="pantry-item">
            <span>{item.name}</span>
            <button
              type="button"
              aria-label={item.staple ? `Stop treating ${item.name} as a staple` : `Make ${item.name} a staple`}
              title={item.staple ? "Not a staple" : "Always have this"}
              aria-pressed={item.staple}
              onClick={() => dispatch({ type: "pantry.staple", key: item.key, staple: !item.staple })}
            >
              {item.staple ? "★" : "☆"}
            </button>
            <button
              type="button"
              aria-label={`Remove ${item.name}`}
              title="Remove"
              onClick={() => dispatch({ type: "pantry.remove", key: item.key })}
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
    );
  }

  function card({ recipe, have, total, missing }: RecipeMatch) {
    return (
      <li key={recipe.id} className="recipe-card">
        <RecipePhoto
          className="card-photo"
          src={recipe.image}
          alt=""
          fallback={anyPhotos && <div className="card-photo card-photo-empty" aria-hidden="true" />}
        />
        <h3>
          <Link href={`/recipes/${recipe.id}`}>{recipe.title}</Link>
        </h3>
        <div className="card-meta">
          You have {have} of {total}
        </div>
        {missing.length > 0 && (
          <div className="missing">
            <span className="card-meta">Tap what you already have:</span>
            <div className="card-tags">
              {missing.map((name) => (
                <button
                  key={name}
                  type="button"
                  className="chip"
                  aria-label={`I have ${name}`}
                  onClick={() => dispatch({ type: "pantry.add", names: [name], staple: false })}
                >
                  + {name}
                </button>
              ))}
            </div>
          </div>
        )}
        {missing.length > 0 && (
          <div className="card-foot">
            {onList.has(recipe.id) ? (
              <Link href="/shopping">On your shopping list</Link>
            ) : (
              <button
                type="button"
                className="btn btn-small"
                onClick={() => dispatch({ type: "list.addRecipe", recipeId: recipe.id, servings: recipe.servings })}
              >
                Add to shopping list
              </button>
            )}
          </div>
        )}
      </li>
    );
  }

  return (
    <div>
      <div className="masthead">
        <h1 className="page-title">What can I make?</h1>
        <p className="page-sub">Tell Soma what is in your kitchen to see which recipes you can cook.</p>
      </div>

      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}

      <section className="panel pantry-panel" aria-labelledby="pantry-heading">
        <h2 id="pantry-heading">Your pantry</h2>
        <form className="add-row" onSubmit={add}>
          <input
            className="search-input"
            type="text"
            placeholder="Eggs, rice, kimchi"
            aria-label="Add ingredients, separated by commas"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <label className="inline-check">
            <input type="checkbox" checked={staple} onChange={(e) => setStaple(e.target.checked)} /> Staple
          </label>
          <button type="submit" className="btn btn-primary">
            Add
          </button>
        </form>
        {items.length > 0 ? pantryList(items) : <p className="card-meta">Nothing but staples yet.</p>}
        <h3>Staples you always have</h3>
        {staples.length > 0 ? pantryList(staples) : <p className="card-meta">No staples. Tap a star to add one.</p>}
      </section>

      {groups.map((group) => (
        <section key={group.title} aria-label={group.title}>
          <h2 className="group-title">
            {group.title} <span className="card-meta">{group.matches.length}</span>
          </h2>
          <ul className="recipe-grid">{group.matches.map(card)}</ul>
        </section>
      ))}

      {skipped > 0 && (
        <p className="card-meta skipped-note">
          {skipped} {skipped === 1 ? "recipe is" : "recipes are"} not shown because{" "}
          {skipped === 1 ? "it has" : "they have"} no ingredient list.
        </p>
      )}
    </div>
  );
}
