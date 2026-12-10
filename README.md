# Centro Fashion — Campanha de Natal

Aplicação web mobile-first para cadastramento digital de clientes na Campanha de Natal do Centro Fashion mediante envio do CPF, foto do vale-troca físico, foto de documento oficial com foto e aceite LGPD.

## Funcionalidades

- **Participante (`/`)**: fluxo guiado em 3 etapas (`Dados` → `Revisão` → `Confirmação`), validação matemática de CPF, captura via câmera ou galeria com compressão automática no navegador, visualização ampliada e substituição de imagens antes do envio, aceite LGPD e emissão de protocolo (`NAT-XXXXX`).
- **Administração (`/admin`)**: acesso protegido por senha com sessão HMAC-SHA256, KPIs em tempo real, triagem com visualização segura das duas imagens, conferência dos dados do vale-troca (5 setores oficiais, ruas do Centro Fashion, box, data e valor opcional), aprovação/recusa, exclusão LGPD (remove registro e arquivos) e exportação CSV UTF-8.

## Desenvolvimento Local

1. Copie `.env.example` para `.env` e ajuste as variáveis (`DATABASE_URL`, `ADMIN_PASSWORD`, `AUTH_SECRET`).
2. Suba o PostgreSQL (opcional via Docker):
   ```bash
   docker compose up -d
   ```
3. Instale dependências e sincronize o schema:
   ```bash
   npm install
   npx prisma db push
   npm run dev
   ```

## Scripts

- `npm run dev` — servidor de desenvolvimento
- `npm test` — suíte de testes unitários (Vitest)
- `npm run build` — geração do Prisma Client + build Next.js standalone

## Deploy (K3s + GHCR)

Os manifestos em `k8s/` e o workflow `.github/workflows/deploy.yml` publicam a imagem `ghcr.io/dolfino/centro-fashion-natal` no namespace `business` com domínio `natal.qez.com.br` (secret esperado: `centro-fashion-natal-secret`).
