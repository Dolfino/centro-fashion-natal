import {
  PAYMENT_METHOD_VALUES,
  PaymentMethodValue,
  RegistrationStatusValue,
  SECTOR_LIST,
  SectorValue,
} from "./constants";

export interface AnalyticsVoucherInput {
  valueCents: number;
  storeName: string | null;
  sector: SectorValue | null;
  street: string | null;
  paymentMethod: PaymentMethodValue | null;
}

export interface AnalyticsRegistrationInput {
  code: string;
  status: RegistrationStatusValue;
  totalValueCents: number;
  addressCity: string;
  addressNeighborhood: string;
  createdAt: Date;
  vouchers: AnalyticsVoucherInput[];
}

export interface AnalyticsGiftStockInput {
  name: string;
  availableQty: number;
  totalDelivered: number;
}

export interface AnalyticsSummary {
  kpis: {
    totalRegistrations: number;
    validRegistrations: number;
    approvedCount: number;
    pendingCount: number;
    rejectedCount: number;
    approvalRatePct: number;
    totalVouchers: number;
    totalValueCents: number;
    avgTicketCents: number;
    avgVouchersPerRegistration: number;
    appCount: number;
    paperCount: number;
  };
  stockForecast: {
    name: string;
    availableQty: number;
    totalDelivered: number;
    recent3DayAvgPerDay: number;
    estimatedDaysRemaining: number | null;
  };
  dailySeries: {
    date: string;
    label: string;
    total: number;
    appCount: number;
    paperCount: number;
    vouchers: number;
    totalValueCents: number;
  }[];
  ticketBrackets: {
    label: string;
    count: number;
    pct: number;
  }[];
  paymentMethods: {
    method: PaymentMethodValue;
    count: number;
    totalValueCents: number;
    pctCount: number;
    pctValue: number;
  }[];
  unclassifiedPaymentVouchers: number;
  bySector: {
    sector: SectorValue;
    count: number;
    totalValueCents: number;
    avgVoucherCents: number;
    pctValue: number;
  }[];
  topStores: {
    name: string;
    count: number;
    totalValueCents: number;
  }[];
  topStreets: {
    name: string;
    sector: SectorValue | null;
    count: number;
    totalValueCents: number;
  }[];
  topCities: {
    name: string;
    count: number;
    pct: number;
  }[];
  topNeighborhoods: {
    name: string;
    count: number;
    pct: number;
  }[];
  hourlyFlow: {
    hour: number;
    label: string;
    count: number;
  }[];
}

const FORTALEZA_TZ = "America/Fortaleza";

const dateKeyFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: FORTALEZA_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const hourFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: FORTALEZA_TZ,
  hour: "2-digit",
  hour12: false,
});

export function toFortalezaDateKey(date: Date): string {
  return dateKeyFormatter.format(date);
}

export function toFortalezaHour(date: Date): number {
  const raw = Number(hourFormatter.format(date));
  return raw === 24 ? 0 : raw;
}

function stripDiacritics(str: string): string {
  return str.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function toTitleCasePt(input: string): string {
  const lowerWords = new Set(["de", "da", "do", "das", "dos", "e", "em"]);
  return input
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word, idx) => {
      if (idx > 0 && lowerWords.has(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}

const CITY_ALIASES: Record<string, { key: string; display: string }> = {
  fort: { key: "fortaleza", display: "Fortaleza" },
  fortaz: { key: "fortaleza", display: "Fortaleza" },
  fortaleza: { key: "fortaleza", display: "Fortaleza" },
  "fortaleza ce": { key: "fortaleza", display: "Fortaleza" },
  caucaia: { key: "caucaia", display: "Caucaia" },
  maracanau: { key: "maracanau", display: "Maracanaú" },
  eusebio: { key: "eusebio", display: "Eusébio" },
  itaitinga: { key: "itaitinga", display: "Itaitinga" },
  aquiraz: { key: "aquiraz", display: "Aquiraz" },
  pacatuba: { key: "pacatuba", display: "Pacatuba" },
  belem: { key: "belem", display: "Belém" },
  manaus: { key: "manaus", display: "Manaus" },
  quix: { key: "quixada", display: "Quixadá" },
  quixada: { key: "quixada", display: "Quixadá" },
  acarau: { key: "acarau", display: "Acaraú" },
  aracati: { key: "aracati", display: "Aracati" },
  "sao goncalo": { key: "sao goncalo", display: "São Gonçalo do Amarante" },
  "sao goncalo do amarante": {
    key: "sao goncalo",
    display: "São Gonçalo do Amarante",
  },
};

/**
 * Normalizes city names across abbreviations and state suffixes for grouping.
 */
export function normalizeCity(raw: string | null | undefined): {
  key: string;
  display: string;
} | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(/\([A-Za-z]{2}\)\s*$/g, "")
    .replace(/\./g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return null;

  const asciiKey = stripDiacritics(cleaned).toLowerCase();
  if (CITY_ALIASES[asciiKey]) {
    return CITY_ALIASES[asciiKey];
  }
  return {
    key: asciiKey,
    display: toTitleCasePt(cleaned),
  };
}

/**
 * Normalizes store or neighborhood names for case/accent-insensitive grouping.
 */
export function normalizeEntityName(raw: string | null | undefined): {
  key: string;
  display: string;
} | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/\s+/g, " ");
  if (!cleaned) return null;
  const key = stripDiacritics(cleaned).toLowerCase();
  return {
    key,
    display: toTitleCasePt(cleaned),
  };
}

interface BucketEntry {
  displayCounts: Map<string, number>;
  count: number;
  totalValueCents: number;
}

function addBucket(
  map: Map<string, BucketEntry>,
  normalized: { key: string; display: string } | null,
  valueCents: number
) {
  if (!normalized) return;
  let entry = map.get(normalized.key);
  if (!entry) {
    entry = { displayCounts: new Map(), count: 0, totalValueCents: 0 };
    map.set(normalized.key, entry);
  }
  entry.count += 1;
  entry.totalValueCents += valueCents;
  entry.displayCounts.set(
    normalized.display,
    (entry.displayCounts.get(normalized.display) ?? 0) + 1
  );
}

function pickBestDisplay(displayCounts: Map<string, number>): string {
  let best = "";
  let bestCount = -1;
  for (const [label, count] of displayCounts.entries()) {
    if (count > bestCount) {
      best = label;
      bestCount = count;
    }
  }
  return best;
}

function formatDayLabel(dateKey: string): string {
  const [, month, day] = dateKey.split("-");
  return `${day}/${month}`;
}

export function computeStockForecast(
  registrations: Pick<AnalyticsRegistrationInput, "status" | "createdAt">[],
  giftStock: AnalyticsGiftStockInput
): AnalyticsSummary["stockForecast"] {
  const validByDay = new Map<string, number>();
  for (const r of registrations) {
    if (r.status === "RECUSADO") continue;
    const key = toFortalezaDateKey(r.createdAt);
    validByDay.set(key, (validByDay.get(key) ?? 0) + 1);
  }

  const sortedDays = [...validByDay.keys()].sort();
  const recentDays = sortedDays.slice(-3);
  const recentSum = recentDays.reduce(
    (sum, day) => sum + (validByDay.get(day) ?? 0),
    0
  );
  const recent3DayAvgPerDay =
    recentDays.length > 0 ? Math.round((recentSum / recentDays.length) * 10) / 10 : 0;

  const estimatedDaysRemaining =
    giftStock.availableQty <= 0
      ? 0
      : recent3DayAvgPerDay > 0
        ? Math.round((giftStock.availableQty / recent3DayAvgPerDay) * 10) / 10
        : null;

  return {
    name: giftStock.name,
    availableQty: giftStock.availableQty,
    totalDelivered: giftStock.totalDelivered,
    recent3DayAvgPerDay,
    estimatedDaysRemaining,
  };
}

/**
 * Computes full campaign analytics for the admin dashboard.
 */
export function buildCampaignAnalytics(
  registrations: AnalyticsRegistrationInput[],
  giftStock: AnalyticsGiftStockInput,
  forecastSourceRegistrations?: Pick<
    AnalyticsRegistrationInput,
    "status" | "createdAt"
  >[]
): AnalyticsSummary {
  let approvedCount = 0;
  let pendingCount = 0;
  let rejectedCount = 0;
  let validRegistrations = 0;
  let totalVouchers = 0;
  let totalValueCents = 0;
  let validWithPositiveTicketCount = 0;
  let positiveTicketSumCents = 0;
  let appCount = 0;
  let paperCount = 0;

  const dailyMap = new Map<
    string,
    {
      total: number;
      appCount: number;
      paperCount: number;
      vouchers: number;
      totalValueCents: number;
    }
  >();

  const ticketBrackets = [
    { label: "Abaixo de R$ 250", min: 0, max: 24_999, count: 0 },
    { label: "R$ 250 – R$ 300", min: 25_000, max: 29_999, count: 0 },
    { label: "R$ 300 – R$ 500", min: 30_000, max: 49_999, count: 0 },
    { label: "R$ 500 – R$ 1.000", min: 50_000, max: 99_999, count: 0 },
    { label: "Acima de R$ 1.000", min: 100_000, max: Infinity, count: 0 },
  ];

  const paymentMap = new Map<
    PaymentMethodValue,
    { count: number; totalValueCents: number }
  >(PAYMENT_METHOD_VALUES.map((pm) => [pm, { count: 0, totalValueCents: 0 }]));
  let unclassifiedPaymentVouchers = 0;

  const sectorMap = new Map<
    SectorValue,
    { count: number; totalValueCents: number }
  >(SECTOR_LIST.map((s) => [s.value, { count: 0, totalValueCents: 0 }]));

  const storeBuckets = new Map<string, BucketEntry>();
  const streetBuckets = new Map<
    string,
    {
      name: string;
      sector: SectorValue | null;
      count: number;
      totalValueCents: number;
    }
  >();
  const cityBuckets = new Map<string, BucketEntry>();
  const neighborhoodBuckets = new Map<string, BucketEntry>();
  let cityTotal = 0;
  let neighborhoodTotal = 0;

  const hourlyCounts = new Map<number, number>();
  for (let h = 8; h <= 20; h++) {
    hourlyCounts.set(h, 0);
  }

  for (const r of registrations) {
    if (r.status === "APROVADO") approvedCount++;
    else if (r.status === "PENDENTE") pendingCount++;
    else if (r.status === "RECUSADO") rejectedCount++;

    const isPaper = r.code.startsWith("PAP-");
    const dateKey = toFortalezaDateKey(r.createdAt);

    if (r.status !== "RECUSADO") {
      validRegistrations++;
      if (isPaper) paperCount++;
      else appCount++;

      totalValueCents += r.totalValueCents;
      if (r.totalValueCents > 0) {
        validWithPositiveTicketCount++;
        positiveTicketSumCents += r.totalValueCents;
      }

      totalVouchers += r.vouchers.length;

      let dayEntry = dailyMap.get(dateKey);
      if (!dayEntry) {
        dayEntry = {
          total: 0,
          appCount: 0,
          paperCount: 0,
          vouchers: 0,
          totalValueCents: 0,
        };
        dailyMap.set(dateKey, dayEntry);
      }
      dayEntry.total += 1;
      if (isPaper) dayEntry.paperCount += 1;
      else dayEntry.appCount += 1;
      dayEntry.vouchers += r.vouchers.length;
      dayEntry.totalValueCents += r.totalValueCents;

      for (const b of ticketBrackets) {
        if (r.totalValueCents >= b.min && r.totalValueCents <= b.max) {
          b.count++;
          break;
        }
      }

      const normCity = normalizeCity(r.addressCity);
      if (normCity) {
        cityTotal++;
        addBucket(cityBuckets, normCity, r.totalValueCents);
      }

      const normNb = normalizeEntityName(r.addressNeighborhood);
      if (normNb) {
        neighborhoodTotal++;
        addBucket(neighborhoodBuckets, normNb, r.totalValueCents);
      }

      if (!isPaper) {
        const hour = toFortalezaHour(r.createdAt);
        if (hour >= 8 && hour <= 20) {
          hourlyCounts.set(hour, (hourlyCounts.get(hour) ?? 0) + 1);
        }
      }

      for (const v of r.vouchers) {
        if (v.paymentMethod) {
          const pmEntry = paymentMap.get(v.paymentMethod)!;
          pmEntry.count += 1;
          pmEntry.totalValueCents += v.valueCents;
        } else {
          unclassifiedPaymentVouchers += 1;
        }

        if (v.sector) {
          const secEntry = sectorMap.get(v.sector)!;
          secEntry.count += 1;
          secEntry.totalValueCents += v.valueCents;
        }

        addBucket(storeBuckets, normalizeEntityName(v.storeName), v.valueCents);
        if (v.street && v.street.trim()) {
          const cleanStreet = v.street.trim();
          const streetKey = `${v.sector ?? "NONE"}::${cleanStreet.toLowerCase()}`;
          let stEntry = streetBuckets.get(streetKey);
          if (!stEntry) {
            stEntry = {
              name: cleanStreet,
              sector: v.sector,
              count: 0,
              totalValueCents: 0,
            };
            streetBuckets.set(streetKey, stEntry);
          }
          stEntry.count += 1;
          stEntry.totalValueCents += v.valueCents;
        }
      }
    }
  }

  const reviewedCount = approvedCount + rejectedCount;
  const approvalRatePct =
    reviewedCount > 0 ? Math.round((approvedCount / reviewedCount) * 1000) / 10 : 0;
  const avgTicketCents =
    validWithPositiveTicketCount > 0
      ? Math.round(positiveTicketSumCents / validWithPositiveTicketCount)
      : 0;
  const avgVouchersPerRegistration =
    validRegistrations > 0
      ? Math.round((totalVouchers / validRegistrations) * 100) / 100
      : 0;

  const dailySeries = [...dailyMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, stats]) => ({
      date,
      label: formatDayLabel(date),
      ...stats,
    }));

  const classifiedPmCount = [...paymentMap.values()].reduce(
    (sum, p) => sum + p.count,
    0
  );
  const classifiedPmValue = [...paymentMap.values()].reduce(
    (sum, p) => sum + p.totalValueCents,
    0
  );

  const paymentMethods = PAYMENT_METHOD_VALUES.map((method) => {
    const item = paymentMap.get(method)!;
    return {
      method,
      count: item.count,
      totalValueCents: item.totalValueCents,
      pctCount:
        classifiedPmCount > 0
          ? Math.round((item.count / classifiedPmCount) * 1000) / 10
          : 0,
      pctValue:
        classifiedPmValue > 0
          ? Math.round((item.totalValueCents / classifiedPmValue) * 1000) / 10
          : 0,
    };
  });

  const sectorTotalValue = [...sectorMap.values()].reduce(
    (sum, s) => sum + s.totalValueCents,
    0
  );

  const bySector = SECTOR_LIST.map((s) => {
    const item = sectorMap.get(s.value)!;
    return {
      sector: s.value,
      count: item.count,
      totalValueCents: item.totalValueCents,
      avgVoucherCents:
        item.count > 0 ? Math.round(item.totalValueCents / item.count) : 0,
      pctValue:
        sectorTotalValue > 0
          ? Math.round((item.totalValueCents / sectorTotalValue) * 1000) / 10
          : 0,
    };
  });

  const topStores = [...storeBuckets.values()]
    .sort((a, b) => b.totalValueCents - a.totalValueCents)
    .slice(0, 10)
    .map((entry) => ({
      name: pickBestDisplay(entry.displayCounts),
      count: entry.count,
      totalValueCents: entry.totalValueCents,
    }));

  const topStreets = [...streetBuckets.values()]
    .sort((a, b) => b.totalValueCents - a.totalValueCents)
    .slice(0, 10)
    .map((entry) => ({
      name: entry.name,
      sector: entry.sector,
      count: entry.count,
      totalValueCents: entry.totalValueCents,
    }));

  const topCities = [...cityBuckets.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)
    .map((entry) => ({
      name: pickBestDisplay(entry.displayCounts),
      count: entry.count,
      pct:
        cityTotal > 0 ? Math.round((entry.count / cityTotal) * 1000) / 10 : 0,
    }));

  const topNeighborhoods = [...neighborhoodBuckets.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)
    .map((entry) => ({
      name: pickBestDisplay(entry.displayCounts),
      count: entry.count,
      pct:
        neighborhoodTotal > 0
          ? Math.round((entry.count / neighborhoodTotal) * 1000) / 10
          : 0,
    }));

  const hourlyFlow = [...hourlyCounts.entries()]
    .sort(([a], [b]) => a - b)
    .map(([hour, count]) => ({
      hour,
      label: `${String(hour).padStart(2, "0")}h`,
      count,
    }));

  return {
    kpis: {
      totalRegistrations: registrations.length,
      validRegistrations,
      approvedCount,
      pendingCount,
      rejectedCount,
      approvalRatePct,
      totalVouchers,
      totalValueCents,
      avgTicketCents,
      avgVouchersPerRegistration,
      appCount,
      paperCount,
    },
    stockForecast: computeStockForecast(
      forecastSourceRegistrations ?? registrations,
      giftStock
    ),
    dailySeries,
    ticketBrackets: ticketBrackets.map((b) => ({
      label: b.label,
      count: b.count,
      pct:
        validRegistrations > 0
          ? Math.round((b.count / validRegistrations) * 1000) / 10
          : 0,
    })),
    paymentMethods,
    unclassifiedPaymentVouchers,
    bySector,
    topStores,
    topStreets,
    topCities,
    topNeighborhoods,
    hourlyFlow,
  };
}
