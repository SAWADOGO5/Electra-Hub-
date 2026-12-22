import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isConfigured, SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";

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
];
const GUEST_ONLY = ["/", "/connexion", "/inscription"];

/**
 * S'exécute avant chaque page : renouvelle la session et oriente le visiteur.
 * Ce n'est qu'un confort de navigation ; la vraie protection est dans la base.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (!isConfigured) {
    return pathname === "/" || pathname === "/configuration"
      ? NextResponse.next()
      : NextResponse.redirect(new URL("/configuration", request.url));
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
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
  matcher: ["/((?!_next/|icons/|sw.js|manifest.webmanifest|favicon.ico|icon|apple-icon|robots.txt).*)"],
};
