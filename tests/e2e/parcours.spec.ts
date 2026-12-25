import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { admin, createMember, createPost, PASSWORD, type Member } from "../helpers";

const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";
const png = readFileSync("public/icons/velora-192.png");

/** Récupère le lien du dernier e-mail reçu (boîte de test locale). */
async function emailLink(to: string): Promise<string> {
  let link = "";
  await expect(async () => {
    const { messages } = await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`)).json();
    const mail = await (await fetch(`${MAILPIT}/api/v1/message/${messages[0].ID}`)).json();
    link = /href="([^"]+)"/.exec(mail.HTML)![1]!.replaceAll("&amp;", "&");
  }).toPass({ timeout: 15_000 });
  return link;
}

async function signIn(page: Page, member: Pick<Member, "email">, password = PASSWORD) {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(member.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/fil/);
}

async function publish(page: Page, text: string, visibility = "Tout le monde") {
  await page.goto("/publier");
  await page.getByLabel("Votre publication").fill(text);
  await page.getByLabel("Qui peut voir ?").selectOption(visibility);
  await page.getByRole("button", { name: "Publier" }).click();
  await expect(page).toHaveURL(/\/fil/);
}

test("inscription, e-mail de confirmation, profil, première publication", async ({ page }) => {
  const id = randomUUID().slice(0, 8);
  const email = `fatou.${id}@velora.test`;
  await page.goto("/");
  await page.getByRole("link", { name: "Créer mon compte" }).click();
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByText("Consultez vos e-mails")).toBeVisible();

  await page.goto(await emailLink(email));
  await expect(page).toHaveURL(/\/bienvenue/);
  // Impossible d'entrer sans profil.
  await page.goto("/fil");
  await expect(page).toHaveURL(/\/bienvenue/);

  await page.getByLabel("Votre nom").fill("Fatou Traoré");
  await page.getByLabel("Nom d'utilisateur").fill("admin");
  await page.getByLabel("Date de naissance").fill("1998-03-14");
  await page.getByLabel("Pays", { exact: true }).selectOption("BF");
  await expect(page.getByRole("checkbox")).not.toBeChecked();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Entrer dans VELORA" }).click();
  await expect(page.getByText("Ce nom d'utilisateur est réservé")).toBeVisible();
  await expect(page.getByRole("checkbox")).toBeChecked();
  await page.getByLabel("Nom d'utilisateur").fill(`fatou_${id}`);
  await page.getByRole("button", { name: "Entrer dans VELORA" }).click();
  await expect(page).toHaveURL(/\/fil/);

  await page.goto("/parametres/confidentialite");
  await expect(page.getByRole("switch", { name: /Publicités de mon pays/ })).toBeChecked();
  await page.getByRole("link", { name: "Publier", exact: true }).click();
  await page.getByLabel("Votre publication").fill(`Bonjour le monde ${id}`);
  await page.getByLabel("Ajouter des photos").setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: png });
  await page.getByLabel("Description de la photo 1").fill("Carré doré");
  await page.getByRole("button", { name: "Publier" }).click();
  await expect(page).toHaveURL(/\/fil/);
  const post = page.getByRole("article").filter({ hasText: `Bonjour le monde ${id}` });
  await expect(post).toBeVisible();
  // La photo est réellement affichée, pas seulement présente dans la page.
  await expect.poll(() => post.getByAltText("Carré doré").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
});

test("recherche, abonnement, réaction, commentaire, réponse", async ({ page }) => {
  const [awa, issa] = await Promise.all([createMember("awa"), createMember("issa")]);
  await signIn(page, awa);
  const text = `Pour mes abonnés ${randomUUID()}`;
  await publish(page, text, "Mes abonnés");

  await page.context().clearCookies();
  await signIn(page, issa);
  await page.getByRole("link", { name: "Recherche", exact: true }).click();
  await page.getByLabel("Nom d'un membre ou d'une page").fill(awa.username.toUpperCase());
  await page.getByRole("button", { name: "Rechercher" }).click();
  await page.getByRole("link", { name: new RegExp(awa.username) }).click();
  await expect(page.getByText("Aucune publication visible")).toBeVisible();
  await page.getByRole("button", { name: "S'abonner" }).click();
  await expect(page.getByRole("button", { name: "Abonné" })).toBeVisible();

  const post = page.getByRole("article").filter({ hasText: text });
  await post.getByRole("button", { name: "J'aime" }).click();
  await expect(post.getByTestId("reactions-count")).toHaveText("1");
  await expect(post.getByRole("img", { name: "Réactions : J'aime" })).toBeVisible();
  await post.getByRole("button", { name: "Choisir une réaction" }).click();
  await post.getByRole("button", { name: "Bravo" }).click();
  await expect(post.getByRole("button", { name: "Retirer ma réaction : Bravo" })).toBeEnabled();
  await post.getByRole("link", { name: /Abonnés uniquement/ }).click(); // l'heure et l'icône ouvrent la publication
  await expect(page).toHaveURL(/\/publication\//);
  await page.getByRole("button", { name: "Commenter" }).click();
  await expect(page.getByLabel("Votre commentaire")).toBeFocused();
  await page.getByLabel("Votre commentaire").fill("Magnifique !");
  await page.getByRole("button", { name: "Envoyer" }).click();
  await expect(page.getByText("Magnifique !")).toBeVisible();
  await expect(page.getByLabel("Votre commentaire")).toHaveValue("");
  await page.getByRole("button", { name: "Répondre" }).click();
  await page.getByLabel("Votre réponse").fill("Vraiment.");
  await page.getByRole("button", { name: "Envoyer" }).last().click();
  // Un paragraphe, pas la zone de saisie : la réponse est bien enregistrée avant de recharger.
  await expect(page.getByRole("paragraph").filter({ hasText: "Vraiment." })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Retirer ma réaction : Bravo" })).toBeVisible();
  await expect(page.getByTestId("reactions-count")).toHaveText("1");
  await expect(page.getByRole("img", { name: "Réactions : Bravo" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Commentaires : 2" })).toBeVisible();
});

test("compte privé : demande puis acceptation", async ({ page }) => {
  const [awa, issa] = await Promise.all([createMember("awa"), createMember("issa")]);
  await signIn(page, awa);
  await page.goto("/parametres/confidentialite");
  await page.getByRole("switch", { name: /Compte privé/ }).click();
  await expect(page.getByRole("switch", { name: /Compte privé/ })).toBeChecked();
  await expect(page.getByRole("switch", { name: /Compte privé/ })).toBeEnabled();

  await page.context().clearCookies();
  await signIn(page, issa);
  await page.goto(`/u/${awa.username}`);
  await expect(page.getByText("Ce compte est privé")).toBeVisible();
  await page.getByRole("button", { name: "S'abonner" }).click();
  await expect(page.getByRole("button", { name: "Demande envoyée" })).toBeVisible();

  await page.context().clearCookies();
  await signIn(page, awa);
  await page.getByRole("link", { name: /^Menu/ }).click();
  await page.getByRole("main").getByRole("link", { name: /Demandes/ }).click();
  await page.getByRole("button", { name: "Accepter" }).click();
  await expect(page.getByText("Aucune demande en attente")).toBeVisible();
});

test("profil, photo, thème, suppression d'une publication", async ({ page }) => {
  page.on("dialog", (dialog) => dialog.accept());
  const awa = await createMember("awa");
  await signIn(page, awa);
  await page.goto("/parametres/profil");
  await page.getByLabel("Changer la photo de profil").first().setInputFiles({ name: "moi.png", mimeType: "image/png", buffer: png });
  await expect(page.getByText("Photo mise à jour.")).toBeVisible();
  await page.getByLabel("Biographie").fill("Photographe à Ouagadougou");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Profil enregistré.")).toBeVisible();
  await page.goto("/parametres/affichage");
  await page.getByRole("switch", { name: /Mode sombre/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "sombre");

  await publish(page, "À supprimer");
  await page.goto(`/u/${awa.username}`);
  await expect(page.getByText("Photographe à Ouagadougou")).toBeVisible();
  const post = page.getByRole("article").filter({ hasText: "À supprimer" });
  await post.getByRole("button", { name: "Options" }).click();
  await post.getByRole("button", { name: "Mettre à la corbeille" }).click();
  await expect(page.getByText("Vous n'avez encore rien publié")).toBeVisible();
  // La corbeille : restaurer, puis effacer pour de bon.
  await page.goto("/parametres");
  await page.getByRole("link", { name: /^Corbeille/ }).click();
  await expect(post).toContainText("Effacement définitif dans 30 jours.");
  await post.getByRole("button", { name: "Restaurer" }).click();
  await expect(page.getByText("La corbeille est vide")).toBeVisible();
  await page.goto(`/u/${awa.username}`);
  await post.getByRole("button", { name: "Options" }).click();
  await post.getByRole("button", { name: "Mettre à la corbeille" }).click();
  await page.getByRole("link", { name: "Voir", exact: true }).click();
  await post.getByRole("button", { name: "Supprimer définitivement" }).click();
  await expect(page.getByText("Publication supprimée définitivement.")).toBeVisible();
  await expect(page.getByText("La corbeille est vide")).toBeVisible();
});

test("mot de passe oublié", async ({ page }) => {
  const awa = await createMember("awa");
  await page.goto("/mot-de-passe-oublie");
  await page.getByLabel("Adresse e-mail").fill(awa.email);
  await page.getByRole("button", { name: "Recevoir le lien" }).click();
  await expect(page.getByText("Consultez vos e-mails")).toBeVisible();
  await page.goto(await emailLink(awa.email));
  await expect(page).toHaveURL(/nouveau-mot-de-passe/);
  await page.getByLabel("Nouveau mot de passe").fill("Nouvelle-phrase-2026");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page).toHaveURL(/\/fil/);
  await page.context().clearCookies();
  await signIn(page, awa, "Nouvelle-phrase-2026");
});

test("export des données puis suppression du compte", async ({ page }) => {
  const awa = await createMember("awa");
  await signIn(page, awa);
  await publish(page, "Ma dernière publication");
  const data = await (await page.request.get("/export")).json();
  expect(data.email).toBe(awa.email);
  expect(data.profile.birth_date).toBe("1995-05-20");
  expect(data.posts).toHaveLength(1);

  await page.goto("/parametres");
  await page.getByRole("link", { name: /Supprimer mon compte/ }).click();
  await page.getByRole("button", { name: "Supprimer mon compte" }).click();
  await page.getByLabel(/Votre mot de passe/).fill("mauvais");
  await page.getByRole("button", { name: "Supprimer définitivement" }).click();
  await expect(page.getByText("Mot de passe incorrect.")).toBeVisible();
  await page.getByLabel(/Votre mot de passe/).fill(PASSWORD);
  await page.getByRole("button", { name: "Supprimer définitivement" }).click();
  await expect(page.getByText("Votre compte et vos données ont été supprimés.")).toBeVisible();
  await page.goto("/fil");
  await expect(page).toHaveURL(/connexion/);
});

test("portes fermées : visiteur, photo privée, redirection piégée", async ({ page }) => {
  for (const path of ["/fil", "/parametres", "/export", "/publier"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/connexion\?suite=/);
  }
  const awa = await createMember("awa");
  await page.goto("/connexion?suite=//evil.example");
  await page.getByLabel("Adresse e-mail").fill(awa.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill("faux-mot-de-passe");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByText("Adresse e-mail ou mot de passe incorrect.")).toBeVisible();
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL("http://localhost:3000/fil");
  const missing = await page.request.get(`/media/${randomUUID()}/${randomUUID()}.webp`);
  expect(missing.status()).toBe(404);
});

test("signalement, retrait, suspension, puis retour", async ({ page }) => {
  page.on("dialog", (dialog) => dialog.accept());
  const [chef, awa, issa] = await Promise.all([createMember("chef"), createMember("awa"), createMember("issa")]);
  await admin.from("user_roles").insert({ user_id: chef.id, role: "admin" });
  const text = `Gagnez un million ${randomUUID()}`;
  const id = await createPost(issa, text);
  // Signalé après, mais traité avant : la sécurité des enfants passe en premier.
  const urgent = await createPost(chef, `Urgent ${randomUUID()}`);

  await signIn(page, awa);
  await expect(page.getByRole("link", { name: /Modération/ })).toHaveCount(0);
  expect((await page.goto("/moderation"))!.status()).toBe(404);
  await page.goto(`/publication/${id}`);
  await page.getByRole("article").getByRole("button", { name: "Options" }).click();
  await page.getByRole("button", { name: "Signaler" }).click();
  await page.getByRole("button", { name: "Arnaque" }).click();
  await expect(page.getByText("Signalement enregistré.")).toBeVisible();
  await page.goto(`/publication/${urgent}`);
  await page.getByRole("article").getByRole("button", { name: "Options" }).click();
  await page.getByRole("button", { name: "Signaler" }).click();
  await page.getByRole("button", { name: "Mise en danger d'un enfant" }).click();
  await expect(page.getByText("Signalement enregistré.")).toBeVisible();

  await page.context().clearCookies();
  await signIn(page, chef);
  await page.getByRole("link", { name: /^Menu/ }).click();
  await page.getByRole("navigation", { name: "Toutes les fonctions" }).getByRole("link", { name: /Modération/ }).click();
  const item = page.getByRole("listitem").filter({ hasText: text }).filter({ has: page.getByLabel("Motif") });
  await expect(page.getByRole("listitem").filter({ has: page.getByLabel("Motif") }).first()).toContainText("Prioritaire");
  await expect(item.getByLabel("Motif")).toHaveValue("scam");
  await item.getByRole("button", { name: "Retirer et suspendre" }).click();
  await expect(item).toHaveCount(0);
  await expect(page.getByText(`@${issa.username} · Arnaque`)).toBeVisible();

  await page.context().clearCookies();
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(issa.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/suspendu/);
  await expect(page.getByText(/Motif : arnaque/)).toBeVisible();
  await page.goto("/publier");
  await expect(page).toHaveURL(/\/suspendu/);
  expect((await (await page.request.get("/export")).json()).posts).toHaveLength(1);

  await page.context().clearCookies();
  await signIn(page, chef);
  await page.goto("/moderation");
  const row = page.getByRole("listitem").filter({ hasText: issa.username });
  await row.getByRole("button", { name: "Lever la suspension" }).click();
  await expect(row.getByRole("button", { name: "Lever la suspension" })).toHaveCount(0);

  await page.context().clearCookies();
  await signIn(page, issa);
  await page.goto(`/u/${issa.username}`);
  await expect(page.getByText("Publication retirée par la modération")).toBeVisible();
});

test("textes légaux lisibles sans compte, depuis l'accueil et l'inscription", async ({ page }) => {
  await page.goto("/");
  const links = page.getByRole("navigation", { name: "Informations légales" });
  for (const name of ["Conditions d'utilisation", "Confidentialité", "Règles de la communauté", "Protection des enfants"]) {
    await links.getByRole("link", { name }).click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  }
  // Google Play l'exige : demander la suppression sans compte.
  await page.goto("/supprimer-mon-compte");
  await expect(page.getByRole("link", { name: "Écrire sur WhatsApp" })).toBeVisible();
  await page.goto("/inscription");
  await expect(page.getByRole("link", { name: "conditions d'utilisation" })).toHaveAttribute("href", "/conditions");
  await signIn(page, await createMember("awa"));
  await page.goto("/confidentialite");
  await expect(page.getByRole("heading", { level: 1, name: "Confidentialité" })).toBeVisible();
});

test("accueil, menu en cartes, enregistrement et notifications", async ({ page }) => {
  const [awa, issa] = await Promise.all([createMember("awa"), createMember("issa")]);
  const text = `Bon plan ${randomUUID()}`;
  const id = await createPost(awa, text);
  await issa.db.from("follows").insert({ follower_id: issa.id, following_id: awa.id });

  await signIn(page, issa);
  await page.goto("/fil?vue=abonnements");
  const post = page.getByRole("article").filter({ hasText: text });
  await post.getByRole("button", { name: "Enregistrer" }).click();
  await expect(post.getByRole("button", { name: "Enregistrer", pressed: true })).toBeEnabled();
  await post.getByRole("button", { name: "J'aime" }).click();
  await expect(post.getByRole("button", { name: /Retirer ma réaction/ })).toBeEnabled();
  await page.getByRole("link", { name: "Menu", exact: true }).click();
  await expect(page.getByRole("region", { name: "Vos raccourcis" }).getByRole("link", { name: "awa Test" })).toBeVisible();
  // Chaque carte mène à une page qui existe.
  const cards = page.getByRole("navigation", { name: "Toutes les fonctions" }).getByRole("link");
  for (const href of await cards.evaluateAll((links) => links.map((a) => a.getAttribute("href")!))) {
    expect((await page.request.get(href)).status(), href).toBe(200);
  }
  await cards.filter({ hasText: "Enregistrements" }).click();
  await expect(page.getByRole("article").filter({ hasText: text })).toBeVisible();

  await page.context().clearCookies();
  await signIn(page, awa);
  await page.getByRole("link", { name: "Notifications (2 en attente)" }).click();
  await expect(page.getByText("issa Test s'est abonné à vous.")).toBeVisible();
  await expect(page.getByRole("img", { name: "Nouveau" })).toHaveCount(2);
  await expect(page.getByRole("link", { name: "Notifications", exact: true })).toBeVisible();
  await page.getByRole("link", { name: /a réagi à votre publication/ }).click();
  await expect(page).toHaveURL(new RegExp(id));

  await page.goto("/fil");
  await page.getByRole("link", { name: "Quoi de neuf ?" }).click();
  await expect(page.getByLabel("Votre publication")).toBeVisible();
});

test("badge de vérification et publication sponsorisée", async ({ page }) => {
  test.setTimeout(60_000); // deux parcours complets, entre trois membres
  page.on("dialog", (dialog) => dialog.accept());
  const [chef, awa, issa] = await Promise.all([createMember("chef"), createMember("awa"), createMember("issa")]);
  await admin.from("user_roles").insert({ user_id: chef.id, role: "admin" });
  // Une seule publicité s'affiche par fil : on retire celles laissées par d'autres essais.
  await admin.from("sponsorships").delete().neq("user_id", awa.id);
  await chef.db.rpc("save_payment_settings", { p_enabled: false, p_holder: "Titulaire Test", p_orange: "70000000", p_moov: "", p_prices: {}, p_badge: 15000, p_shop_month: 2500, p_shop_year: 25000 });
  const text = `Promo tissus ${randomUUID()}`;
  await createPost(awa, text);

  await signIn(page, awa);
  await page.goto("/verification");
  await page.getByLabel("Vous êtes").selectOption("business");
  await page.getByLabel("Vos preuves publiques").fill("Notre site : https://example.com/boutique-awa");
  await expect(page.getByRole("heading", { name: "Obtenir le badge : 15\u00a0000\u00a0FCFA pour un an" })).toBeVisible();
  await page.getByRole("button", { name: "Continuer vers le paiement" }).click();
  await expect(page.getByRole("link", { name: "Payer avec Orange Money" })).toHaveAttribute("href", "tel:*144*2*1*70000000*15000%23");
  if (process.env.CAPTURE) await page.screenshot({ path: `${process.env.CAPTURE}/badge-payer.png`, fullPage: true });
  await page.getByLabel("Prénom").fill("Awa");
  await page.getByLabel("Nom", { exact: true }).fill("Traoré");
  await page.getByLabel("Votre numéro Orange Money").fill("70 11 22 33");
  await page.getByLabel("Numéro de transaction").fill(`BA${Date.now()}`);
  await page.getByLabel("Ajouter une photo").setInputFiles({ name: "capture.png", mimeType: "image/png", buffer: png });
  await page.getByRole("button", { name: "Envoyer", exact: true }).click();
  await expect(page.getByText("Demande en cours d'examen")).toBeVisible();
  await page.goto(`/u/${awa.username}`);
  // Partage de sa propre publication : le menu booste l'originale.
  const { data: mine } = await admin.from("posts").select("id").eq("body", text).single();
  const { data: shared, error: shareError } = await awa.db.rpc("create_post", { p_body: "", p_visibility: "public", p_media: [], p_shared: mine!.id });
  expect(shareError).toBeNull();
  await page.goto(`/publication/${shared}`);
  await page.getByRole("article").first().getByRole("button", { name: "Options" }).click();
  await expect(page.getByRole("link", { name: "Booster la publication" })).toHaveAttribute("href", `/promouvoir?publication=${mine!.id}`);
  await admin.from("posts").delete().eq("id", shared);
  await page.goto(`/publication/${mine!.id}`);
  await page.getByRole("article").first().getByRole("button", { name: "Options" }).click();
  await page.getByRole("link", { name: "Booster la publication" }).first().click();
  await expect(page.getByRole("heading", { name: "Booster cette publication" })).toBeVisible();
  await page.getByLabel("Durée").selectOption("7");
  await page.getByRole("button", { name: "Envoyer la demande" }).click();
  await expect(page.getByText("En attente de validation · 7 jours · Tous les pays")).toBeVisible();

  await page.context().clearCookies();
  await signIn(page, chef);
  await page.goto("/notifications");
  await page.getByRole("link", { name: /awa Test demande le badge vert/ }).first().click();
  await expect(page).toHaveURL(/vue=badges/);
  const request = page.getByRole("listitem").filter({ hasText: awa.username }).filter({ has: page.getByRole("button", { name: "Paiement reçu" }) });
  await expect(request.getByRole("link", { name: "https://example.com/boutique-awa" })).toBeVisible();
  if (process.env.CAPTURE) await page.screenshot({ path: `${process.env.CAPTURE}/badge-verifier.png`, fullPage: true });
  await request.getByRole("button", { name: "Paiement reçu" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: awa.username }).getByRole("button", { name: "Retirer le badge" })).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: /^Publicités/ }).click();
  const ad = page.getByRole("listitem").filter({ hasText: text });
  await ad.getByRole("button", { name: "Accepter" }).click();
  await expect(ad.getByText(/En ligne jusqu'au/)).toBeVisible();

  await page.context().clearCookies();
  await signIn(page, issa);
  const card = page.getByRole("article").filter({ hasText: text });
  await expect(card).toHaveCount(1);
  await expect(card.getByText("Sponsorisé", { exact: true })).toBeVisible();
  await expect(card.getByLabel("Compte vérifié")).toBeVisible();
  await card.scrollIntoViewIfNeeded();
  const reach = async () => (await admin.from("sponsorships").select("reach").eq("user_id", awa.id).single()).data?.reach;
  await expect.poll(reach).toBe(1);

  await page.context().clearCookies();
  await signIn(page, awa);
  await page.goto("/notifications");
  await expect(page.getByText("Votre compte est vérifié.")).toBeVisible();
  await page.getByRole("link", { name: /Votre publicité est en ligne/ }).click();
  await expect(page.getByText("Vue par 1 personne")).toBeVisible();
  await page.getByRole("button", { name: "Arrêter" }).click();
  await expect(page.getByText(/Arrêtée/)).toBeVisible();

  // Deuxième partie : la même chose avec le paiement manuel activé.
  await page.context().clearCookies();
  await signIn(page, chef);
  await page.goto("/moderation?vue=publicites");
  await page.getByRole("link", { name: /Prix, numéros/ }).click();
  await page.getByLabel("Rendre les publicités payantes").check();
  await page.getByLabel("Nom du titulaire").fill("");
  await page.getByLabel("Numéro Orange Money").fill("");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Indiquez au moins un numéro.")).toBeVisible();
  await page.getByLabel("Nom du titulaire").fill("Titulaire Test");
  await page.getByLabel("Numéro Orange Money").fill("+226 70 00 00 00");
  await page.getByLabel("Numéro Wave").fill("70 00 00 01");
  for (const [label, price] of [["1 jour", "500"], ["3 jours", "1 200"], ["7 jours", "2500"], ["14 jours", "4500"], ["30 jours", "9000"]] as const) {
    await page.getByLabel(label, { exact: true }).fill(price);
  }
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Enregistré : les publicités sont payantes.")).toBeVisible();

  const paidText = `Promo payée ${randomUUID()}`;
  const paidPost = await createPost(awa, paidText);
  await page.context().clearCookies();
  await signIn(page, awa);
  await page.goto(`/promouvoir?publication=${paidPost}`);
  await page.getByLabel("Durée").selectOption({ label: "3 jours : 1\u00a0200\u00a0FCFA" });
  await page.getByRole("button", { name: "Continuer vers le paiement" }).click();
  await expect(page.getByText("70 00 00 00")).toBeVisible();
  // Application Play Store : ni prix, ni numéro, ni paiement, même sur une publicité acceptée.
  const site = await page.context().cookies();
  await page.goto("/?app=play");
  await expect(page).toHaveURL(/\/fil$/);
  for (const path of ["/promouvoir", `/promouvoir?publication=${await createPost(awa, "Autre promo")}`, "/parrainage", "/notifications", "/aide", "/verification"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText(/FCFA|70 00 00 00|« J'ai payé »|à la payer|à payer|et la payer/)).toHaveCount(0);
  }
  await page.context().clearCookies();
  await page.context().addCookies(site);
  await page.goto("/verification");
  await expect(page.getByRole("heading", { name: /Votre compte est vérifié jusqu'au/ })).toBeVisible();
  await page.goto("/promouvoir");
  const reference = `pp${Date.now()}.1234`;
  await page.getByLabel("Prénom").fill("Awa");
  await page.getByLabel("Nom", { exact: true }).fill("Traoré");
  await expect(page.getByRole("link", { name: "Payer avec Orange Money" })).toHaveAttribute("href", "tel:*144*2*1*70000000*1200%23");
  await page.getByLabel("Payer avec").selectOption("Wave");
  await expect(page.getByText("70 00 00 01")).toBeVisible();
  await expect(page.getByRole("link", { name: /^Payer avec/ })).toHaveCount(0);
  await page.getByLabel("Payer avec").selectOption("Orange Money");
  await page.getByLabel("Votre numéro Orange Money").fill("+226 70 11 22 33");
  await page.getByLabel("Numéro de transaction").fill(reference);
  await page.getByRole("button", { name: "Envoyer", exact: true }).click();
  await expect(page.getByText("Ajoutez la capture d'écran du paiement.")).toBeVisible();
  await page.getByLabel("Ajouter une photo").setInputFiles({ name: "capture.png", mimeType: "image/png", buffer: png });
  await expect(page.getByLabel("Prénom")).toHaveValue("Awa");
  if (process.env.CAPTURE) await page.screenshot({ path: `${process.env.CAPTURE}/payer.png`, fullPage: true });
  await page.getByRole("button", { name: "Envoyer", exact: true }).click();
  await expect(page.getByText(/Paiement en cours de vérification/)).toBeVisible();

  await page.context().clearCookies();
  await signIn(page, chef);
  await page.goto("/notifications");
  const paidAd = page.getByRole("listitem").filter({ hasText: paidText });
  await page.getByRole("link", { name: /awa Test dit avoir payé sa publicité/ }).click();
  await expect(page).toHaveURL(/moderation\?vue=publicites/);
  await expect(paidAd.getByText(reference.toUpperCase())).toBeVisible();
  await expect(paidAd.getByText("Awa Traoré")).toBeVisible();
  await expect(paidAd.getByText("70 11 22 33")).toBeVisible();
  const proof = paidAd.getByAltText("Capture d'écran du paiement");
  await proof.scrollIntoViewIfNeeded();
  await expect.poll(() => proof.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  if (process.env.CAPTURE) await page.screenshot({ path: `${process.env.CAPTURE}/verifier.png`, fullPage: true });
  await paidAd.getByRole("button", { name: "Paiement reçu" }).click();
  await expect(paidAd.getByText(/En ligne jusqu'au/)).toBeVisible();
  await page.goto("/moderation/paiements");
  await expect(page.getByText("1\u00a0200\u00a0FCFA · Reçu").first()).toBeVisible();

  // Une autre publicité, payée puis refusée : l'administrateur suit le remboursement.
  const refusedText = `Promo refusée ${randomUUID()}`;
  const refusedPost = await createPost(awa, refusedText);
  await awa.db.rpc("request_sponsorship", { p_post: refusedPost, p_country: null, p_days: 1 });
  const refusedId = (await admin.from("sponsorships").select("id").eq("post_id", refusedPost).single()).data!.id;
  const proofPath = `${awa.id}/${randomUUID()}.webp`;
  await awa.db.storage.from("payment-proofs").upload(proofPath, new Blob([new Uint8Array(png)], { type: "image/webp" }));
  const declared = await awa.db.rpc("submit_ad_payment", {
    p_id: refusedId, p_operator: "wave", p_reference: `W${Date.now()}`, p_first_name: "Awa", p_last_name: "Traoré", p_phone: "70112233", p_proof: proofPath,
  });
  expect(declared.error).toBeNull();
  await page.goto("/moderation?vue=publicites");
  const refusedAd = page.getByRole("listitem").filter({ hasText: refusedText });
  if (process.env.CAPTURE) await refusedAd.screenshot({ path: `${process.env.CAPTURE}/refuser.png` });
  await refusedAd.getByRole("button", { name: "Refuser la publicité" }).click();
  await expect(refusedAd).toHaveCount(0);
  await page.goto("/moderation/paiements");
  const refund = page.getByRole("listitem").filter({ hasText: "À rembourser" }).first();
  await expect(refund.getByText("70 11 22 33").last()).toBeVisible();
  if (process.env.CAPTURE) await refund.screenshot({ path: `${process.env.CAPTURE}/rembourser.png` });
  await refund.getByRole("button", { name: "J'ai remboursé" }).click();
  await expect(page.getByText("500\u00a0FCFA · Remboursé").first()).toBeVisible();

  // Troisième partie : un jour gagné par parrainage remplace le paiement.
  await admin.from("ad_day_entries").insert({ user_id: awa.id, days: 1, reason: "referral" });
  const freePost = await createPost(awa, `Promo offerte ${randomUUID()}`);
  await page.context().clearCookies();
  await signIn(page, awa);
  await page.goto(`/promouvoir?publication=${freePost}`);
  await page.getByLabel("Durée").selectOption("3");
  await page.getByLabel(/Utiliser mes jours offerts/).check();
  await page.getByRole("button", { name: "Envoyer la demande" }).click();
  await expect(page.getByText("Vous n'avez pas assez de jours offerts")).toBeVisible();
  await page.getByLabel("Durée").selectOption("1");
  await expect(page.getByLabel(/Utiliser mes jours offerts/)).toBeChecked();
  await page.getByRole("button", { name: "Envoyer la demande" }).click();
  await expect(page.getByText(/En attente de validation · 1 jour/)).toBeVisible();
  const free = await admin.from("sponsorships").select("amount,free_days").eq("post_id", freePost).single();
  expect(free.data).toEqual({ amount: null, free_days: 1 });

  await page.context().clearCookies();
  await signIn(page, chef);
  await page.goto("/moderation/paiements");
  await page.getByLabel("Rendre les publicités payantes").uncheck();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Enregistré : les publicités sont gratuites.")).toBeVisible();
});

test("sons et message : publication, réaction, commentaire, notification, et réglage pour les couper", async ({ page }) => {
  // Note les fréquences jouées : un essai automatique n'a pas d'oreilles.
  await page.addInitScript(() => {
    const played: number[] = [];
    Object.assign(window, { played });
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when) {
      played.push(Math.round(this.frequency.value));
      start.call(this, when);
    };
  });
  const played = () => page.evaluate(() => (window as unknown as { played: number[] }).played.splice(0));
  const [awa, issa] = await Promise.all([createMember("awa"), createMember("issa")]);
  const id = await createPost(awa, `Musique ${randomUUID()}`);
  await page.clock.install();
  await signIn(page, issa);
  const mine = `Ma nouvelle ${randomUUID()}`;
  await publish(page, mine);
  await expect(page.getByText("Votre publication est en ligne.")).toBeVisible();
  await expect.poll(played).toEqual([392, 1568, 523, 2092, 659, 2636, 1047, 4188]);
  if (process.env.VUE) await page.screenshot({ path: process.env.VUE });
  await page.clock.fastForward(8_000);
  await expect(page.getByText("Votre publication est en ligne.")).toHaveCount(0);
  await publish(page, `${mine} bis`, "Moi uniquement");
  await expect(page.getByText("Publié. Vous seul pouvez le voir.")).toBeVisible();
  await page.getByRole("link", { name: "Voir", exact: true }).click();
  await expect(page).toHaveURL(/\/publication\//);
  await expect(page.getByText(`${mine} bis`)).toBeVisible();
  await page.goto(`/publication/${id}`);
  await page.getByRole("button", { name: "J'aime" }).click();
  await expect.poll(played).toEqual([587, 2348, 880, 3520]);
  await page.getByRole("button", { name: /Retirer ma réaction/ }).click();
  await expect(page.getByRole("button", { name: "J'aime", exact: true })).toBeEnabled();
  expect(await played()).toEqual([]);
  await page.getByLabel("Votre commentaire").fill("Bravo !");
  await page.getByRole("button", { name: "Envoyer" }).click();
  await expect.poll(played).toEqual([659, 2636, 494, 1976]);

  await awa.db.from("follows").insert({ follower_id: awa.id, following_id: issa.id });
  await page.clock.fastForward(75_000);
  await expect(page.getByRole("link", { name: "Notifications (1 en attente)" })).toBeVisible();
  await expect.poll(played).toEqual([587, 2348, 740, 2960, 988, 3952]);

  await page.goto("/parametres/notifications");
  await page.getByLabel("Sons").uncheck();
  await expect(page.getByLabel("Sons")).toBeEnabled();
  await page.goto(`/publication/${id}`);
  await page.getByRole("button", { name: "J'aime" }).click();
  await expect(page.getByRole("button", { name: /Retirer ma réaction/ })).toBeEnabled();
  expect(await played()).toEqual([]);
});

test("actualités : vrais titres, lien vers le média, sujets", async ({ page }) => {
  const id = randomUUID().slice(0, 8);
  const at = new Date().toUTCString().slice(5, 25) + " +0000";
  const item = (title: string, url: string) => `<item><title>${title}</title><link>${url}</link><pubDate>${at}</pubDate></item>`;
  const { error } = await admin.rpc("news_import", {
    p_feed: item(`Essai football ${id}`, `https://www.footmercato.net/a-essai-football-${id}`) + item(`Essai de basket ${id}`, `https://www.rtbf.be/article/un-essai-basket-${id}`),
  });
  expect(error).toBeNull();
  const awa = await createMember("awa");
  await signIn(page, awa);
  await page.goto("/fil");
  await page.getByRole("link", { name: "Toutes les actualités" }).click();
  const headline = page.getByRole("link", { name: new RegExp(`Foot Mercato.*Essai football ${id}`) });
  await expect(headline).toHaveAttribute("href", `https://www.footmercato.net/a-essai-football-${id}`);
  await expect(headline).toHaveAttribute("rel", "noopener noreferrer");
  await page.getByRole("link", { name: `Partager : Essai football ${id}` }).click();
  await page.getByLabel("Votre publication").fill("Quel match !");
  await page.getByRole("button", { name: "Publier" }).click();
  await expect(page.getByRole("article").filter({ hasText: "Quel match !" }).getByRole("link", { name: new RegExp(`Essai football ${id}`) })).toHaveAttribute("href", /footmercato/);
  await page.goto("/fil?vue=actualites");
  await page.getByRole("link", { name: "Sport", exact: true }).click();
  await expect(page.getByText(`Essai de basket ${id}`, { exact: true })).toBeVisible();
  await expect(page.getByText(`Essai football ${id}`)).toHaveCount(0);
});

test("partager, modifier, épingler, limiter les commentaires", async ({ page }) => {
  const [awa, issa] = await Promise.all([createMember("awa"), createMember("issa")]);
  const [original, edited] = [`Original ${randomUUID()}`, `Corrigé ${randomUUID()}`];
  const id = await createPost(awa, original);
  await createPost(awa, `Plus récente ${randomUUID()}`);

  await signIn(page, issa);
  await page.goto(`/publication/${id}`);
  await page.getByRole("button", { name: "Partager" }).click();
  await expect(page.getByRole("link", { name: "Envoyer par WhatsApp" })).toHaveAttribute("href", new RegExp(encodeURIComponent(`/publication/${id}`)));
  await page.getByRole("link", { name: "Partager dans mon fil" }).click();
  await expect(page.getByText(original)).toBeVisible();
  await page.getByLabel("Votre publication").fill("Mon avis dessus");
  await page.getByRole("button", { name: "Publier" }).click();
  await expect(page).toHaveURL(/\/fil/);
  const share = page.getByRole("article").filter({ hasText: "Mon avis dessus" }).filter({ hasText: original });
  await expect(share).toHaveCount(1);
  await expect(share.getByRole("link", { name: "Booster la publication" })).toHaveCount(0);
  // Le partage d'une publication écrite par quelqu'un d'autre ne se booste pas.
  await share.getByRole("button", { name: "Options" }).click();
  await expect(share.getByRole("link", { name: "Modifier la publication" })).toBeVisible();
  await expect(share.getByRole("link", { name: "Booster la publication" })).toHaveCount(0);
  await page.goto(`/publication/${id}/modifier`);
  await expect(page.getByLabel("Votre publication")).toHaveCount(0);

  await page.context().clearCookies();
  await signIn(page, awa);
  await page.goto("/notifications");
  await expect(page.getByText("a partagé votre publication.")).toBeVisible();
  await page.goto(`/publication/${id}`);
  await expect(page.getByTestId("shares-count")).toHaveText("1");
  await page.getByRole("article").getByRole("button", { name: "Options" }).click();
  await page.getByRole("link", { name: "Modifier la publication" }).click();
  await page.getByLabel("Votre publication").fill(edited);
  await page.getByLabel("Qui peut commenter ?").selectOption("Personne");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("article")).toContainText(edited);
  await expect(page.getByRole("article")).toContainText("Modifiée");
  await page.getByRole("article").getByRole("button", { name: "Options" }).click();
  await page.getByRole("button", { name: "Épingler sur mon profil" }).click();
  await expect(page.getByText("Épinglée en haut de votre profil.")).toBeVisible();
  await page.goto(`/u/${awa.username}`);
  await expect(page.getByRole("article").first()).toContainText(edited);
  await expect(page.getByRole("article").first()).toContainText("Épinglée");
  await expect(page.getByRole("article")).toHaveCount(2);

  await page.context().clearCookies();
  await signIn(page, issa);
  await page.goto(`/publication/${id}`);
  await expect(page.getByText("L'auteur a fermé les commentaires.")).toBeVisible();
  await expect(page.getByLabel("Votre commentaire")).toHaveCount(0);
});

test("réglages gardés dans la base, d'un appareil à l'autre", async ({ page }) => {
  const awa = await createMember("awa");
  await signIn(page, awa);
  await page.goto("/publier");
  await page.getByLabel("Votre publication").fill("Avec une photo");
  await page.getByLabel("Ajouter des photos").setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: png });
  await page.getByRole("button", { name: "Publier" }).click();
  await expect(page).toHaveURL(/\/fil/);
  await page.goto("/parametres/donnees");
  await page.getByRole("switch", { name: /Économiseur/ }).click();
  await expect(page.getByRole("switch", { name: /Économiseur/ })).toBeChecked();
  await page.goto("/parametres/affichage");
  await page.getByRole("button", { name: "Très grande" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-text", "tres-grand");
  await page.getByRole("switch", { name: /Contraste/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-contrast", "fort");
  await page.goto("/parametres/publications");
  await page.getByLabel("Qui peut commenter ?").selectOption("Mes abonnés");
  await expect(page.getByLabel("Qui peut commenter ?")).toBeEnabled();

  // Un autre appareil : tout est là, et il peut déconnecter le premier.
  const phone = await page.context().browser()!.newContext({ userAgent: "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36" });
  const second = await phone.newPage();
  await signIn(second, awa);
  await expect(second.locator("html")).toHaveAttribute("data-text", "tres-grand");
  await second.goto("/publier");
  await expect(second.getByLabel("Qui peut commenter ?")).toHaveValue("followers");
  await second.goto(`/u/${awa.username}`);
  await expect(second.getByAltText(/Photo de/)).toHaveCount(0);
  await second.getByRole("button", { name: "Voir la photo" }).click();
  await expect(second.getByAltText(/Photo de/)).toBeVisible();
  await second.goto("/parametres/compte");
  const devices = second.getByRole("main").getByRole("listitem");
  await expect(devices).toHaveCount(3); // le compte de test ouvre aussi une session par l'API
  await expect(devices.filter({ hasText: "Cet appareil" })).toContainText("Chrome sur Android");
  await second.getByRole("button", { name: "Déconnecter tous les autres appareils" }).click();
  await expect(devices).toHaveCount(1);

  await second.getByRole("button", { name: "Changer mon mot de passe" }).click();
  await second.getByLabel("Mot de passe actuel").fill("mauvais");
  await second.getByLabel("Nouveau mot de passe").fill("Encore-une-phrase-2026");
  await second.getByRole("button", { name: "Changer le mot de passe" }).click();
  await expect(second.getByText("Mot de passe incorrect.")).toBeVisible();
  await second.getByLabel("Mot de passe actuel").fill(PASSWORD);
  await second.getByLabel("Nouveau mot de passe").fill("Encore-une-phrase-2026");
  await second.getByRole("button", { name: "Changer le mot de passe" }).click();
  await expect(second.getByText("Mot de passe changé.")).toBeVisible();
  await phone.clearCookies();
  await signIn(second, awa, "Encore-une-phrase-2026");
  await phone.close();
});

test("modifier les photos d'une publication", async ({ page }) => {
  const awa = await createMember("awa");
  await signIn(page, awa);
  const file = (name: string) => ({ name, mimeType: "image/png", buffer: png });
  await page.goto("/publier");
  await page.getByLabel("Ajouter des photos").setInputFiles([file("un.png"), file("deux.png")]);
  await page.getByLabel("Description de la photo 1").fill("Première");
  await page.getByLabel("Description de la photo 2").fill("Deuxième");
  await page.getByRole("button", { name: "Publier" }).click();
  await expect(page).toHaveURL(/\/fil/);
  const { data } = await admin.from("posts").select("id,media:post_media(path,position)").eq("author_id", awa.id).single();
  const first = (data as unknown as { media: { path: string; position: number }[] }).media.find((m) => m.position === 0)!.path;

  await page.goto(`/publication/${data!.id}/modifier`);
  await expect(page.getByLabel("Description de la photo 1")).toHaveValue("Première");
  await page.getByRole("button", { name: "Retirer la photo 1" }).click();
  await expect(page.getByLabel("Description de la photo 1")).toHaveValue("Deuxième");
  await page.getByLabel("Ajouter des photos").setInputFiles(["a", "b", "c", "d"].map((n) => file(`${n}.png`)));
  await expect(page.getByText("4 photos maximum : les suivantes n'ont pas été ajoutées.")).toBeVisible();
  await page.getByRole("button", { name: "Retirer la photo 4" }).click();
  await page.getByRole("button", { name: "Retirer la photo 3" }).click();
  await page.getByLabel("Description de la photo 2").fill("Nouvelle");
  await page.getByRole("button", { name: "Enregistrer" }).click();

  const post = page.getByRole("article");
  await expect(post.getByRole("img", { name: "Nouvelle" })).toBeVisible();
  await expect(post.getByRole("img", { name: "Deuxième" })).toBeVisible();
  await expect(post.getByRole("img", { name: "Première" })).toHaveCount(0);
  await expect(post).toContainText("Modifiée");
  // Le fichier retiré est vraiment effacé.
  await expect.poll(async () => (await admin.storage.from("post-media").download(first)).error).not.toBeNull();
});
