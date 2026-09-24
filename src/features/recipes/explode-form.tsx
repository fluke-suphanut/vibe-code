"use client";

import { useState } from "react";
import { Button, Field, Input, Select } from "@/components/ui";

type MenuChoice = { code: string; name_th: string; options: { code: string; name_th: string }[] };

/** GET form for the explode calculator; the options shown follow the chosen menu's recipe. */
export function ExplodeForm({
  menus,
  menu,
  options,
  qty,
  at,
}: {
  menus: MenuChoice[];
  menu: string;
  options: string[];
  qty: string;
  at: string;
}) {
  const [selected, setSelected] = useState(menu);
  const choice = menus.find((m) => m.code === selected);
  return (
    <form method="get" className="space-y-6" aria-label="คำนวณวัตถุดิบ">
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        <Field label="เมนู POS">
          <Select name="menu" value={selected} onChange={(e) => setSelected(e.target.value)} required>
            <option value="">เลือกเมนู</option>
            {menus.map((m) => (
              <option key={m.code} value={m.code}>
                {m.code} {m.name_th}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="จำนวนจาน">
          <Input
            name="qty"
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            defaultValue={qty}
            required
            className="text-right text-table tabular-nums"
          />
        </Field>
        <Field label="เวลาขาย (เวลาไทย)">
          <Input name="at" type="datetime-local" defaultValue={at} required />
        </Field>
      </div>
      {choice && choice.options.length > 0 && (
        <fieldset>
          <legend className="mb-2 font-medium">ตัวเลือก</legend>
          <div className="flex flex-wrap gap-x-8 gap-y-2">
            {choice.options.map((o) => (
              <label key={o.code} className="flex min-h-11 items-center gap-3">
                <input
                  type="checkbox"
                  name="option"
                  value={o.code}
                  defaultChecked={selected === menu && options.includes(o.code)}
                  className="size-5"
                />
                <span>
                  {o.name_th} <span className="text-table">({o.code})</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <Button type="submit">คำนวณ</Button>
    </form>
  );
}
