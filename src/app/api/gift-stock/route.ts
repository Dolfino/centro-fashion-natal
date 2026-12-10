import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionRole } from "@/lib/auth";
import { GIFT_STOCK_DEFAULT_ID } from "@/lib/constants";
import { giftStockUpdateSchema } from "@/lib/validation";

export async function GET() {
  const role = await getSessionRole();
  if (!role) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const stock = await prisma.giftStock.upsert({
      where: { id: GIFT_STOCK_DEFAULT_ID },
      update: {},
      create: { id: GIFT_STOCK_DEFAULT_ID },
    });

    if (role !== "admin") {
      return NextResponse.json({
        stock: {
          name: stock.name,
          availableQty: stock.availableQty,
          totalDelivered: stock.totalDelivered,
          updatedAt: stock.updatedAt.toISOString(),
        },
      });
    }

    const movements = await prisma.giftStockMovement.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        registration: {
          select: { code: true, fullName: true },
        },
      },
    });

    return NextResponse.json({
      stock: {
        name: stock.name,
        availableQty: stock.availableQty,
        totalDelivered: stock.totalDelivered,
        updatedAt: stock.updatedAt.toISOString(),
      },
      movements: movements.map((m) => ({
        id: m.id,
        type: m.type,
        delta: m.delta,
        balanceAfter: m.balanceAfter,
        reason: m.reason,
        actorRole: m.actorRole,
        registrationCode: m.registration?.code ?? null,
        registrationName: m.registration?.fullName ?? null,
        createdAt: m.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error("GET /api/gift-stock error:", error);
    return NextResponse.json(
      { error: "Erro ao carregar estoque de brindes." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = giftStockUpdateSchema.safeParse(body);
  if (!parsed.success) {
    const firstError =
      parsed.error.issues[0]?.message || "Dados de movimentação inválidos.";
    return NextResponse.json({ error: firstError }, { status: 400 });
  }

  try {
    const data = parsed.data;
    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.giftStock.upsert({
        where: { id: GIFT_STOCK_DEFAULT_ID },
        update: {},
        create: { id: GIFT_STOCK_DEFAULT_ID },
      });

      const nextQty = current.availableQty + data.delta;
      if (nextQty < 0) {
        throw new Error("NEGATIVE_STOCK");
      }

      const updatedStock = await tx.giftStock.update({
        where: { id: GIFT_STOCK_DEFAULT_ID },
        data: {
          availableQty: nextQty,
          ...(data.name ? { name: data.name } : {}),
        },
      });

      const movement = await tx.giftStockMovement.create({
        data: {
          type: data.type,
          delta: data.delta,
          balanceAfter: updatedStock.availableQty,
          reason: data.reason,
          actorRole: role,
        },
      });

      return { updatedStock, movement };
    });

    return NextResponse.json({
      stock: {
        name: result.updatedStock.name,
        availableQty: result.updatedStock.availableQty,
        totalDelivered: result.updatedStock.totalDelivered,
        updatedAt: result.updatedStock.updatedAt.toISOString(),
      },
      movement: {
        id: result.movement.id,
        type: result.movement.type,
        delta: result.movement.delta,
        balanceAfter: result.movement.balanceAfter,
        reason: result.movement.reason,
        actorRole: result.movement.actorRole,
        registrationCode: null,
        registrationName: null,
        createdAt: result.movement.createdAt.toISOString(),
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "NEGATIVE_STOCK") {
      return NextResponse.json(
        { error: "O saldo do estoque não pode ficar negativo." },
        { status: 400 }
      );
    }
    console.error("POST /api/gift-stock error:", error);
    return NextResponse.json(
      { error: "Erro ao atualizar estoque de brindes." },
      { status: 500 }
    );
  }
}
