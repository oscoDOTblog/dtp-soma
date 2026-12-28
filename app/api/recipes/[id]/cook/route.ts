import { NextRequest, NextResponse } from "next/server";
import { CookInput, getStore } from "@/lib/store";

interface Params {
  params: { id: string };
}

/** Everything is optional: an empty body means "cooked it just now". */
function parseCook(body: unknown): CookInput | string {
  const v = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;

  const rating = v.rating ?? null;
  if (rating !== null && !(typeof rating === "number" && Number.isInteger(rating) && rating >= 1 && rating <= 5)) {
    return "The rating must be a whole number from 1 to 5.";
  }
  if (v.note !== undefined && v.note !== null && typeof v.note !== "string") return "The note must be text.";
  const note = typeof v.note === "string" ? v.note.trim().slice(0, 2000) : "";

  let cookedAt = new Date();
  if (v.cookedAt !== undefined) {
    cookedAt = new Date(typeof v.cookedAt === "string" ? v.cookedAt : NaN);
    if (Number.isNaN(cookedAt.getTime())) return "The date is not valid.";
    if (cookedAt.getTime() > Date.now() + 24 * 60 * 60 * 1000) return "The date is in the future.";
  }
  return { cookedAt: cookedAt.toISOString(), rating, note: note || null };
}

/** Record that the recipe was cooked, with an optional date, rating, and note. */
export async function POST(request: NextRequest, { params }: Params): Promise<NextResponse> {
  const cook = parseCook(await request.json().catch(() => null));
  if (typeof cook === "string") return NextResponse.json({ error: cook }, { status: 422 });
  const recipe = await (await getStore()).addCook(params.id, cook);
  if (!recipe) return NextResponse.json({ error: "Recipe not found." }, { status: 404 });
  return NextResponse.json({ recipe });
}
