"use client";

import { useState } from "react";
import { ImageIcon } from "lucide-react";
import { cn } from "@/lib/utils";

// Post picture from Meta's CDN. Text posts have none and old URLs expire: show an icon.
export function PostThumb({ src, className }: { src: string | null; className?: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  return (
    <span className={cn("grid shrink-0 place-items-center overflow-hidden rounded-lg bg-muted text-muted-foreground", className)}>
      {src && src !== broken ? (
        // eslint-disable-next-line @next/next/no-img-element -- remote Meta CDN picture
        <img src={src} alt="" loading="lazy" className="size-full object-cover" onError={() => setBroken(src)} />
      ) : (
        <ImageIcon className="size-4" />
      )}
    </span>
  );
}
