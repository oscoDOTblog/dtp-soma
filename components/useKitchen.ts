"use client";

import { useCallback, useRef, useState } from "react";
import { Kitchen, KitchenAction, applyKitchenAction } from "@/lib/kitchen";
import type { Recipe } from "@/lib/recipes";

async function send(action: KitchenAction): Promise<Kitchen> {
  const res = await fetch("/api/kitchen", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(action),
  });
  if (!res.ok) throw new Error(`Kitchen request failed (${res.status}).`);
  return ((await res.json()) as { kitchen: Kitchen }).kitchen;
}

/**
 * Pantry and shopping list state. Changes show at once and are sent one at a
 * time, so ticking off several things quickly keeps them all, in order.
 */
export function useKitchen(initial: Kitchen, library: Recipe[]) {
  const [kitchen, setKitchen] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef(0);

  const dispatch = useCallback(
    (action: KitchenAction): void => {
      setKitchen((current) => applyKitchenAction(current, action, library));
      setError(null);
      pending.current += 1;
      queue.current = queue.current.then(async () => {
        try {
          const saved = await send(action);
          pending.current -= 1;
          if (pending.current === 0) setKitchen(saved);
        } catch {
          pending.current -= 1;
          setError("Could not save that change. Check your connection and try again.");
          const res = await fetch("/api/kitchen").catch(() => null);
          if (res?.ok && pending.current === 0) setKitchen(((await res.json()) as { kitchen: Kitchen }).kitchen);
        }
      });
    },
    [library],
  );

  return { kitchen, dispatch, error };
}
