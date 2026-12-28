# Soma — Personal Recipe Library

A single-user recipe library that treats Markdown as the format: save, organize,
find, and cook recipes. Built from [`.agents/plans/2026-11-01-inital.md`](.agents/plans/2026-11-01-inital.md)
(V1, plus the pantry and shopping list planned there for later).

## What it does

- Library with search (title, tag, ingredient), tag filters, favorites, and sorting
- Food photos from any image link, on cards and recipes, and an optional source (a link, or a book or person)
- Recipe detail with rendered Markdown, ingredient checklists, serving scaling, notes, and favorite toggle
- Cook mode: one step at a time, timers read from the step text, and a screen that stays awake
- Cook history: a date, rating, and note for every cook
- Shopping list: pick recipes, set servings, and get one combined list. Finishing a shop moves ticked items to the pantry
- What can I make?: recipes ranked by how little you are missing. Staples count as always in stock
- Add/edit flow with guided fields and raw Markdown paste/`.md` upload, validation, preview, export, and delete
- Markdown with YAML frontmatter at the import/export boundary; structured ingredients with conservative canonicalization for future pantry matching

## Run it

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in a browser.

Other commands:

```bash
npm test    # unit + store tests (vitest)
npm run build && npm start
npm run seed  # refill the starter recipes (only when the library is empty)
```

Recipes live in MongoDB Atlas. Dev and prod use separate collections in the
same database: `soma_dev_recipes` and `soma_prod_recipes` (database defaults to
`dtp-soma`, override with `MONGODB_DB`). `APP_ENV=dev|prod` selects the
collection (defaults to `prod` when `NODE_ENV=production`, else `dev`); an
explicit `MONGODB_COLLECTION` overrides the name entirely.
The pantry and shopping list live in `soma_dev_kitchen` and `soma_prod_kitchen`.
Recipes saved by V1 need no migration: missing fields are filled in on read, and
the old "last cooked" date becomes the first entry in the history.
The first run creates both collections (with indexes) and seeds five starter
recipes into the current environment's collection when it is empty.

Set `MONGODB_URI` in server-side env only, never in client code. See
[.env.example](.env.example) for all variables.

## Password

Set `SOMA_PASSWORD` to protect every page and API route with one shared
password (`middleware.ts`, `lib/auth.ts`). Signing in lasts 90 days per device;
changing the password signs every device out. Production refuses to serve
anything until it is set. Local development stays open when it is not.

On Vercel: Project → Settings → Environment Variables → add `SOMA_PASSWORD`,
then redeploy, since variables only reach new deployments.

## Display

The look is the Aincrad Motion Lab style from the `sao-motion-lab-web` skill in
[osco-skills](https://github.com/oscoDOTblog/osco-skills). Its palette and card
styles are in `app/styles/`; `app/globals.css` applies them. Fonts (Space
Grotesk, IBM Plex Mono) are self-hosted. Recipes without a photo get a line
drawing.

The favicon is an amber badge from the `sao-menu-icons` skill in the same repo,
with a pot drawn for Soma in `icons/glyphs/pot.svg`. `app/icon.svg` is its
`active` state, trimmed to the badge; `app/favicon.ico` and `app/apple-icon.png`
are rendered from it.

The header toggles light and dark mode; the choice persists per browser and
otherwise follows the OS preference. While recipes load from Atlas, the library
and detail pages show a spinning loading indicator.

The detail page can email a recipe through coss.com ("Email recipe"). It needs
a `COSS_API_KEY`: run `npx coss-cli init` and approve the browser prompt to get
a test key, which records mail without delivering. Going live (verified domain,
production key) is a dashboard step.

## Notes on the plan

- `lib/kitchen.ts` holds the shopping list and pantry rules with no database or
  React in it. Ingredients match on a normalized name ("large eggs" is "egg"),
  exactly, so butter never counts as peanut butter. US and metric amounts are
  listed side by side rather than converted.
- `lib/recipe-body.ts` splits a recipe body into steps and editor fields.
- Cook history is kept in the database and is not part of the `.md` export.
- `lib/store.ts` exposes a `RecipeStore` interface backed by
  `MongoRecipeStore`; tests use `InMemoryRecipeStore` so they run without Atlas.
