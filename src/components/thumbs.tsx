import { Carrot, ChefHat } from "lucide-react";
import Image from "next/image";
import { itemImage, recipeImage } from "@/lib/images";
import { cx } from "./ui";

/** Square ingredient photo (or an icon when there is none). */
export function ItemThumb({ code, size = 40, className }: { code: string; size?: number; className?: string }) {
  const src = itemImage(code);
  return (
    <span
      className={cx(
        "relative grid shrink-0 place-items-center overflow-hidden rounded-lg bg-surface-muted ring-1 ring-line",
        className,
      )}
      style={{ width: size, height: size }}
    >
      {src ? (
        <Image src={src} alt="" fill sizes={`${size}px`} className="object-cover" />
      ) : (
        <Carrot className="size-1/2 text-ink-subtle" aria-hidden />
      )}
    </span>
  );
}

/** 16:10 dish photo (or an icon when there is none). */
export function RecipeCover({ code, width = 96, className }: { code: string; width?: number; className?: string }) {
  const src = recipeImage(code);
  return (
    <span
      className={cx(
        "relative grid shrink-0 place-items-center overflow-hidden rounded-lg bg-surface-muted ring-1 ring-line",
        className,
      )}
      style={{ width, height: Math.round((width * 10) / 16) }}
    >
      {src ? (
        <Image
          src={src}
          alt=""
          fill
          sizes={`${width}px`}
          className="object-cover transition-transform duration-500 hover:scale-105"
        />
      ) : (
        <ChefHat className="size-1/2 text-ink-subtle" aria-hidden />
      )}
    </span>
  );
}
