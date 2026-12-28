"use client";

import { useState } from "react";
import type { Recipe } from "@/lib/recipes";

function localDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Record a cook: when, how it turned out, and what to remember. */
export default function CookSheet({
  recipe,
  onSaved,
  onClose,
}: {
  recipe: Recipe;
  onSaved: (recipe: Recipe) => void;
  onClose: () => void;
}) {
  const today = localDate(new Date());
  const [date, setDate] = useState(today);
  const [rating, setRating] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    // An earlier day is stored at noon local time, so it stays that day.
    const cookedAt = date === today ? new Date() : new Date(`${date}T12:00:00`);
    try {
      const res = await fetch(`/api/recipes/${recipe.id}/cook`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cookedAt: cookedAt.toISOString(), rating, note }),
      });
      const data = (await res.json().catch(() => null)) as { recipe?: Recipe; error?: string } | null;
      if (!res.ok || !data?.recipe) throw new Error(data?.error);
      onSaved(data.recipe);
    } catch (err) {
      setError((err instanceof Error && err.message) || "Could not record this cook.");
      setSaving(false);
    }
  }

  return (
    <div
      className="overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cook-heading"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <form className="sheet" onSubmit={(e) => void save(e)}>
        <h2 id="cook-heading">How did it go?</h2>
        <fieldset className="rating">
          <legend>Rating, optional</legend>
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              className="star"
              autoFocus={value === 1}
              aria-label={`${value} out of 5`}
              aria-pressed={rating === value}
              data-on={rating !== null && value <= rating}
              onClick={() => setRating((current) => (current === value ? null : value))}
            >
              ★
            </button>
          ))}
        </fieldset>
        <div className="field">
          <label htmlFor="cook-note">Note for next time, optional</label>
          <textarea
            id="cook-note"
            rows={3}
            maxLength={2000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Less salt, 5 more minutes in the oven"
          />
        </div>
        <div className="field">
          <label htmlFor="cook-date">Date</label>
          <input id="cook-date" type="date" required max={today} value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
        <div className="toolbar-row">
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? "Saving…" : "Save cook"}
          </button>
          <button type="button" className="btn btn-quiet" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
