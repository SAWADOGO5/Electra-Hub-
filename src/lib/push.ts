import { getPushKey, removePush, savePush } from "@/actions/notifications";

export type PushState = "unsupported" | "blocked" | "on" | "off";

/** Le membre qui a activé les notifications sur cet appareil. */
const OWNER = "velora-push";
const owner = {
  get: () => {
    try {
      return localStorage.getItem(OWNER);
    } catch {
      return null;
    }
  },
  set: (id: string | null) => {
    try {
      if (id) localStorage.setItem(OWNER, id);
      else localStorage.removeItem(OWNER);
    } catch {
      // Stockage refusé par le navigateur.
    }
  },
};

const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

async function currentSubscription() {
  const registration = await navigator.serviceWorker.getRegistration("/");
  return (await registration?.pushManager.getSubscription()) ?? null;
}

export async function pushState(me: string): Promise<PushState> {
  if (!supported()) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  return Notification.permission === "granted" && owner.get() === me && (await currentSubscription()) ? "on" : "off";
}

async function subscribe(me: string, welcome: boolean): Promise<string | null> {
  const key = await getPushKey();
  if (!key) return "Les notifications du téléphone ne sont pas disponibles pour le moment.";
  await navigator.serviceWorker.register("/sw.js");
  const registration = await navigator.serviceWorker.ready;
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
  const { endpoint, keys } = subscription.toJSON();
  const result = await savePush({ endpoint, p256dh: keys?.p256dh, auth: keys?.auth, welcome });
  if (!result.ok) {
    if (welcome) await subscription.unsubscribe();
    return result.message ?? "Activation impossible. Réessayez.";
  }
  owner.set(me);
  return null;
}

/** À appeler pendant un appui : le navigateur demande l'autorisation. Renvoie un message en cas d'échec. */
export async function enablePush(me: string): Promise<string | null> {
  if ((await Notification.requestPermission()) !== "granted") return "Vous n'avez pas autorisé les notifications.";
  try {
    return await subscribe(me, true);
  } catch (cause) {
    console.error("Activation impossible", cause);
    return "Activation impossible. Vérifiez votre connexion et réessayez.";
  }
}

export async function disablePush(): Promise<void> {
  if (!supported()) return;
  owner.set(null);
  const subscription = await currentSubscription();
  if (!subscription) return;
  // L'appareil d'abord : même hors connexion, plus rien ne s'affiche.
  await subscription.unsubscribe();
  await removePush(subscription.endpoint);
}

/** À l'ouverture : confirme cet appareil, ou l'oublie s'il servait à un autre membre. */
export async function syncPush(me: string): Promise<void> {
  if (!supported() || !owner.get()) return;
  if (owner.get() !== me) return disablePush();
  if (Notification.permission === "granted") await subscribe(me, false);
}
