import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionRole } from "@/lib/auth";
import { buildCsv } from "@/lib/csv";
import { formatCpfInput } from "@/lib/validation";
import { PAYMENT_METHOD_META, SECTORS, STATUS_META } from "@/lib/constants";
import { buildRegistrationWhere } from "../registrations/route";

function formatDateTimeBr(date: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Fortaleza",
  }).format(date);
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
    const where = buildRegistrationWhere({
      q: sp.get("q"),
      status: sp.get("status"),
      sector: sp.get("sector"),
    });

    const rows = await prisma.registration.findMany({
      where,
      include: {
        vouchers: { orderBy: { createdAt: "asc" } },
      },
      orderBy: { createdAt: "desc" },
    });

    const headers = [
      "Protocolo",
      "Status",
      "Nome Completo",
      "CPF",
      "Telefone",
      "E-mail",
      "Rua",
      "Número",
      "Complemento",
      "Bairro",
      "Cidade",
      "Qtd Vales",
      "Valor Total (R$)",
      "Data Cadastro",
      "Aceite LGPD",
      "Resumo dos Vales",
      "Brinde Entregue",
      "Observações",
      "Data Análise",
    ];

    const csvRows = rows.map((r) => {
      const voucherSummary = r.vouchers
        .map((v, idx) => {
          const val = (v.valueCents / 100).toFixed(2).replace(".", ",");
          const sector = v.sector ? SECTORS[v.sector].label : "Sem setor";
          const loja = v.storeName || "-";
          const box = v.boxNumber || "-";
          const pay = v.paymentMethod
            ? ` · ${PAYMENT_METHOD_META[v.paymentMethod].label}`
            : "";
          return `#${idx + 1}: R$ ${val} (${sector} · Loja ${loja} · Box ${box}${pay})`;
        })
        .join(" | ");

      return [
        r.code,
        STATUS_META[r.status].label,
        r.fullName,
        /^\d{11}$/.test(r.cpf) ? formatCpfInput(r.cpf) : r.cpf,
        r.phone,
        r.email,
        r.addressStreet,
        r.addressNumber,
        r.addressComplement ?? "",
        r.addressNeighborhood,
        r.addressCity,
        r.vouchers.length,
        (r.totalValueCents / 100).toFixed(2).replace(".", ","),
        formatDateTimeBr(r.createdAt),
        r.lgpdAccepted ? "Sim" : "Não",
        voucherSummary,
        r.giftDeliveredAt ? formatDateTimeBr(r.giftDeliveredAt) : "Não",
        r.reviewNotes ?? "",
        r.reviewedAt ? formatDateTimeBr(r.reviewedAt) : "",
      ];
    });

    const csv = buildCsv(headers, csvRows);

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition":
          'attachment; filename="campanha-natal-cadastros.csv"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("GET /api/export error:", error);
    return NextResponse.json(
      { error: "Erro ao exportar CSV." },
      { status: 500 }
    );
  }
}
