import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function ensureSchema() {
  await prisma.$executeRawUnsafe(`
    DO $$ BEGIN
      CREATE TYPE "Sector" AS ENUM ('ROXO', 'BRANCO', 'AMARELO', 'VERDE', 'AZUL');
    EXCEPTION
      WHEN duplicate_object THEN NULL;
    END $$;
  `);

  await prisma.$executeRawUnsafe(`
    DO $$ BEGIN
      CREATE TYPE "RegistrationStatus" AS ENUM ('PENDENTE', 'APROVADO', 'RECUSADO');
    EXCEPTION
      WHEN duplicate_object THEN NULL;
    END $$;
  `);

  await prisma.$executeRawUnsafe(`
    DO $$ BEGIN
      CREATE TYPE "PaymentMethod" AS ENUM ('CARTAO', 'PIX', 'DINHEIRO');
    EXCEPTION
      WHEN duplicate_object THEN NULL;
    END $$;
  `);

  await prisma.$executeRawUnsafe(`
    DO $$ BEGIN
      CREATE TYPE "GiftMovementType" AS ENUM ('ENTRADA', 'AJUSTE', 'ENTREGA', 'ESTORNO');
    EXCEPTION
      WHEN duplicate_object THEN NULL;
    END $$;
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "Registration" (
      "id" TEXT NOT NULL,
      "code" TEXT NOT NULL,
      "fullName" TEXT NOT NULL DEFAULT '',
      "cpf" TEXT NOT NULL,
      "phone" TEXT NOT NULL DEFAULT '',
      "email" TEXT NOT NULL DEFAULT '',
      "addressStreet" TEXT NOT NULL DEFAULT '',
      "addressNumber" TEXT NOT NULL DEFAULT '',
      "addressComplement" TEXT,
      "addressNeighborhood" TEXT NOT NULL DEFAULT '',
      "addressCity" TEXT NOT NULL DEFAULT '',
      "totalValueCents" INTEGER NOT NULL DEFAULT 0,
      "voucherImagePath" TEXT,
      "documentImagePath" TEXT NOT NULL,
      "lgpdAccepted" BOOLEAN NOT NULL DEFAULT true,
      "lgpdAcceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "status" "RegistrationStatus" NOT NULL DEFAULT 'PENDENTE',
      "sector" "Sector",
      "street" TEXT,
      "boxNumber" TEXT,
      "purchaseDate" TIMESTAMP(3),
      "purchaseValueCents" INTEGER,
      "reviewNotes" TEXT,
      "reviewedAt" TIMESTAMP(3),
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "Registration_pkey" PRIMARY KEY ("id")
    );
  `);

  // Idempotent migration for existing databases
  await prisma.$executeRawUnsafe(`ALTER TABLE "Registration" ADD COLUMN IF NOT EXISTS "fullName" TEXT NOT NULL DEFAULT '';`);
  await prisma.$executeRawUnsafe(`ALTER TABLE "Registration" ADD COLUMN IF NOT EXISTS "phone" TEXT NOT NULL DEFAULT '';`);
  await prisma.$executeRawUnsafe(`ALTER TABLE "Registration" ADD COLUMN IF NOT EXISTS "email" TEXT NOT NULL DEFAULT '';`);
  await prisma.$executeRawUnsafe(`ALTER TABLE "Registration" ADD COLUMN IF NOT EXISTS "addressStreet" TEXT NOT NULL DEFAULT '';`);
  await prisma.$executeRawUnsafe(`ALTER TABLE "Registration" ADD COLUMN IF NOT EXISTS "addressNumber" TEXT NOT NULL DEFAULT '';`);
  await prisma.$executeRawUnsafe(`ALTER TABLE "Registration" ADD COLUMN IF NOT EXISTS "addressComplement" TEXT;`);
  await prisma.$executeRawUnsafe(`ALTER TABLE "Registration" ADD COLUMN IF NOT EXISTS "addressNeighborhood" TEXT NOT NULL DEFAULT '';`);
  await prisma.$executeRawUnsafe(`ALTER TABLE "Registration" ADD COLUMN IF NOT EXISTS "addressCity" TEXT NOT NULL DEFAULT '';`);
  await prisma.$executeRawUnsafe(`ALTER TABLE "Registration" ADD COLUMN IF NOT EXISTS "totalValueCents" INTEGER NOT NULL DEFAULT 0;`);
  await prisma.$executeRawUnsafe(`ALTER TABLE "Registration" ALTER COLUMN "voucherImagePath" DROP NOT NULL;`);
  await prisma.$executeRawUnsafe(`ALTER TABLE "Registration" ADD COLUMN IF NOT EXISTS "giftDeliveredAt" TIMESTAMP(3);`);

  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "Registration_code_key" ON "Registration"("code");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "Registration_cpf_key" ON "Registration"("cpf");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "Registration_cpf_idx" ON "Registration"("cpf");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "Registration_status_idx" ON "Registration"("status");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "Registration_sector_idx" ON "Registration"("sector");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "Registration_createdAt_idx" ON "Registration"("createdAt");
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "RegistrationVoucher" (
      "id" TEXT NOT NULL,
      "registrationId" TEXT NOT NULL,
      "imagePath" TEXT NOT NULL,
      "valueCents" INTEGER NOT NULL,
      "storeName" TEXT,
      "sector" "Sector",
      "street" TEXT,
      "boxNumber" TEXT,
      "purchaseDate" TIMESTAMP(3),
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "RegistrationVoucher_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "RegistrationVoucher_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "Registration"("id") ON DELETE CASCADE ON UPDATE CASCADE
    );
  `);

  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "RegistrationVoucher_registrationId_idx" ON "RegistrationVoucher"("registrationId");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "RegistrationVoucher_sector_idx" ON "RegistrationVoucher"("sector");
  `);

  await prisma.$executeRawUnsafe(`ALTER TABLE "RegistrationVoucher" ADD COLUMN IF NOT EXISTS "paymentMethod" "PaymentMethod";`);
  await prisma.$executeRawUnsafe(`ALTER TABLE "RegistrationVoucher" ADD COLUMN IF NOT EXISTS "receiptImagePath" TEXT;`);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "GiftStock" (
      "id" TEXT NOT NULL,
      "name" TEXT NOT NULL DEFAULT 'Brinde Campanha de Natal',
      "availableQty" INTEGER NOT NULL DEFAULT 0,
      "totalDelivered" INTEGER NOT NULL DEFAULT 0,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "GiftStock_pkey" PRIMARY KEY ("id")
    );
  `);

  await prisma.$executeRawUnsafe(`
    INSERT INTO "GiftStock" ("id", "name", "availableQty", "totalDelivered", "updatedAt")
    VALUES ('default', 'Brinde Campanha de Natal', 0, 0, CURRENT_TIMESTAMP)
    ON CONFLICT ("id") DO NOTHING;
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "GiftStockMovement" (
      "id" TEXT NOT NULL,
      "type" "GiftMovementType" NOT NULL,
      "delta" INTEGER NOT NULL,
      "balanceAfter" INTEGER NOT NULL,
      "reason" TEXT,
      "actorRole" TEXT NOT NULL DEFAULT 'admin',
      "registrationId" TEXT,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "GiftStockMovement_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "GiftStockMovement_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "Registration"("id") ON DELETE SET NULL ON UPDATE CASCADE
    );
  `);

  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "GiftStockMovement_createdAt_idx" ON "GiftStockMovement"("createdAt");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "GiftStockMovement_registrationId_idx" ON "GiftStockMovement"("registrationId");
  `);
}

async function main() {
  console.log("Verificando tabelas da Campanha de Natal no PostgreSQL...");
  await ensureSchema();
  console.log("Bootstrap do banco concluído.");
}

main()
  .catch((error) => {
    console.error("Erro no bootstrap do banco:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
