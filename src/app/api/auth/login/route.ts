import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  authenticatePassword,
  createSessionToken,
} from "@/lib/auth";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const password = typeof body?.password === "string" ? body.password : "";

    const role = authenticatePassword(password);
    if (!role) {
      return NextResponse.json(
        { error: "Senha incorreta." },
        { status: 401 }
      );
    }

    const token = createSessionToken(role);
    const response = NextResponse.json({ ok: true, role });
    response.cookies.set(ADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 12,
    });

    return response;
  } catch {
    return NextResponse.json(
      { error: "Erro ao realizar login." },
      { status: 400 }
    );
  }
}
