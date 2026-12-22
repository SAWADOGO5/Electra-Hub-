"use client";

import { Loader2 } from "lucide-react";
import type { ComponentProps } from "react";
import { useFormStatus } from "react-dom";
import { buttonClass, type VARIANTS } from "./button-class";

type Props = ComponentProps<"button"> & { variant?: keyof typeof VARIANTS; pending?: boolean };

export function Button({ variant, pending = false, className, children, disabled, type = "button", ...props }: Props) {
  return (
    <button type={type} disabled={disabled || pending} aria-busy={pending} className={buttonClass(variant, className)} {...props}>
      {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

/** Bouton d'envoi de formulaire, bloqué pendant l'envoi pour éviter les doublons. */
export function SubmitButton(props: Props) {
  const { pending } = useFormStatus();
  return <Button type="submit" pending={pending} {...props} />;
}
