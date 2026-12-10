import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionRole } from "@/lib/auth";
import { GIFT_STOCK_DEFAULT_ID, SECTOR_LIST } from "@/lib/constants";

export async function GET() {
  const role = await getSessionRole();
  if (!role) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [
      total,
      pending,
      approved,
      rejected,
      todayCount,
      totalVouchers,
      giftStockRow,
    ] = await Promise.all([
      prisma.registration.count(),
      prisma.registration.count({ where: { status: "PENDENTE" } }),
      prisma.registration.count({ where: { status: "APROVADO" } }),
      prisma.registration.count({ where: { status: "RECUSADO" } }),
      prisma.registration.count({ where: { createdAt: { gte: startOfToday } } }),
      prisma.registrationVoucher.count(),
      prisma.giftStock.findUnique({ where: { id: GIFT_STOCK_DEFAULT_ID } }),
    ]);

    const giftStock = {
      name: giftStockRow?.name ?? "Brinde Campanha de Natal",
      availableQty: giftStockRow?.availableQty ?? 0,
      totalDelivered: giftStockRow?.totalDelivered ?? 0,
    };

    if (role !== "admin") {
      return NextResponse.json({
        summary: {
          total,
          pending,
          approved,
          rejected,
          todayCount,
          totalVouchers,
        },
        giftStock,
      });
    }

    const [valueAgg, sectorGroups] = await Promise.all([
      prisma.registration.aggregate({
        _sum: { totalValueCents: true },
        where: { status: { not: "RECUSADO" } },
      }),
      prisma.registrationVoucher.groupBy({
        by: ["sector"],
        _count: { _all: true },
        _sum: { valueCents: true },
        where: {
          sector: { not: null },
          registration: { status: { not: "RECUSADO" } },
        },
      }),
    ]);

    const sectorMap = new Map(
      sectorGroups.map((g) => [
        g.sector,
        {
          count: g._count._all,
          totalValueCents: g._sum.valueCents ?? 0,
        },
      ])
    );

    const bySector = SECTOR_LIST.map((s) => {
      const entry = sectorMap.get(s.value);
      return {
        sector: s.value,
        count: entry?.count ?? 0,
        totalValueCents: entry?.totalValueCents ?? 0,
      };
    });

    return NextResponse.json({
      summary: {
        total,
        pending,
        approved,
        rejected,
        todayCount,
        totalVouchers,
        totalValueCents: valueAgg._sum.totalValueCents ?? 0,
      },
      bySector,
      giftStock,
    });
  } catch (error) {
    console.error("GET /api/stats error:", error);
    return NextResponse.json(
      { error: "Erro ao carregar estatísticas." },
      { status: 500 }
    );
  }
}
