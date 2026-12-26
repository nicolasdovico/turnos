import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "../middleware";

describe("Next.js Subdomain Multi-tenant Middleware", () => {
  it("rewrites root path on main domain to /portal", () => {
    const request = new NextRequest("http://localhost:3000/", {
      headers: {
        host: "localhost:3000",
      },
    });

    const response = middleware(request);
    expect(response.headers.get("x-middleware-rewrite")).toBe("http://localhost:3000/portal");
  });

  it("allows direct requests to main domain standalone routes (/registro-club, /login, /registro) without rewriting", () => {
    const reqClub = new NextRequest("http://localhost:3000/registro-club", {
      headers: { host: "localhost:3000" },
    });
    expect(middleware(reqClub).headers.get("x-middleware-rewrite")).toBeNull();

    const reqLogin = new NextRequest("http://localhost:3000/login", {
      headers: { host: "localhost:3000" },
    });
    expect(middleware(reqLogin).headers.get("x-middleware-rewrite")).toBeNull();

    const reqRegister = new NextRequest("http://localhost:3000/registro", {
      headers: { host: "localhost:3000" },
    });
    expect(middleware(reqRegister).headers.get("x-middleware-rewrite")).toBeNull();
  });

  it("redirects global platform routes from a subdomain back to the main domain", () => {
    const request = new NextRequest("http://padelpro.localhost:3000/registro", {
      headers: {
        host: "padelpro.localhost:3000",
      },
    });

    const response = middleware(request);
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost:3000/registro");

    const reqClub = new NextRequest("http://padelpro.localhost:3000/registro-club", {
      headers: {
        host: "padelpro.localhost:3000",
      },
    });
    const resClub = middleware(reqClub);
    expect(resClub.status).toBe(307);
    expect(resClub.headers.get("location")).toBe("http://localhost:3000/registro-club");

    const reqSplit = new NextRequest("http://padelpro.localhost:3000/split-pagos/token-123", {
      headers: { host: "padelpro.localhost:3000" },
    });
    const resSplit = middleware(reqSplit);
    expect(resSplit.status).toBe(200);
    expect(resSplit.headers.get("x-middleware-rewrite")).toBe("http://padelpro.localhost:3000/tenants/padelpro/split-pagos/token-123");
  });

  it("allows direct requests to /portal without rewriting", () => {
    const request = new NextRequest("http://localhost:3000/portal", {
      headers: {
        host: "localhost:3000",
      },
    });

    const response = middleware(request);
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
  });

  it("rewrites subdomain on localhost (e.g. padelpro.localhost:3000) to /tenants/padelpro", () => {
    const request = new NextRequest("http://padelpro.localhost:3000/", {
      headers: {
        host: "padelpro.localhost:3000",
      },
    });

    const response = middleware(request);
    expect(response.headers.get("x-middleware-rewrite")).toBe("http://padelpro.localhost:3000/tenants/padelpro");
    expect(response.headers.get("x-tenant")).toBe("padelpro");
  });

  it("rewrites subdomain on production domain (e.g. club-central.turnos.com/turnos) to /tenants/club-central/turnos", () => {
    const request = new NextRequest("http://club-central.turnos.com/turnos", {
      headers: {
        host: "club-central.turnos.com",
      },
    });

    const response = middleware(request);
    expect(response.headers.get("x-middleware-rewrite")).toBe(
      "http://club-central.turnos.com/tenants/club-central/turnos"
    );
    expect(response.headers.get("x-tenant")).toBe("club-central");
  });

  it("rewrites jugar subdomain on localhost (jugar.localhost:3000) to /jugar", () => {
    const request = new NextRequest("http://jugar.localhost:3000/", {
      headers: {
        host: "jugar.localhost:3000",
      },
    });

    const response = middleware(request);
    expect(response.headers.get("x-middleware-rewrite")).toBe("http://jugar.localhost:3000/jugar");
    expect(response.headers.get("x-tenant")).toBe("jugar");
  });

  it("rewrites jugar subdomain on production (jugar.turnos.com) to /jugar", () => {
    const request = new NextRequest("http://jugar.turnos.com/", {
      headers: {
        host: "jugar.turnos.com",
      },
    });

    const response = middleware(request);
    expect(response.headers.get("x-middleware-rewrite")).toBe("http://jugar.turnos.com/jugar");
    expect(response.headers.get("x-tenant")).toBe("jugar");
  });

  it("allows direct requests to /jugar on main domain without rewriting", () => {
    const request = new NextRequest("http://localhost:3000/jugar", {
      headers: {
        host: "localhost:3000",
      },
    });

    const response = middleware(request);
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
  });
});
