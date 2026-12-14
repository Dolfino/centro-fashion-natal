import { describe, expect, it } from "vitest";
import {
  buildCampaignAnalytics,
  normalizeCity,
  normalizeEntityName,
  toFortalezaDateKey,
  toFortalezaHour,
} from "@/lib/analytics";

describe("Fortaleza timezone helpers", () => {
  it("converts UTC timestamps accurately to America/Fortaleza date and hour", () => {
    const dt1 = new Date("2026-12-13T18:15:00.000Z"); // 15:15 Fortaleza
    expect(toFortalezaDateKey(dt1)).toBe("2026-12-13");
    expect(toFortalezaHour(dt1)).toBe(15);

    const dt2 = new Date("2026-12-14T01:30:00.000Z"); // 22:30 of 13/12 in Fortaleza
    expect(toFortalezaDateKey(dt2)).toBe("2026-12-13");
    expect(toFortalezaHour(dt2)).toBe(22);
  });
});

describe("text normalization helpers", () => {
  it("groups Fortaleza abbreviations and state suffixes consistently", () => {
    expect(normalizeCity("FORTALEZA")).toEqual({
      key: "fortaleza",
      display: "Fortaleza",
    });
    expect(normalizeCity("Fort.")).toEqual({
      key: "fortaleza",
      display: "Fortaleza",
    });
    expect(normalizeCity("Fort. (CE)")).toEqual({
      key: "fortaleza",
      display: "Fortaleza",
    });
    expect(normalizeCity("Fortaz")).toEqual({
      key: "fortaleza",
      display: "Fortaleza",
    });
    expect(normalizeCity("Manaus (AM)")).toEqual({
      key: "manaus",
      display: "Manaus",
    });
    expect(normalizeCity("   ")).toBeNull();
  });

  it("normalizes store and neighborhood names case-insensitively", () => {
    const a = normalizeEntityName("BLUME");
    const b = normalizeEntityName("  blume ");
    expect(a?.key).toBe(b?.key);
    expect(a?.display).toBe("Blume");
  });
});

describe("buildCampaignAnalytics", () => {
  it("computes KPIs, excludes RECUSADO from volumes, excludes PAP- from hourly flow, and forecasts stock", () => {
    const summary = buildCampaignAnalytics(
      [
        {
          code: "NAT-A1",
          status: "APROVADO",
          totalValueCents: 30_000,
          addressCity: "FORTALEZA",
          addressNeighborhood: "centro",
          createdAt: new Date("2026-12-12T17:00:00.000Z"), // 14h Fortaleza
          vouchers: [
            {
              valueCents: 30_000,
              storeName: "BLUME",
              sector: "AMARELO",
              street: "Rua Princesa Isabel (RPRIS)",
              paymentMethod: "CARTAO",
            },
          ],
        },
        {
          code: "NAT-A2",
          status: "APROVADO",
          totalValueCents: 55_000,
          addressCity: "Fort.",
          addressNeighborhood: "Centro",
          createdAt: new Date("2026-12-13T18:00:00.000Z"), // 15h Fortaleza
          vouchers: [
            {
              valueCents: 35_000,
              storeName: "blume ",
              sector: "AMARELO",
              street: "Rua Princesa Isabel (RPRIS)",
              paymentMethod: "PIX",
            },
            {
              valueCents: 20_000,
              storeName: "Capricho",
              sector: "ROXO",
              street: "Av. do Imperador (AVIMP)",
              paymentMethod: "DINHEIRO",
            },
          ],
        },
        {
          code: "PAP-0241",
          status: "APROVADO",
          totalValueCents: 25_000,
          addressCity: "Caucaia",
          addressNeighborhood: "Jurema",
          createdAt: new Date("2026-12-13T18:00:00.000Z"), // 15h Fortaleza (paper -> excluded from hourlyFlow)
          vouchers: [
            {
              valueCents: 25_000,
              storeName: null,
              sector: null,
              street: null,
              paymentMethod: null,
            },
          ],
        },
        {
          code: "NAT-REC",
          status: "RECUSADO",
          totalValueCents: 99_900,
          addressCity: "Recife",
          addressNeighborhood: "Boa Viagem",
          createdAt: new Date("2026-12-13T16:00:00.000Z"),
          vouchers: [
            {
              valueCents: 99_900,
              storeName: "Loja Recusada",
              sector: "AZUL",
              street: "Rua São José (RSJS)",
              paymentMethod: "CARTAO",
            },
          ],
        },
      ],
      {
        name: "Brinde Campanha de Natal",
        availableQty: 30,
        totalDelivered: 3,
      }
    );

    expect(summary.kpis.totalRegistrations).toBe(4);
    expect(summary.kpis.validRegistrations).toBe(3);
    expect(summary.kpis.approvedCount).toBe(3);
    expect(summary.kpis.rejectedCount).toBe(1);
    expect(summary.kpis.approvalRatePct).toBe(75);
    expect(summary.kpis.appCount).toBe(2);
    expect(summary.kpis.paperCount).toBe(1);
    expect(summary.kpis.totalValueCents).toBe(110_000);
    expect(summary.kpis.avgTicketCents).toBe(36_667);

    // Cities normalized (FORTALEZA + Fort. -> Fortaleza = 2)
    expect(summary.topCities[0]).toEqual({
      name: "Fortaleza",
      count: 2,
      pct: 66.7,
    });

    // Stores merged (BLUME + blume  -> 2 vales, 65000 cents)
    expect(summary.topStores[0]).toEqual({
      name: "Blume",
      count: 2,
      totalValueCents: 65_000,
    });

    // Payment methods + unclassified
    expect(summary.unclassifiedPaymentVouchers).toBe(1);
    expect(
      summary.paymentMethods.find((p) => p.method === "PIX")?.totalValueCents
    ).toBe(35_000);

    // Hourly flow excludes PAP-0241 and NAT-REC
    expect(summary.hourlyFlow.find((h) => h.hour === 14)?.count).toBe(1);
    expect(summary.hourlyFlow.find((h) => h.hour === 15)?.count).toBe(1);
    expect(summary.hourlyFlow.find((h) => h.hour === 13)?.count).toBe(0);

    // Stock forecast: 3 valid registrations across 2 active days => 1.5/day => 20 days remaining
    expect(summary.stockForecast.recent3DayAvgPerDay).toBe(1.5);
    expect(summary.stockForecast.estimatedDaysRemaining).toBe(20);
  });

  it("separates identical street names across different sectors in topStreets", () => {
    const summary = buildCampaignAnalytics(
      [
        {
          code: "NAT-S1",
          status: "APROVADO",
          totalValueCents: 30_000,
          addressCity: "Fortaleza",
          addressNeighborhood: "Centro",
          createdAt: new Date("2026-12-14T15:00:00.000Z"),
          vouchers: [
            {
              valueCents: 30_000,
              storeName: "Loja A",
              sector: "AMARELO",
              street: "Rua Major Facundo (RMFC)",
              paymentMethod: "PIX",
            },
          ],
        },
        {
          code: "NAT-S2",
          status: "APROVADO",
          totalValueCents: 45_000,
          addressCity: "Fortaleza",
          addressNeighborhood: "Centro",
          createdAt: new Date("2026-12-14T16:00:00.000Z"),
          vouchers: [
            {
              valueCents: 45_000,
              storeName: "Loja B",
              sector: "AZUL",
              street: "Rua Major Facundo (RMFC)",
              paymentMethod: "CARTAO",
            },
          ],
        },
      ],
      { name: "Brinde", availableQty: 100, totalDelivered: 2 }
    );

    expect(summary.topStreets).toHaveLength(2);
    expect(summary.topStreets[0]).toEqual({
      name: "Rua Major Facundo (RMFC)",
      sector: "AZUL",
      count: 1,
      totalValueCents: 45_000,
    });
    expect(summary.topStreets[1]).toEqual({
      name: "Rua Major Facundo (RMFC)",
      sector: "AMARELO",
      count: 1,
      totalValueCents: 30_000,
    });
  });
});
