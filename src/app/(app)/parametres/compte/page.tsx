import { Laptop, Smartphone } from "lucide-react";
import { DisconnectButton, PasswordForm } from "@/components/profile/settings-forms";
import { SettingsPage, SettingsSection } from "@/components/profile/settings-page";
import { buttonClass } from "@/components/ui/button-class";
import { deviceName, isPhone } from "@/lib/device";
import { TURNSTILE_SITE_KEY } from "@/lib/env";
import { timeAgo } from "@/lib/locale";
import { getDevices } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Compte et sécurité" };

export default async function AccountSettings() {
  const me = await requireMember();
  const supabase = await createClient();
  const [devices, { data: auth }] = await Promise.all([getDevices(), supabase.auth.getUser()]);
  return (
    <SettingsPage title="Compte et sécurité">
      <SettingsSection title="Connexion">
        <p>
          <span className="block text-sm text-muted">Adresse e-mail, visible par vous seul</span>
          <span className="break-all">{auth.user?.email}</span>
        </p>
        <PasswordForm me={me.id} captcha={TURNSTILE_SITE_KEY} />
      </SettingsSection>
      <SettingsSection title="Appareils connectés">
        <p className="text-sm text-muted">Vous ne reconnaissez pas un appareil ? Déconnectez-le, puis changez votre mot de passe.</p>
        <ul className="divide-y divide-line">
          {devices.map((device) => {
            const Icon = isPhone(device.user_agent) ? Smartphone : Laptop;
            return (
              <li key={device.id} className="flex flex-wrap items-center gap-3 py-3">
                <Icon className="size-6 shrink-0 text-accent" strokeWidth={1.6} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{deviceName(device.user_agent)}</span>
                  <span className="block text-sm text-muted" suppressHydrationWarning>
                    {device.is_current ? "Cet appareil" : `Dernière activité : ${timeAgo(device.last_at)}`}
                  </span>
                </span>
                {!device.is_current && <DisconnectButton id={device.id} label="Déconnecter" />}
              </li>
            );
          })}
        </ul>
        {devices.length > 1 && <DisconnectButton id={null} label="Déconnecter tous les autres appareils" />}
      </SettingsSection>
      <SettingsSection title="Vos données">
        <p className="text-muted">Téléchargez une copie de tout ce que VELORA conserve sur vous.</p>
        <a href="/export" download className={buttonClass("line")}>
          Télécharger mes données
        </a>
      </SettingsSection>
    </SettingsPage>
  );
}
