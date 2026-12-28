import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";

interface Params {
  params: { id: string; entryId: string };
}

/** Remove one entry from the cook history. */
export async function DELETE(_request: NextRequest, { params }: Params): Promise<NextResponse> {
  const recipe = await (await getStore()).removeCook(params.id, params.entryId);
  if (!recipe) return NextResponse.json({ error: "Recipe not found." }, { status: 404 });
  return NextResponse.json({ recipe });
}
