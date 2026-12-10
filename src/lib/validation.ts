import crypto from "crypto";
import { z } from "zod";
import {
  MAX_VOUCHERS_PER_REGISTRATION,
  MIN_CAMPAIGN_VALUE_CENTS,
  PAYMENT_METHOD_VALUES,
  SECTOR_VALUES,
  STATUS_VALUES,
  STREETS_BY_SECTOR,
} from "./constants";

export function normalizeCpf(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 11);
}

export function isValidCpf(raw: string): boolean {
  const digits = raw.replace(/\D/g, "");
  if (digits.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(digits)) return false;

  const calcDigit = (length: number): number => {
    let sum = 0;
    for (let i = 0; i < length; i++) {
      sum += Number(digits[i]) * (length + 1 - i);
    }
    const mod = (sum * 10) % 11;
    return mod === 10 ? 0 : mod;
  };

  return (
    calcDigit(9) === Number(digits[9]) && calcDigit(10) === Number(digits[10])
  );
}

export function formatCpfInput(raw: string): string {
  const d = normalizeCpf(raw);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

export function formatPhoneInput(raw: string): string {
  const d = raw.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function maskCpf(raw: string): string {
  const d = normalizeCpf(raw);
  if (d.length !== 11) return "***.***.***-**";
  return `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`;
}

export function parseBrlToCents(input: string | number): number {
  if (typeof input === "number") {
    if (!Number.isFinite(input)) return NaN;
    return Math.round(input * 100);
  }
  const cleaned = input.replace(/[^\d.,]/g, "").trim();
  if (!cleaned) return NaN;

  if (cleaned.includes(",")) {
    const normalized = cleaned.replace(/\./g, "").replace(",", ".");
    const value = Number(normalized);
    return Number.isFinite(value) ? Math.round(value * 100) : NaN;
  }

  if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    const normalized = cleaned.replace(/\./g, "");
    const value = Number(normalized);
    return Number.isFinite(value) ? Math.round(value * 100) : NaN;
  }

  const value = Number(cleaned);
  return Number.isFinite(value) ? Math.round(value * 100) : NaN;
}

export function formatCentsToBrl(cents: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(cents / 100);
}

export function formatCurrencyInput(rawDigits: string): string {
  const digits = rawDigits.replace(/\D/g, "");
  if (!digits) return "";
  const cents = Number(digits);
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function generateRegistrationCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(5);
  let suffix = "";
  for (let i = 0; i < 5; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `NAT-${suffix}`;
}

const IMAGE_DATA_URL_REGEX =
  /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export const voucherSubmissionSchema = z
  .object({
    storeName: z.string().trim().min(1, "Informe o nome da loja").max(120),
    sector: z.enum(SECTOR_VALUES, {
      errorMap: () => ({ message: "Selecione o setor da loja" }),
    }),
    street: z
      .string()
      .trim()
      .min(1, "Selecione a rua / avenida da loja")
      .max(120),
    boxNumber: z
      .string()
      .trim()
      .min(1, "Informe o número / identificação do box")
      .max(60),
    purchaseDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data da compra"),
    image: z
      .string()
      .trim()
      .min(1, "Anexe ou tire a foto do vale-troca")
      .refine(
        (v) => IMAGE_DATA_URL_REGEX.test(v),
        "Formato da foto do vale-troca inválido (use JPG, PNG ou WebP)"
      ),
    paymentMethod: z.enum(PAYMENT_METHOD_VALUES, {
      errorMap: () => ({ message: "Selecione a forma de pagamento" }),
    }),
    receiptImage: z
      .string()
      .trim()
      .nullable()
      .optional()
      .transform((v) => (v ? v : null)),
    valueCents: z
      .number()
      .int()
      .min(1, "Informe um valor maior que zero para o vale-troca")
      .max(100_000_000),
  })
  .superRefine((voucher, ctx) => {
    const allowed = STREETS_BY_SECTOR[voucher.sector];
    if (!allowed.includes(voucher.street)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["street"],
        message: "A rua selecionada não pertence ao setor informado",
      });
    }
    if (voucher.paymentMethod === "CARTAO" && !voucher.receiptImage) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["receiptImage"],
        message: "Anexe ou tire a foto do comprovante da maquininha de cartão",
      });
    } else if (voucher.paymentMethod === "PIX" && !voucher.receiptImage) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["receiptImage"],
        message: "Anexe ou tire o print ou foto do comprovante PIX",
      });
    }
    if (
      voucher.receiptImage &&
      !IMAGE_DATA_URL_REGEX.test(voucher.receiptImage)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["receiptImage"],
        message:
          "Formato da foto do comprovante inválido (use JPG, PNG ou WebP)",
      });
    }
  });

export const createRegistrationSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(3, "Informe seu nome completo")
      .max(120),
    cpf: z
      .string()
      .trim()
      .transform((v) => v.replace(/\D/g, ""))
      .refine(isValidCpf, "Informe um CPF válido com 11 dígitos"),
    phone: z
      .string()
      .trim()
      .refine(
        (v) => v.replace(/\D/g, "").length >= 10,
        "Informe um telefone/WhatsApp válido com DDD"
      ),
    email: z
      .string()
      .trim()
      .email("Informe um e-mail válido")
      .max(150),
    addressStreet: z
      .string()
      .trim()
      .min(2, "Informe a rua / logradouro")
      .max(150),
    addressNumber: z
      .string()
      .trim()
      .min(1, "Informe o número do endereço")
      .max(30),
    addressComplement: z
      .string()
      .trim()
      .max(100)
      .optional()
      .transform((v) => (v === "" ? undefined : v)),
    addressNeighborhood: z
      .string()
      .trim()
      .min(2, "Informe o bairro")
      .max(100),
    addressCity: z
      .string()
      .trim()
      .min(2, "Informe a cidade")
      .max(100),
    vouchers: z
      .array(voucherSubmissionSchema)
      .min(1, "Adicione pelo menos um vale-troca")
      .max(
        MAX_VOUCHERS_PER_REGISTRATION,
        `Limite máximo de ${MAX_VOUCHERS_PER_REGISTRATION} vales-troca por cadastro`
      ),
    documentImage: z
      .string()
      .trim()
      .min(1, "Anexe ou tire a foto do documento oficial com foto")
      .refine(
        (v) => IMAGE_DATA_URL_REGEX.test(v),
        "Formato da foto do documento inválido (use JPG, PNG ou WebP)"
      ),
    lgpdAccepted: z.literal(true, {
      errorMap: () => ({
        message: "É obrigatório aceitar o Aviso de Privacidade (LGPD)",
      }),
    }),
  })
  .superRefine((data, ctx) => {
    const total = data.vouchers.reduce((sum, v) => sum + v.valueCents, 0);
    if (total < MIN_CAMPAIGN_VALUE_CENTS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["vouchers"],
        message:
          "A soma dos vales-troca deve atingir o valor mínimo de R$ 250,00 para participar da campanha",
      });
    }
  });

export const reviewVoucherItemSchema = z
  .object({
    id: z.string().trim().min(1),
    storeName: z
      .string()
      .trim()
      .max(120)
      .nullable()
      .optional()
      .transform((v) => (v === "" ? null : v)),
    sector: z.enum(SECTOR_VALUES).nullable().optional(),
    street: z
      .string()
      .trim()
      .max(120)
      .nullable()
      .optional()
      .transform((v) => (v === "" ? null : v)),
    boxNumber: z
      .string()
      .trim()
      .max(60)
      .nullable()
      .optional()
      .transform((v) => (v === "" ? null : v)),
    purchaseDate: z
      .string()
      .trim()
      .nullable()
      .optional()
      .transform((v) => (v === "" ? null : v))
      .refine(
        (v) => v == null || /^\d{4}-\d{2}-\d{2}$/.test(v),
        "Data da compra inválida (use AAAA-MM-DD)"
      ),
    paymentMethod: z.enum(PAYMENT_METHOD_VALUES).nullable().optional(),
    valueCents: z
      .number()
      .int()
      .min(0, "O valor não pode ser negativo")
      .max(100_000_000),
  })
  .superRefine((voucher, ctx) => {
    if (voucher.street && !voucher.sector) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["sector"],
        message: "Selecione o setor correspondente à rua informada",
      });
      return;
    }
    if (voucher.sector && voucher.street) {
      const allowed = STREETS_BY_SECTOR[voucher.sector];
      if (!allowed.includes(voucher.street)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["street"],
          message: "A rua selecionada não pertence ao setor informado",
        });
      }
    }
  });

export const reviewRegistrationSchema = z.object({
  status: z.enum(STATUS_VALUES, {
    errorMap: () => ({ message: "Status inválido" }),
  }),
  reviewNotes: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional()
    .transform((v) => (v === "" ? null : v)),
  vouchers: z.array(reviewVoucherItemSchema).optional(),
});

export const giftStockUpdateSchema = z
  .object({
    type: z.enum(["ENTRADA", "AJUSTE"], {
      errorMap: () => ({ message: "Tipo de movimentação inválido" }),
    }),
    delta: z
      .number()
      .int("A quantidade deve ser um número inteiro")
      .min(-1_000_000)
      .max(1_000_000)
      .refine((v) => v !== 0, "Informe uma quantidade diferente de zero"),
    reason: z
      .string()
      .trim()
      .max(200)
      .nullable()
      .optional()
      .transform((v) => (v ? v : null)),
    name: z
      .string()
      .trim()
      .min(2, "Informe um nome válido para o brinde")
      .max(120)
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.type === "ENTRADA" && data.delta < 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["delta"],
        message: "Entrada de estoque deve ser um valor positivo",
      });
    }
    if (data.type === "AJUSTE" && !data.reason) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["reason"],
        message: "Informe o motivo do ajuste manual",
      });
    }
  });
