// Shared UI primitives implementing DESIGN.md as adapted in .claude/rules/ui.md:
// cream surfaces, warm-ink serif, zero radius, no shadows, hairline borders.
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-12 flex flex-wrap items-end justify-between gap-6">
      <div>
        <h1 className="text-heading-sm md:text-heading">{title}</h1>
        {description && <p className="mt-2 max-w-2xl">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-4">{actions}</div>}
    </header>
  );
}

export function Section({ title, children, actions }: { title?: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="mb-16">
      {(title || actions) && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          {title && <h2 className="text-subheading">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cx("bg-linen-card p-6 md:p-8", className)} {...props} />;
}

type ButtonVariant = "primary" | "secondary";
const buttonClass = (variant: ButtonVariant) =>
  cx(
    "inline-flex min-h-11 items-center justify-center gap-2 px-4 py-2 text-body-sm disabled:opacity-50",
    variant === "primary"
      ? "bg-aubergine-ink text-paper-white"
      : "border border-aubergine-ink bg-transparent text-aubergine-ink",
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

/** Inline link: ink text on a buttery swatch (DESIGN.md intent; buttery text on cream is unreadable). */
export function TextLink({ className, ...props }: ComponentProps<typeof Link>) {
  return <Link className={cx("bg-buttery-highlight px-1 text-aubergine-ink", className)} {...props} />;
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
      <span className="mb-2 block font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-table">{hint}</span>}
      {error && (
        <span className="mt-1 block border-l-2 border-vintage-burgundy pl-2 text-table text-vintage-burgundy">
          {error}
        </span>
      )}
    </label>
  );
}

const inputClass = "block min-h-11 w-full border border-hairline-mist bg-paper-white px-3 py-2 text-body-sm";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cx(inputClass, className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cx(inputClass, className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cx(inputClass, className)} {...props} />;
}

/** Data table: 16px cells, tabular numbers; wrap in overflow on small screens. */
export function Table({ className, ...props }: ComponentProps<"table">) {
  return (
    <div className="overflow-x-auto">
      <table className={cx("w-full border-collapse text-table tabular-nums", className)} {...props} />
    </div>
  );
}

export function Th({ numeric, className, ...props }: ComponentProps<"th"> & { numeric?: boolean }) {
  return (
    <th
      className={cx(
        "border-b border-aubergine-ink px-3 py-3 text-left font-medium",
        numeric && "text-right",
        className,
      )}
      {...props}
    />
  );
}

export function Td({ numeric, className, ...props }: ComponentProps<"td"> & { numeric?: boolean }) {
  return (
    <td
      className={cx("border-b border-hairline-mist px-3 py-3 align-top", numeric && "text-right", className)}
      {...props}
    />
  );
}

export type StatusTone = "critical" | "warning" | "neutral";

/** Status label: color is never the only signal, so the Thai label is always shown. */
export function Status({ tone, children }: { tone: StatusTone; children: ReactNode }) {
  return (
    <span
      className={cx(
        "inline-block px-2 py-0.5 text-table",
        tone === "critical" && "border-l-2 border-vintage-burgundy text-vintage-burgundy",
        tone === "warning" && "bg-buttery-highlight",
      )}
    >
      {children}
    </span>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="bg-linen-card p-8">{children}</p>;
}

export function Notice({ tone = "neutral", children }: { tone?: StatusTone; children: ReactNode }) {
  return (
    <div
      role={tone === "critical" ? "alert" : "status"}
      className={cx(
        "mb-6 p-4",
        tone === "critical" && "border-l-2 border-vintage-burgundy bg-linen-card text-vintage-burgundy",
        tone === "warning" && "bg-buttery-highlight",
        tone === "neutral" && "bg-linen-card",
      )}
    >
      {children}
    </div>
  );
}
