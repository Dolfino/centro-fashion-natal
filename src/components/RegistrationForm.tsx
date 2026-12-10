"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileBadge2,
  ImagePlus,
  LayoutDashboard,
  MapPin,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Ticket,
  Trash2,
  User,
  X,
} from "lucide-react";
import { BrandMark } from "./BrandMark";
import {
  MAX_VOUCHERS_PER_REGISTRATION,
  MIN_CAMPAIGN_VALUE_CENTS,
  PAYMENT_METHOD_LIST,
  PAYMENT_METHOD_META,
  PaymentMethodValue,
  SECTOR_LIST,
  SECTORS,
  STREETS_BY_SECTOR,
  SectorValue,
} from "@/lib/constants";
import {
  formatCentsToBrl,
  formatCpfInput,
  formatCurrencyInput,
  formatPhoneInput,
  isValidCpf,
  normalizeCpf,
  parseBrlToCents,
} from "@/lib/validation";

type Step = "form" | "review" | "success";

interface ImageDraft {
  dataUrl: string;
  sizeKb: number;
}

interface VoucherDraft {
  localId: string;
  storeName: string;
  sector: SectorValue | "";
  street: string;
  boxNumber: string;
  purchaseDate: string;
  photo: ImageDraft | null;
  paymentMethod: PaymentMethodValue | "";
  receiptPhoto: ImageDraft | null;
  valueRaw: string;
  compressing: boolean;
  compressingReceipt: boolean;
}

interface RegistrationConfirmation {
  id: string;
  code: string;
  fullName: string;
  cpfMasked: string;
  totalValueCents: number;
  vouchersCount: number;
  status: string;
  createdAt: string;
}

function getTodayIso(): string {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 10);
}

function createEmptyVoucher(localId: string): VoucherDraft {
  return {
    localId,
    storeName: "",
    sector: "",
    street: "",
    boxNumber: "",
    purchaseDate: getTodayIso(),
    photo: null,
    paymentMethod: "",
    receiptPhoto: null,
    valueRaw: "",
    compressing: false,
    compressingReceipt: false,
  };
}

async function compressImageToDataUrl(file: File): Promise<ImageDraft> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(new Error("Não foi possível ler a imagem selecionada."));
      el.src = objectUrl;
    });

    const maxSide = 1400;
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Falha ao processar a foto no navegador.");
    }

    ctx.drawImage(img, 0, 0, width, height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
    const base64Length = dataUrl.split(",")[1]?.length ?? 0;
    const sizeKb = Math.max(1, Math.round((base64Length * 3) / 4 / 1024));
    return { dataUrl, sizeKb };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function formatDateTimePtBr(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(iso));
}

export function RegistrationForm() {
  const [step, setStep] = useState<Step>("form");

  // Participant personal fields
  const [fullName, setFullName] = useState("");
  const [cpf, setCpf] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");

  // CPF uniqueness live check
  const [checkingCpf, setCheckingCpf] = useState(false);
  const [cpfAlreadyUsed, setCpfAlreadyUsed] = useState(false);

  // Participant address fields
  const [addressStreet, setAddressStreet] = useState("");
  const [addressNumber, setAddressNumber] = useState("");
  const [addressComplement, setAddressComplement] = useState("");
  const [addressNeighborhood, setAddressNeighborhood] = useState("");
  const [addressCity, setAddressCity] = useState("");

  // Dynamic vouchers list
  const nextVoucherIdRef = useRef(2);
  const [vouchers, setVouchers] = useState<VoucherDraft[]>(() => [
    createEmptyVoucher("voucher-1"),
  ]);

  // Official ID document photo + LGPD
  const [documentPhoto, setDocumentPhoto] = useState<ImageDraft | null>(null);
  const [compressingDoc, setCompressingDoc] = useState(false);
  const [lgpdAccepted, setLgpdAccepted] = useState(false);

  // Modals & errors
  const [zoomedImage, setZoomedImage] = useState<{
    title: string;
    src: string;
  } | null>(null);
  const [showLgpdModal, setShowLgpdModal] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] =
    useState<RegistrationConfirmation | null>(null);

  // Hidden file input refs
  const activeVoucherIdRef = useRef<string>("voucher-1");
  const activeReceiptVoucherIdRef = useRef<string>("voucher-1");
  const voucherCameraRef = useRef<HTMLInputElement>(null);
  const voucherGalleryRef = useRef<HTMLInputElement>(null);
  const receiptCameraRef = useRef<HTMLInputElement>(null);
  const receiptGalleryRef = useRef<HTMLInputElement>(null);
  const documentCameraRef = useRef<HTMLInputElement>(null);
  const documentGalleryRef = useRef<HTMLInputElement>(null);

  const cpfDigits = normalizeCpf(cpf);
  const cpfComplete = cpfDigits.length === 11;
  const cpfValid = isValidCpf(cpfDigits);

  useEffect(() => {
    if (!cpfValid) {
      setCheckingCpf(false);
      setCpfAlreadyUsed(false);
      return;
    }

    let cancelled = false;
    setCheckingCpf(true);
    fetch(`/api/registrations/check-cpf?cpf=${cpfDigits}`, {
      cache: "no-store",
    })
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled) {
          setCpfAlreadyUsed(Boolean(data?.exists));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCpfAlreadyUsed(false);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setCheckingCpf(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [cpfDigits, cpfValid]);

  const totalValueCents = useMemo(() => {
    return vouchers.reduce((sum, v) => {
      if (!v.valueRaw) return sum;
      const cents = parseBrlToCents(v.valueRaw);
      return sum + (Number.isFinite(cents) && cents > 0 ? cents : 0);
    }, 0);
  }, [vouchers]);

  const meetsMinimum = totalValueCents >= MIN_CAMPAIGN_VALUE_CENTS;
  const remainingCents = Math.max(0, MIN_CAMPAIGN_VALUE_CENTS - totalValueCents);
  const progressPct = Math.min(
    100,
    Math.round((totalValueCents / MIN_CAMPAIGN_VALUE_CENTS) * 100)
  );
  const anyCompressing =
    compressingDoc ||
    vouchers.some((v) => v.compressing || v.compressingReceipt);

  function updateVoucher(localId: string, patch: Partial<VoucherDraft>) {
    setVouchers((prev) =>
      prev.map((v) => (v.localId === localId ? { ...v, ...patch } : v))
    );
  }

  function handleVoucherSectorChange(localId: string, nextSector: SectorValue) {
    setVouchers((prev) =>
      prev.map((v) => {
        if (v.localId !== localId) return v;
        const validStreets = STREETS_BY_SECTOR[nextSector];
        const keepStreet = validStreets.includes(v.street) ? v.street : "";
        return { ...v, sector: nextSector, street: keepStreet };
      })
    );
  }

  function addVoucher() {
    if (vouchers.length >= MAX_VOUCHERS_PER_REGISTRATION) return;
    const id = `voucher-${nextVoucherIdRef.current++}`;
    setVouchers((prev) => [...prev, createEmptyVoucher(id)]);
  }

  function removeVoucher(localId: string) {
    setVouchers((prev) =>
      prev.length > 1 ? prev.filter((v) => v.localId !== localId) : prev
    );
  }

  function triggerVoucherPicker(
    localId: string,
    source: "camera" | "gallery"
  ) {
    activeVoucherIdRef.current = localId;
    if (source === "camera") voucherCameraRef.current?.click();
    else voucherGalleryRef.current?.click();
  }

  function triggerReceiptPicker(
    localId: string,
    source: "camera" | "gallery"
  ) {
    activeReceiptVoucherIdRef.current = localId;
    if (source === "camera") receiptCameraRef.current?.click();
    else receiptGalleryRef.current?.click();
  }

  function triggerDocumentPicker(source: "camera" | "gallery") {
    if (source === "camera") documentCameraRef.current?.click();
    else documentGalleryRef.current?.click();
  }

  async function handleVoucherFileChange(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    const targetId = activeVoucherIdRef.current;
    if (!file) return;

    setFormError(null);
    updateVoucher(targetId, { compressing: true });
    try {
      const result = await compressImageToDataUrl(file);
      updateVoucher(targetId, { photo: result, compressing: false });
    } catch (err) {
      updateVoucher(targetId, { compressing: false });
      setFormError(
        err instanceof Error ? err.message : "Erro ao processar a foto do vale."
      );
    } finally {
      e.target.value = "";
    }
  }

  async function handleReceiptFileChange(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    const targetId = activeReceiptVoucherIdRef.current;
    if (!file) return;

    setFormError(null);
    updateVoucher(targetId, { compressingReceipt: true });
    try {
      const result = await compressImageToDataUrl(file);
      updateVoucher(targetId, {
        receiptPhoto: result,
        compressingReceipt: false,
      });
    } catch (err) {
      updateVoucher(targetId, { compressingReceipt: false });
      setFormError(
        err instanceof Error
          ? err.message
          : "Erro ao processar a foto do comprovante."
      );
    } finally {
      e.target.value = "";
    }
  }

  async function handleDocumentFileChange(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;

    setFormError(null);
    setCompressingDoc(true);
    try {
      const result = await compressImageToDataUrl(file);
      setDocumentPhoto(result);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Erro ao processar a foto do documento."
      );
    } finally {
      setCompressingDoc(false);
      e.target.value = "";
    }
  }

  function validateAndGetPreparedVouchers() {
    if (fullName.trim().length < 3) {
      setFormError("Informe seu nome completo.");
      return null;
    }
    if (!cpfComplete) {
      setFormError("Informe os 11 dígitos do seu CPF.");
      return null;
    }
    if (!cpfValid) {
      setFormError(
        "O CPF informado não é válido. Confira os números digitados."
      );
      return null;
    }
    if (checkingCpf) {
      setFormError("Aguarde a verificação do seu CPF...");
      return null;
    }
    if (cpfAlreadyUsed) {
      setFormError(
        "Este CPF já realizou cadastro na Campanha de Natal. É permitida apenas 1 participação por CPF."
      );
      return null;
    }
    if (phone.replace(/\D/g, "").length < 10) {
      setFormError("Informe um telefone/WhatsApp válido com DDD.");
      return null;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormError("Informe um endereço de e-mail válido.");
      return null;
    }
    if (!documentPhoto) {
      setFormError(
        "Tire ou anexe a foto de um documento oficial com foto (RG ou CNH)."
      );
      return null;
    }
    if (addressStreet.trim().length < 2) {
      setFormError("Informe a rua / logradouro do seu endereço.");
      return null;
    }
    if (!addressNumber.trim()) {
      setFormError("Informe o número do seu endereço.");
      return null;
    }
    if (addressNeighborhood.trim().length < 2) {
      setFormError("Informe o bairro do seu endereço.");
      return null;
    }
    if (addressCity.trim().length < 2) {
      setFormError("Informe a cidade do seu endereço.");
      return null;
    }

    const prepared: {
      storeName: string;
      sector: SectorValue;
      street: string;
      boxNumber: string;
      purchaseDate: string;
      image: string;
      paymentMethod: PaymentMethodValue;
      receiptImage: string | null;
      valueCents: number;
    }[] = [];

    for (let i = 0; i < vouchers.length; i++) {
      const v = vouchers[i];
      const label = `Vale-Troca #${i + 1}`;
      if (!v.storeName.trim()) {
        setFormError(`${label}: informe o nome da loja.`);
        return null;
      }
      if (!v.sector) {
        setFormError(`${label}: selecione o setor da loja.`);
        return null;
      }
      if (!v.street) {
        setFormError(`${label}: selecione o endereço / rua da loja.`);
        return null;
      }
      if (!v.boxNumber.trim()) {
        setFormError(`${label}: informe o número / identificação do box.`);
        return null;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v.purchaseDate)) {
        setFormError(`${label}: informe a data da compra.`);
        return null;
      }
      if (!v.photo) {
        setFormError(`${label}: tire ou anexe a foto do vale-troca.`);
        return null;
      }
      if (!v.paymentMethod) {
        setFormError(`${label}: selecione a forma de pagamento.`);
        return null;
      }
      if (v.paymentMethod === "CARTAO" && !v.receiptPhoto) {
        setFormError(
          `${label}: tire ou anexe a foto do comprovante da maquininha de cartão.`
        );
        return null;
      }
      if (v.paymentMethod === "PIX" && !v.receiptPhoto) {
        setFormError(
          `${label}: anexe ou tire o print/foto do comprovante PIX.`
        );
        return null;
      }
      const cents = parseBrlToCents(v.valueRaw);
      if (!Number.isFinite(cents) || cents <= 0) {
        setFormError(`${label}: informe o valor da compra neste vale-troca.`);
        return null;
      }
      prepared.push({
        storeName: v.storeName.trim(),
        sector: v.sector,
        street: v.street,
        boxNumber: v.boxNumber.trim(),
        purchaseDate: v.purchaseDate,
        image: v.photo.dataUrl,
        paymentMethod: v.paymentMethod,
        receiptImage: v.receiptPhoto?.dataUrl ?? null,
        valueCents: cents,
      });
    }

    const sum = prepared.reduce((acc, item) => acc + item.valueCents, 0);
    if (sum < MIN_CAMPAIGN_VALUE_CENTS) {
      setFormError(
        `A soma dos vales-troca está em ${formatCentsToBrl(sum)}. O valor mínimo para participar é R$ 250,00 — adicione mais um vale-troca.`
      );
      return null;
    }

    if (!lgpdAccepted) {
      setFormError(
        "Confirme o aceite do Aviso de Privacidade (LGPD) para prosseguir."
      );
      return null;
    }

    return prepared;
  }

  function handleGoToReview() {
    setFormError(null);
    const prepared = validateAndGetPreparedVouchers();
    if (!prepared) return;
    setStep("review");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit() {
    setFormError(null);
    const preparedVouchers = validateAndGetPreparedVouchers();
    if (!preparedVouchers || !documentPhoto) {
      setStep("form");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/registrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          cpf: cpfDigits,
          phone: phone.trim(),
          email: email.trim(),
          addressStreet: addressStreet.trim(),
          addressNumber: addressNumber.trim(),
          addressComplement: addressComplement.trim() || undefined,
          addressNeighborhood: addressNeighborhood.trim(),
          addressCity: addressCity.trim(),
          vouchers: preparedVouchers,
          documentImage: documentPhoto.dataUrl,
          lgpdAccepted: true,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409) {
          setCpfAlreadyUsed(true);
          setStep("form");
        }
        setFormError(
          data.error || "Não foi possível enviar seu cadastro. Tente novamente."
        );
        return;
      }

      setConfirmation(data.registration);
      setStep("success");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setFormError(
        "Erro de conexão com o servidor. Verifique sua internet e tente novamente."
      );
    } finally {
      setSubmitting(false);
    }
  }

  function resetAll() {
    setFullName("");
    setCpf("");
    setCpfAlreadyUsed(false);
    setPhone("");
    setEmail("");
    setAddressStreet("");
    setAddressNumber("");
    setAddressComplement("");
    setAddressNeighborhood("");
    setAddressCity("");
    nextVoucherIdRef.current = 2;
    setVouchers([createEmptyVoucher("voucher-1")]);
    setDocumentPhoto(null);
    setLgpdAccepted(false);
    setFormError(null);
    setConfirmation(null);
    setStep("form");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const currentStepIndex = step === "form" ? 1 : step === "review" ? 2 : 3;

  return (
    <div className="min-h-dvh pb-36">
      {/* Hidden file inputs */}
      <input
        ref={voucherCameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleVoucherFileChange}
        className="hidden"
        aria-label="Tirar foto do vale-troca"
      />
      <input
        ref={voucherGalleryRef}
        type="file"
        accept="image/*"
        onChange={handleVoucherFileChange}
        className="hidden"
        aria-label="Selecionar foto do vale-troca da galeria"
      />
      <input
        ref={receiptCameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleReceiptFileChange}
        className="hidden"
        aria-label="Tirar foto do comprovante da maquininha ou pagamento"
      />
      <input
        ref={receiptGalleryRef}
        type="file"
        accept="image/*"
        onChange={handleReceiptFileChange}
        className="hidden"
        aria-label="Selecionar foto do comprovante da galeria"
      />
      <input
        ref={documentCameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleDocumentFileChange}
        className="hidden"
        aria-label="Tirar foto do documento oficial"
      />
      <input
        ref={documentGalleryRef}
        type="file"
        accept="image/*"
        onChange={handleDocumentFileChange}
        className="hidden"
        aria-label="Selecionar foto do documento oficial da galeria"
      />

      {/* Sticky Header */}
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#1C243C] text-white">
        <div className="mx-auto max-w-lg px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <BrandMark className="h-8 w-8 text-white" />
              <div>
                <div className="flex items-center gap-1.5">
                  <h1 className="text-base font-extrabold leading-tight tracking-tight">
                    Campanha de Natal
                  </h1>
                  <Sparkles className="h-3.5 w-3.5 text-[#C9972B]" />
                </div>
                <p className="text-xs text-slate-300">Centro Fashion</p>
              </div>
            </div>

            <Link
              href="/admin"
              className="flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs font-semibold text-white/90 transition hover:bg-white/10"
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              Admin
            </Link>
          </div>

          {/* 3-Step Indicator */}
          <div
            aria-label="Etapas do cadastro"
            className="mt-3 grid grid-cols-3 gap-1.5"
          >
            {[
              { idx: 1, label: "1. Dados" },
              { idx: 2, label: "2. Revisão" },
              { idx: 3, label: "3. Confirmação" },
            ].map((item) => {
              const active = currentStepIndex === item.idx;
              const done = currentStepIndex > item.idx;
              return (
                <div
                  key={item.idx}
                  className={`rounded-lg px-2 py-1.5 text-center text-[11px] font-bold transition ${
                    active
                      ? "bg-[#B82520] text-white shadow-xs"
                      : done
                        ? "bg-emerald-500/20 text-emerald-200"
                        : "bg-white/10 text-slate-300"
                  }`}
                >
                  {item.label}
                </div>
              );
            })}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-lg px-4 pt-4">
        {formError && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{formError}</span>
          </div>
        )}

        {/* STEP 1: FORM */}
        {step === "form" && (
          <div className="space-y-4">
            {/* Campaign Banner */}
            <div className="rounded-2xl border border-[#C9972B]/30 bg-gradient-to-r from-[#B82520] to-[#991B1B] px-4 py-3 text-white shadow-xs">
              <p className="text-xs font-extrabold uppercase tracking-wider text-amber-200">
                Valor mínimo: R$ 250,00 · 1 troca por CPF
              </p>
              <p className="mt-0.5 text-sm font-semibold leading-snug">
                Some um ou mais vales-troca até atingir R$ 250,00. É obrigatório
                apresentar o vale acompanhado do comprovante de compra.
              </p>
            </div>

            {/* Section 1: Dados Pessoais */}
            <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
              <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-2.5">
                <User className="h-4 w-4 text-[#D42E68]" />
                <h2 className="text-sm font-bold text-[#1C243C]">
                  1. Dados do participante
                </h2>
              </div>

              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="participant-name"
                    className="mb-1 block text-xs font-semibold text-slate-600"
                  >
                    Nome completo *
                  </label>
                  <input
                    id="participant-name"
                    type="text"
                    autoComplete="name"
                    placeholder="Ex.: Maria Aparecida Silva"
                    value={fullName}
                    onChange={(e) => {
                      setFormError(null);
                      setFullName(e.target.value);
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base text-[#1C243C] outline-none transition focus:border-[#1C243C] focus:ring-2 focus:ring-[#1C243C]/15"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label
                        htmlFor="participant-cpf"
                        className="text-xs font-semibold text-slate-600"
                      >
                        CPF * (1 por cadastro)
                      </label>
                      {cpfComplete && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            !cpfValid || cpfAlreadyUsed
                              ? "bg-red-100 text-red-700"
                              : checkingCpf
                                ? "bg-slate-100 text-slate-600"
                                : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {!cpfValid
                            ? "Inválido"
                            : checkingCpf
                              ? "Verificando..."
                              : cpfAlreadyUsed
                                ? "Já cadastrado"
                                : "Disponível"}
                        </span>
                      )}
                    </div>
                    <input
                      id="participant-cpf"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder="000.000.000-00"
                      value={cpf}
                      onChange={(e) => {
                        setFormError(null);
                        setCpf(formatCpfInput(e.target.value));
                      }}
                      aria-invalid={
                        (cpfComplete && !cpfValid) || cpfAlreadyUsed
                      }
                      className={`w-full rounded-xl border bg-white px-3.5 py-3 text-base font-semibold tabular-nums text-[#1C243C] outline-none transition focus:ring-2 ${
                        (cpfComplete && !cpfValid) || cpfAlreadyUsed
                          ? "border-red-400 focus:border-red-500 focus:ring-red-200"
                          : cpfValid && !checkingCpf
                            ? "border-emerald-400 focus:border-emerald-500 focus:ring-emerald-200"
                            : "border-slate-300 focus:border-[#1C243C] focus:ring-[#1C243C]/15"
                      }`}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="participant-phone"
                      className="mb-1 block text-xs font-semibold text-slate-600"
                    >
                      Telefone / WhatsApp *
                    </label>
                    <input
                      id="participant-phone"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel"
                      placeholder="(85) 99999-9999"
                      value={phone}
                      onChange={(e) => {
                        setFormError(null);
                        setPhone(formatPhoneInput(e.target.value));
                      }}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base tabular-nums text-[#1C243C] outline-none transition focus:border-[#1C243C] focus:ring-2 focus:ring-[#1C243C]/15"
                    />
                  </div>
                </div>

                {cpfAlreadyUsed && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-800"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    <span>
                      Este CPF já realizou cadastro na Campanha de Natal. Não é
                      possível cadastrar o mesmo CPF novamente.
                    </span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="participant-email"
                    className="mb-1 block text-xs font-semibold text-slate-600"
                  >
                    E-mail *
                  </label>
                  <input
                    id="participant-email"
                    type="email"
                    autoComplete="email"
                    placeholder="seuemail@exemplo.com"
                    value={email}
                    onChange={(e) => {
                      setFormError(null);
                      setEmail(e.target.value);
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base text-[#1C243C] outline-none transition focus:border-[#1C243C] focus:ring-2 focus:ring-[#1C243C]/15"
                  />
                </div>
              </div>
            </section>

            {/* Section 2: Documento Oficial */}
            <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
              <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                <div className="flex items-center gap-2">
                  <FileBadge2 className="h-4 w-4 text-[#D42E68]" />
                  <h2 className="text-sm font-bold text-[#1C243C]">
                    2. Documento oficial com foto *
                  </h2>
                </div>
                {documentPhoto && (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                    Anexada ({documentPhoto.sizeKb} KB)
                  </span>
                )}
              </div>

              <p className="mb-3 text-xs leading-relaxed text-slate-600">
                Envie uma foto nítida do seu RG, CNH ou outro documento oficial
                com foto para conferência da titularidade.
              </p>

              {compressingDoc ? (
                <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 py-8 text-xs font-semibold text-slate-600">
                  <RefreshCw className="h-4 w-4 animate-spin text-[#D42E68]" />
                  Processando imagem...
                </div>
              ) : documentPhoto ? (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      setZoomedImage({
                        title: "Documento Oficial com Foto",
                        src: documentPhoto.dataUrl,
                      })
                    }
                    className="relative block w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                  >
                    <img
                      src={documentPhoto.dataUrl}
                      alt="Documento Oficial com Foto"
                      className="h-44 w-full object-cover"
                    />
                    <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white">
                      <Eye className="h-3.5 w-3.5" />
                      Ampliar
                    </span>
                  </button>

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => triggerDocumentPicker("camera")}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2.5 py-2.5 text-xs font-bold text-[#1C243C] hover:bg-slate-50"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      Nova foto
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerDocumentPicker("gallery")}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2.5 py-2.5 text-xs font-bold text-[#1C243C] hover:bg-slate-50"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      Galeria
                    </button>
                    <button
                      type="button"
                      onClick={() => setDocumentPhoto(null)}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-2.5 py-2.5 text-xs font-bold text-red-700 hover:bg-red-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remover
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => triggerDocumentPicker("camera")}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[#1C243C]/25 bg-slate-50 px-3 py-4 text-center transition hover:border-[#D42E68] hover:bg-pink-50/40"
                  >
                    <Camera className="h-6 w-6 text-[#D42E68]" />
                    <span className="text-xs font-bold text-[#1C243C]">
                      Usar câmera
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerDocumentPicker("gallery")}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-3 py-4 text-center transition hover:border-[#1C243C] hover:bg-slate-100/70"
                  >
                    <ImagePlus className="h-6 w-6 text-[#1C243C]" />
                    <span className="text-xs font-bold text-[#1C243C]">
                      Escolher foto
                    </span>
                  </button>
                </div>
              )}
            </section>

            {/* Section 3: Endereço completo */}
            <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
              <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-2.5">
                <MapPin className="h-4 w-4 text-[#D42E68]" />
                <h2 className="text-sm font-bold text-[#1C243C]">
                  3. Endereço completo
                </h2>
              </div>

              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="address-street"
                    className="mb-1 block text-xs font-semibold text-slate-600"
                  >
                    Rua / Avenida *
                  </label>
                  <input
                    id="address-street"
                    type="text"
                    autoComplete="street-address"
                    placeholder="Ex.: Rua das Flores"
                    value={addressStreet}
                    onChange={(e) => {
                      setFormError(null);
                      setAddressStreet(e.target.value);
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base text-[#1C243C] outline-none transition focus:border-[#1C243C] focus:ring-2 focus:ring-[#1C243C]/15"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="address-number"
                      className="mb-1 block text-xs font-semibold text-slate-600"
                    >
                      Número *
                    </label>
                    <input
                      id="address-number"
                      type="text"
                      placeholder="Ex.: 123"
                      value={addressNumber}
                      onChange={(e) => {
                        setFormError(null);
                        setAddressNumber(e.target.value);
                      }}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base text-[#1C243C] outline-none transition focus:border-[#1C243C] focus:ring-2 focus:ring-[#1C243C]/15"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="address-complement"
                      className="mb-1 block text-xs font-semibold text-slate-600"
                    >
                      Complemento
                    </label>
                    <input
                      id="address-complement"
                      type="text"
                      placeholder="Apto, bloco..."
                      value={addressComplement}
                      onChange={(e) => setAddressComplement(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base text-[#1C243C] outline-none transition focus:border-[#1C243C] focus:ring-2 focus:ring-[#1C243C]/15"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="address-neighborhood"
                      className="mb-1 block text-xs font-semibold text-slate-600"
                    >
                      Bairro *
                    </label>
                    <input
                      id="address-neighborhood"
                      type="text"
                      placeholder="Ex.: Centro"
                      value={addressNeighborhood}
                      onChange={(e) => {
                        setFormError(null);
                        setAddressNeighborhood(e.target.value);
                      }}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base text-[#1C243C] outline-none transition focus:border-[#1C243C] focus:ring-2 focus:ring-[#1C243C]/15"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="address-city"
                      className="mb-1 block text-xs font-semibold text-slate-600"
                    >
                      Cidade *
                    </label>
                    <input
                      id="address-city"
                      type="text"
                      placeholder="Ex.: Fortaleza"
                      value={addressCity}
                      onChange={(e) => {
                        setFormError(null);
                        setAddressCity(e.target.value);
                      }}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base text-[#1C243C] outline-none transition focus:border-[#1C243C] focus:ring-2 focus:ring-[#1C243C]/15"
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Section 4: Vales-Troca */}
            <section className="space-y-3">
              <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Ticket className="h-4 w-4 text-[#B82520]" />
                    <h2 className="text-sm font-bold text-[#1C243C]">
                      4. Vales-troca ({vouchers.length})
                    </h2>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold tabular-nums ${
                      meetsMinimum
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {formatCentsToBrl(totalValueCents)} / R$ 250,00
                  </span>
                </div>

                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all ${
                      meetsMinimum ? "bg-emerald-600" : "bg-[#B82520]"
                    }`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <p className="mt-1.5 text-xs font-medium text-slate-600">
                  {meetsMinimum
                    ? "Valor mínimo de R$ 250,00 atingido! Você ainda pode adicionar outros vales se desejar."
                    : `Faltam ${formatCentsToBrl(remainingCents)} para atingir o valor mínimo de R$ 250,00.`}
                </p>
              </div>

              {vouchers.map((voucher, idx) => (
                <div
                  key={voucher.localId}
                  className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs"
                >
                  <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2">
                    <h3 className="text-sm font-bold text-[#1C243C]">
                      Vale-Troca #{idx + 1} *
                    </h3>
                    {vouchers.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeVoucher(voucher.localId)}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Excluir vale
                      </button>
                    )}
                  </div>

                  {/* Dados do vale preenchidos pelo cliente */}
                  <div className="space-y-3">
                    <div>
                      <label
                        htmlFor={`voucher-store-${voucher.localId}`}
                        className="mb-1 block text-xs font-semibold text-slate-600"
                      >
                        Nome da loja *
                      </label>
                      <input
                        id={`voucher-store-${voucher.localId}`}
                        type="text"
                        placeholder="Ex.: Modas Centro Fashion"
                        value={voucher.storeName}
                        onChange={(e) => {
                          setFormError(null);
                          updateVoucher(voucher.localId, {
                            storeName: e.target.value,
                          });
                        }}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#1C243C] outline-none transition focus:border-[#1C243C] focus:ring-2 focus:ring-[#1C243C]/15"
                      />
                    </div>

                    {/* 5 Official Sectors */}
                    <div>
                      <span className="mb-1.5 block text-xs font-semibold text-slate-600">
                        Setor da loja *
                      </span>
                      <div className="grid grid-cols-5 gap-1.5">
                        {SECTOR_LIST.map((s) => {
                          const selected = voucher.sector === s.value;
                          return (
                            <button
                              key={s.value}
                              type="button"
                              onClick={() => {
                                setFormError(null);
                                handleVoucherSectorChange(
                                  voucher.localId,
                                  s.value
                                );
                              }}
                              className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 px-1 py-2 text-center transition active:scale-[0.98] ${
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
                                className="h-4 w-4 rounded-full border border-black/15"
                                style={{ backgroundColor: s.swatch }}
                              />
                              <span className="text-[11px] font-bold leading-none">
                                {s.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor={`voucher-street-${voucher.localId}`}
                        className="mb-1 block text-xs font-semibold text-slate-600"
                      >
                        Endereço / Rua da loja *
                      </label>
                      <select
                        id={`voucher-street-${voucher.localId}`}
                        disabled={!voucher.sector}
                        value={voucher.street}
                        onChange={(e) => {
                          setFormError(null);
                          updateVoucher(voucher.localId, {
                            street: e.target.value,
                          });
                        }}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#1C243C] outline-none transition focus:border-[#1C243C] disabled:bg-slate-100 disabled:text-slate-400"
                      >
                        <option value="">
                          {voucher.sector
                            ? "Selecione a rua / avenida"
                            : "Selecione primeiro o setor"}
                        </option>
                        {voucher.sector &&
                          STREETS_BY_SECTOR[voucher.sector].map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor={`voucher-box-${voucher.localId}`}
                          className="mb-1 block text-xs font-semibold text-slate-600"
                        >
                          Número do box *
                        </label>
                        <input
                          id={`voucher-box-${voucher.localId}`}
                          type="text"
                          placeholder="Ex.: Box 142"
                          value={voucher.boxNumber}
                          onChange={(e) => {
                            setFormError(null);
                            updateVoucher(voucher.localId, {
                              boxNumber: e.target.value,
                            });
                          }}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#1C243C] outline-none transition focus:border-[#1C243C]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`voucher-date-${voucher.localId}`}
                          className="mb-1 block text-xs font-semibold text-slate-600"
                        >
                          Data da compra *
                        </label>
                        <input
                          id={`voucher-date-${voucher.localId}`}
                          type="date"
                          value={voucher.purchaseDate}
                          onChange={(e) => {
                            setFormError(null);
                            updateVoucher(voucher.localId, {
                              purchaseDate: e.target.value,
                            });
                          }}
                          className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2.5 text-sm tabular-nums text-[#1C243C] outline-none transition focus:border-[#1C243C]"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Foto do Vale-Troca */}
                  <div className="mt-3.5 border-t border-slate-100 pt-3">
                    <p className="mb-2 text-xs font-semibold text-slate-600">
                      Foto do vale-troca *
                    </p>
                    {voucher.compressing ? (
                      <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 py-8 text-xs font-semibold text-slate-600">
                        <RefreshCw className="h-4 w-4 animate-spin text-[#D42E68]" />
                        Processando imagem...
                      </div>
                    ) : voucher.photo ? (
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={() =>
                            voucher.photo &&
                            setZoomedImage({
                              title: `Vale-Troca #${idx + 1}`,
                              src: voucher.photo.dataUrl,
                            })
                          }
                          className="relative block w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                        >
                          <img
                            src={voucher.photo.dataUrl}
                            alt={`Vale-Troca #${idx + 1}`}
                            className="h-44 w-full object-cover"
                          />
                          <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white">
                            <Eye className="h-3.5 w-3.5" />
                            Ampliar ({voucher.photo.sizeKb} KB)
                          </span>
                        </button>

                        <div className="grid grid-cols-3 gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              triggerVoucherPicker(voucher.localId, "camera")
                            }
                            className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-[#1C243C] hover:bg-slate-50"
                          >
                            <Camera className="h-3.5 w-3.5" />
                            Nova foto
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              triggerVoucherPicker(voucher.localId, "gallery")
                            }
                            className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-[#1C243C] hover:bg-slate-50"
                          >
                            <ImagePlus className="h-3.5 w-3.5" />
                            Galeria
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateVoucher(voucher.localId, { photo: null })
                            }
                            className="flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-2.5 py-2 text-xs font-bold text-red-700 hover:bg-red-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Remover
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            triggerVoucherPicker(voucher.localId, "camera")
                          }
                          className="flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[#1C243C]/25 bg-slate-50 px-3 py-4 text-center transition hover:border-[#D42E68] hover:bg-pink-50/40"
                        >
                          <Camera className="h-6 w-6 text-[#D42E68]" />
                          <span className="text-xs font-bold text-[#1C243C]">
                            Usar câmera
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            triggerVoucherPicker(voucher.localId, "gallery")
                          }
                          className="flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-3 py-4 text-center transition hover:border-[#1C243C] hover:bg-slate-100/70"
                        >
                          <ImagePlus className="h-6 w-6 text-[#1C243C]" />
                          <span className="text-xs font-bold text-[#1C243C]">
                            Escolher foto
                          </span>
                        </button>
                      </div>
                    )}

                    {/* Campo de Forma de Pagamento + Comprovante */}
                    <div className="mt-3.5 border-t border-slate-100 pt-3">
                      <span className="mb-1.5 block text-xs font-semibold text-slate-600">
                        Forma de pagamento *
                      </span>
                      <div className="grid grid-cols-3 gap-2">
                        {PAYMENT_METHOD_LIST.map((pm) => {
                          const selected = voucher.paymentMethod === pm.value;
                          return (
                            <button
                              key={pm.value}
                              type="button"
                              onClick={() => {
                                setFormError(null);
                                updateVoucher(voucher.localId, {
                                  paymentMethod: pm.value,
                                });
                              }}
                              className={`rounded-xl border-2 px-2 py-2.5 text-center text-xs font-bold transition active:scale-[0.98] ${
                                selected
                                  ? "shadow-xs ring-2 ring-[#1C243C]/20"
                                  : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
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
                      {voucher.paymentMethod && (
                        <p className="mt-1.5 text-[11px] font-medium text-slate-500">
                          {PAYMENT_METHOD_META[voucher.paymentMethod].helper}
                        </p>
                      )}

                      <div className="mt-3">
                        <p className="mb-2 text-xs font-semibold text-slate-600">
                          {voucher.paymentMethod === "CARTAO"
                            ? "Foto do comprovante da maquininha *"
                            : voucher.paymentMethod === "PIX"
                              ? "Print ou foto do comprovante PIX *"
                              : voucher.paymentMethod === "DINHEIRO"
                                ? "Comprovante / recibo da loja (opcional)"
                                : "Foto do comprovante (maquininha / PIX)"}
                        </p>

                        {voucher.compressingReceipt ? (
                          <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 py-8 text-xs font-semibold text-slate-600">
                            <RefreshCw className="h-4 w-4 animate-spin text-[#D42E68]" />
                            Processando imagem...
                          </div>
                        ) : voucher.receiptPhoto ? (
                          <div className="space-y-2">
                            <button
                              type="button"
                              onClick={() =>
                                voucher.receiptPhoto &&
                                setZoomedImage({
                                  title: `Comprovante — Vale-Troca #${idx + 1}`,
                                  src: voucher.receiptPhoto.dataUrl,
                                })
                              }
                              className="relative block w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                            >
                              <img
                                src={voucher.receiptPhoto.dataUrl}
                                alt={`Comprovante do Vale-Troca #${idx + 1}`}
                                className="h-44 w-full object-cover"
                              />
                              <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white">
                                <Eye className="h-3.5 w-3.5" />
                                Ampliar ({voucher.receiptPhoto.sizeKb} KB)
                              </span>
                            </button>

                            <div className="grid grid-cols-3 gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  triggerReceiptPicker(voucher.localId, "camera")
                                }
                                className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-[#1C243C] hover:bg-slate-50"
                              >
                                <Camera className="h-3.5 w-3.5" />
                                Nova foto
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  triggerReceiptPicker(voucher.localId, "gallery")
                                }
                                className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-[#1C243C] hover:bg-slate-50"
                              >
                                <ImagePlus className="h-3.5 w-3.5" />
                                Galeria
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateVoucher(voucher.localId, {
                                    receiptPhoto: null,
                                  })
                                }
                                className="flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-2.5 py-2 text-xs font-bold text-red-700 hover:bg-red-100"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Remover
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-2.5">
                            <button
                              type="button"
                              onClick={() =>
                                triggerReceiptPicker(voucher.localId, "camera")
                              }
                              className="flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[#1C243C]/25 bg-slate-50 px-3 py-4 text-center transition hover:border-[#D42E68] hover:bg-pink-50/40"
                            >
                              <Camera className="h-6 w-6 text-[#D42E68]" />
                              <span className="text-xs font-bold text-[#1C243C]">
                                Usar câmera
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                triggerReceiptPicker(voucher.localId, "gallery")
                              }
                              className="flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-3 py-4 text-center transition hover:border-[#1C243C] hover:bg-slate-100/70"
                            >
                              <ImagePlus className="h-6 w-6 text-[#1C243C]" />
                              <span className="text-xs font-bold text-[#1C243C]">
                                Escolher foto
                              </span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Campo de Valor logo após os anexos */}
                    <div className="mt-3 border-t border-slate-100 pt-3">
                      <label
                        htmlFor={`voucher-value-${voucher.localId}`}
                        className="mb-1 block text-xs font-semibold text-slate-600"
                      >
                        Valor deste vale-troca (R$) *
                      </label>
                      <div className="relative">
                        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">
                          R$
                        </span>
                        <input
                          id={`voucher-value-${voucher.localId}`}
                          type="text"
                          inputMode="numeric"
                          placeholder="0,00"
                          value={voucher.valueRaw}
                          onChange={(e) => {
                            setFormError(null);
                            updateVoucher(voucher.localId, {
                              valueRaw: formatCurrencyInput(e.target.value),
                            });
                          }}
                          className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-4 text-base font-bold tabular-nums text-[#1C243C] outline-none transition focus:border-[#1C243C] focus:ring-2 focus:ring-[#1C243C]/15"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              ))}

              {vouchers.length < MAX_VOUCHERS_PER_REGISTRATION && (
                <button
                  type="button"
                  onClick={addVoucher}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#1C243C]/30 bg-white px-4 py-3.5 text-sm font-bold text-[#1C243C] transition hover:border-[#D42E68] hover:text-[#D42E68]"
                >
                  <Plus className="h-4 w-4" />
                  Adicionar outro vale-troca
                </button>
              )}
            </section>

            {/* Section 5: LGPD */}
            <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
              <div className="mb-2.5 flex items-center gap-2 border-b border-slate-100 pb-2">
                <ShieldCheck className="h-4 w-4 text-emerald-700" />
                <h2 className="text-sm font-bold text-[#1C243C]">
                  5. Proteção de dados (LGPD) *
                </h2>
              </div>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 transition hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={lgpdAccepted}
                  onChange={(e) => {
                    setFormError(null);
                    setLgpdAccepted(e.target.checked);
                  }}
                  className="mt-0.5 h-5 w-5 shrink-0 rounded border-slate-300 accent-[#1C243C]"
                />
                <span className="text-xs leading-relaxed text-slate-700">
                  Concordo com o tratamento dos meus dados pessoais e das
                  imagens enviadas exclusivamente para participação na{" "}
                  <strong className="text-[#1C243C]">
                    Campanha de Natal do Centro Fashion
                  </strong>
                  , nos termos da LGPD (Lei nº 13.709/2018).
                </span>
              </label>

              <button
                type="button"
                onClick={() => setShowLgpdModal(true)}
                className="mt-2.5 text-xs font-bold text-[#D42E68] underline underline-offset-2 hover:text-[#B82520]"
              >
                Ler Aviso de Privacidade completo
              </button>
            </section>
          </div>
        )}

        {/* STEP 2: REVIEW */}
        {step === "review" && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <h2 className="text-base font-extrabold text-[#1C243C]">
                Revise suas informações
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Confira seus dados, informações dos vales e fotos antes de
                confirmar o envio.
              </p>

              <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                <div>
                  <span className="text-slate-500">Nome: </span>
                  <strong className="text-[#1C243C]">{fullName}</strong>
                </div>
                <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                  <div>
                    <span className="text-slate-500">CPF: </span>
                    <strong className="tabular-nums text-[#1C243C]">
                      {cpf}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Telefone: </span>
                    <strong className="tabular-nums text-[#1C243C]">
                      {phone}
                    </strong>
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">E-mail: </span>
                  <strong className="text-[#1C243C]">{email}</strong>
                </div>
                <div className="border-t border-slate-200 pt-2">
                  <span className="text-slate-500">Endereço: </span>
                  <strong className="text-[#1C243C]">
                    {addressStreet}, {addressNumber}
                    {addressComplement ? ` (${addressComplement})` : ""} ·{" "}
                    {addressNeighborhood} · {addressCity}
                  </strong>
                </div>
              </div>
            </div>

            {/* Review Document Photo */}
            {documentPhoto && (
              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="mb-2.5 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#1C243C]">
                    Documento oficial com foto
                  </h3>
                  <span className="text-[11px] font-semibold tabular-nums text-slate-500">
                    {documentPhoto.sizeKb} KB
                  </span>
                </div>

                {compressingDoc ? (
                  <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 py-10 text-xs font-semibold text-slate-600">
                    <RefreshCw className="h-4 w-4 animate-spin text-[#D42E68]" />
                    Atualizando imagem...
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setZoomedImage({
                          title: "Documento Oficial com Foto",
                          src: documentPhoto.dataUrl,
                        })
                      }
                      className="relative block w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                    >
                      <img
                        src={documentPhoto.dataUrl}
                        alt="Documento oficial com foto"
                        className="h-44 w-full object-cover"
                      />
                      <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white">
                        <Eye className="h-3.5 w-3.5" />
                        Toque para ampliar
                      </span>
                    </button>

                    <div className="mt-2.5 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => triggerDocumentPicker("camera")}
                        className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-[#1C243C] hover:bg-slate-50"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        Substituir (câmera)
                      </button>
                      <button
                        type="button"
                        onClick={() => triggerDocumentPicker("gallery")}
                        className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-[#1C243C] hover:bg-slate-50"
                      >
                        <ImagePlus className="h-3.5 w-3.5" />
                        Substituir (galeria)
                      </button>
                    </div>
                  </>
                )}
              </section>
            )}

            {/* Review Vouchers */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#1C243C]">
                  Vales-troca ({vouchers.length})
                </h3>
                <span className="text-sm font-extrabold tabular-nums text-emerald-700">
                  Total: {formatCentsToBrl(totalValueCents)}
                </span>
              </div>
            </div>

            {vouchers.map((voucher, idx) => {
              const cents = parseBrlToCents(voucher.valueRaw);
              const sectorMeta = voucher.sector
                ? SECTORS[voucher.sector]
                : null;
              return (
                <section
                  key={voucher.localId}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#1C243C]">
                      Vale-Troca #{idx + 1} · {voucher.storeName}
                    </h3>
                    <span className="text-sm font-extrabold tabular-nums text-[#1C243C]">
                      {Number.isFinite(cents)
                        ? formatCentsToBrl(cents)
                        : "R$ 0,00"}
                    </span>
                  </div>

                  <div className="mb-3 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                    {sectorMeta && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold"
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
                    {voucher.paymentMethod && (
                      <span
                        className="inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold"
                        style={{
                          backgroundColor:
                            PAYMENT_METHOD_META[voucher.paymentMethod].bg,
                          color:
                            PAYMENT_METHOD_META[voucher.paymentMethod].text,
                          borderColor:
                            PAYMENT_METHOD_META[voucher.paymentMethod].border,
                        }}
                      >
                        {PAYMENT_METHOD_META[voucher.paymentMethod].label}
                      </span>
                    )}
                    <span>
                      {voucher.street} · Box {voucher.boxNumber} ·{" "}
                      {voucher.purchaseDate}
                    </span>
                  </div>

                  {voucher.compressing ? (
                    <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 py-10 text-xs font-semibold text-slate-600">
                      <RefreshCw className="h-4 w-4 animate-spin text-[#D42E68]" />
                      Atualizando imagem...
                    </div>
                  ) : (
                    voucher.photo && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            voucher.photo &&
                            setZoomedImage({
                              title: `Vale-Troca #${idx + 1}`,
                              src: voucher.photo.dataUrl,
                            })
                          }
                          className="relative block w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                        >
                          <img
                            src={voucher.photo.dataUrl}
                            alt={`Vale-Troca #${idx + 1}`}
                            className="h-44 w-full object-cover"
                          />
                          <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white">
                            <Eye className="h-3.5 w-3.5" />
                            Toque para ampliar
                          </span>
                        </button>

                        <div className="mt-2.5 grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              triggerVoucherPicker(voucher.localId, "camera")
                            }
                            className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-[#1C243C] hover:bg-slate-50"
                          >
                            <Camera className="h-3.5 w-3.5" />
                            Substituir (câmera)
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              triggerVoucherPicker(voucher.localId, "gallery")
                            }
                            className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-[#1C243C] hover:bg-slate-50"
                          >
                            <ImagePlus className="h-3.5 w-3.5" />
                            Substituir (galeria)
                          </button>
                        </div>
                      </>
                    )
                  )}

                  {/* Review Comprovante */}
                  <div className="mt-3 border-t border-slate-100 pt-3">
                    <p className="mb-2 text-xs font-semibold text-slate-600">
                      Comprovante de pagamento
                    </p>
                    {voucher.compressingReceipt ? (
                      <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 py-8 text-xs font-semibold text-slate-600">
                        <RefreshCw className="h-4 w-4 animate-spin text-[#D42E68]" />
                        Atualizando comprovante...
                      </div>
                    ) : voucher.receiptPhoto ? (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            voucher.receiptPhoto &&
                            setZoomedImage({
                              title: `Comprovante — Vale-Troca #${idx + 1}`,
                              src: voucher.receiptPhoto.dataUrl,
                            })
                          }
                          className="relative block w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                        >
                          <img
                            src={voucher.receiptPhoto.dataUrl}
                            alt={`Comprovante do Vale-Troca #${idx + 1}`}
                            className="h-44 w-full object-cover"
                          />
                          <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white">
                            <Eye className="h-3.5 w-3.5" />
                            Toque para ampliar
                          </span>
                        </button>

                        <div className="mt-2.5 grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              triggerReceiptPicker(voucher.localId, "camera")
                            }
                            className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-[#1C243C] hover:bg-slate-50"
                          >
                            <Camera className="h-3.5 w-3.5" />
                            Substituir (câmera)
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              triggerReceiptPicker(voucher.localId, "gallery")
                            }
                            className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-[#1C243C] hover:bg-slate-50"
                          >
                            <ImagePlus className="h-3.5 w-3.5" />
                            Substituir (galeria)
                          </button>
                        </div>
                      </>
                    ) : (
                      <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
                        Pagamento em dinheiro — sem comprovante anexado.
                      </p>
                    )}
                  </div>
                </section>
              );
            })}

            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
              <span>
                Aceite de privacidade (LGPD) confirmado para esta participação.
              </span>
            </div>
          </div>
        )}

        {/* STEP 3: SUCCESS */}
        {step === "success" && confirmation && (
          <div className="pt-2">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="bg-[#1C243C] px-6 py-6 text-center text-white">
                <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <p className="text-xs font-bold uppercase tracking-widest text-amber-300">
                  Campanha de Natal · Centro Fashion
                </p>
                <h2 className="mt-1 text-xl font-extrabold">
                  Cadastro recebido!
                </h2>
                <p className="mt-1 text-sm text-slate-300">
                  Sua solicitação foi registrada e está em análise.
                </p>
              </div>

              <div className="space-y-4 p-5">
                <div className="rounded-xl border border-dashed border-[#B82520]/40 bg-red-50/40 p-4 text-center">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Protocolo de participação
                  </p>
                  <p className="mt-1 text-3xl font-extrabold tracking-wider tabular-nums text-[#B82520]">
                    {confirmation.code}
                  </p>
                </div>

                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500">
                      Participante
                    </span>
                    <span className="text-right font-bold text-[#1C243C]">
                      {confirmation.fullName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">
                      CPF cadastrado
                    </span>
                    <span className="font-bold tabular-nums text-[#1C243C]">
                      {confirmation.cpfMasked}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">
                      Vales enviados
                    </span>
                    <span className="font-bold tabular-nums text-emerald-700">
                      {confirmation.vouchersCount} ·{" "}
                      {formatCentsToBrl(confirmation.totalValueCents)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">
                      Recebido em
                    </span>
                    <span className="font-semibold tabular-nums text-[#1C243C]">
                      {formatDateTimePtBr(confirmation.createdAt)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">
                      Situação
                    </span>
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                      Recebido · Em análise
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-950">
                  <strong>Importante:</strong> guarde seus vales-troca físicos
                  acompanhados dos comprovantes de compra e do número do
                  protocolo. É permitida apenas 1 participação por CPF.
                </div>

                <button
                  type="button"
                  onClick={resetAll}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1C243C] px-5 py-4 text-base font-bold text-white transition hover:bg-[#273152] active:scale-[0.99]"
                >
                  <RotateCcw className="h-5 w-5" />
                  Voltar ao início
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Fixed Bottom Action Bar */}
      {step === "form" && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-md">
          <div className="mx-auto max-w-lg">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600">
                Total em vales-troca ({vouchers.length})
              </span>
              <span
                className={`font-extrabold tabular-nums ${
                  meetsMinimum ? "text-emerald-700" : "text-[#B82520]"
                }`}
              >
                {formatCentsToBrl(totalValueCents)}{" "}
                {meetsMinimum ? "· Meta atingida" : "(mín. R$ 250,00)"}
              </span>
            </div>
            <button
              type="button"
              disabled={anyCompressing || checkingCpf || cpfAlreadyUsed}
              onClick={handleGoToReview}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#B82520] px-5 py-3.5 text-base font-bold text-white shadow-sm transition hover:bg-[#991B1B] active:scale-[0.99] disabled:opacity-60"
            >
              <span>
                {cpfAlreadyUsed
                  ? "CPF já cadastrado"
                  : "Revisar cadastro"}
              </span>
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {step === "review" && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-md">
          <div className="mx-auto flex max-w-lg items-center gap-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setFormError(null);
                setStep("form");
              }}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-3.5 text-sm font-bold text-[#1C243C] transition hover:bg-slate-50 disabled:opacity-50"
            >
              <ChevronLeft className="h-4 w-4" />
              Voltar
            </button>
            <button
              type="button"
              disabled={submitting || anyCompressing}
              onClick={handleSubmit}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#D42E68] px-5 py-3.5 text-base font-bold text-white shadow-sm transition hover:bg-[#b92458] active:scale-[0.99] disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  Enviando cadastro...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-5 w-5" />
                  Confirmar e enviar
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Image Zoom Modal */}
      {zoomedImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setZoomedImage(null)}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <p className="text-sm font-bold text-[#1C243C]">
                {zoomedImage.title}
              </p>
              <button
                type="button"
                onClick={() => setZoomedImage(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="Fechar visualização"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex max-h-[75dvh] items-center justify-center bg-slate-950 p-2">
              <img
                src={zoomedImage.src}
                alt={zoomedImage.title}
                className="max-h-[70dvh] w-auto rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* LGPD Privacy Modal */}
      {showLgpdModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
          onClick={() => setShowLgpdModal(false)}
        >
          <div
            className="w-full max-w-lg rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-emerald-700" />
                <h3 className="text-base font-extrabold text-[#1C243C]">
                  Aviso de Privacidade (LGPD)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowLgpdModal(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="Fechar aviso"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-[65dvh] space-y-3 overflow-y-auto pr-1 text-xs leading-relaxed text-slate-600">
              <p>
                Em conformidade com a{" "}
                <strong>
                  Lei Geral de Proteção de Dados (Lei nº 13.709/2018)
                </strong>
                , o Centro Fashion informa como seus dados são tratados na{" "}
                <strong>Campanha de Natal</strong>:
              </p>
              <ul className="list-disc space-y-1.5 pl-4">
                <li>
                  <strong>Dados coletados:</strong> nome completo, CPF, telefone,
                  e-mail, endereço completo, dados e imagens dos vales-troca
                  físicos, comprovantes de pagamento (maquininha/PIX) e imagem
                  de documento oficial com foto.
                </li>
                <li>
                  <strong>Finalidade:</strong> verificar o atingimento do valor
                  mínimo de R$ 250,00 em vales-troca, garantir o limite de 1
                  participação por CPF, confirmar a titularidade do participante
                  e registrar a participação na Campanha de Natal.
                </li>
                <li>
                  <strong>Armazenamento e segurança:</strong> as informações e
                  imagens ficam armazenadas em ambiente restrito, sem acesso
                  público, disponíveis apenas à equipe autorizada da campanha.
                </li>
                <li>
                  <strong>Retenção e descarte:</strong> após o encerramento da
                  campanha e auditoria final, os documentos e registros serão
                  eliminados ou anonimizados conforme a legislação vigente.
                </li>
                <li>
                  <strong>Direitos do titular:</strong> você pode solicitar
                  confirmação, correção ou eliminação dos seus dados junto ao
                  atendimento da administração do Centro Fashion.
                </li>
              </ul>
            </div>

            <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => {
                  setLgpdAccepted(true);
                  setShowLgpdModal(false);
                }}
                className="flex-1 rounded-xl bg-[#1C243C] px-4 py-3 text-sm font-bold text-white hover:bg-[#273152]"
              >
                Concordar e fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
