import { MessageCircle, Phone } from "lucide-react";
import { buttonClass } from "@/components/ui/button-class";
import { SUPPORT_LABEL, SUPPORT_PHONE, WHATSAPP_URL } from "@/lib/help";

export function ContactButtons() {
  return (
    <div className="flex flex-wrap gap-3">
      <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className={buttonClass()}>
        <MessageCircle className="size-5" aria-hidden />
        Écrire sur WhatsApp
      </a>
      <a href={`tel:${SUPPORT_PHONE}`} className={buttonClass("line")}>
        <Phone className="size-5" aria-hidden />
        Appeler
      </a>
      <p className="w-full">
        Numéro : <strong className="select-all whitespace-nowrap">{SUPPORT_LABEL}</strong>
      </p>
    </div>
  );
}
