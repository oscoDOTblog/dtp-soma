import type { Collection } from "mongodb";
import { Kitchen, KitchenAction, applyKitchenAction, defaultKitchen, pantryKey } from "./kitchen";
import { getMongoDb, getStore, kitchenCollectionName } from "./store";

interface KitchenDoc extends Kitchen {
  _id: "kitchen";
  /** Goes up with every save, so two devices cannot overwrite each other. */
  version: number;
}

async function collection(): Promise<Collection<KitchenDoc>> {
  return (await getMongoDb()).collection<KitchenDoc>(kitchenCollectionName());
}

function toKitchen(doc: KitchenDoc): Kitchen {
  // Keys are recomputed on read, so better matching rules reach items saved earlier.
  const pantry = doc.pantry.map((item) => ({ ...item, key: pantryKey(item.name) }));
  return { pantry, recipes: doc.recipes, extras: doc.extras, checked: doc.checked };
}

export async function getKitchen(): Promise<Kitchen> {
  const doc = await (await collection()).findOne({ _id: "kitchen" });
  return doc ? toKitchen(doc) : defaultKitchen();
}

function isDuplicateKey(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === 11000;
}

/** Apply one change, retrying from fresh data when another device got in first. */
export async function updateKitchen(action: KitchenAction): Promise<Kitchen> {
  const coll = await collection();
  const library = action.type === "list.finish" ? await (await getStore()).list() : [];
  for (let attempt = 0; attempt < 8; attempt++) {
    const doc = await coll.findOne({ _id: "kitchen" });
    const next = applyKitchenAction(doc ? toKitchen(doc) : defaultKitchen(), action, library);
    if (!doc) {
      try {
        await coll.insertOne({ _id: "kitchen", version: 1, ...next });
        return next;
      } catch (error) {
        if (isDuplicateKey(error)) continue;
        throw error;
      }
    }
    const result = await coll.updateOne(
      { _id: "kitchen", version: doc.version },
      { $set: { ...next, version: doc.version + 1 } },
    );
    if (result.matchedCount === 1) return next;
  }
  throw new Error("The kitchen was changed too many times at once. Try again.");
}
