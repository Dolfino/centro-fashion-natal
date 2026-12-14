import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionRole } from "@/lib/auth";
import { GIFT_STOCK_DEFAULT_ID } from "@/lib/constants";
import { buildCampaignAnalytics } from "@/lib/analytics";

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function addDaysIso(dateIso: string, days: number): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export async function GET(request: NextRequest) {
  const role = await getSessionRole();
  if (!role) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  if (role !== "admin") {
    return NextResponse.json(
      { error: "Acesso restrito ao administrador." },
      { status: 403 }
    );
  }

  try {
    const sp = request.nextUrl.searchParams;
    const fromParam = sp.get("from")?.trim() || null;
    const toParam = sp.get("to")?.trim() || null;

    if (fromParam && !DATE_REGEX.test(fromParam)) {
      return NextResponse.json(
        { error: "Parâmetro 'from' inválido (use AAAA-MM-DD)." },
        { status: 400 }
      );
    }
    if (toParam && !DATE_REGEX.test(toParam)) {
      return NextResponse.json(
        { error: "Parâmetro 'to' inválido (use AAAA-MM-DD)." },
        { status: 400 }
      );
    }

    const where: Prisma.RegistrationWhereInput = {};
    if (fromParam || toParam) {
      where.createdAt = {};
      if (fromParam) {
        where.createdAt.gte = new Date(`${fromParam}T03:00:00.000Z`);
      }
      if (toParam) {
        const nextDay = addDaysIso(toParam, 1);
        where.createdAt.lt = new Date(`${nextDay}T03:00:00.000Z`);
      }
    }

    const hasFilter = Boolean(fromParam || toParam);
    const sevenDaysAgo = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);

    const [registrations, giftStockRow, forecastRegistrations] =
      await Promise.all([
        prisma.registration.findMany({
          where,
          select: {
            code: true,
            status: true,
            totalValueCents: true,
            addressCity: true,
            addressNeighborhood: true,
            createdAt: true,
            vouchers: {
              select: {
                valueCents: true,
                storeName: true,
                sector: true,
                street: true,
                paymentMethod: true,
              },
            },
          },
          orderBy: { createdAt: "asc" },
        }),
        prisma.giftStock.findUnique({ where: { id: GIFT_STOCK_DEFAULT_ID } }),
        hasFilter
          ? prisma.registration.findMany({
              where: { createdAt: { gte: sevenDaysAgo } },
              select: { status: true, createdAt: true },
            })
          : Promise.resolve(undefined),
      ]);

    const giftStock = {
      name: giftStockRow?.name ?? "Brinde Campanha de Natal",
      availableQty: giftStockRow?.availableQty ?? 0,
      totalDelivered: giftStockRow?.totalDelivered ?? 0,
    };

    const analytics = buildCampaignAnalytics(
      registrations,
      giftStock,
      forecastRegistrations
    );

    return NextResponse.json(
      { analytics },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("GET /api/analytics error:", error);
    return NextResponse.json(
      { error: "Erro ao gerar painel analítico." },
      { status: 500 }
    );
  }
}
