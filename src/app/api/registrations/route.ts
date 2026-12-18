import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isAuthenticated } from "@/lib/auth";
import {
  PaymentMethodValue,
  SECTOR_VALUES,
  STATUS_VALUES,
  SectorValue,
  RegistrationStatusValue,
} from "@/lib/constants";
import {
  createRegistrationSchema,
  formatCpfInput,
  generateRegistrationCode,
  maskCpf,
} from "@/lib/validation";
import { deleteImageFile, saveImageDataUrl } from "@/lib/storage";

export function buildRegistrationWhere(params: {
  q?: string | null;
  status?: string | null;
  sector?: string | null;
}): Prisma.RegistrationWhereInput {
  const where: Prisma.RegistrationWhereInput = {};
  const q = params.q?.trim();
  const status = params.status?.trim();
  const sector = params.sector?.trim();

  if (status && (STATUS_VALUES as readonly string[]).includes(status)) {
    where.status = status as RegistrationStatusValue;
  }
  if (sector && (SECTOR_VALUES as readonly string[]).includes(sector)) {
    where.vouchers = {
      some: { sector: sector as SectorValue },
    };
  }

  if (q) {
    const digits = q.replace(/\D/g, "");
    const orFilters: Prisma.RegistrationWhereInput[] = [
      { code: { contains: q, mode: "insensitive" } },
      { fullName: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      { addressCity: { contains: q, mode: "insensitive" } },
      { addressNeighborhood: { contains: q, mode: "insensitive" } },
      { reviewNotes: { contains: q, mode: "insensitive" } },
      {
        vouchers: {
          some: {
            OR: [
              { storeName: { contains: q, mode: "insensitive" } },
              { street: { contains: q, mode: "insensitive" } },
              { boxNumber: { contains: q, mode: "insensitive" } },
            ],
          },
        },
      },
    ];
    if (digits.length >= 3) {
      orFilters.push({ cpf: { contains: digits } });
      orFilters.push({ phone: { contains: digits } });
    }
    where.OR = orFilters;
  }

  return where;
}

export async function GET(request: NextRequest) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const sp = request.nextUrl.searchParams;
    const where = buildRegistrationWhere({
      q: sp.get("q"),
      status: sp.get("status"),
      sector: sp.get("sector"),
    });

    const rows = await prisma.registration.findMany({
      where,
      include: {
        vouchers: {
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 500,
    });

    const registrations = rows.map((r) => ({
      id: r.id,
      code: r.code,
      fullName: r.fullName,
      cpf: /^\d{11}$/.test(r.cpf) ? formatCpfInput(r.cpf) : r.cpf,
      cpfDigits: r.cpf,
      phone: r.phone,
      email: r.email,
      addressStreet: r.addressStreet,
      addressNumber: r.addressNumber,
      addressComplement: r.addressComplement,
      addressNeighborhood: r.addressNeighborhood,
      addressCity: r.addressCity,
      totalValueCents: r.totalValueCents,
      lgpdAccepted: r.lgpdAccepted,
      lgpdAcceptedAt: r.lgpdAcceptedAt.toISOString(),
      status: r.status,
      reviewNotes: r.reviewNotes,
      reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
      giftDeliveredAt: r.giftDeliveredAt
        ? r.giftDeliveredAt.toISOString()
        : null,
      createdAt: r.createdAt.toISOString(),
      hasDocumentImage: Boolean(r.documentImagePath),
      vouchers: r.vouchers.map((v) => ({
        id: v.id,
        valueCents: v.valueCents,
        storeName: v.storeName,
        sector: v.sector,
        street: v.street,
        boxNumber: v.boxNumber,
        purchaseDate: v.purchaseDate
          ? v.purchaseDate.toISOString().slice(0, 10)
          : null,
        paymentMethod: v.paymentMethod,
        hasImage: Boolean(v.imagePath),
        hasReceiptImage: Boolean(v.receiptImagePath),
      })),
    }));

    return NextResponse.json({ registrations });
  } catch (error) {
    console.error("GET /api/registrations error:", error);
    return NextResponse.json(
      { error: "Erro ao listar cadastros." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Requisição inválida." },
      { status: 400 }
    );
  }

  const parsed = createRegistrationSchema.safeParse(body);
  if (!parsed.success) {
    const firstError =
      parsed.error.issues[0]?.message || "Dados de cadastro inválidos.";
    return NextResponse.json({ error: firstError }, { status: 400 });
  }

  const savedFiles: string[] = [];

  try {
    const existingCpf = await prisma.registration.findUnique({
      where: { cpf: parsed.data.cpf },
      select: { id: true },
    });
    if (existingCpf) {
      return NextResponse.json(
        {
          error:
            "Este CPF já realizou cadastro na Campanha de Natal. É permitida apenas 1 participação por CPF.",
        },
        { status: 409 }
      );
    }

    let code = generateRegistrationCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      const exists = await prisma.registration.findUnique({
        where: { code },
        select: { id: true },
      });
      if (!exists) break;
      code = generateRegistrationCode();
    }

    const voucherRecords: {
      imagePath: string;
      receiptImagePath: string | null;
      paymentMethod: PaymentMethodValue;
      valueCents: number;
      storeName: string;
      sector: SectorValue;
      street: string;
      boxNumber: string;
      purchaseDate: Date;
    }[] = [];
    let documentImagePath = "";

    try {
      for (const voucher of parsed.data.vouchers) {
        let imgPath = "";
        if (voucher.image) {
          imgPath = await saveImageDataUrl(voucher.image, code, "voucher");
          savedFiles.push(imgPath);
        }
        let receiptImagePath: string | null = null;
        if (voucher.receiptImage) {
          receiptImagePath = await saveImageDataUrl(
            voucher.receiptImage,
            code,
            "receipt"
          );
          savedFiles.push(receiptImagePath);
        }
        voucherRecords.push({
          imagePath: imgPath,
          receiptImagePath,
          paymentMethod: voucher.paymentMethod,
          valueCents: voucher.valueCents,
          storeName: voucher.storeName,
          sector: voucher.sector,
          street: voucher.street,
          boxNumber: voucher.boxNumber,
          purchaseDate: new Date(`${voucher.purchaseDate}T12:00:00.000Z`),
        });
      }

      if (parsed.data.documentImage) {
        documentImagePath = await saveImageDataUrl(
          parsed.data.documentImage,
          code,
          "document"
        );
        savedFiles.push(documentImagePath);
      }
    } catch (imgError) {
      await Promise.all(savedFiles.map((f) => deleteImageFile(f)));
      const msg =
        imgError instanceof Error && imgError.message === "IMAGE_TOO_LARGE"
          ? "Cada foto deve ter no máximo 5 MB."
          : "Formato de imagem inválido. Utilize JPG, PNG ou WebP.";
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    const totalValueCents = voucherRecords.reduce(
      (sum, v) => sum + v.valueCents,
      0
    );

    const created = await prisma.registration.create({
      data: {
        code,
        fullName: parsed.data.fullName,
        cpf: parsed.data.cpf,
        phone: parsed.data.phone,
        email: parsed.data.email,
        addressStreet: parsed.data.addressStreet,
        addressNumber: parsed.data.addressNumber,
        addressComplement: parsed.data.addressComplement ?? null,
        addressNeighborhood: parsed.data.addressNeighborhood,
        addressCity: parsed.data.addressCity,
        totalValueCents,
        voucherImagePath:
          voucherRecords.find((v) => v.imagePath)?.imagePath ?? null,
        documentImagePath,
        lgpdAccepted: true,
        lgpdAcceptedAt: new Date(),
        status: "PENDENTE",
        vouchers: {
          create: voucherRecords,
        },
      },
      include: {
        vouchers: { select: { id: true } },
      },
    });

    return NextResponse.json(
      {
        registration: {
          id: created.id,
          code: created.code,
          fullName: created.fullName,
          cpfMasked: maskCpf(created.cpf),
          totalValueCents: created.totalValueCents,
          vouchersCount: created.vouchers.length,
          status: created.status,
          createdAt: created.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    await Promise.all(savedFiles.map((f) => deleteImageFile(f)));
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        {
          error:
            "Este CPF já realizou cadastro na Campanha de Natal. É permitida apenas 1 participação por CPF.",
        },
        { status: 409 }
      );
    }
    console.error("POST /api/registrations error:", error);
    return NextResponse.json(
      { error: "Não foi possível concluir o cadastro. Tente novamente." },
      { status: 500 }
    );
  }
}
