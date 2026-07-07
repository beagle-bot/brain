import { NextResponse, type NextRequest } from "next/server";

const COOKIE_NAME = "brain_access";

/** 简单混淆：cookie 存 key 的 base64，避免明文；单用户场景足够（edge runtime 用 btoa） */
function encodeKey(key: string) {
  return btoa(`brain:${key}`);
}

function isAuthorized(request: NextRequest) {
  const key = process.env.BRAIN_ACCESS_KEY ?? "";
  if (!key) return true; // 未配置口令时不拦截（本地开发便利）
  const cookie = request.cookies.get(COOKIE_NAME)?.value;
  return cookie === encodeKey(key);
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 口令页与验证接口放行
  if (pathname === "/unlock" || pathname === "/api/unlock") {
    return NextResponse.next();
  }

  if (isAuthorized(request)) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const url = request.nextUrl.clone();
  url.pathname = "/unlock";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icons|manifest.json).*)"]
};
