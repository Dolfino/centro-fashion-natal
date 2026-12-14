"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Gift,
  Lock,
  LogOut,
  MapPin,
  PackagePlus,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { BrandMark } from "./BrandMark";
import type { UserRole } from "@/lib/auth";
import {
  GIFT_MOVEMENT_META,
  GiftMovementValue,
  PAYMENT_METHOD_LIST,
  PAYMENT_METHOD_META,
  PaymentMethodValue,
  SECTOR_LIST,
  SECTORS,
  STATUS_META,
  STREETS_BY_SECTOR,
  RegistrationStatusValue,
  SectorValue,
} from "@/lib/constants";
import {
  formatCentsToBrl,
  formatCurrencyInput,
  parseBrlToCents,
} from "@/lib/validation";

interface GiftStockInfo {
  name: string;
  availableQty: number;
  totalDelivered: number;
  updatedAt?: string;
}

interface GiftMovementRow {
  id: string;
  type: GiftMovementValue;
  delta: number;
  balanceAfter: number;
  reason: string | null;
  actorRole: string;
  registrationCode: string | null;
  registrationName: string | null;
  createdAt: string;
}

interface StatsResponse {
  summary: {
    total: number;
    pending: number;
    approved: number;
    rejected: number;
    todayCount: number;
    totalVouchers: number;
    totalValueCents?: number;
  };
  bySector?: {
    sector: SectorValue;
    count: number;
    totalValueCents: number;
  }[];
  giftStock: GiftStockInfo;
}

interface VoucherRow {
  id: string;
  valueCents: number;
  storeName: string | null;
  sector: SectorValue | null;
  street: string | null;
  boxNumber: string | null;
  purchaseDate: string | null;
  paymentMethod: PaymentMethodValue | null;
  hasImage: boolean;
  hasReceiptImage: boolean;
}

interface RegistrationRow {
  id: string;
  code: string;
  fullName: string;
  cpf: string;
  cpfDigits: string;
  phone: string;
  email: string;
  addressStreet: string;
  addressNumber: string;
  addressComplement: string | null;
  addressNeighborhood: string;
  addressCity: string;
  totalValueCents: number;
  lgpdAccepted: boolean;
  lgpdAcceptedAt: string;
  status: RegistrationStatusValue;
  reviewNotes: string | null;
  reviewedAt: string | null;
  giftDeliveredAt: string | null;
  createdAt: string;
  hasDocumentImage: boolean;
  vouchers: VoucherRow[];
}

interface VoucherEditState {
  id: string;
  valueRaw: string;
  storeName: string;
  sector: SectorValue | "";
  street: string;
  boxNumber: string;
  purchaseDate: string;
  paymentMethod: PaymentMethodValue | "";
  hasImage: boolean;
  hasReceiptImage: boolean;
}

type Tab = "registrations" | "overview" | "stock";

function formatDateTimePtBr(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(iso));
}

function centsToRawInput(cents: number | null | undefined): string {
  if (cents == null || cents <= 0) return "";
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function AdminDashboard() {
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [role, setRole] = useState<UserRole | null>(null);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [tab, setTab] = useState<Tab>("registrations");
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [registrations, setRegistrations] = useState<RegistrationRow[]>([]);
  const [giftStock, setGiftStock] = useState<GiftStockInfo | null>(null);
  const [giftMovements, setGiftMovements] = useState<GiftMovementRow[]>([]);

  // Gift stock form state (admin only)
  const [stockMode, setStockMode] = useState<"ENTRADA" | "AJUSTE">("ENTRADA");
  const [stockQty, setStockQty] = useState("");
  const [stockReason, setStockReason] = useState("");
  const [stockError, setStockError] = useState<string | null>(null);
  const [savingStock, setSavingStock] = useState(false);

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sectorFilter, setSectorFilter] = useState("");

  // Review modal state
  const [reviewing, setReviewing] = useState<RegistrationRow | null>(null);
  const [editVouchers, setEditVouchers] = useState<VoucherEditState[]>([]);
  const [editNotes, setEditNotes] = useState("");
  const [modalError, setModalError] = useState<string | null>(null);
  const [savingReview, setSavingReview] = useState(false);

  const isAdmin = role === "admin";

  const clearSession = useCallback(() => {
    setAuthenticated(false);
    setRole(null);
    setStats(null);
    setRegistrations([]);
    setGiftStock(null);
    setGiftMovements([]);
  }, []);

  const fetchStats = useCallback(async () => {
    const res = await fetch("/api/stats", { cache: "no-store" });
    if (res.status === 401) {
      clearSession();
      return;
    }
    if (res.ok) {
      const data: StatsResponse = await res.json();
      setStats(data);
      if (data.giftStock) {
        setGiftStock((prev) => ({ ...prev, ...data.giftStock }));
      }
    }
  }, [clearSession]);

  const fetchRegistrations = useCallback(async () => {
    const params = new URLSearchParams();
    if (search.trim()) params.set("q", search.trim());
    if (statusFilter) params.set("status", statusFilter);
    if (sectorFilter) params.set("sector", sectorFilter);

    const res = await fetch(`/api/registrations?${params.toString()}`, {
      cache: "no-store",
    });
    if (res.status === 401) {
      clearSession();
      return;
    }
    if (res.ok) {
      const data = await res.json();
      setRegistrations(data.registrations || []);
    }
  }, [search, statusFilter, sectorFilter, clearSession]);

  const fetchGiftStock = useCallback(async () => {
    if (!isAdmin) return;
    const res = await fetch("/api/gift-stock", { cache: "no-store" });
    if (res.status === 401) {
      clearSession();
      return;
    }
    if (res.ok) {
      const data = await res.json();
      if (data.stock) setGiftStock(data.stock);
      if (Array.isArray(data.movements)) setGiftMovements(data.movements);
    }
  }, [isAdmin, clearSession]);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([fetchStats(), fetchRegistrations(), fetchGiftStock()]);
    } finally {
      setLoading(false);
    }
  }, [fetchStats, fetchRegistrations, fetchGiftStock]);

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        setAuthenticated(Boolean(d.authenticated));
        setRole(d.role === "admin" || d.role === "promoter" ? d.role : null);
      })
      .finally(() => setAuthChecked(true));
  }, []);

  useEffect(() => {
    if (!isAdmin && tab !== "registrations") {
      setTab("registrations");
    }
  }, [isAdmin, tab]);

  useEffect(() => {
    if (authenticated) {
      refreshAll();
    }
  }, [authenticated, refreshAll]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError(null);
    setLoggingIn(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.error || "Senha inválida.");
        return;
      }
      setPassword("");
      setRole(data.role === "admin" || data.role === "promoter" ? data.role : null);
      setAuthenticated(true);
    } catch {
      setLoginError("Erro de conexão com o servidor.");
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    clearSession();
  }

  function openReviewModal(row: RegistrationRow) {
    setReviewing(row);
    setEditVouchers(
      row.vouchers.map((v) => ({
        id: v.id,
        valueRaw: centsToRawInput(v.valueCents),
        storeName: v.storeName ?? "",
        sector: v.sector ?? "",
        street: v.street ?? "",
        boxNumber: v.boxNumber ?? "",
        purchaseDate: v.purchaseDate ?? "",
        paymentMethod: v.paymentMethod ?? "",
        hasImage: v.hasImage,
        hasReceiptImage: v.hasReceiptImage,
      }))
    );
    setEditNotes(row.reviewNotes ?? "");
    setModalError(null);
  }

  function updateEditVoucher(id: string, patch: Partial<VoucherEditState>) {
    setEditVouchers((prev) =>
      prev.map((v) => (v.id === id ? { ...v, ...patch } : v))
    );
  }

  function handleVoucherSectorSelect(id: string, sector: SectorValue) {
    setEditVouchers((prev) =>
      prev.map((v) => {
        if (v.id !== id) return v;
        if (v.sector === sector) {
          return { ...v, sector: "", street: "" };
        }
        const validStreets = STREETS_BY_SECTOR[sector];
        const keepStreet = validStreets.includes(v.street) ? v.street : "";
        return { ...v, sector, street: keepStreet };
      })
    );
  }

  async function handleSaveReview(nextStatus: RegistrationStatusValue) {
    if (!reviewing) return;
    setModalError(null);

    const preparedVouchers = [];
    for (let i = 0; i < editVouchers.length; i++) {
      const v = editVouchers[i];
      const cents = v.valueRaw.trim() ? parseBrlToCents(v.valueRaw) : 0;
      if (!Number.isFinite(cents) || cents < 0) {
        setModalError(`Vale-Troca #${i + 1}: valor inválido.`);
        return;
      }
      if (v.street && !v.sector) {
        setModalError(
          `Vale-Troca #${i + 1}: selecione o setor correspondente à rua.`
        );
        return;
      }
      preparedVouchers.push({
        id: v.id,
        valueCents: cents,
        storeName: v.storeName.trim() || null,
        sector: v.sector || null,
        street: v.street || null,
        boxNumber: v.boxNumber.trim() || null,
        purchaseDate: v.purchaseDate || null,
        paymentMethod: v.paymentMethod || null,
      });
    }

    setSavingReview(true);
    try {
      const res = await fetch(`/api/registrations/${reviewing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          reviewNotes: editNotes.trim() || null,
          vouchers: preparedVouchers,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setModalError(data.error || "Não foi possível salvar a análise.");
        return;
      }

      setFeedback(
        `Cadastro ${reviewing.code} atualizado para "${STATUS_META[nextStatus].label}".`
      );
      setReviewing(null);
      await refreshAll();
    } catch {
      setModalError("Erro de conexão ao salvar análise.");
    } finally {
      setSavingReview(false);
    }
  }

  async function handleStockSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStockError(null);

    const parsedQty = Number.parseInt(stockQty.trim(), 10);
    if (!Number.isInteger(parsedQty) || parsedQty === 0) {
      setStockError("Informe uma quantidade inteira diferente de zero.");
      return;
    }
    if (stockMode === "ENTRADA" && parsedQty < 0) {
      setStockError("Na entrada de estoque, informe um número positivo.");
      return;
    }
    if (stockMode === "AJUSTE" && !stockReason.trim()) {
      setStockError("Informe o motivo do ajuste manual.");
      return;
    }

    setSavingStock(true);
    try {
      const res = await fetch("/api/gift-stock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: stockMode,
          delta: parsedQty,
          reason:
            stockReason.trim() ||
            (stockMode === "ENTRADA" ? "Reposição de estoque" : null),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStockError(data.error || "Não foi possível atualizar o estoque.");
        return;
      }
      setStockQty("");
      setStockReason("");
      setFeedback(
        `Estoque atualizado! Saldo atual: ${data.stock.availableQty} brindes.`
      );
      await refreshAll();
    } catch {
      setStockError("Erro de conexão ao atualizar estoque.");
    } finally {
      setSavingStock(false);
    }
  }

  async function handleDeleteRegistration(row: RegistrationRow) {
    if (!isAdmin) return;
    const confirmed = confirm(
      `Excluir definitivamente o cadastro ${row.code} (${row.fullName || row.cpf}) e apagar todas as imagens do servidor? Esta ação atende solicitações LGPD e não pode ser desfeita.`
    );
    if (!confirmed) return;

    const res = await fetch(`/api/registrations/${row.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      if (reviewing?.id === row.id) {
        setReviewing(null);
      }
      setFeedback(`Cadastro ${row.code} e documentos removidos.`);
      await refreshAll();
    } else {
      const data = await res.json().catch(() => ({}));
      setFeedback(data.error || "Erro ao excluir cadastro.");
    }
  }

  const exportUrl = (() => {
    const params = new URLSearchParams();
    if (search.trim()) params.set("q", search.trim());
    if (statusFilter) params.set("status", statusFilter);
    if (sectorFilter) params.set("sector", sectorFilter);
    const qs = params.toString();
    return qs ? `/api/export?${qs}` : "/api/export";
  })();

  if (!authChecked) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-sm text-slate-500">
        Verificando acesso...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#1C243C] px-4 py-8">
        <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
          <div className="mb-4 flex items-center gap-3">
            <BrandMark className="h-9 w-9 text-[#1C243C]" />
            <div>
              <h1 className="text-lg font-extrabold text-[#1C243C]">
                Painel — Campanha de Natal
              </h1>
              <p className="text-xs text-slate-500">
                Centro Fashion · Triagem e Gestão
              </p>
            </div>
          </div>

          <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
            <ShieldCheck className="h-4 w-4 shrink-0 text-amber-700" />
            <span>Acesso restrito à equipe do Centro Fashion</span>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label
                htmlFor="admin-password"
                className="mb-1 block text-xs font-semibold text-slate-600"
              >
                Senha de acesso
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="admin-password"
                  type="password"
                  required
                  autoFocus
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Digite a senha"
                  className="w-full rounded-xl border border-slate-300 py-3 pl-10 pr-3.5 text-sm outline-none focus:border-[#1C243C] focus:ring-2 focus:ring-[#1C243C]/15"
                />
              </div>
            </div>

            {loginError && (
              <p className="text-xs font-semibold text-red-600">{loginError}</p>
            )}

            <button
              type="submit"
              disabled={loggingIn}
              className="w-full rounded-xl bg-[#1C243C] py-3 text-sm font-bold text-white transition hover:bg-[#273152] disabled:opacity-60"
            >
              {loggingIn ? "Entrando..." : "Entrar no painel"}
            </button>
          </form>

          <div className="mt-5 border-t border-slate-100 pt-4">
            <Link
              href="/"
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-xs font-bold text-[#1C243C] transition hover:bg-slate-100"
            >
              <ArrowLeft className="h-4 w-4 text-[#D42E68]" />
              É cliente? Voltar para o cadastro da campanha
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#F4F5F8] pb-12">
      {/* Header */}
      <header className="border-b border-white/10 bg-[#1C243C] text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <div className="flex items-center gap-3">
            <BrandMark className="h-8 w-8 text-white" />
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="text-base font-extrabold tracking-tight">
                  Centro Fashion — Campanha de Natal
                </h1>
                <Sparkles className="h-3.5 w-3.5 text-[#C9972B]" />
                <span
                  className={`ml-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    isAdmin
                      ? "bg-[#C9972B]/25 text-amber-200"
                      : "bg-sky-400/20 text-sky-200"
                  }`}
                >
                  {isAdmin ? "Administrador" : "Promotora · Posto de Troca"}
                </span>
              </div>
              <p className="text-xs text-slate-300">
                Triagem de vales-troca, conferência documental e entrega de
                brindes
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/"
              className="flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Formulário
            </Link>
            {isAdmin && (
              <a
                href={exportUrl}
                className="flex items-center gap-1.5 rounded-lg bg-[#D42E68] px-3 py-2 text-xs font-bold text-white hover:bg-[#b92458]"
              >
                <Download className="h-3.5 w-3.5" />
                Exportar CSV
              </a>
            )}
            <button
              type="button"
              onClick={refreshAll}
              className="flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/15"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              Atualizar
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sair
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto flex max-w-6xl gap-1 px-4">
          <button
            type="button"
            onClick={() => setTab("registrations")}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-bold transition ${
              tab === "registrations"
                ? "border-[#D42E68] text-white"
                : "border-transparent text-slate-400 hover:text-white"
            }`}
          >
            <Users className="h-4 w-4" />
            Cadastros &amp; Triagem
            {stats && stats.summary.pending > 0 && (
              <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums text-[#1C243C]">
                {stats.summary.pending}
              </span>
            )}
          </button>
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => setTab("overview")}
                className={`flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-bold transition ${
                  tab === "overview"
                    ? "border-[#D42E68] text-white"
                    : "border-transparent text-slate-400 hover:text-white"
                }`}
              >
                <BarChart3 className="h-4 w-4" />
                Visão Geral &amp; Setores
              </button>
              <button
                type="button"
                onClick={() => setTab("stock")}
                className={`flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-bold transition ${
                  tab === "stock"
                    ? "border-[#D42E68] text-white"
                    : "border-transparent text-slate-400 hover:text-white"
                }`}
              >
                <Gift className="h-4 w-4" />
                Estoque de Brindes
                {giftStock && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                      giftStock.availableQty <= 0
                        ? "bg-red-500 text-white"
                        : giftStock.availableQty <= 10
                          ? "bg-amber-400 text-[#1C243C]"
                          : "bg-white/15 text-white"
                    }`}
                  >
                    {giftStock.availableQty}
                  </span>
                )}
              </button>
            </>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-6">
        {feedback && (
          <div className="mb-4 flex items-center justify-between rounded-xl border border-[#1C243C]/15 bg-white px-4 py-3 text-sm font-medium text-[#1C243C] shadow-xs">
            <span>{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-xs font-bold text-slate-400 hover:text-slate-700"
            >
              Fechar
            </button>
          </div>
        )}

        {/* KPI Summary Strip */}
        {stats && (
          <div
            className={`mb-6 grid grid-cols-2 gap-3 ${
              isAdmin ? "lg:grid-cols-6" : "lg:grid-cols-5"
            }`}
          >
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold text-slate-500">
                Cadastros / Vales
              </p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#1C243C]">
                {stats.summary.total}{" "}
                <span className="text-xs font-semibold text-slate-400">
                  ({stats.summary.totalVouchers} vales)
                </span>
              </p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-white p-4">
              <p className="text-xs font-semibold text-amber-700">
                Em análise
              </p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-amber-700">
                {stats.summary.pending}
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-white p-4">
              <p className="text-xs font-semibold text-emerald-700">
                Aprovados
              </p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-emerald-700">
                {stats.summary.approved}
              </p>
            </div>
            <div className="rounded-2xl border border-red-200 bg-white p-4">
              <p className="text-xs font-semibold text-red-700">Recusados</p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-red-700">
                {stats.summary.rejected}
              </p>
            </div>
            <div
              className={`rounded-2xl border bg-white p-4 ${
                stats.giftStock.availableQty <= 0
                  ? "border-red-300 bg-red-50/40"
                  : stats.giftStock.availableQty <= 10
                    ? "border-amber-300 bg-amber-50/40"
                    : "border-slate-200"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <p className="text-xs font-semibold text-slate-600">
                  Estoque de Brindes
                </p>
                <Gift className="h-3.5 w-3.5 text-[#D42E68]" />
              </div>
              <p
                className={`mt-1 text-2xl font-extrabold tabular-nums ${
                  stats.giftStock.availableQty <= 0
                    ? "text-red-700"
                    : stats.giftStock.availableQty <= 10
                      ? "text-amber-700"
                      : "text-[#1C243C]"
                }`}
              >
                {stats.giftStock.availableQty}{" "}
                <span className="text-xs font-semibold text-slate-400">
                  ({stats.giftStock.totalDelivered} entregues)
                </span>
              </p>
            </div>
            {isAdmin && stats.summary.totalValueCents !== undefined && (
              <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 lg:col-span-1">
                <p className="text-xs font-semibold text-slate-500">
                  Volume em Vales
                </p>
                <p className="mt-1 text-xl font-extrabold tabular-nums text-emerald-700">
                  {formatCentsToBrl(stats.summary.totalValueCents)}
                </p>
              </div>
            )}
          </div>
        )}

        {/* TAB 1: REGISTRATIONS & TRIAGE */}
        {tab === "registrations" && (
          <div className="space-y-4">
            {/* Filters */}
            <div className="grid grid-cols-1 gap-2.5 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-4">
              <div className="relative sm:col-span-2">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Buscar por protocolo, nome, CPF, telefone, cidade ou loja"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#1C243C]"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filtrar por status"
                className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#1C243C]"
              >
                <option value="">Todos os status</option>
                <option value="PENDENTE">Em análise</option>
                <option value="APROVADO">Aprovado</option>
                <option value="RECUSADO">Recusado</option>
              </select>

              <select
                value={sectorFilter}
                onChange={(e) => setSectorFilter(e.target.value)}
                aria-label="Filtrar por setor"
                className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#1C243C]"
              >
                <option value="">Todos os setores</option>
                {SECTOR_LIST.map((s) => (
                  <option key={s.value} value={s.value}>
                    Setor {s.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Registrations List */}
            {registrations.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                Nenhum cadastro encontrado com os filtros atuais.
              </div>
            ) : (
              <div className="space-y-2.5">
                {registrations.map((row) => {
                  const statusMeta = STATUS_META[row.status];
                  return (
                    <div
                      key={row.id}
                      className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:flex-row sm:items-center"
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-lg bg-[#1C243C] px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-white">
                            {row.code}
                          </span>
                          <span
                            className="rounded-full border px-2.5 py-0.5 text-[11px] font-bold"
                            style={{
                              backgroundColor: statusMeta.bg,
                              color: statusMeta.text,
                              borderColor: statusMeta.border,
                            }}
                          >
                            {statusMeta.label}
                          </span>
                          <span className="text-sm font-extrabold text-[#1C243C]">
                            {row.fullName || "Participante"}
                          </span>
                          <span className="text-xs font-semibold tabular-nums text-slate-500">
                            CPF {row.cpf}
                          </span>
                          {row.giftDeliveredAt && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-800">
                              <Gift className="h-3 w-3" />
                              Brinde entregue
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                          {row.phone && (
                            <span className="tabular-nums">{row.phone}</span>
                          )}
                          {row.addressCity && (
                            <span>
                              · {row.addressNeighborhood} — {row.addressCity}
                            </span>
                          )}
                          <span className="text-slate-400">
                            · {formatDateTimePtBr(row.createdAt)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-extrabold tabular-nums text-emerald-700">
                            {formatCentsToBrl(row.totalValueCents)} (
                            {row.vouchers.length}{" "}
                            {row.vouchers.length === 1 ? "vale" : "vales"})
                          </span>
                          {row.vouchers.map((v, idx) => {
                            const sectorMeta = v.sector
                              ? SECTORS[v.sector]
                              : null;
                            return (
                              <span
                                key={v.id}
                                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700"
                                style={
                                  sectorMeta
                                    ? {
                                        backgroundColor: sectorMeta.bg,
                                        color: sectorMeta.text,
                                        borderColor: sectorMeta.border,
                                      }
                                    : undefined
                                }
                              >
                                #{idx + 1} · {formatCentsToBrl(v.valueCents)}
                                {sectorMeta ? ` · ${sectorMeta.label}` : ""}
                                {v.paymentMethod
                                  ? ` · ${PAYMENT_METHOD_META[v.paymentMethod].label}`
                                  : ""}
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openReviewModal(row)}
                          className="flex items-center gap-1.5 rounded-xl bg-[#1C243C] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#273152]"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Analisar
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => handleDeleteRegistration(row)}
                            title="Excluir cadastro e documentos (LGPD)"
                            className="rounded-xl border border-red-200 bg-red-50 p-2.5 text-red-700 transition hover:bg-red-100"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: OVERVIEW BY SECTOR (Admin Only) */}
        {isAdmin && tab === "overview" && stats && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="mb-4 text-sm font-extrabold text-[#1C243C]">
                Vales Conferidos por Setor
              </h2>
              <div className="space-y-2.5">
                {(stats.bySector ?? []).map((row) => {
                  const meta = SECTORS[row.sector];
                  return (
                    <div
                      key={row.sector}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-4 w-4 rounded-full border border-black/15"
                          style={{ backgroundColor: meta.swatch }}
                        />
                        <span className="text-sm font-bold text-[#1C243C]">
                          Setor {meta.label}
                        </span>
                      </div>
                      <div className="text-right tabular-nums">
                        <span className="text-sm font-extrabold text-[#1C243C]">
                          {formatCentsToBrl(row.totalValueCents)}
                        </span>
                        <span className="ml-2 text-xs text-slate-500">
                          ({row.count} {row.count === 1 ? "vale" : "vales"})
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="mb-3 flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-emerald-700" />
                <h2 className="text-sm font-extrabold text-[#1C243C]">
                  Conformidade LGPD &amp; Segurança
                </h2>
              </div>
              <ul className="space-y-2.5 text-xs leading-relaxed text-slate-600">
                <li className="rounded-xl bg-slate-50 p-3">
                  Todos os cadastros registram timestamp explícito de aceite do
                  Aviso de Privacidade antes do envio das imagens.
                </li>
                <li className="rounded-xl bg-slate-50 p-3">
                  As fotos dos vales-troca e do documento oficial ficam fora da
                  pasta pública e são servidas exclusivamente mediante sessão
                  administrativa autenticada.
                </li>
                <li className="rounded-xl bg-slate-50 p-3">
                  A exclusão de um cadastro na aba de triagem remove
                  simultaneamente o registro no PostgreSQL e todos os arquivos
                  de imagem do volume persistente.
                </li>
              </ul>
            </section>
          </div>
        )}

        {/* TAB 3: GIFT STOCK MANAGEMENT (Admin Only) */}
        {isAdmin && tab === "stock" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
            <div className="space-y-4 lg:col-span-2">
              <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Gift className="h-5 w-5 text-[#D42E68]" />
                    <h2 className="text-sm font-extrabold text-[#1C243C]">
                      {giftStock?.name ?? "Brinde Campanha de Natal"}
                    </h2>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <p className="text-xs font-semibold text-slate-500">
                      Disponível em estoque
                    </p>
                    <p
                      className={`mt-1 text-2xl font-extrabold tabular-nums ${
                        (giftStock?.availableQty ?? 0) <= 0
                          ? "text-red-700"
                          : (giftStock?.availableQty ?? 0) <= 10
                            ? "text-amber-700"
                            : "text-emerald-700"
                      }`}
                    >
                      {giftStock?.availableQty ?? 0}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <p className="text-xs font-semibold text-slate-500">
                      Total entregue
                    </p>
                    <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#1C243C]">
                      {giftStock?.totalDelivered ?? 0}
                    </p>
                  </div>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-slate-500">
                  Cada cadastro aprovado desconta automaticamente{" "}
                  <strong>1 brinde</strong>. Caso um cadastro aprovado seja
                  revertido para pendente ou recusado, 1 unidade retorna ao
                  saldo.
                </p>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="mb-3 text-sm font-extrabold text-[#1C243C]">
                  Movimentar estoque
                </h2>

                <div className="mb-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setStockMode("ENTRADA");
                      setStockError(null);
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border-2 px-3 py-2 text-xs font-bold transition ${
                      stockMode === "ENTRADA"
                        ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                        : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                    }`}
                  >
                    <PackagePlus className="h-3.5 w-3.5" />
                    Entrada / Reposição
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStockMode("AJUSTE");
                      setStockError(null);
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border-2 px-3 py-2 text-xs font-bold transition ${
                      stockMode === "AJUSTE"
                        ? "border-amber-500 bg-amber-50 text-amber-800"
                        : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                    }`}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    Ajuste Manual
                  </button>
                </div>

                <form onSubmit={handleStockSubmit} className="space-y-3">
                  <div>
                    <label
                      htmlFor="stock-qty"
                      className="mb-1 block text-xs font-semibold text-slate-600"
                    >
                      {stockMode === "ENTRADA"
                        ? "Quantidade a adicionar *"
                        : "Diferença (+ para somar, - para subtrair) *"}
                    </label>
                    <input
                      id="stock-qty"
                      type="number"
                      required
                      placeholder={stockMode === "ENTRADA" ? "Ex.: 200" : "Ex.: -5 ou 10"}
                      value={stockQty}
                      onChange={(e) => setStockQty(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-bold tabular-nums outline-none focus:border-[#1C243C]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="stock-reason"
                      className="mb-1 block text-xs font-semibold text-slate-600"
                    >
                      {stockMode === "ENTRADA"
                        ? "Observação (opcional)"
                        : "Motivo do ajuste *"}
                    </label>
                    <input
                      id="stock-reason"
                      type="text"
                      required={stockMode === "AJUSTE"}
                      placeholder={
                        stockMode === "ENTRADA"
                          ? "Ex.: Lote inicial / Reposição turno tarde"
                          : "Ex.: Contagem física / Brinde avariado"
                      }
                      value={stockReason}
                      onChange={(e) => setStockReason(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#1C243C]"
                    />
                  </div>

                  {stockError && (
                    <p className="text-xs font-bold text-red-600">
                      {stockError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={savingStock}
                    className="w-full rounded-xl bg-[#1C243C] py-2.5 text-xs font-bold text-white transition hover:bg-[#273152] disabled:opacity-60"
                  >
                    {savingStock
                      ? "Salvando..."
                      : stockMode === "ENTRADA"
                        ? "Registrar entrada"
                        : "Aplicar ajuste"}
                  </button>
                </form>
              </section>
            </div>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-3">
              <h2 className="mb-4 text-sm font-extrabold text-[#1C243C]">
                Histórico de movimentações (últimas 50)
              </h2>
              {giftMovements.length === 0 ? (
                <p className="rounded-xl bg-slate-50 p-6 text-center text-xs text-slate-500">
                  Nenhuma movimentação registrada até o momento.
                </p>
              ) : (
                <div className="space-y-2">
                  {giftMovements.map((m) => {
                    const meta = GIFT_MOVEMENT_META[m.type];
                    return (
                      <div
                        key={m.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className="rounded-full border px-2 py-0.5 text-[10px] font-bold"
                              style={{
                                backgroundColor: meta.bg,
                                color: meta.text,
                                borderColor: meta.border,
                              }}
                            >
                              {meta.label}
                            </span>
                            <span className="font-bold text-[#1C243C]">
                              {m.reason || "Movimentação"}
                            </span>
                            {m.registrationCode && (
                              <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-slate-700">
                                {m.registrationCode}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500">
                            {formatDateTimePtBr(m.createdAt)} · Perfil:{" "}
                            {m.actorRole === "admin" ? "Admin" : "Promotora"}
                          </p>
                        </div>

                        <div className="text-right tabular-nums">
                          <span
                            className={`text-sm font-extrabold ${
                              m.delta > 0 ? "text-emerald-700" : "text-red-700"
                            }`}
                          >
                            {m.delta > 0 ? `+${m.delta}` : m.delta}
                          </span>
                          <p className="text-[11px] text-slate-500">
                            Saldo: <strong>{m.balanceAfter}</strong>
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {/* TRIAGE / REVIEW MODAL */}
      {reviewing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5"
          onClick={() => !savingReview && setReviewing(null)}
        >
          <div
            className="flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-200 bg-[#1C243C] px-5 py-3.5 text-white">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-white/15 px-2 py-0.5 text-xs font-extrabold tabular-nums">
                    {reviewing.code}
                  </span>
                  <span className="text-sm font-extrabold">
                    {reviewing.fullName || "Participante"}
                  </span>
                  <span className="text-xs tabular-nums text-slate-300">
                    CPF {reviewing.cpf}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-300">
                  Enviado em {formatDateTimePtBr(reviewing.createdAt)} ·{" "}
                  {reviewing.vouchers.length}{" "}
                  {reviewing.vouchers.length === 1 ? "vale" : "vales"} · Total:{" "}
                  {formatCentsToBrl(reviewing.totalValueCents)}
                </p>
              </div>
              <button
                type="button"
                disabled={savingReview}
                onClick={() => setReviewing(null)}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
                aria-label="Fechar janela de análise"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {/* Participant Info + Document Photo */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
                  <h3 className="text-sm font-extrabold text-[#1C243C]">
                    Dados completos do participante
                  </h3>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    <div>
                      <span className="text-slate-500">Nome: </span>
                      <strong className="text-[#1C243C]">
                        {reviewing.fullName}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">CPF: </span>
                      <strong className="tabular-nums text-[#1C243C]">
                        {reviewing.cpf}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Telefone: </span>
                      <strong className="tabular-nums text-[#1C243C]">
                        {reviewing.phone}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">E-mail: </span>
                      <strong className="text-[#1C243C]">
                        {reviewing.email}
                      </strong>
                    </div>
                  </div>
                  <div className="flex items-start gap-1.5 border-t border-slate-200 pt-2">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D42E68]" />
                    <span>
                      {reviewing.addressStreet}, {reviewing.addressNumber}
                      {reviewing.addressComplement
                        ? ` (${reviewing.addressComplement})`
                        : ""}{" "}
                      · {reviewing.addressNeighborhood} ·{" "}
                      {reviewing.addressCity}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-bold text-[#1C243C]">
                      Documento Oficial com Foto
                    </span>
                    {reviewing.hasDocumentImage && (
                      <a
                        href={`/api/registrations/${reviewing.id}/image?type=document`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#D42E68] hover:underline"
                      >
                        Abrir original
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                  {reviewing.hasDocumentImage ? (
                    <img
                      src={`/api/registrations/${reviewing.id}/image?type=document`}
                      alt={`Documento ${reviewing.code}`}
                      className="max-h-56 w-full rounded-lg border border-slate-200 bg-white object-contain"
                    />
                  ) : (
                    <p className="rounded-lg border border-dashed border-slate-300 bg-white px-3 py-8 text-center text-xs text-slate-500">
                      Cadastro manual (contingência papel) — sem foto de
                      documento.
                    </p>
                  )}
                </div>
              </div>

              {/* Each Voucher: Photo + Conferência */}
              <div className="space-y-4">
                <h3 className="text-sm font-extrabold text-[#1C243C]">
                  Conferência dos vales-troca ({editVouchers.length})
                </h3>

                {editVouchers.length === 0 && (
                  <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
                    Nenhum vale detalhado neste cadastro (ficha sem valor
                    informado).
                  </p>
                )}

                {editVouchers.map((ev, idx) => (
                  <div
                    key={ev.id}
                    className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 lg:grid-cols-5"
                  >
                    {/* Voucher + Receipt Images */}
                    <div className="space-y-3 lg:col-span-2">
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-xs font-bold text-[#1C243C]">
                            Vale-Troca #{idx + 1}
                          </span>
                          {ev.hasImage && (
                            <a
                              href={`/api/registrations/${reviewing.id}/image?type=voucher&voucherId=${ev.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#D42E68] hover:underline"
                            >
                              Abrir original
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                        {ev.hasImage ? (
                          <img
                            src={`/api/registrations/${reviewing.id}/image?type=voucher&voucherId=${ev.id}`}
                            alt={`Vale-troca #${idx + 1} ${reviewing.code}`}
                            className="max-h-56 w-full rounded-lg border border-slate-200 bg-white object-contain"
                          />
                        ) : (
                          <p className="rounded-lg border border-dashed border-slate-300 bg-white px-3 py-6 text-center text-[11px] text-slate-500">
                            Cadastro manual (contingência papel) — sem foto do
                            vale.
                          </p>
                        )}
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-xs font-bold text-[#1C243C]">
                            Comprovante{" "}
                            {ev.paymentMethod
                              ? `(${PAYMENT_METHOD_META[ev.paymentMethod].label})`
                              : ""}
                          </span>
                          {ev.hasReceiptImage && (
                            <a
                              href={`/api/registrations/${reviewing.id}/image?type=receipt&voucherId=${ev.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#D42E68] hover:underline"
                            >
                              Abrir original
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                        {ev.hasReceiptImage ? (
                          <img
                            src={`/api/registrations/${reviewing.id}/image?type=receipt&voucherId=${ev.id}`}
                            alt={`Comprovante vale #${idx + 1} ${reviewing.code}`}
                            className="max-h-56 w-full rounded-lg border border-slate-200 bg-white object-contain"
                          />
                        ) : (
                          <p className="rounded-lg border border-dashed border-slate-300 bg-white px-3 py-4 text-center text-[11px] text-slate-500">
                            {ev.paymentMethod === "DINHEIRO"
                              ? "Pagamento em dinheiro — sem comprovante anexado."
                              : "Comprovante não anexado neste vale."}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Voucher Metadata Form */}
                    <div className="space-y-3 lg:col-span-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-600">
                            Valor do vale (R$)
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            placeholder="0,00"
                            value={ev.valueRaw}
                            onChange={(e) =>
                              updateEditVoucher(ev.id, {
                                valueRaw: formatCurrencyInput(e.target.value),
                              })
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold tabular-nums outline-none focus:border-[#1C243C]"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-600">
                            Nome da loja
                          </label>
                          <input
                            type="text"
                            placeholder="Ex.: Modas Centro"
                            value={ev.storeName}
                            onChange={(e) =>
                              updateEditVoucher(ev.id, {
                                storeName: e.target.value,
                              })
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#1C243C]"
                          />
                        </div>
                      </div>

                      {/* 5 Official Sectors */}
                      <div>
                        <span className="mb-1.5 block text-xs font-semibold text-slate-600">
                          Setor do Centro Fashion
                        </span>
                        <div className="grid grid-cols-5 gap-1.5">
                          {SECTOR_LIST.map((s) => {
                            const selected = ev.sector === s.value;
                            return (
                              <button
                                key={s.value}
                                type="button"
                                onClick={() =>
                                  handleVoucherSectorSelect(ev.id, s.value)
                                }
                                className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 px-1 py-2 text-center transition ${
                                  selected
                                    ? "shadow-xs ring-2 ring-[#1C243C]/20"
                                    : "border-slate-200 bg-white hover:border-slate-300"
                                }`}
                                style={
                                  selected
                                    ? {
                                        backgroundColor: s.bg,
                                        borderColor: s.border,
                                        color: s.text,
                                      }
                                    : undefined
                                }
                              >
                                <span
                                  className="h-3.5 w-3.5 rounded-full border border-black/15"
                                  style={{ backgroundColor: s.swatch }}
                                />
                                <span className="text-[11px] font-bold">
                                  {s.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="sm:col-span-1">
                          <label className="mb-1 block text-xs font-semibold text-slate-600">
                            Endereço / Rua
                          </label>
                          <select
                            disabled={!ev.sector}
                            value={ev.street}
                            onChange={(e) =>
                              updateEditVoucher(ev.id, {
                                street: e.target.value,
                              })
                            }
                            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs outline-none focus:border-[#1C243C] disabled:bg-slate-100 disabled:text-slate-400"
                          >
                            <option value="">
                              {ev.sector ? "Selecione a rua" : "Escolha o setor"}
                            </option>
                            {ev.sector &&
                              STREETS_BY_SECTOR[ev.sector].map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                          </select>
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-600">
                            Box / Loja
                          </label>
                          <input
                            type="text"
                            placeholder="Ex.: Box 142"
                            value={ev.boxNumber}
                            onChange={(e) =>
                              updateEditVoucher(ev.id, {
                                boxNumber: e.target.value,
                              })
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#1C243C]"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-600">
                            Data da compra
                          </label>
                          <input
                            type="date"
                            value={ev.purchaseDate}
                            onChange={(e) =>
                              updateEditVoucher(ev.id, {
                                purchaseDate: e.target.value,
                              })
                            }
                            className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs tabular-nums outline-none focus:border-[#1C243C]"
                          />
                        </div>
                      </div>

                      <div>
                        <span className="mb-1.5 block text-xs font-semibold text-slate-600">
                          Forma de pagamento
                        </span>
                        <div className="grid grid-cols-3 gap-1.5">
                          {PAYMENT_METHOD_LIST.map((pm) => {
                            const selected = ev.paymentMethod === pm.value;
                            return (
                              <button
                                key={pm.value}
                                type="button"
                                onClick={() =>
                                  updateEditVoucher(ev.id, {
                                    paymentMethod:
                                      ev.paymentMethod === pm.value
                                        ? ""
                                        : pm.value,
                                  })
                                }
                                className={`rounded-xl border-2 px-2 py-1.5 text-center text-xs font-bold transition ${
                                  selected
                                    ? "shadow-xs ring-2 ring-[#1C243C]/15"
                                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                                }`}
                                style={
                                  selected
                                    ? {
                                        backgroundColor: pm.bg,
                                        borderColor: pm.border,
                                        color: pm.text,
                                      }
                                    : undefined
                                }
                              >
                                {pm.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Review Notes */}
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <label
                  htmlFor="triage-notes"
                  className="mb-1 block text-xs font-semibold text-slate-600"
                >
                  Observações da conferência
                </label>
                <textarea
                  id="triage-notes"
                  rows={2}
                  placeholder="Ex.: Vales conferidos com comprovante; ou motivo da recusa..."
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#1C243C]"
                />
                {modalError && (
                  <p className="mt-2 text-xs font-bold text-red-600">
                    {modalError}
                  </p>
                )}
              </div>
            </div>

            {/* Modal Footer Actions */}
            <div className="space-y-2.5 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
              {/* Gift Stock Status Banner inside Modal */}
              {reviewing.giftDeliveredAt ? (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
                  <Gift className="h-4 w-4 shrink-0 text-sky-700" />
                  <span>
                    <strong>Brinde já entregue</strong> em{" "}
                    {formatDateTimePtBr(reviewing.giftDeliveredAt)}. Alterar
                    para Pendente ou Recusado estorna 1 unidade ao estoque.
                  </span>
                </div>
              ) : (stats?.giftStock.availableQty ?? 0) <= 0 ? (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                  <span>
                    Estoque de brindes zerado. A aprovação está bloqueada até o
                    administrador registrar reposição.
                  </span>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900">
                  <Gift className="h-4 w-4 shrink-0 text-emerald-700" />
                  <span>
                    Aprovar este cadastro entrega e desconta{" "}
                    <strong>1 brinde</strong> automaticamente (saldo atual:{" "}
                    <strong>{stats?.giftStock.availableQty ?? 0}</strong>).
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                {isAdmin ? (
                  <button
                    type="button"
                    disabled={savingReview}
                    onClick={() => handleDeleteRegistration(reviewing)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-2.5 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Excluir (LGPD)
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={savingReview}
                    onClick={() => handleSaveReview("PENDENTE")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    <Clock className="h-3.5 w-3.5" />
                    Salvar pendente
                  </button>
                  <button
                    type="button"
                    disabled={savingReview}
                    onClick={() => handleSaveReview("RECUSADO")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Recusar
                  </button>
                  <button
                    type="button"
                    disabled={
                      savingReview ||
                      (!reviewing.giftDeliveredAt &&
                        (stats?.giftStock.availableQty ?? 0) <= 0)
                    }
                    onClick={() => handleSaveReview("APROVADO")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Aprovar cadastro
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
