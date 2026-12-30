import { type NextRequest, NextResponse } from "next/server";

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function extractHostname(hostHeader: string): string | null {
  const trimmed = hostHeader.trim().toLowerCase();
  if (!trimmed) return null;

  if (trimmed.startsWith("[")) {
    const closing = trimmed.indexOf("]");
    if (closing === -1) return null;
    const rest = trimmed.slice(closing + 1);
    if (rest && !/^:\d+$/.test(rest)) return null;
    return trimmed.slice(0, closing + 1);
  }

  const colon = trimmed.indexOf(":");
  if (colon !== -1) {
    const port = trimmed.slice(colon + 1);
    if (!/^\d+$/.test(port)) return null;
    return trimmed.slice(0, colon);
  }

  return trimmed;
}

function isAllowedHost(hostHeader: string): boolean {
  const hostname = extractHostname(hostHeader);
  if (!hostname) return false;
  if (LOOPBACK_HOSTS.has(hostname)) return true;

  const extra = process.env.MAILSHOT_STUDIO_ALLOWED_HOSTS;
  if (!extra) return false;

  const normalizedRaw = hostHeader.trim().toLowerCase();
  for (const entry of extra.split(",")) {
    const candidate = entry.trim().toLowerCase();
    if (!candidate) continue;
    if (candidate === normalizedRaw || candidate === hostname) {
      return true;
    }
    const candidateHostname = extractHostname(candidate);
    if (candidateHostname && candidateHostname === hostname) {
      return true;
    }
  }

  return false;
}

function isLocalMode(): boolean {
  const mode = (process.env.STUDIO_MODE ?? "").trim().toLowerCase();
  return mode !== "hosted" && mode !== "cloud";
}

export function proxy(request: NextRequest) {
  if (!isLocalMode()) {
    return NextResponse.next();
  }

  const rawHost = request.headers.get("host");
  if (!rawHost || !isAllowedHost(rawHost)) {
    return NextResponse.json(
      {
        title: "Forbidden",
        error: "Host header is not allowed.",
      },
      { status: 403 },
    );
  }

  const isMutatingApi =
    request.nextUrl.pathname.startsWith("/api/") &&
    MUTATING_METHODS.has(request.method.toUpperCase());

  if (isMutatingApi) {
    const secFetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
    if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
      return NextResponse.json(
        {
          title: "Forbidden",
          error: "Cross-site requests are not allowed.",
        },
        { status: 403 },
      );
    }

    const origin = request.headers.get("origin")?.trim();
    if (origin) {
      let originUrl: URL;
      try {
        originUrl = new URL(origin);
      } catch {
        return NextResponse.json(
          {
            title: "Forbidden",
            error: "Invalid Origin header.",
          },
          { status: 403 },
        );
      }

      if (originUrl.host.toLowerCase() !== rawHost.trim().toLowerCase()) {
        return NextResponse.json(
          {
            title: "Forbidden",
            error: "Cross-origin requests are not allowed.",
          },
          { status: 403 },
        );
      }
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
