import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAuthenticated } from "@/lib/auth";
import { readImageFile } from "@/lib/storage";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const type = request.nextUrl.searchParams.get("type");
    const voucherId = request.nextUrl.searchParams.get("voucherId");

    if (type !== "voucher" && type !== "receipt" && type !== "document") {
      return NextResponse.json(
        {
          error:
            "Parâmetro 'type' deve ser 'voucher', 'receipt' ou 'document'.",
        },
        { status: 400 }
      );
    }

    const registration = await prisma.registration.findUnique({
      where: { id },
      select: {
        code: true,
        voucherImagePath: true,
        documentImagePath: true,
        vouchers: {
          orderBy: { createdAt: "asc" },
          select: { id: true, imagePath: true, receiptImagePath: true },
        },
      },
    });

    if (!registration) {
      return NextResponse.json(
        { error: "Cadastro não encontrado." },
        { status: 404 }
      );
    }

    let targetPath: string | null = null;
    if (type === "document") {
      targetPath = registration.documentImagePath;
    } else if (type === "receipt") {
      if (voucherId) {
        targetPath =
          registration.vouchers.find((v) => v.id === voucherId)
            ?.receiptImagePath ?? null;
      } else {
        targetPath = registration.vouchers[0]?.receiptImagePath ?? null;
      }
    } else if (voucherId) {
      targetPath =
        registration.vouchers.find((v) => v.id === voucherId)?.imagePath ?? null;
    } else {
      targetPath =
        registration.vouchers[0]?.imagePath ?? registration.voucherImagePath;
    }

    if (!targetPath) {
      return NextResponse.json(
        { error: "Imagem não encontrada." },
        { status: 404 }
      );
    }

    const file = await readImageFile(targetPath);
    if (!file) {
      return NextResponse.json(
        { error: "Arquivo de imagem não encontrado no servidor." },
        { status: 404 }
      );
    }

    const ext =
      file.mime === "image/png"
        ? "png"
        : file.mime === "image/webp"
          ? "webp"
          : "jpg";

    return new NextResponse(new Uint8Array(file.buffer), {
      status: 200,
      headers: {
        "Content-Type": file.mime,
        "Cache-Control": "private, no-store",
        "Content-Disposition": `inline; filename="${registration.code}-${type}.${ext}"`,
      },
    });
  } catch (error) {
    console.error("GET /api/registrations/[id]/image error:", error);
    return NextResponse.json(
      { error: "Erro ao carregar imagem." },
      { status: 500 }
    );
  }
}
