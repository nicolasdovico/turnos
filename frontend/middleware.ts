import { NextRequest, NextResponse } from "next/server";

export const config = {
  matcher: [
    /*
     * Match all request paths except for:
     * - api (API routes)
     * - storage (uploaded user/club assets)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico, sitemap.xml, robots.txt
     * - static files with extensions (.png, .jpg, .svg, .css, .js, etc.)
     */
    "/((?!api|storage|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|[\\w-]+\\.\\w+).*)",
  ],
};

export function middleware(req: NextRequest) {
  const url = req.nextUrl;
  const hostname = req.headers.get("host") || "localhost:3000";
  const cleanHostname = hostname.split(":")[0].toLowerCase();
  const port = hostname.includes(":") ? `:${hostname.split(":")[1]}` : "";
  const pathname = url.pathname;

  // List of main domains for the general marketplace / SaaS portal
  const rootDomains = [
    "localhost",
    "127.0.0.1",
    "0.0.0.0",
    "turnosflow.com",
    "www.turnosflow.com",
    "app.turnosflow.com",
    "turnos.com",
    "www.turnos.com",
    "app.turnos.com",
  ];

  // Any raw IPv4 or IPv6 access is treated as main domain portal
  const isIpAddress = /^(\d{1,3}\.){3}\d{1,3}$/.test(cleanHostname) || cleanHostname === "::1" || cleanHostname.includes(":");
  const isMainDomain = rootDomains.includes(cleanHostname) || isIpAddress;

  // 1. If on main domain
  if (isMainDomain) {
    // If accessing tenant path directly on main domain (e.g. turnosflow.com/tenants/padelpro),
    // redirect 301 to official tenant subdomain (e.g. padelpro.turnosflow.com/).
    // Skip redirect for raw IP addresses (LAN/mobile testing) so /tenants/{slug} works directly.
    if (!isIpAddress && pathname.startsWith("/tenants/")) {
      const parts = pathname.split("/").filter(Boolean); // ['tenants', 'subdomain', ...]
      if (parts.length >= 2) {
        const tenantSlug = parts[1];
        const restPath = parts.slice(2).join("/");
        const targetSubdomainHost = `${tenantSlug}.${cleanHostname}${port}`;
        const newUrl = `${url.protocol}//${targetSubdomainHost}/${restPath}${url.search}`;
        return NextResponse.redirect(new URL(newUrl), 301);
      }
    }

    // If accessing /portal directly on main domain, redirect 301 to root "/"
    if (pathname === "/portal") {
      return NextResponse.redirect(new URL(`/${url.search}`, req.url), 301);
    }

    // If accessing root "/", rewrite to "/portal"
    if (pathname === "/") {
      return NextResponse.rewrite(new URL("/portal", req.url));
    }
    // Main domain routes (/registro-club, /planes, /login, /registro, etc.) pass through directly
    return NextResponse.next();
  }

  // 2. Global platform routes accessed from a subdomain should redirect to main domain
  const globalRoutes = [
    "/registro-club",
    "/planes",
    "/registro",
    "/login",
    "/portal",
    "/verificar-email",
    "/jugar",
    "/split-pagos",
  ];

  if (globalRoutes.some((route) => pathname === route || pathname.startsWith(`${route}/`))) {
    let mainHost = "localhost";
    if (cleanHostname.endsWith(".turnosflow.com")) {
      mainHost = "turnosflow.com";
    } else if (cleanHostname.endsWith(".turnos.com")) {
      mainHost = "turnos.com";
    }
    const redirectUrl = `${url.protocol}//${mainHost}${port}${pathname}${url.search}`;
    return NextResponse.redirect(new URL(redirectUrl));
  }

  // 3. Extract tenant identifier (subdomain or custom domain)
  let tenantIdentifier = cleanHostname;
  if (cleanHostname.endsWith(".localhost")) {
    tenantIdentifier = cleanHostname.replace(".localhost", "");
  } else if (cleanHostname.endsWith(".turnosflow.com")) {
    tenantIdentifier = cleanHostname.replace(".turnosflow.com", "");
  } else if (cleanHostname.endsWith(".turnos.com")) {
    tenantIdentifier = cleanHostname.replace(".turnos.com", "");
  } else if (/\.(\d{1,3}\.){3}\d{1,3}\.(nip|sslip)\.io$/.test(cleanHostname)) {
    tenantIdentifier = cleanHostname.replace(/\.(\d{1,3}\.){3}\d{1,3}\.(nip|sslip)\.io$/, "");
  }

  // Special player marketplace subdomain (jugar.turnos.com or jugar.localhost)
  if (tenantIdentifier === "jugar") {
    const targetPath = `/jugar${pathname === "/" ? "" : pathname}`;
    const response = NextResponse.rewrite(new URL(targetPath, req.url));
    response.headers.set("x-tenant", "jugar");
    return response;
  }

  // If request already points to /tenants/[tenantIdentifier], continue
  if (pathname.startsWith(`/tenants/${tenantIdentifier}`)) {
    return NextResponse.next();
  }

  // Rewrite subdomains and custom domains to /tenants/[subdomain]
  const targetPath = `/tenants/${tenantIdentifier}${pathname === "/" ? "" : pathname}`;
  const response = NextResponse.rewrite(new URL(targetPath, req.url));
  response.headers.set("x-tenant", tenantIdentifier);

  return response;
}
