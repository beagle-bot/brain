import { NextResponse } from "next/server";

const COOKIE_NAME = "brain_access";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 90; // 90 天

function encodeKey(key: string) {
  return Buffer.from(`brain:${key}`).toString("base64");
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { key?: string };
  const expected = process.env.BRAIN_ACCESS_KEY ?? "";

  if (!expected) {
    return NextResponse.json({ ok: true, note: "no key configured" });
  }

  if (!body.key || body.key !== expected) {
    return NextResponse.json({ ok: false, error: "口令不正确" }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(COOKIE_NAME, encodeKey(expected), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: COOKIE_MAX_AGE,
    path: "/"
  });
  return response;
}
