import type { ComponentProps } from "react";
import { Td } from "@/components/ui";

// Settings tables stack to one column below 768px (ui.md): the header row is visually hidden,
// each row becomes a block, and each cell shows its column label above the value.

export const stackedTable =
  "max-md:[&_thead]:sr-only max-md:[&_tbody]:block max-md:[&_tr]:block max-md:[&_tr]:border-b max-md:[&_tr]:border-hairline-mist max-md:[&_tr]:py-3";

export function Cell({ label, className, ...props }: ComponentProps<typeof Td> & { label?: string }) {
  return (
    <Td
      data-label={label}
      className={
        "max-md:block max-md:border-0 max-md:px-0 max-md:py-1 max-md:text-left " +
        (label ? "max-md:before:block max-md:before:font-medium max-md:before:content-[attr(data-label)] " : "") +
        (className ?? "")
      }
      {...props}
    />
  );
}
