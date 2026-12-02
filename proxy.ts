import { NextResponse, type NextRequest } from "next/server";

// The console holds personal data and can place calls, so it sits behind one shared password.
// Public on purpose: the web Front Door, its profile endpoint, and signed webhooks.
// shortcut: one shared password. Upgrade to per-officer sign-in (Supabase Auth) before real data.
export function proxy(req: NextRequest) {
  const password = process.env.DASHBOARD_PASSWORD;
  if (!password) {
    if (process.env.NODE_ENV !== "production") return NextResponse.next();
    return new NextResponse("Set DASHBOARD_PASSWORD to open the console.", { status: 503 });
  }
  const [scheme, encoded] = (req.headers.get("authorization") ?? "").split(" ");
  if (scheme === "Basic" && atob(encoded ?? "").split(":").slice(1).join(":") === password) return NextResponse.next();
  return new NextResponse("Sign in", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="Front Door Outreach"' } });
}

export const config = {
  matcher: ["/((?!api/webhooks|api/frontdoor|frontdoor.html|parishes.geojson|venues.json|maplibre-gl-worker.mjs|_next/static|_next/image|favicon.ico).*)"],
};
