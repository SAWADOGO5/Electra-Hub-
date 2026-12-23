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

// Les nouvelles clés (sb_secret_…) ne sont acceptées que dans « apikey ».
const HEADERS = { "Content-Type": "application/json", apikey: KEY, ...(KEY.startsWith("sb_") ? {} : { Authorization: `Bearer ${KEY}` }) };

async function rpc(name: string, args: Record<string, unknown>) {
  const response = await fetch(`${API}/${name}`, {
    method: "POST",
    headers: HEADERS,
    body: JSON.stringify(args),
  });
  if (!response.ok) throw new Error(`${name} : ${response.status}`);
  return response.status === 204 ? null : await response.json();
}

async function removeFiles(bucket: string, paths: string[]) {
  const response = await fetch(`${Deno.env.get("SUPABASE_URL")}/storage/v1/object/${bucket}`, {
    method: "DELETE",
    headers: HEADERS,
    body: JSON.stringify({ prefixes: paths }),
  });
  if (!response.ok) throw new Error(`fichiers : ${response.status}`);
}

/** Efface les publications restées 30 jours dans la corbeille : les photos d'abord, puis les lignes ; leurs vidéos partent avec cleanUp. */
async function emptyTrash(secret: string): Promise<number> {
  const due = (await rpc("trash_due", { p_secret: secret })) as { id: string; paths: string[] }[];
  const paths = due.flatMap((p) => p.paths);
  // En cas d'échec, rien n'est effacé dans la base : nouvel essai le lendemain.
  if (paths.length) await removeFiles("post-media", paths);
  return due.length ? await rpc("trash_purge", { p_secret: secret, p_ids: due.map((p) => p.id) }) : 0;
}

/** Efface les stories passées et les fichiers que plus rien n'utilise. */
async function cleanUp(secret: string): Promise<number> {
  const unused = (await rpc("media_cleanup", { p_secret: secret })) as Record<string, string[]>;
  for (const [bucket, paths] of Object.entries(unused)) await removeFiles(bucket, paths);
  return Object.values(unused).flat().length;
}

/**
 * Cherche l'image des dernières actualités dans les fichiers publics du projet GDELT
 * (un fichier par minute). Rien sur les membres n'est envoyé.
 */
async function findImages(secret: string): Promise<number> {
  const due = (await rpc("news_images_due", { p_secret: secret })) as { minute: string; urls: string[] }[];
  let saved = 0;
  for (const { minute, urls } of due) {
    const found = new Map(urls.map((url) => [url, ""]));
    const response = await fetch(`https://storage.googleapis.com/data.gdeltproject.org/gdeltv3/gal/${minute}.gal.json.gz`, { signal: AbortSignal.timeout(8_000) });
    if (response.ok) {
      const text = await new Response(response.body!.pipeThrough(new DecompressionStream("gzip"))).text();
      for (const line of text.split("\n")) {
        const url = /"url": ?"([^"]+)"/.exec(line)?.[1];
        if (!url || !found.has(url)) continue;
        try {
          found.set(url, String(JSON.parse(line).image ?? ""));
        } catch {
          // Ligne abîmée : l'article reste sans image.
        }
      }
    } else {
      await response.body?.cancel();
      // Fichier pas encore publié : nouvel essai au prochain passage. Absent : on n'insiste pas.
      if (response.status !== 404) continue;
    }
    saved += await rpc("news_images_save", { p_secret: secret, p_items: [...found].map(([url, image]) => ({ url, image })) });
  }
  return saved;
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
    const { notification = null, welcome = null, message: privateMessage = null, purge = false, images = false } = await request.json();
    if (purge === true) return Response.json({ deleted: await emptyTrash(secret), files: await cleanUp(secret) });
    if (images === true) return Response.json({ images: await findImages(secret) });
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
