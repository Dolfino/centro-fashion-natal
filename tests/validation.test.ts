import { describe, expect, it } from "vitest";
import {
  createRegistrationSchema,
  formatCpfInput,
  formatPhoneInput,
  generateRegistrationCode,
  giftStockUpdateSchema,
  isValidCpf,
  maskCpf,
  parseBrlToCents,
  reviewRegistrationSchema,
} from "@/lib/validation";

const SAMPLE_DATA_URL = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/";

const VALID_VOUCHER_1 = {
  storeName: "Loja Fashion A",
  sector: "VERDE" as const,
  street: "Rua São Paulo (RSPUL)",
  boxNumber: "Box 42",
  purchaseDate: "2026-11-30",
  image: SAMPLE_DATA_URL,
  paymentMethod: "CARTAO" as const,
  receiptImage: SAMPLE_DATA_URL,
  valueCents: 15_000,
};

const VALID_VOUCHER_2 = {
  storeName: "Loja Fashion B",
  sector: "BRANCO" as const,
  street: "Av. 13 de Maio (A13DM)",
  boxNumber: "Box 11",
  purchaseDate: "2026-11-30",
  image: SAMPLE_DATA_URL,
  paymentMethod: "PIX" as const,
  receiptImage: SAMPLE_DATA_URL,
  valueCents: 10_000,
};

const VALID_BASE_PAYLOAD = {
  fullName: "Maria Aparecida Silva",
  cpf: "529.982.247-25",
  phone: "(85) 99999-8888",
  email: "maria@exemplo.com",
  addressStreet: "Rua das Flores",
  addressNumber: "123",
  addressComplement: "",
  addressNeighborhood: "Centro",
  addressCity: "Fortaleza",
  documentImage: SAMPLE_DATA_URL,
  lgpdAccepted: true as const,
};

describe("CPF and phone formatting/validation", () => {
  it("validates mathematically valid CPFs", () => {
    expect(isValidCpf("52998224725")).toBe(true);
    expect(isValidCpf("529.982.247-25")).toBe(true);
    expect(isValidCpf("11144477735")).toBe(true);
  });

  it("rejects repeated digits, wrong lengths, and invalid check digits", () => {
    expect(isValidCpf("11111111111")).toBe(false);
    expect(isValidCpf("00000000000")).toBe(false);
    expect(isValidCpf("52998224724")).toBe(false);
    expect(isValidCpf("1234567890")).toBe(false);
    expect(isValidCpf("")).toBe(false);
  });

  it("formats CPF, phone, and masks CPF consistently", () => {
    expect(formatCpfInput("52998224725")).toBe("529.982.247-25");
    expect(formatPhoneInput("85999998888")).toBe("(85) 99999-8888");
    expect(maskCpf("52998224725")).toBe("***.982.247-**");
    expect(maskCpf("123")).toBe("***.***.***-**");
  });
});

describe("BRL parsing and registration code", () => {
  it("parses Brazilian currency strings to cents", () => {
    expect(parseBrlToCents("1.250,50")).toBe(125050);
    expect(parseBrlToCents("R$ 250,00")).toBe(25000);
    expect(parseBrlToCents("250")).toBe(25000);
  });

  it("generates codes matching NAT-XXXXX pattern", () => {
    const code = generateRegistrationCode();
    expect(code).toMatch(/^NAT-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{5}$/);
  });
});

describe("createRegistrationSchema", () => {
  it("accepts multiple vouchers with complete store info summing >= R$ 250,00", () => {
    const parsed = createRegistrationSchema.safeParse({
      ...VALID_BASE_PAYLOAD,
      vouchers: [VALID_VOUCHER_1, VALID_VOUCHER_2],
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.cpf).toBe("52998224725");
      expect(parsed.data.addressComplement).toBeUndefined();
      expect(parsed.data.vouchers).toHaveLength(2);
    }
  });

  it("rejects when sum of vouchers is below R$ 250,00", () => {
    const parsed = createRegistrationSchema.safeParse({
      ...VALID_BASE_PAYLOAD,
      vouchers: [{ ...VALID_VOUCHER_1, valueCents: 20_000 }],
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects voucher missing store info or street mismatched with sector", () => {
    expect(
      createRegistrationSchema.safeParse({
        ...VALID_BASE_PAYLOAD,
        vouchers: [{ ...VALID_VOUCHER_1, storeName: "", valueCents: 25_000 }],
      }).success
    ).toBe(false);

    expect(
      createRegistrationSchema.safeParse({
        ...VALID_BASE_PAYLOAD,
        vouchers: [
          {
            ...VALID_VOUCHER_1,
            sector: "VERDE",
            street: "Av. 13 de Maio (A13DM)", // belongs to BRANCO
            valueCents: 25_000,
          },
        ],
      }).success
    ).toBe(false);
  });

  it("rejects missing participant personal or address fields", () => {
    expect(
      createRegistrationSchema.safeParse({
        ...VALID_BASE_PAYLOAD,
        email: "email-invalido",
        vouchers: [{ ...VALID_VOUCHER_1, valueCents: 25_000 }],
      }).success
    ).toBe(false);

    expect(
      createRegistrationSchema.safeParse({
        ...VALID_BASE_PAYLOAD,
        addressCity: "",
        vouchers: [{ ...VALID_VOUCHER_1, valueCents: 25_000 }],
      }).success
    ).toBe(false);
  });

  it("enforces conditional receipt image based on paymentMethod", () => {
    // CARTAO without receipt -> rejected
    expect(
      createRegistrationSchema.safeParse({
        ...VALID_BASE_PAYLOAD,
        vouchers: [
          {
            ...VALID_VOUCHER_1,
            paymentMethod: "CARTAO",
            receiptImage: null,
            valueCents: 25_000,
          },
        ],
      }).success
    ).toBe(false);

    // PIX without receipt -> rejected
    expect(
      createRegistrationSchema.safeParse({
        ...VALID_BASE_PAYLOAD,
        vouchers: [
          {
            ...VALID_VOUCHER_1,
            paymentMethod: "PIX",
            receiptImage: null,
            valueCents: 25_000,
          },
        ],
      }).success
    ).toBe(false);

    // DINHEIRO without receipt -> accepted
    expect(
      createRegistrationSchema.safeParse({
        ...VALID_BASE_PAYLOAD,
        vouchers: [
          {
            ...VALID_VOUCHER_1,
            paymentMethod: "DINHEIRO",
            receiptImage: null,
            valueCents: 25_000,
          },
        ],
      }).success
    ).toBe(true);

    // DINHEIRO with valid receipt -> accepted
    expect(
      createRegistrationSchema.safeParse({
        ...VALID_BASE_PAYLOAD,
        vouchers: [
          {
            ...VALID_VOUCHER_1,
            paymentMethod: "DINHEIRO",
            receiptImage: SAMPLE_DATA_URL,
            valueCents: 25_000,
          },
        ],
      }).success
    ).toBe(true);
  });
});

describe("reviewRegistrationSchema", () => {
  it("accepts multiple vouchers with matching sector and street", () => {
    const parsed = reviewRegistrationSchema.safeParse({
      status: "APROVADO",
      reviewNotes: "Tudo conferido",
      vouchers: [
        {
          id: "v1",
          storeName: "Loja X",
          sector: "VERDE",
          street: "Rua São Paulo (RSPUL)",
          boxNumber: "Box 42",
          purchaseDate: "2026-12-10",
          valueCents: 15_000,
        },
        {
          id: "v2",
          storeName: "Loja Y",
          sector: "BRANCO",
          street: "Av. 13 de Maio (A13DM)",
          boxNumber: "Box 11",
          purchaseDate: "2026-12-10",
          valueCents: 10_000,
        },
      ],
    });

    expect(parsed.success).toBe(true);
  });

  it("rejects a voucher whose street belongs to a different sector", () => {
    const parsed = reviewRegistrationSchema.safeParse({
      status: "APROVADO",
      vouchers: [
        {
          id: "v1",
          sector: "VERDE",
          street: "Av. 13 de Maio (A13DM)", // belongs to BRANCO
          valueCents: 25_000,
        },
      ],
    });

    expect(parsed.success).toBe(false);
  });
});

describe("giftStockUpdateSchema", () => {
  it("accepts positive stock entries and reasoned manual adjustments", () => {
    expect(
      giftStockUpdateSchema.safeParse({
        type: "ENTRADA",
        delta: 100,
        reason: "Lote inicial",
      }).success
    ).toBe(true);

    expect(
      giftStockUpdateSchema.safeParse({
        type: "AJUSTE",
        delta: -3,
        reason: "Brindes avariados",
      }).success
    ).toBe(true);
  });

  it("rejects negative ENTRADA, zero delta, or AJUSTE without reason", () => {
    expect(
      giftStockUpdateSchema.safeParse({
        type: "ENTRADA",
        delta: -5,
        reason: "Teste",
      }).success
    ).toBe(false);

    expect(
      giftStockUpdateSchema.safeParse({
        type: "ENTRADA",
        delta: 0,
      }).success
    ).toBe(false);

    expect(
      giftStockUpdateSchema.safeParse({
        type: "AJUSTE",
        delta: 2,
        reason: "",
      }).success
    ).toBe(false);
  });
});
