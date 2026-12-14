"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  Calendar,
  Clock,
  CreditCard,
  Gift,
  MapPin,
  Printer,
  RefreshCw,
  ShieldCheck,
  Store,
  TrendingUp,
} from "lucide-react";
import type { AnalyticsSummary } from "@/lib/analytics";
import { PAYMENT_METHOD_META, SECTORS } from "@/lib/constants";
import { formatCentsToBrl } from "@/lib/validation";

interface AnalyticsPanelProps {
  refreshNonce: number;
  onUnauthorized: () => void;
}

type PresetRange = "all" | "7d" | "3d" | "today" | "custom";
type DailyChartMetric = "count" | "value";

function getFortalezaTodayIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Fortaleza",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function shiftIsoDays(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export function AnalyticsPanel({
  refreshNonce,
  onUnauthorized,
}: AnalyticsPanelProps) {
  const [preset, setPreset] = useState<PresetRange>("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [dailyMetric, setDailyMetric] = useState<DailyChartMetric>("count");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<AnalyticsSummary | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (fromDate) params.set("from", fromDate);
      if (toDate) params.set("to", toDate);
      const qs = params.toString();
      const res = await fetch(qs ? `/api/analytics?${qs}` : "/api/analytics", {
        cache: "no-store",
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const body = await res.json();
      if (!res.ok) {
        setError(body.error || "Não foi possível carregar o painel analítico.");
        return;
      }
      setData(body.analytics);
    } catch {
      setError("Erro de conexão ao carregar dados analíticos.");
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, onUnauthorized]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics, refreshNonce]);

  function applyPreset(next: PresetRange) {
    setPreset(next);
    const today = getFortalezaTodayIso();
    if (next === "all") {
      setFromDate("");
      setToDate("");
    } else if (next === "today") {
      setFromDate(today);
      setToDate(today);
    } else if (next === "3d") {
      setFromDate(shiftIsoDays(today, -2));
      setToDate(today);
    } else if (next === "7d") {
      setFromDate(shiftIsoDays(today, -6));
      setToDate(today);
    }
  }

  const periodDescription = (() => {
    if (!fromDate && !toDate) return "Toda a campanha";
    if (fromDate && toDate && fromDate === toDate) {
      return fromDate.split("-").reverse().join("/");
    }
    const f = fromDate ? fromDate.split("-").reverse().join("/") : "Início";
    const t = toDate ? toDate.split("-").reverse().join("/") : "Hoje";
    return `${f} a ${t}`;
  })();

  const maxDailyTotal = data
    ? Math.max(
        1,
        ...data.dailySeries.map((d) =>
          dailyMetric === "count" ? d.total : d.totalValueCents
        )
      )
    : 1;

  const maxHourly = data
    ? Math.max(1, ...data.hourlyFlow.map((h) => h.count))
    : 1;

  const peakHour = data
    ? data.hourlyFlow.reduce(
        (best, cur) => (cur.count > best.count ? cur : best),
        { hour: 0, label: "-", count: 0 }
      )
    : null;

  const maxStoreValue = data
    ? Math.max(1, ...data.topStores.map((s) => s.totalValueCents))
    : 1;
  const maxStreetValue = data
    ? Math.max(1, ...data.topStreets.map((s) => s.totalValueCents))
    : 1;
  const maxCityCount = data
    ? Math.max(1, ...data.topCities.map((c) => c.count))
    : 1;
  const maxNeighborhoodCount = data
    ? Math.max(1, ...data.topNeighborhoods.map((n) => n.count))
    : 1;

  return (
    <div className="space-y-6">
      {/* Print-only executive header */}
      <div className="hidden border-b border-slate-300 pb-3 print:block">
        <h2 className="text-lg font-extrabold text-[#1C243C]">
          Relatório Analítico — Campanha de Natal Centro Fashion
        </h2>
        <p className="text-xs text-slate-600">
          Período: {periodDescription} · Gerado em{" "}
          {new Intl.DateTimeFormat("pt-BR", {
            dateStyle: "short",
            timeStyle: "short",
          }).format(new Date())}
        </p>
      </div>

      {/* Period Filters & PDF Export */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 print:hidden">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 inline-flex items-center gap-1 text-xs font-bold text-slate-500">
            <Calendar className="h-3.5 w-3.5" />
            Período:
          </span>
          {(
            [
              { id: "all", label: "Toda a campanha" },
              { id: "7d", label: "Últimos 7 dias" },
              { id: "3d", label: "Últimos 3 dias" },
              { id: "today", label: "Hoje" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => applyPreset(item.id)}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                preset === item.id
                  ? "bg-[#1C243C] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs">
            <label htmlFor="analytics-from" className="font-semibold text-slate-500">
              De
            </label>
            <input
              id="analytics-from"
              type="date"
              value={fromDate}
              onChange={(e) => {
                setPreset("custom");
                setFromDate(e.target.value);
              }}
              className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs tabular-nums outline-none focus:border-[#1C243C]"
            />
            <label htmlFor="analytics-to" className="font-semibold text-slate-500">
              Até
            </label>
            <input
              id="analytics-to"
              type="date"
              value={toDate}
              onChange={(e) => {
                setPreset("custom");
                setToDate(e.target.value);
              }}
              className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs tabular-nums outline-none focus:border-[#1C243C]"
            />
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-[#1C243C] hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" />
            Imprimir / PDF
          </button>
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-12 text-sm text-slate-500">
          <RefreshCw className="h-4 w-4 animate-spin text-[#D42E68]" />
          Calculando indicadores da campanha...
        </div>
      ) : (
        data && (
          <>
            {/* 1. Analytical KPI Strip */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-slate-500">
                    Ticket Médio por CPF
                  </p>
                  <TrendingUp className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#1C243C]">
                  {formatCentsToBrl(data.kpis.avgTicketCents)}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Média de{" "}
                  <strong>{data.kpis.avgVouchersPerRegistration}</strong>{" "}
                  vales/cadastro · {data.kpis.totalVouchers} vales
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-semibold text-slate-500">
                  Taxa de Aprovação
                </p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-emerald-700">
                  {data.kpis.approvalRatePct}%
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {data.kpis.approvedCount} aprovados ·{" "}
                  {data.kpis.rejectedCount} recusados · {data.kpis.pendingCount}{" "}
                  em análise
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-semibold text-slate-500">
                  Canal de Cadastro
                </p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#1C243C]">
                  {data.kpis.appCount}{" "}
                  <span className="text-xs font-semibold text-slate-500">
                    App
                  </span>{" "}
                  · {data.kpis.paperCount}{" "}
                  <span className="text-xs font-semibold text-amber-700">
                    Papel
                  </span>
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {data.kpis.validRegistrations} participações válidas no
                  período
                </p>
              </div>

              <div
                className={`rounded-2xl border bg-white p-4 ${
                  data.stockForecast.availableQty <= 0
                    ? "border-red-300 bg-red-50/40"
                    : data.stockForecast.estimatedDaysRemaining !== null &&
                        data.stockForecast.estimatedDaysRemaining <= 2
                      ? "border-amber-300 bg-amber-50/40"
                      : "border-slate-200"
                }`}
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-slate-600">
                    Projeção de Estoque
                  </p>
                  <Gift className="h-4 w-4 text-[#D42E68]" />
                </div>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#1C243C]">
                  {data.stockForecast.estimatedDaysRemaining !== null
                    ? `~${data.stockForecast.estimatedDaysRemaining} dias`
                    : "Sem projeção"}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Saldo <strong>{data.stockForecast.availableQty}</strong> ·
                  ritmo recente:{" "}
                  <strong>{data.stockForecast.recent3DayAvgPerDay}/dia</strong>
                </p>
              </div>
            </div>

            {/* 2. Daily Evolution Chart */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#1C243C]">
                    <BarChart3 className="h-4 w-4 text-[#D42E68]" />
                    Evolução Diária ({periodDescription})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Participações válidas por dia (excluindo recusados)
                  </p>
                </div>

                <div className="flex items-center gap-2 print:hidden">
                  <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setDailyMetric("count")}
                      className={`rounded-md px-2.5 py-1 transition ${
                        dailyMetric === "count"
                          ? "bg-white text-[#1C243C] shadow-2xs"
                          : "text-slate-500 hover:text-[#1C243C]"
                      }`}
                    >
                      Cadastros / dia
                    </button>
                    <button
                      type="button"
                      onClick={() => setDailyMetric("value")}
                      className={`rounded-md px-2.5 py-1 transition ${
                        dailyMetric === "value"
                          ? "bg-white text-[#1C243C] shadow-2xs"
                          : "text-slate-500 hover:text-[#1C243C]"
                      }`}
                    >
                      Volume (R$) / dia
                    </button>
                  </div>
                </div>
              </div>

              {data.dailySeries.length === 0 ? (
                <p className="rounded-xl bg-slate-50 p-6 text-center text-xs text-slate-500">
                  Nenhum dado no período selecionado.
                </p>
              ) : (
                <>
                  <div className="overflow-x-auto pb-2">
                    <div className="flex h-48 min-w-[520px] items-end gap-2 border-b border-slate-200 px-1 pt-6">
                      {data.dailySeries.map((day) => {
                        const metricVal =
                          dailyMetric === "count"
                            ? day.total
                            : day.totalValueCents;
                        const pct = Math.max(
                          4,
                          Math.round((metricVal / maxDailyTotal) * 100)
                        );
                        const appPartPct =
                          day.total > 0 ? (day.appCount / day.total) * 100 : 100;
                        const paperPartPct =
                          day.total > 0 ? (day.paperCount / day.total) * 100 : 0;

                        return (
                          <div
                            key={day.date}
                            className="group flex h-full flex-1 flex-col items-center justify-end gap-1"
                            title={`${day.label}: ${day.total} cadastros (${day.appCount} App, ${day.paperCount} Papel) · ${day.vouchers} vales · ${formatCentsToBrl(day.totalValueCents)}`}
                          >
                            <span className="text-[10px] font-bold tabular-nums text-slate-600">
                              {dailyMetric === "count"
                                ? day.total
                                : `${Math.round(day.totalValueCents / 100_000)}k`}
                            </span>
                            {dailyMetric === "count" ? (
                              <div
                                className="flex w-full max-w-[38px] flex-col-reverse overflow-hidden rounded-t-lg bg-slate-100 transition-all"
                                style={{ height: `${pct}%` }}
                              >
                                <div
                                  className="w-full bg-[#1C243C]"
                                  style={{ height: `${appPartPct}%` }}
                                />
                                {day.paperCount > 0 && (
                                  <div
                                    className="w-full bg-amber-400"
                                    style={{ height: `${paperPartPct}%` }}
                                  />
                                )}
                              </div>
                            ) : (
                              <div
                                className="w-full max-w-[38px] rounded-t-lg bg-[#D42E68] transition-all"
                                style={{ height: `${pct}%` }}
                              />
                            )}
                            <span className="text-[10px] font-semibold tabular-nums text-slate-500">
                              {day.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  {dailyMetric === "count" && (
                    <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-xs bg-[#1C243C]" />
                        App digital
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-xs bg-amber-400" />
                        Contingência papel
                      </span>
                    </div>
                  )}
                </>
              )}
            </section>

            {/* 3. Sectors & Payment Methods */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="mb-4 text-sm font-extrabold text-[#1C243C]">
                  Vales Conferidos por Setor
                </h2>
                <div className="space-y-3">
                  {data.bySector.map((row) => {
                    const meta = SECTORS[row.sector];
                    return (
                      <div
                        key={row.sector}
                        className="rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-3.5 w-3.5 rounded-full border border-black/15"
                              style={{ backgroundColor: meta.swatch }}
                            />
                            <span className="text-xs font-bold text-[#1C243C]">
                              Setor {meta.label}
                            </span>
                            <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold tabular-nums text-slate-600">
                              {row.pctValue}%
                            </span>
                          </div>
                          <div className="text-right tabular-nums">
                            <span className="text-xs font-extrabold text-[#1C243C]">
                              {formatCentsToBrl(row.totalValueCents)}
                            </span>
                            <span className="ml-1.5 text-[11px] text-slate-500">
                              ({row.count} {row.count === 1 ? "vale" : "vales"} ·
                              méd {formatCentsToBrl(row.avgVoucherCents)})
                            </span>
                          </div>
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.max(row.pctValue, row.count > 0 ? 3 : 0)}%`,
                              backgroundColor:
                                row.sector === "BRANCO" ? "#64748B" : meta.swatch,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#1C243C]">
                    <CreditCard className="h-4 w-4 text-[#D42E68]" />
                    Meios de Pagamento
                  </h2>
                  {data.unclassifiedPaymentVouchers > 0 && (
                    <span className="text-[11px] text-slate-400">
                      {data.unclassifiedPaymentVouchers} vales anteriores à regra
                    </span>
                  )}
                </div>

                <div className="space-y-3">
                  {data.paymentMethods.map((pm) => {
                    const meta = PAYMENT_METHOD_META[pm.method];
                    return (
                      <div
                        key={pm.method}
                        className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="rounded-full border px-2.5 py-0.5 text-[11px] font-bold"
                              style={{
                                backgroundColor: meta.bg,
                                color: meta.text,
                                borderColor: meta.border,
                              }}
                            >
                              {meta.label}
                            </span>
                            <span className="text-xs font-bold tabular-nums text-slate-600">
                              {pm.pctValue}% do volume
                            </span>
                          </div>
                          <div className="text-right tabular-nums">
                            <span className="text-xs font-extrabold text-[#1C243C]">
                              {formatCentsToBrl(pm.totalValueCents)}
                            </span>
                            <span className="ml-1.5 text-[11px] text-slate-500">
                              ({pm.count} vales · {pm.pctCount}%)
                            </span>
                          </div>
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.max(pm.pctValue, pm.count > 0 ? 3 : 0)}%`,
                              backgroundColor: meta.text,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* 4. Ticket Brackets & Hourly Peak Flow */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="mb-4 text-sm font-extrabold text-[#1C243C]">
                  Distribuição por Faixa de Compra (por CPF)
                </h2>
                <div className="space-y-3">
                  {data.ticketBrackets.map((b) => (
                    <div key={b.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#1C243C]">
                          {b.label}
                        </span>
                        <span className="font-bold tabular-nums text-slate-600">
                          {b.count} clientes ({b.pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-[#1C243C]"
                          style={{
                            width: `${Math.max(b.pct, b.count > 0 ? 2 : 0)}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#1C243C]">
                      <Clock className="h-4 w-4 text-[#D42E68]" />
                      Horários de Pico (Fluxo no App)
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Horário de Fortaleza (08h–20h) · exclui importação em lote
                      do papel
                    </p>
                  </div>
                  {peakHour && peakHour.count > 0 && (
                    <span className="rounded-full bg-pink-50 px-2.5 py-1 text-[11px] font-bold text-[#D42E68]">
                      Pico: {peakHour.label} ({peakHour.count})
                    </span>
                  )}
                </div>

                <div className="flex h-40 items-end gap-1.5 border-b border-slate-200 pt-5">
                  {data.hourlyFlow.map((h) => {
                    const pct =
                      h.count > 0
                        ? Math.max(6, Math.round((h.count / maxHourly) * 100))
                        : 0;
                    const isPeak =
                      peakHour && h.count > 0 && h.hour === peakHour.hour;
                    return (
                      <div
                        key={h.hour}
                        className="flex h-full flex-1 flex-col items-center justify-end gap-1"
                        title={`${h.label}: ${h.count} cadastros`}
                      >
                        <span className="text-[10px] font-bold tabular-nums text-slate-500">
                          {h.count > 0 ? h.count : ""}
                        </span>
                        <div
                          className={`w-full rounded-t-md transition-all ${
                            isPeak ? "bg-[#D42E68]" : "bg-[#1C243C]/80"
                          }`}
                          style={{ height: `${pct}%` }}
                        />
                        <span className="text-[10px] font-semibold tabular-nums text-slate-500">
                          {h.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* 5. Top 10 Stores & Top 10 Streets */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="mb-4 flex items-center gap-2 text-sm font-extrabold text-[#1C243C]">
                  <Store className="h-4 w-4 text-[#D42E68]" />
                  Top 10 Lojas por Volume
                </h2>
                {data.topStores.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Nenhuma loja identificada neste período.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {data.topStores.map((s, idx) => {
                      const pct = Math.max(
                        4,
                        Math.round((s.totalValueCents / maxStoreValue) * 100)
                      );
                      return (
                        <div key={s.name} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="truncate font-bold text-[#1C243C]">
                              {idx + 1}. {s.name}
                            </span>
                            <span className="shrink-0 tabular-nums font-extrabold text-[#1C243C]">
                              {formatCentsToBrl(s.totalValueCents)}{" "}
                              <span className="font-medium text-slate-500">
                                ({s.count})
                              </span>
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-[#D42E68]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="mb-4 flex items-center gap-2 text-sm font-extrabold text-[#1C243C]">
                  <MapPin className="h-4 w-4 text-[#D42E68]" />
                  Top 10 Ruas / Corredores do Shopping
                </h2>
                {data.topStreets.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Nenhuma rua identificada neste período.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {data.topStreets.map((st, idx) => {
                      const pct = Math.max(
                        4,
                        Math.round((st.totalValueCents / maxStreetValue) * 100)
                      );
                      const sectorMeta = st.sector ? SECTORS[st.sector] : null;
                      const barColor = sectorMeta
                        ? st.sector === "BRANCO"
                          ? "#64748B"
                          : sectorMeta.swatch
                        : "#C9972B";
                      return (
                        <div
                          key={`${st.sector ?? "NONE"}-${st.name}`}
                          className="space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="flex min-w-0 items-center gap-1.5 font-bold text-[#1C243C]">
                              <span className="truncate">
                                {idx + 1}. {st.name}
                              </span>
                              {sectorMeta && (
                                <span
                                  className="inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-bold"
                                  style={{
                                    backgroundColor: sectorMeta.bg,
                                    color: sectorMeta.text,
                                    borderColor: sectorMeta.border,
                                  }}
                                >
                                  <span
                                    className="h-2 w-2 rounded-full border border-black/15"
                                    style={{ backgroundColor: sectorMeta.swatch }}
                                  />
                                  {sectorMeta.label}
                                </span>
                              )}
                            </span>
                            <span className="shrink-0 tabular-nums font-extrabold text-[#1C243C]">
                              {formatCentsToBrl(st.totalValueCents)}{" "}
                              <span className="font-medium text-slate-500">
                                ({st.count})
                              </span>
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: barColor,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>

            {/* 6. Geographic Origin: Top 10 Cities & Top 10 Neighborhoods */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="mb-4 flex items-center gap-2 text-sm font-extrabold text-[#1C243C]">
                  <MapPin className="h-4 w-4 text-emerald-700" />
                  Origem dos Clientes — Top 10 Cidades
                </h2>
                {data.topCities.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Nenhuma cidade informada neste período.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {data.topCities.map((c, idx) => {
                      const pct = Math.max(
                        4,
                        Math.round((c.count / maxCityCount) * 100)
                      );
                      return (
                        <div key={c.name} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="truncate font-bold text-[#1C243C]">
                              {idx + 1}. {c.name}
                            </span>
                            <span className="shrink-0 tabular-nums font-bold text-slate-600">
                              {c.count} clientes ({c.pct}%)
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-emerald-600"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="mb-4 flex items-center gap-2 text-sm font-extrabold text-[#1C243C]">
                  <MapPin className="h-4 w-4 text-sky-700" />
                  Origem dos Clientes — Top 10 Bairros
                </h2>
                {data.topNeighborhoods.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Nenhum bairro informado neste período.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {data.topNeighborhoods.map((n, idx) => {
                      const pct = Math.max(
                        4,
                        Math.round((n.count / maxNeighborhoodCount) * 100)
                      );
                      return (
                        <div key={n.name} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="truncate font-bold text-[#1C243C]">
                              {idx + 1}. {n.name}
                            </span>
                            <span className="shrink-0 tabular-nums font-bold text-slate-600">
                              {n.count} clientes ({n.pct}%)
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-sky-600"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>

            {/* Compact LGPD & Security Footer */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
                <strong className="text-[#1C243C]">
                  Conformidade LGPD &amp; Segurança:
                </strong>
                <span>
                  aceite explícito com timestamp, imagens armazenadas fora da
                  pasta pública com acesso restrito por sessão autenticada e
                  exclusão definitiva integrada.
                </span>
              </div>
            </section>
          </>
        )
      )}
    </div>
  );
}
