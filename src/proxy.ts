import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isConfigured, STORE_COOKIE, SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";

const PUBLIC_PATHS = [
  "/",
  "/connexion",
  "/inscription",
  "/mot-de-passe-oublie",
  "/auth/confirm",
  "/conditions",
  "/confidentialite",
  "/regles",
  "/aide",
  "/installer",
  "/supprimer-mon-compte",
  "/protection-des-enfants",
];
const GUEST_ONLY = ["/", "/connexion", "/inscription"];

const dev = process.env.NODE_ENV === "development";
const CAPTCHA = "https://challenges.cloudflare.com";

/**
 * Liste blanche de ce que le navigateur a le droit de charger. Le code « nonce » change
 * à chaque page : un script injecté par un pirate ne le connaît pas et ne s'exécute pas.
 */
const policy = (nonce: string) =>
  [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "worker-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' blob: data: ${SUPABASE_URL}`,
    `media-src 'self' blob: ${SUPABASE_URL}`,
    "font-src 'self'",
    `connect-src 'self' ${SUPABASE_URL}${dev ? " ws:" : ""}`,
    `frame-src ${CAPTCHA}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

/** Next.js lit le « nonce » dans la demande et le pose sur ses propres scripts. */
export async function proxy(request: NextRequest) {
  const csp = policy(btoa(crypto.randomUUID()));
  request.headers.set("Content-Security-Policy", csp);
  // L'application Play Store s'ouvre sur « /?app=play » ; on s'en souvient pour les pages suivantes.
  const store = request.nextUrl.searchParams.get("app") === "play";
  if (store) request.cookies.set(STORE_COOKIE, "play");
  const response = await route(request);
  if (store) response.cookies.set(STORE_COOKIE, "play", { httpOnly: true, secure: !dev, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

/**
 * S'exécute avant chaque page : renouvelle la session et oriente le visiteur.
 * Ce n'est qu'un confort de navigation ; la vraie protection est dans la base.
 */
async function route(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (!isConfigured) {
    return pathname === "/" || pathname === "/configuration"
      ? NextResponse.next({ request })
      : NextResponse.redirect(new URL("/configuration", request.url));
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    // Le vrai navigateur du membre, pour la liste « Appareils connectés ».
    global: { headers: { "User-Agent": request.headers.get("user-agent") ?? "" } },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (items, headers) => {
        items.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        items.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims);

  const redirectTo = (path: string) => {
    const redirect = NextResponse.redirect(new URL(path, request.url));
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  };

  if (!signedIn && !PUBLIC_PATHS.includes(pathname)) {
    return redirectTo(`/connexion?suite=${encodeURIComponent(pathname)}`);
  }
  if (signedIn && GUEST_ONLY.includes(pathname) && request.method === "GET") return redirectTo("/fil");
  return response;
}

export const config = {
  matcher: ["/((?!_next/|icons/|sw.js|manifest.webmanifest|favicon.ico|icon|apple-icon|robots.txt|sitemap.xml).*)"],
};
