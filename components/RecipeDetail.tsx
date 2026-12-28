"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import CookHistory from "./CookHistory";
import CookMode from "./CookMode";
import CookSheet from "./CookSheet";
import Markdown from "./Markdown";
import RecipePhoto from "./RecipePhoto";
import SourceLink from "./SourceLink";
import { CookEntry, Recipe, formatQuantity, scaleIngredients, totalMinutes } from "@/lib/recipes";

export default function RecipeDetail({ recipe: initial }: { recipe: Recipe }) {
  const router = useRouter();
  const [recipe, setRecipe] = useState(initial);
  const [servings, setServings] = useState(initial.servings);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [cookMode, setCookMode] = useState(false);
  const [cookSheet, setCookSheet] = useState(false);
  const [listState, setListState] = useState<"idle" | "saving" | "added">("idle");
  const [actionError, setActionError] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareEmail, setShareEmail] = useState("");
  const [shareState, setShareState] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  const [shareMessage, setShareMessage] = useState<string | null>(null);

  const scaled = useMemo(
    () => scaleIngredients(recipe.ingredients, recipe.servings, servings),
    [recipe.ingredients, recipe.servings, servings],
  );
  const total = totalMinutes(recipe);

  function toggleChecked(index: number): void {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  async function toggleFavorite(): Promise<void> {
    setActionError(null);
    const res = await fetch(`/api/recipes/${recipe.id}/favorite`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ favorite: !recipe.favorite }),
    });
    if (!res.ok) {
      setActionError("Could not update the favorite status.");
      return;
    }
    const data = await res.json();
    setRecipe(data.recipe as Recipe);
  }

  async function removeCook(entry: CookEntry): Promise<void> {
    if (!window.confirm("Remove this cook from the history?")) return;
    setActionError(null);
    const res = await fetch(`/api/recipes/${recipe.id}/cook/${encodeURIComponent(entry.id)}`, { method: "DELETE" });
    if (!res.ok) {
      setActionError("Could not remove that cook.");
      return;
    }
    const data = await res.json();
    setRecipe(data.recipe as Recipe);
  }

  async function addToShoppingList(): Promise<void> {
    setActionError(null);
    setListState("saving");
    const res = await fetch("/api/kitchen", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "list.addRecipe", recipeId: recipe.id, servings }),
    }).catch(() => null);
    if (!res?.ok) {
      setListState("idle");
      setActionError("Could not add this to the shopping list.");
      return;
    }
    setListState("added");
  }

  async function shareRecipe(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    if (shareState === "sending") return;
    setShareState("sending");
    setShareMessage(null);
    const res = await fetch(`/api/recipes/${recipe.id}/share`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: shareEmail.trim() }),
    });
    const data = (await res.json().catch(() => null)) as { message?: string; error?: string } | null;
    if (!res.ok) {
      setShareState("failed");
      setShareMessage(data?.error ?? "Could not send the email.");
      return;
    }
    setShareState("sent");
    setShareMessage(data?.message ?? "Sent.");
  }

  function closeShare(): void {
    setShareOpen(false);
    setShareState("idle");
    setShareMessage(null);
  }

  async function removeRecipe(): Promise<void> {
    if (!window.confirm(`Delete "${recipe.title}"? This cannot be undone.`)) return;
    setActionError(null);
    const res = await fetch(`/api/recipes/${recipe.id}`, { method: "DELETE" });
    if (!res.ok) {
      setActionError("Could not delete the recipe.");
      return;
    }
    router.push("/");
  }

  return (
    <div>
      <div className="recipe-head">
        <div>
          <h1 className="page-title">
            {recipe.title}
          </h1>
          <p className="page-sub">
            {[
              total !== null ? `${total} min total` : null,
              `Serves ${recipe.servings}`,
              ...recipe.categories,
            ]
              .filter(Boolean)
              .join(", ")}
          </p>
          <SourceLink source={recipe.source} />
          {recipe.tags.length > 0 && (
            <div className="card-tags" style={{ marginTop: "0.6rem" }}>
              {recipe.tags.map((tag) => (
                <span key={tag} className="tag">
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>
        <div className="recipe-actions">
          <button type="button" className="btn btn-small btn-primary" onClick={() => setCookMode(true)}>
            Cook mode
          </button>
          <button
            type="button"
            className="btn btn-small"
            aria-pressed={recipe.favorite}
            onClick={() => void toggleFavorite()}
          >
            {recipe.favorite ? "★ Favorited" : "☆ Favorite"}
          </button>
          <button type="button" className="btn btn-small" onClick={() => setCookSheet(true)}>
            Mark cooked
          </button>
          <Link className="btn btn-small" href={`/recipes/${recipe.id}/edit`}>
            Edit
          </Link>
          <a className="btn btn-small" href={`/api/recipes/${recipe.id}/export`} download>
            Export .md
          </a>
          <button type="button" className="btn btn-small" onClick={() => setShareOpen(true)}>
            Email recipe
          </button>
          <button type="button" className="btn btn-small btn-danger" onClick={() => void removeRecipe()}>
            Delete
          </button>
        </div>
      </div>

      {actionError && (
        <p className="error-text" role="alert">
          {actionError}
        </p>
      )}

      <RecipePhoto className="detail-photo" src={recipe.image} alt={recipe.title} />

      {recipe.description && <p style={{ maxWidth: "68ch" }}>{recipe.description}</p>}

      <div className="detail-grid">
        <section className="panel" aria-labelledby="ingredients-heading">
          <h2 id="ingredients-heading">Ingredients</h2>
          <div className="serving-stepper">
            <button
              type="button"
              className="btn btn-small"
              aria-label="Decrease servings"
              disabled={servings <= 1}
              onClick={() => {
                setServings((s) => Math.max(1, s - 1));
                setListState("idle");
              }}
            >
              −
            </button>
            <b aria-live="polite">{servings}</b>
            <span>servings</span>
            <button
              type="button"
              className="btn btn-small"
              aria-label="Increase servings"
              onClick={() => {
                setServings((s) => Math.min(24, s + 1));
                setListState("idle");
              }}
            >
              +
            </button>
          </div>
          {scaled.length === 0 ? (
            <p className="card-meta">No structured ingredients yet. Edit the recipe to add them.</p>
          ) : (
            <ul className="checklist">
              {scaled.map((ing, index) => (
                <li key={`${ing.canonical}-${index}`}>
                  <label>
                    <input
                      type="checkbox"
                      checked={checked.has(index)}
                      onChange={() => toggleChecked(index)}
                      aria-label={`Check off ${ing.name}`}
                    />
                    <span className={checked.has(index) ? "done" : undefined}>
                      {ing.quantity !== null && <b>{formatQuantity(ing.quantity)} </b>}
                      {ing.unit && <span>{ing.unit} </span>}
                      {ing.name}
                      {ing.note && <span className="card-meta"> ({ing.note})</span>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          {scaled.length > 0 && (
            <div className="toolbar-row list-add">
              <button
                type="button"
                className="btn btn-small"
                disabled={listState === "saving"}
                onClick={() => void addToShoppingList()}
              >
                {listState === "saving" ? "Adding…" : "Add to shopping list"}
              </button>
              {listState === "added" && (
                <span role="status">
                  Added for {formatQuantity(servings)}. <Link href="/shopping">Open the list</Link>
                </span>
              )}
            </div>
          )}
          {checked.size > 0 && (
            <p>
              <button type="button" className="btn btn-small btn-quiet" onClick={() => setChecked(new Set())}>
                Clear {checked.size} checked
              </button>
            </p>
          )}
        </section>

        <section aria-labelledby="method-heading">
          <div className="panel">
            <h2 id="method-heading">Method and notes</h2>
            <Markdown source={recipe.bodyMarkdown} />
          </div>
          <CookHistory log={recipe.cookLog} onRemove={(entry) => void removeCook(entry)} />
        </section>
      </div>

      {shareOpen && (
        <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="share-heading">
          <div className="sheet">
            <h2 id="share-heading">Email this recipe</h2>
            <p>Sends {recipe.title} with ingredients and method to one address.</p>
            <form onSubmit={(e) => void shareRecipe(e)}>
              <div className="form-row">
                <input
                  type="email"
                  required
                  autoFocus
                  placeholder="friend@example.com"
                  aria-label="Recipient email address"
                  value={shareEmail}
                  onChange={(e) => setShareEmail(e.target.value)}
                  disabled={shareState === "sending" || shareState === "sent"}
                />
                <button
                  type="submit"
                  className="btn btn-small btn-primary"
                  disabled={shareState === "sending" || shareState === "sent"}
                >
                  {shareState === "sending" ? "Sending…" : "Send"}
                </button>
              </div>
            </form>
            {shareMessage && (
              <p role={shareState === "failed" ? "alert" : "status"} style={{ marginTop: "0.75rem" }}>
                {shareMessage}
              </p>
            )}
            <p style={{ marginTop: "1rem" }}>
              <button type="button" className="btn btn-small btn-quiet" onClick={closeShare}>
                {shareState === "sent" ? "Done" : "Cancel"}
              </button>
            </p>
          </div>
        </div>
      )}

      {cookMode && (
        <CookMode
          recipe={recipe}
          ingredients={scaled}
          servings={servings}
          checked={checked}
          onToggleIngredient={toggleChecked}
          onCooked={() => {
            setCookMode(false);
            setCookSheet(true);
          }}
          onClose={() => setCookMode(false)}
        />
      )}

      {cookSheet && (
        <CookSheet
          recipe={recipe}
          onSaved={(saved) => {
            setRecipe(saved);
            setCookSheet(false);
          }}
          onClose={() => setCookSheet(false)}
        />
      )}
    </div>
  );
}
