import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isValidCpf, normalizeCpf } from "@/lib/validation";

export async function GET(request: NextRequest) {
  const rawCpf = request.nextUrl.searchParams.get("cpf") ?? "";
  const cpf = normalizeCpf(rawCpf);

  if (!isValidCpf(cpf)) {
    return NextResponse.json(
      { valid: false, exists: false },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const existing = await prisma.registration.findUnique({
      where: { cpf },
      select: { id: true },
    });

    return NextResponse.json(
      { valid: true, exists: Boolean(existing) },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("GET /api/registrations/check-cpf error:", error);
    return NextResponse.json(
      { error: "Erro ao verificar CPF." },
      { status: 500 }
    );
  }
}
