import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionRole } from "@/lib/auth";
import { GIFT_STOCK_DEFAULT_ID, STATUS_META } from "@/lib/constants";
import { reviewRegistrationSchema } from "@/lib/validation";
import { deleteImageFile } from "@/lib/storage";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const role = await getSessionRole();
  if (!role) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = reviewRegistrationSchema.safeParse(body);
  if (!parsed.success) {
    const firstError =
      parsed.error.issues[0]?.message || "Dados de validação inválidos.";
    return NextResponse.json({ error: firstError }, { status: 400 });
  }

  try {
    const { id } = await context.params;
    const existing = await prisma.registration.findUnique({
      where: { id },
      include: { vouchers: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Cadastro não encontrado." },
        { status: 404 }
      );
    }

    const data = parsed.data;
    const existingVoucherIds = new Set(existing.vouchers.map((v) => v.id));

    const updated = await prisma.$transaction(async (tx) => {
      if (data.vouchers && data.vouchers.length > 0) {
        for (const item of data.vouchers) {
          if (!existingVoucherIds.has(item.id)) continue;
          const purchaseDate = item.purchaseDate
            ? new Date(`${item.purchaseDate}T12:00:00.000Z`)
            : null;
          await tx.registrationVoucher.update({
            where: { id: item.id },
            data: {
              storeName: item.storeName ?? null,
              sector: item.sector ?? null,
              street: item.street ?? null,
              boxNumber: item.boxNumber ?? null,
              purchaseDate,
              paymentMethod:
                item.paymentMethod !== undefined ? item.paymentMethod : undefined,
              valueCents: item.valueCents,
            },
          });
        }
      }

      const refreshedVouchers = await tx.registrationVoucher.findMany({
        where: { registrationId: id },
        orderBy: { createdAt: "asc" },
      });

      const totalValueCents =
        refreshedVouchers.length > 0
          ? refreshedVouchers.reduce((sum, v) => sum + v.valueCents, 0)
          : existing.totalValueCents;

      await tx.giftStock.upsert({
        where: { id: GIFT_STOCK_DEFAULT_ID },
        update: {},
        create: { id: GIFT_STOCK_DEFAULT_ID },
      });

      let nextGiftDeliveredAt = existing.giftDeliveredAt;

      if (data.status === "APROVADO" && !existing.giftDeliveredAt) {
        const decremented = await tx.giftStock.updateMany({
          where: {
            id: GIFT_STOCK_DEFAULT_ID,
            availableQty: { gte: 1 },
          },
          data: {
            availableQty: { decrement: 1 },
            totalDelivered: { increment: 1 },
          },
        });

        if (decremented.count === 0) {
          throw new Error("OUT_OF_STOCK");
        }

        const stockAfter = await tx.giftStock.findUniqueOrThrow({
          where: { id: GIFT_STOCK_DEFAULT_ID },
        });
        nextGiftDeliveredAt = new Date();

        await tx.giftStockMovement.create({
          data: {
            type: "ENTREGA",
            delta: -1,
            balanceAfter: stockAfter.availableQty,
            reason: `Entrega - ${existing.code}`,
            actorRole: role,
            registrationId: existing.id,
          },
        });
      } else if (data.status !== "APROVADO" && existing.giftDeliveredAt) {
        const currentStock = await tx.giftStock.findUniqueOrThrow({
          where: { id: GIFT_STOCK_DEFAULT_ID },
        });
        const nextDelivered = Math.max(0, currentStock.totalDelivered - 1);
        const stockAfter = await tx.giftStock.update({
          where: { id: GIFT_STOCK_DEFAULT_ID },
          data: {
            availableQty: { increment: 1 },
            totalDelivered: nextDelivered,
          },
        });
        nextGiftDeliveredAt = null;

        await tx.giftStockMovement.create({
          data: {
            type: "ESTORNO",
            delta: 1,
            balanceAfter: stockAfter.availableQty,
            reason: `Estorno (${STATUS_META[data.status].label}) - ${existing.code}`,
            actorRole: role,
            registrationId: existing.id,
          },
        });
      }

      return tx.registration.update({
        where: { id },
        data: {
          status: data.status,
          reviewNotes: data.reviewNotes ?? null,
          reviewedAt: data.status === "PENDENTE" ? null : new Date(),
          giftDeliveredAt: nextGiftDeliveredAt,
          totalValueCents,
        },
        include: {
          vouchers: { orderBy: { createdAt: "asc" } },
        },
      });
    });

    return NextResponse.json({
      registration: {
        id: updated.id,
        code: updated.code,
        status: updated.status,
        totalValueCents: updated.totalValueCents,
        reviewNotes: updated.reviewNotes,
        reviewedAt: updated.reviewedAt ? updated.reviewedAt.toISOString() : null,
        giftDeliveredAt: updated.giftDeliveredAt
          ? updated.giftDeliveredAt.toISOString()
          : null,
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "OUT_OF_STOCK") {
      return NextResponse.json(
        {
          error:
            "Estoque de brindes esgotado. Solicite ao administrador o reabastecimento antes de aprovar.",
        },
        { status: 409 }
      );
    }
    console.error("PATCH /api/registrations/[id] error:", error);
    return NextResponse.json(
      { error: "Erro ao atualizar cadastro." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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
    const { id } = await context.params;
    const existing = await prisma.registration.findUnique({
      where: { id },
      select: {
        id: true,
        voucherImagePath: true,
        documentImagePath: true,
        vouchers: { select: { imagePath: true, receiptImagePath: true } },
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Cadastro não encontrado." },
        { status: 404 }
      );
    }

    await prisma.registration.delete({ where: { id } });

    const filesToDelete = new Set<string>();
    if (existing.documentImagePath) filesToDelete.add(existing.documentImagePath);
    if (existing.voucherImagePath) filesToDelete.add(existing.voucherImagePath);
    for (const v of existing.vouchers) {
      if (v.imagePath) filesToDelete.add(v.imagePath);
      if (v.receiptImagePath) filesToDelete.add(v.receiptImagePath);
    }

    await Promise.all([...filesToDelete].map((f) => deleteImageFile(f)));

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/registrations/[id] error:", error);
    return NextResponse.json(
      { error: "Erro ao excluir cadastro." },
      { status: 500 }
    );
  }
}
