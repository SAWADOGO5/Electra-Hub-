/**
 * Fonction Supabase « push » : appelée par la base (private.push_call), jamais par un téléphone.
 * Elle lit la notification, puis envoie un message chiffré à chaque appareil du destinataire.
 */
import webpush from "npm:web-push@3.6.7";
import { pushMessage, WELCOME } from "./message.ts";

type Device = { id: string; endpoint: string; p256dh: string; auth: string };

const API = `${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc`;
// Fournies par Supabase à la fonction ; jamais écrites dans le code.
const KEY: string = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}").default ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const CONTACT = "https://velora-khaki-three.vercel.app";

async function rpc(name: string, args: Record<string, unknown>) {
  const response = await fetch(`${API}/${name}`, {
    method: "POST",
    // Les nouvelles clés (sb_secret_…) ne sont acceptées que dans « apikey ».
    headers: { "Content-Type": "application/json", apikey: KEY, ...(KEY.startsWith("sb_") ? {} : { Authorization: `Bearer ${KEY}` }) },
    body: JSON.stringify(args),
  });
  if (!response.ok) throw new Error(`${name} : ${response.status}`);
  return response.status === 204 ? null : await response.json();
}

async function send(device: Device, payload: string, keys: { publicKey: string; privateKey: string }): Promise<number> {
  const request = webpush.generateRequestDetails({ endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } }, payload, {
    vapidDetails: { subject: CONTACT, ...keys },
    TTL: 86_400,
    urgency: "high",
  });
  const response = await fetch(request.endpoint, {
    method: "POST",
    headers: request.headers as Record<string, string>,
    body: new Uint8Array(request.body!),
    redirect: "error",
    signal: AbortSignal.timeout(8_000),
  });
  await response.body?.cancel();
  return response.status;
}

Deno.serve(async (request) => {
  const secret = request.headers.get("x-velora-hook") ?? "";
  if (request.method !== "POST" || !/^[0-9a-f]{64}$/.test(secret)) return new Response("Interdit", { status: 403 });
  try {
    const { notification = null, welcome = null, message: privateMessage = null } = await request.json();
    const ask = () => rpc("push_job", { p_secret: secret, p_notification: notification, p_welcome: welcome, p_message: privateMessage });
    let job = await ask();
    if (!job.public_key) {
      const keys = webpush.generateVAPIDKeys();
      await rpc("push_set_keys", { p_secret: secret, p_public: keys.publicKey, p_private: keys.privateKey });
      job = await ask();
    }
    const message = welcome ? WELCOME : job.notification && pushMessage(job.notification);
    if (!message) return Response.json({ sent: 0 });

    const payload = JSON.stringify(message);
    const keys = { publicKey: job.public_key, privateKey: job.private_key };
    const results = await Promise.all(
      (job.devices as Device[]).map(async (device) => ({
        id: device.id,
        status: await send(device, payload, keys).catch((cause) => {
          console.error("Envoi impossible", cause?.name);
          return 0;
        }),
      })),
    );
    const gone = results.filter((r) => r.status === 404 || r.status === 410).map((r) => r.id);
    if (gone.length) await rpc("push_forget", { p_secret: secret, p_ids: gone });
    const failed = results.filter((r) => !gone.includes(r.id) && (r.status < 200 || r.status > 299));
    if (failed.length) console.error("Refusé par le service d'envoi", failed.map((r) => r.status));
    return Response.json({ sent: results.length - gone.length - failed.length, gone: gone.length, failed: failed.length });
  } catch (cause) {
    console.error(cause instanceof Error ? cause.message : "Erreur");
    return new Response("Erreur", { status: 500 });
  }
});
