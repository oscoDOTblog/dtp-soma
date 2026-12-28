import type { Metadata } from "next";
import ShoppingClient from "@/components/ShoppingClient";
import { getKitchen } from "@/lib/kitchen-store";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Shopping list — Soma" };

export default async function ShoppingPage() {
  const [kitchen, library] = await Promise.all([getKitchen(), getStore().then((store) => store.list())]);
  return <ShoppingClient initial={kitchen} library={library} />;
}
