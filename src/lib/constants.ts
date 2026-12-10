export const MIN_CAMPAIGN_VALUE_CENTS = 25_000; // R$ 250,00
export const MAX_VOUCHERS_PER_REGISTRATION = 20;

export const SECTOR_VALUES = [
  "ROXO",
  "BRANCO",
  "AMARELO",
  "VERDE",
  "AZUL",
] as const;

export type SectorValue = (typeof SECTOR_VALUES)[number];

export interface SectorMeta {
  value: SectorValue;
  label: string;
  swatch: string;
  bg: string;
  text: string;
  border: string;
}

export const SECTORS: Record<SectorValue, SectorMeta> = {
  ROXO: {
    value: "ROXO",
    label: "Roxo",
    swatch: "#7C3AED",
    bg: "#F3E8FF",
    text: "#5B21B6",
    border: "#C4B5FD",
  },
  BRANCO: {
    value: "BRANCO",
    label: "Branco",
    swatch: "#FFFFFF",
    bg: "#FFFFFF",
    text: "#1E293B",
    border: "#CBD5E1",
  },
  AMARELO: {
    value: "AMARELO",
    label: "Amarelo",
    swatch: "#EAB308",
    bg: "#FEF9C3",
    text: "#854D0E",
    border: "#FDE047",
  },
  VERDE: {
    value: "VERDE",
    label: "Verde",
    swatch: "#16A34A",
    bg: "#DCFCE7",
    text: "#166534",
    border: "#86EFAC",
  },
  AZUL: {
    value: "AZUL",
    label: "Azul",
    swatch: "#2563EB",
    bg: "#DBEAFE",
    text: "#1E40AF",
    border: "#93C5FD",
  },
};

export const SECTOR_LIST: SectorMeta[] = SECTOR_VALUES.map((k) => SECTORS[k]);

export const STREETS_BY_SECTOR: Record<SectorValue, readonly string[]> = {
  AMARELO: [
    "Rua Princesa Isabel (RPRIS)",
    "Av. do Imperador (AVIMP)",
    "Rua Tristão Gonçalves (RTRGN)",
    "Rua 24 de Maio (R24DM)",
    "Rua General Sampaio (RGNSM)",
    "Rua Senador Pompeu (RSNPM)",
    "Rua Barão do Rio Branco (RBROB)",
    "Rua Major Facundo (RMFC)",
    "Rua Floriano Peixoto (RFLPX)",
    "Rua General Bezerril (RGNBEZ)",
    "Rua Conde d'Eu (RCNDD)",
    "Rua Governador Sampaio (RGVSM)",
    "Rua São José (RSJS)",
    "Rua Coronel Ferraz (RCFER)",
    "Rua 25 de Março (R25MR)",
    "Av. Dom Manuel (ADMAN)",
    "Av. Carapinima (AVCRP)",
    "Rua José Avelino (RJSA)",
    "Av. Alberto Nepomuceno (AVALN)",
  ],
  AZUL: [
    "Rua Princesa Isabel (RPRIS)",
    "Av. do Imperador (AVIMP)",
    "Rua Tristão Gonçalves (RTRGN)",
    "Rua 24 de Maio (R24DM)",
    "Rua General Sampaio (RGNSM)",
    "Rua Senador Pompeu (RSNPM)",
    "Rua Barão do Rio Branco (RBROB)",
    "Rua Major Facundo (RMFC)",
    "Rua Floriano Peixoto (RFLPX)",
    "Rua General Bezerril (RGNBEZ)",
    "Rua Conde d'Eu (RCNDD)",
    "Rua Governador Sampaio (RGVSM)",
    "Rua São José (RSJS)",
    "Rua Coronel Ferraz (RCFER)",
    "Rua 25 de Março (R25MR)",
    "Av. Dom Manuel (ADMAN)",
    "Av. Alberto Nepomuceno (AVALN)",
  ],
  BRANCO: [
    "Av. 13 de Maio (A13DM)",
    "Tv. Baturité (TVBTR)",
    "Tv. Pará (TVPR)",
    "Av. Monsenhor Tabosa (AVMTB)",
    "Rua Antônio Pompeu (RANPM)",
    "Rua Meton de Alencar (RMDAL)",
    "Av. Domingos Olímpio (AVDMO)",
    "Rua Liberato Barroso (RLBBR)",
    "Rua Guilherme Rocha (RGLRC)",
    "Rua Senador Alencar (RSNAL)",
    "Rua Senador Jaguaribe (RSNJG)",
    "Av. Pres. Castelo Branco (APCKR)",
  ],
  ROXO: [
    "Rua Princesa Isabel (RPRIS)",
    "Av. do Imperador (AVIMP)",
    "Rua Tristão Gonçalves (RTRGN)",
    "Rua 24 de Maio (R24DM)",
    "Rua General Sampaio (RGNSM)",
    "Rua Senador Pompeu (RSNPM)",
    "Rua Barão do Rio Branco (RBROB)",
    "Rua Major Facundo (RMFC)",
    "Rua Floriano Peixoto (RFLPX)",
    "Rua General Bezerril (RGNBEZ)",
    "Rua Conde d'Eu (RCNDD)",
    "Rua Governador Sampaio (RGVSM)",
    "Rua São José (RSJS)",
    "Rua Coronel Ferraz (RCFER)",
    "Rua 25 de Março (R25MR)",
    "Av. Dom Manuel (ADMAN)",
    "Av. Carapinima (AVCRP)",
    "Rua José Avelino (RJSA)",
  ],
  VERDE: [
    "Av. Pres. Castelo Branco (APCKR)",
    "Rua Senador Jaguaribe (RSNJG)",
    "Rua Dr. João Moreira (RJRMR)",
    "Rua Castro e Silva (RCESL)",
    "Rua Senador Alencar (RSNAL)",
    "Rua São Paulo (RSPUL)",
    "Rua Guilherme Rocha (RGLRC)",
    "Rua Liberato Barroso (RLBBR)",
    "Rua Pedro Pereira (RPCPR)",
    "Rua Dom Pedro I (RDPDI)",
    "Av. Duque de Caxias (RADQC)",
    "Rua Clarindo de Queiroz (RCDQR)",
    "Rua Meton de Alencar (RMDAL)",
    "Rua Antônio Pompeu (RANPM)",
  ],
};

export const STATUS_VALUES = ["PENDENTE", "APROVADO", "RECUSADO"] as const;

export type RegistrationStatusValue = (typeof STATUS_VALUES)[number];

export interface StatusMeta {
  value: RegistrationStatusValue;
  label: string;
  bg: string;
  text: string;
  border: string;
}

export const STATUS_META: Record<RegistrationStatusValue, StatusMeta> = {
  PENDENTE: {
    value: "PENDENTE",
    label: "Em análise",
    bg: "#FEF3C7",
    text: "#92400E",
    border: "#FCD34D",
  },
  APROVADO: {
    value: "APROVADO",
    label: "Aprovado",
    bg: "#DCFCE7",
    text: "#166534",
    border: "#86EFAC",
  },
  RECUSADO: {
    value: "RECUSADO",
    label: "Recusado",
    bg: "#FEE2E2",
    text: "#991B1B",
    border: "#FCA5A5",
  },
};

export const PAYMENT_METHOD_VALUES = ["CARTAO", "PIX", "DINHEIRO"] as const;

export type PaymentMethodValue = (typeof PAYMENT_METHOD_VALUES)[number];

export interface PaymentMethodMeta {
  value: PaymentMethodValue;
  label: string;
  helper: string;
  receiptRequired: boolean;
  bg: string;
  text: string;
  border: string;
}

export const PAYMENT_METHOD_META: Record<
  PaymentMethodValue,
  PaymentMethodMeta
> = {
  CARTAO: {
    value: "CARTAO",
    label: "Cartão",
    helper: "Obrigatória foto do comprovante da maquininha",
    receiptRequired: true,
    bg: "#EFF6FF",
    text: "#1E40AF",
    border: "#BFDBFE",
  },
  PIX: {
    value: "PIX",
    label: "PIX",
    helper: "Obrigatório print ou foto do comprovante PIX",
    receiptRequired: true,
    bg: "#ECFEFF",
    text: "#155E75",
    border: "#A5F3FC",
  },
  DINHEIRO: {
    value: "DINHEIRO",
    label: "Dinheiro",
    helper: "Comprovante opcional (vale conferido no posto de troca)",
    receiptRequired: false,
    bg: "#F0FDF4",
    text: "#166534",
    border: "#BBF7D0",
  },
};

export const PAYMENT_METHOD_LIST: PaymentMethodMeta[] =
  PAYMENT_METHOD_VALUES.map((k) => PAYMENT_METHOD_META[k]);

export const GIFT_STOCK_DEFAULT_ID = "default";

export const GIFT_MOVEMENT_VALUES = [
  "ENTRADA",
  "AJUSTE",
  "ENTREGA",
  "ESTORNO",
] as const;

export type GiftMovementValue = (typeof GIFT_MOVEMENT_VALUES)[number];

export const GIFT_MOVEMENT_META: Record<
  GiftMovementValue,
  { label: string; bg: string; text: string; border: string }
> = {
  ENTRADA: {
    label: "Entrada",
    bg: "#DCFCE7",
    text: "#166534",
    border: "#86EFAC",
  },
  AJUSTE: {
    label: "Ajuste",
    bg: "#FEF3C7",
    text: "#92400E",
    border: "#FCD34D",
  },
  ENTREGA: {
    label: "Entrega",
    bg: "#DBEAFE",
    text: "#1E40AF",
    border: "#93C5FD",
  },
  ESTORNO: {
    label: "Estorno",
    bg: "#F3E8FF",
    text: "#5B21B6",
    border: "#C4B5FD",
  },
};
