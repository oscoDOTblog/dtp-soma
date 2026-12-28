"use client";

import { useEffect, useRef, useState } from "react";
import { toWebUrl } from "@/lib/recipes";

interface Props {
  src: string | null;
  alt: string;
  className: string;
  /** Tells the editor whether the address actually loads as a picture. */
  onResult?: (loaded: boolean) => void;
  /** Shown when there is no photo, or it does not load. */
  fallback?: React.ReactNode;
}

/**
 * A food photo from any site. A plain <img>, because next/image would need
 * every host listed up front. Photos that do not load leave no broken icon.
 */
export default function RecipePhoto({ src, alt, className, onResult, fallback = null }: Props) {
  const url = toWebUrl(src);
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);

  function report(loaded: boolean): void {
    setFailed(!loaded);
    onResult?.(loaded);
  }

  useEffect(() => {
    setFailed(false);
    // The image can finish before React attaches its handlers.
    const img = ref.current;
    if (img?.complete) report(img.naturalWidth > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  if (!url || failed) return <>{fallback}</>;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={ref}
      key={url}
      className={className}
      src={url}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onLoad={() => report(true)}
      onError={() => report(false)}
    />
  );
}
