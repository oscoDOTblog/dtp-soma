import type { Metadata } from "next";
import PantryClient from "@/components/PantryClient";
import { getKitchen } from "@/lib/kitchen-store";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "What can I make? — Soma" };

export default async function PantryPage() {
  const [kitchen, library] = await Promise.all([getKitchen(), getStore().then((store) => store.list())]);
  return <PantryClient initial={kitchen} library={library} />;
}
