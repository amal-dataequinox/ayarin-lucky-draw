import { NextResponse, type NextRequest } from "next/server";

/** Global API preflights; authentication and mutation checks remain in each route. */
export function proxy(request: NextRequest) {
  if (request.method !== "OPTIONS") return NextResponse.next();
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods":
        "GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS",
      "Access-Control-Allow-Headers":
        request.headers.get("access-control-request-headers") ||
        "Authorization, Content-Type, Idempotency-Key",
      "Access-Control-Max-Age": "600",
      Vary: "Access-Control-Request-Headers",
    },
  });
}
export const config = { matcher: "/api/:path*" };
