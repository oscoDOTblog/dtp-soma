import Link from "next/link";
import RecipePhoto from "./RecipePhoto";
import type { Recipe } from "@/lib/recipes";

/** Thin-line stand-ins for recipes without a photo. */
const DIAGRAMS = [
  {
    // A plate seen from above.
    art: "orbit",
    drawing: (
      <>
        <circle cx="160" cy="87" r="60" opacity=".3" strokeDasharray="2 5" />
        <circle cx="160" cy="87" r="48" opacity=".75" />
        <circle cx="160" cy="87" r="33" opacity=".4" />
        <path d="M78 47v19a7 7 0 0 0 14 0V47M85 47v80M236 127V47c9 5 12 18 12 31 0 7-4 11-12 11" />
      </>
    ),
  },
  {
    // A covered pot.
    art: "gate",
    drawing: (
      <>
        <path d="M104 79h112v46a9 9 0 0 1-9 9h-94a9 9 0 0 1-9-9z" />
        <path d="M98 79h124M104 92H90v12h14M216 92h14v12h-14" opacity=".7" />
        <path d="M108 79c3-19 24-29 52-29s49 10 52 29" opacity=".75" />
        <path d="M160 34l7 7-7 7-7-7z" />
        <path d="M104 110h112" opacity=".3" strokeDasharray="2 5" />
      </>
    ),
  },
  {
    // A steaming bowl.
    art: "signal",
    drawing: (
      <>
        <path d="M98 86h124c0 33-25 54-62 54s-62-21-62-54z" />
        <path d="M108 102c14 7 90 7 104 0" opacity=".35" />
        <path d="M136 72c-9-11 9-19 0-31M160 72c-9-13 9-23 0-38M184 72c-9-11 9-19 0-31" opacity=".65" />
        <path d="M140 146h40" opacity=".6" />
      </>
    ),
  },
];

function diagramFor(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return DIAGRAMS[hash % DIAGRAMS.length];
}

/** The top of a recipe card: its photo, or a line drawing until it has one. */
export default function RecipeArt({
  recipe,
  label,
  photoLink = false,
}: {
  recipe: Recipe;
  label: string;
  photoLink?: boolean;
}) {
  const { art, drawing } = diagramFor(recipe.id);
  return (
    <div className="sao-project-art" data-art={art}>
      {label && <span className="sao-project-file">{label}</span>}
      <RecipePhoto
        className="card-photo"
        src={recipe.image}
        alt=""
        fallback={
          <>
            <svg viewBox="0 0 320 174" fill="none" stroke="currentColor" aria-hidden="true">
              {drawing}
            </svg>
            {photoLink && (
              <Link
                className="art-link"
                href={`/recipes/${recipe.id}/edit#f-image`}
                aria-label={`Add a photo to ${recipe.title}`}
              >
                Add photo
              </Link>
            )}
          </>
        }
      />
    </div>
  );
}
