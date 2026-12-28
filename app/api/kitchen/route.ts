import { NextRequest, NextResponse } from "next/server";
import { parseKitchenAction } from "@/lib/kitchen";
import { getKitchen, updateKitchen } from "@/lib/kitchen-store";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  return NextResponse.json({ kitchen: await getKitchen() });
}

/** Apply one pantry or shopping list change and return the result. */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const action = parseKitchenAction(await request.json().catch(() => null));
  if (!action) return NextResponse.json({ error: "That change was not understood." }, { status: 400 });
  return NextResponse.json({ kitchen: await updateKitchen(action) });
}
