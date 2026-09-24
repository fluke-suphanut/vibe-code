"use client";

import { Select } from "@/components/ui";
import { chooseSite } from "./actions";

type Option = { code: string; name_th: string };

export function SiteSwitcher({ sites, current }: { sites: Option[]; current: string }) {
  if (sites.length === 1) return <span data-testid="site-current">{sites[0].name_th}</span>;
  return (
    <form action={chooseSite}>
      <label className="flex items-center gap-2">
        <span className="sr-only">เลือก site</span>
        <Select
          name="site"
          defaultValue={current}
          data-testid="site-switcher"
          className="min-w-48"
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
