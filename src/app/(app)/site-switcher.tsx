"use client";

import { MapPin } from "lucide-react";
import { Select } from "@/components/ui";
import { chooseSite } from "./actions";

type Option = { code: string; name_th: string };

export function SiteSwitcher({ sites, current }: { sites: Option[]; current: string }) {
  if (sites.length === 1)
    return (
      <span className="inline-flex items-center gap-2 rounded-full bg-surface-muted px-3 py-1.5 text-table font-medium ring-1 ring-line">
        <MapPin className="size-4 text-primary" aria-hidden />
        <span data-testid="site-current">{sites[0].name_th}</span>
      </span>
    );
  return (
    <form action={chooseSite}>
      <label className="relative flex items-center">
        <MapPin className="pointer-events-none absolute left-3 size-4 text-primary" aria-hidden />
        <span className="sr-only">เลือก site</span>
        <Select
          name="site"
          defaultValue={current}
          data-testid="site-switcher"
          className="min-w-52 pl-9 font-medium"
          onChange={(e) => e.currentTarget.form?.requestSubmit()}
        >
          <option value="all">ทุก site</option>
          {sites.map((s) => (
            <option key={s.code} value={s.code}>
              {s.name_th}
            </option>
          ))}
        </Select>
      </label>
    </form>
  );
}
