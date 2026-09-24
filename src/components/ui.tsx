// Shared UI primitives — DESIGN.md v2: white surfaces on a warm canvas, IBM Plex Sans Thai,
// 12px cards / 8px controls, soft layered shadows, burgundy primary, semantic status colors.
// Keep these props stable: every feature screen is built from them.
import { Inbox, type LucideIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  /** Small label above the title, e.g. the section of the app. */
  eyebrow?: string;
}) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
      <div className="min-w-0">
        {eyebrow && <p className="mb-1 text-table font-medium text-primary">{eyebrow}</p>}
        <h1 className="text-heading-sm md:text-heading">{title}</h1>
        {description && <p className="mt-1.5 max-w-3xl text-ink-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
    </header>
  );
}

export function Section({ title, children, actions }: { title?: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="mb-10">
      {(title || actions) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {title && <h2 className="text-subheading">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function Card({ className, interactive, ...props }: ComponentProps<"div"> & { interactive?: boolean }) {
  // Passing p-0 opts out of the default padding (lists and tables that run edge to edge).
  const flush = /(^|\s)p-0(\s|$)/.test(className ?? "");
  return (
    <div className={cx("ui-card", !flush && "p-5 md:p-6", interactive && "ui-card-interactive", className)} {...props} />
  );
}

type ButtonVariant = "primary" | "secondary" | "ghost";
const buttonClass = (variant: ButtonVariant) =>
  cx(
    "inline-flex min-h-10 items-center justify-center gap-2 rounded-md px-4 py-2 text-body-sm font-medium whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50",
    variant === "primary" && "bg-primary text-white shadow-primary hover:bg-primary-hover",
    variant === "secondary" && "border border-line-strong bg-surface text-ink shadow-xs hover:bg-surface-muted",
    variant === "ghost" && "text-ink-muted hover:bg-surface-muted hover:text-ink",
  );

export function Button({
  variant = "primary",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: ButtonVariant }) {
  return <button className={cx(buttonClass(variant), className)} {...props} />;
}

export function ButtonLink({
  variant = "primary",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: ButtonVariant }) {
  return <Link className={cx(buttonClass(variant), className)} {...props} />;
}

export function TextLink({ className, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link
      className={cx(
        "font-medium text-primary underline decoration-primary/30 underline-offset-4 hover:decoration-primary",
        className,
      )}
      {...props}
    />
  );
}

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-table font-medium text-ink">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-table text-ink-muted">{hint}</span>}
      {error && <span className="mt-1.5 block text-table font-medium text-danger">{error}</span>}
    </label>
  );
}

const inputClass =
  "block min-h-10 w-full border bg-surface px-3 py-2 text-body-sm text-ink placeholder:text-ink-subtle";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cx(inputClass, className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cx(inputClass, className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cx(inputClass, className)} {...props} />;
}

/** Data table inside a rounded, bordered panel; tabular numbers. */
export function Table({ className, ...props }: ComponentProps<"table">) {
  return (
    <div className="ui-card overflow-x-auto p-0">
      <table className={cx("w-full text-table tabular-nums", className)} {...props} />
    </div>
  );
}

export function Th({ numeric, className, ...props }: ComponentProps<"th"> & { numeric?: boolean }) {
  return <th className={cx("px-4 py-3 text-left whitespace-nowrap", numeric && "text-right", className)} {...props} />;
}

export function Td({ numeric, className, ...props }: ComponentProps<"td"> & { numeric?: boolean }) {
  return <td className={cx("border-b px-4 py-3 align-top", numeric && "text-right", className)} {...props} />;
}

export type StatusTone = "critical" | "warning" | "neutral" | "success" | "info";

const toneClass: Record<StatusTone, string> = {
  critical: "bg-danger-soft text-danger ring-danger/20",
  warning: "bg-warning-soft text-warning ring-warning/25",
  neutral: "bg-surface-muted text-ink-muted ring-line-strong/60",
  success: "bg-success-soft text-success ring-success/20",
  info: "bg-info-soft text-info ring-info/20",
};
const dotClass: Record<StatusTone, string> = {
  critical: "bg-danger",
  warning: "bg-warning",
  neutral: "bg-ink-subtle",
  success: "bg-success",
  info: "bg-info",
};

/** Status pill: color is never the only signal, so the Thai label is always shown. */
export function Status({ tone, children }: { tone: StatusTone; children: ReactNode }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[13px] font-medium whitespace-nowrap ring-1 ring-inset",
        toneClass[tone],
      )}
    >
      <span className={cx("size-1.5 rounded-full", dotClass[tone], tone === "critical" && "animate-pulse")} />
      {children}
    </span>
  );
}

export function EmptyState({
  children,
  title,
  image,
  icon: Icon = Inbox,
  action,
}: {
  children: ReactNode;
  title?: string;
  /** Optional photo (public path) shown above the message. */
  image?: string;
  icon?: LucideIcon;
  action?: ReactNode;
}) {
  return (
    <div className="ui-card flex flex-col items-center gap-3 border-dashed px-6 py-10 text-center">
      {image ? (
        <Image src={image} alt="" width={240} height={150} className="h-28 w-44 rounded-lg object-cover opacity-90" />
      ) : (
        <span className="grid size-12 place-items-center rounded-full bg-surface-muted text-ink-subtle">
          <Icon className="size-6" aria-hidden />
        </span>
      )}
      {title && <p className="text-subheading font-semibold">{title}</p>}
      <div className="max-w-md text-ink-muted">{children}</div>
      {action}
    </div>
  );
}

export function Notice({ tone = "neutral", children }: { tone?: StatusTone; children: ReactNode }) {
  return (
    <div
      role={tone === "critical" ? "alert" : "status"}
      className={cx(
        "mb-5 rounded-lg border-l-4 px-4 py-3 ring-1 ring-inset",
        toneClass[tone],
        {
          critical: "border-danger",
          warning: "border-warning",
          neutral: "border-line-strong",
          success: "border-success",
          info: "border-info",
        }[tone],
      )}
    >
      {children}
    </div>
  );
}

/** Round initials badge for people. */
export function Avatar({ name, className }: { name: string; className?: string }) {
  const initials = name.trim().slice(0, 2);
  return (
    <span
      aria-hidden
      className={cx(
        "grid size-9 shrink-0 place-items-center rounded-full bg-primary-soft text-table font-semibold text-primary ring-1 ring-primary-muted",
        className,
      )}
    >
      {initials}
    </span>
  );
}
