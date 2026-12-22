import type { ComponentProps, ReactNode } from "react";

type Base = { label: string; name: string; hint?: string; error?: string | undefined };

function Shell({ label, name, hint, error, children }: Base & { children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={name} className="block text-sm font-semibold">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${name}-note`} role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${name}-note`} className="text-sm text-muted">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

const aria = ({ name, hint, error }: Base) => ({
  id: name,
  name,
  "aria-invalid": Boolean(error),
  "aria-describedby": hint || error ? `${name}-note` : undefined,
});

export function Field({ label, name, hint, error, ...props }: Base & Omit<ComponentProps<"input">, "name">) {
  const base = { label, name, hint, error } as Base;
  return (
    <Shell {...base}>
      <input {...props} {...aria(base)} className="field" />
    </Shell>
  );
}

export function TextArea({ label, name, hint, error, ...props }: Base & Omit<ComponentProps<"textarea">, "name">) {
  const base = { label, name, hint, error } as Base;
  return (
    <Shell {...base}>
      <textarea {...props} {...aria(base)} className="field resize-y" />
    </Shell>
  );
}

export function Select({
  label,
  name,
  hint,
  error,
  options,
  placeholder,
  ...props
}: Base & Omit<ComponentProps<"select">, "name"> & { options: { code: string; label: string }[]; placeholder?: string }) {
  const base = { label, name, hint, error } as Base;
  return (
    <Shell {...base}>
      <select {...props} {...aria(base)} className="field">
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.code} value={o.code}>
            {o.label}
          </option>
        ))}
      </select>
    </Shell>
  );
}

export function Notice({ tone = "error", children }: { tone?: "error" | "success"; children: ReactNode }) {
  if (!children) return null;
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-xl border px-4 py-3 text-sm ${tone === "error" ? "border-danger text-danger" : "border-accent text-accent"}`}
    >
      {children}
    </p>
  );
}
