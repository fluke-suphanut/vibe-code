"use client";

import { useActionState } from "react";
import { Button, Field, Input, Notice, Select } from "@/components/ui";
import { mapMenu, savePosMenu, type ActionState } from "./actions";

type RecipeChoice = { id: string; code: string; name_th: string };

function RecipeSelect({ recipes, defaultValue, label }: { recipes: RecipeChoice[]; defaultValue?: string; label?: string }) {
  return (
    <Select name="recipe_id" defaultValue={defaultValue ?? ""} aria-label={label}>
      <option value="">ยังไม่มีสูตร</option>
      {recipes.map((r) => (
        <option key={r.id} value={r.id}>
          {r.name_th} ({r.code})
        </option>
      ))}
    </Select>
  );
}

/** Map one POS menu code to a recipe (or clear the mapping). */
export function MapMenuForm({
  code,
  recipes,
  current,
}: {
  code: string;
  recipes: RecipeChoice[];
  current?: string;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(mapMenu, {});
  return (
    <form action={action} className="flex flex-wrap items-start gap-3" aria-label={`จับคู่สูตร ${code}`}>
      <input type="hidden" name="pos_menu_code" value={code} />
      <div className="min-w-0 flex-1 basis-56">
        <RecipeSelect recipes={recipes} defaultValue={current} label={`สูตรของ ${code}`} />
      </div>
      {/* Changing or removing an existing mapping needs a reason; a first mapping does not. */}
      <div className="min-w-0 flex-1 basis-56">
        <Input
          name="reason"
          required={Boolean(current)}
          aria-label={current ? `เหตุผลการเปลี่ยนสูตร ${code}` : `เหตุผล (ถ้ามี) ของ ${code}`}
          placeholder={current ? "เหตุผลที่เปลี่ยนสูตร" : "เหตุผล (ถ้ามี)"}
        />
      </div>
      <Button type="submit" variant="secondary" disabled={pending}>
        บันทึก
      </Button>
      {(state.error || state.ok) && (
        <div className="basis-full">
          <Notice tone={state.error ? "critical" : "neutral"}>{state.error ?? state.ok}</Notice>
        </div>
      )}
    </form>
  );
}

export function NewMenuForm({ recipes }: { recipes: RecipeChoice[] }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(savePosMenu, {});
  return (
    <form action={action} className="space-y-6" aria-label="เพิ่มเมนู POS">
      {state.error && <Notice tone="critical">{state.error}</Notice>}
      {state.ok && <Notice>{state.ok}</Notice>}
      <div className="grid gap-6 md:grid-cols-2">
        <Field label="รหัสเมนู POS" hint="ตรงกับที่ POS ส่งมา เช่น M001">
          <Input name="pos_menu_code" required />
        </Field>
        <Field label="ชื่อเมนู">
          <Input name="name_th" required />
        </Field>
        <Field label="ราคาขาย (บาท)">
          <Input name="price_thb" type="number" inputMode="decimal" min={0} step="any" className="text-right tabular-nums" />
        </Field>
        <Field label="สูตร">
          <RecipeSelect recipes={recipes} />
        </Field>
        <Field label="เหตุผล (ถ้ามี)" hint="ต้องระบุเมื่อรหัสนี้มีอยู่แล้วและเป็นการแก้ไขเมนูเดิม">
          <Input name="reason" />
        </Field>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "กำลังบันทึก…" : "เพิ่มเมนู POS"}
      </Button>
    </form>
  );
}
