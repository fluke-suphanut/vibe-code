"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState, startTransition, type ReactNode } from "react";
import { Button, Field, Input, Notice } from "@/components/ui";
import type { AppRole } from "@/lib/auth";
import type { FormState } from "./actions";
import { ROLE_LABEL, ROLES } from "./labels";

type Action = (prev: FormState, form: FormData) => Promise<FormState>;

/**
 * A settings form bound to one server action: shows the Thai error or success notice and keeps
 * what the user typed when the action refuses it. `resetOnSuccess` clears the form after a create;
 * otherwise only the reason is cleared after a save.
 */
export function ActionForm({
  action,
  submitLabel,
  pendingLabel = "กำลังบันทึก…",
  variant = "primary",
  resetOnSuccess = false,
  testId,
  children,
}: {
  action: Action;
  submitLabel: string;
  pendingLabel?: string;
  variant?: "primary" | "secondary";
  resetOnSuccess?: boolean;
  testId?: string;
  children: ReactNode;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!state.ok || !ref.current) return;
    if (resetOnSuccess) ref.current.reset();
    // An edit form keeps the saved values but not the reason, which belongs to that one change.
    else ref.current.querySelectorAll<HTMLInputElement>("input[name=reason]").forEach((i) => (i.value = ""));
  }, [state, resetOnSuccess]);

  return (
    <form
      ref={ref}
      data-testid={testId}
      className="space-y-6"
      onSubmit={(e) => {
        // Submit through a transition instead of the form action so React does not clear the
        // fields when the server refuses the input.
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
    >
      {state.error && <Notice tone="critical">{state.error}</Notice>}
      {state.ok && <Notice>{state.ok}</Notice>}
      {children}
      <Button type="submit" variant={variant} disabled={pending}>
        {pending ? pendingLabel : submitLabel}
      </Button>
    </form>
  );
}

export function Checkbox({
  name,
  value,
  label,
  defaultChecked,
  checked,
  disabled,
  onChange,
}: {
  name: string;
  value?: string;
  label: ReactNode;
  defaultChecked?: boolean;
  checked?: boolean;
  disabled?: boolean;
  onChange?: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-11 items-center gap-3">
      <input
        type="checkbox"
        name={name}
        value={value}
        defaultChecked={defaultChecked}
        checked={checked}
        disabled={disabled}
        onChange={onChange && ((e) => onChange(e.currentTarget.checked))}
        className="size-5 accent-aubergine-ink"
      />
      <span>{label}</span>
    </label>
  );
}

export function ReasonField({ hint }: { hint?: string }) {
  return (
    <Field label="เหตุผล" hint={hint ?? "บันทึกในประวัติการแก้ไขพร้อมผู้ทำและเวลา"}>
      <Input name="reason" autoComplete="off" />
    </Field>
  );
}

type SiteOption = { id: string; code: string; name_th: string; is_active: boolean };

/** Roles (several allowed) and site access (chosen sites, or every site). */
export function AccessFields({
  sites,
  roles = [],
  allSites = false,
  siteIds = [],
}: {
  sites: SiteOption[];
  roles?: AppRole[];
  allSites?: boolean;
  siteIds?: string[];
}) {
  const [all, setAll] = useState(allSites);
  return (
    <div className="grid gap-8 md:grid-cols-2">
      <fieldset>
        <legend className="mb-2 font-medium">บทบาท (เลือกได้หลายบทบาท)</legend>
        {ROLES.map((r) => (
          <Checkbox key={r} name="roles" value={r} label={ROLE_LABEL[r]} defaultChecked={roles.includes(r)} />
        ))}
      </fieldset>
      <fieldset>
        <legend className="mb-2 font-medium">site ที่เข้าถึงได้</legend>
        <Checkbox name="all_sites" label="ทุก site (รวม site ที่เพิ่มภายหลัง)" checked={all} onChange={setAll} />
        <div className="border-l border-hairline-mist pl-4">
          {sites.map((s) => (
            <Checkbox
              key={s.id}
              name="sites"
              value={s.id}
              disabled={all}
              defaultChecked={siteIds.includes(s.id)}
              label={`${s.name_th} (${s.code})${s.is_active ? "" : " — ปิดใช้งาน"}`}
            />
          ))}
        </div>
      </fieldset>
    </div>
  );
}

const TABS = [
  { href: "/settings/sites", label: "สาขาและจุดเก็บ", match: ["/settings/sites", "/settings/locations"] },
  { href: "/settings/users", label: "ผู้ใช้และบทบาท", match: ["/settings/users"] },
  { href: "/settings/history", label: "ประวัติการแก้ไข", match: ["/settings/history"] },
];

export function SettingsTabs() {
  const path = usePathname();
  return (
    <nav aria-label="เมนูตั้งค่า" className="mb-12 flex flex-wrap gap-x-2 border-b border-hairline-mist">
      {TABS.map((t) => {
        const current = t.match.some((m) => path.startsWith(m));
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={current ? "page" : undefined}
            className={
              "-mb-px inline-flex min-h-11 items-center border-b-2 px-3 " +
              (current ? "border-aubergine-ink font-medium" : "border-transparent")
            }
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
