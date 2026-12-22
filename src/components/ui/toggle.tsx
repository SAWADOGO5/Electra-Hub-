"use client";

export function Toggle({ label, hint, checked, onChange, disabled }: { label: string; hint: string; checked: boolean; onChange: (on: boolean) => void; disabled: boolean }) {
  return (
    <label className="flex items-center justify-between gap-4">
      <span>
        <span className="block font-semibold">{label}</span>
        <span className="block text-sm text-muted">{hint}</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="relative h-7 w-12 shrink-0 appearance-none rounded-full border border-line bg-raised transition-colors before:absolute before:left-1 before:top-1 before:size-[1.125rem] before:rounded-full before:bg-muted before:transition-transform checked:border-accent checked:before:translate-x-5 checked:before:bg-accent"
      />
    </label>
  );
}
