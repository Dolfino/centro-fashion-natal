import { describe, expect, it } from "vitest";
import { MAX_IMAGE_BYTES, parseImageDataUrl } from "@/lib/storage";
import { buildCsv } from "@/lib/csv";
import {
  authenticatePassword,
  createSessionToken,
  getSessionRoleFromToken,
  verifyPassword,
  verifySessionToken,
} from "@/lib/auth";

describe("image data URL parsing", () => {
  it("parses valid jpeg/png/webp data URLs", () => {
    const payload = Buffer.from("fake-jpeg-bytes").toString("base64");
    const parsed = parseImageDataUrl(`data:image/jpeg;base64,${payload}`);
    expect(parsed.mime).toBe("image/jpeg");
    expect(parsed.ext).toBe("jpg");
    expect(parsed.buffer.toString()).toBe("fake-jpeg-bytes");
  });

  it("rejects unsupported formats like SVG or GIF", () => {
    expect(() =>
      parseImageDataUrl("data:image/svg+xml;base64,PHN2Zz4=")
    ).toThrow("INVALID_IMAGE_FORMAT");
  });

  it("rejects images larger than 5 MB", () => {
    const oversized = Buffer.alloc(MAX_IMAGE_BYTES + 10, 1).toString("base64");
    expect(() =>
      parseImageDataUrl(`data:image/png;base64,${oversized}`)
    ).toThrow("IMAGE_TOO_LARGE");
  });
});

describe("CSV export builder", () => {
  it("includes UTF-8 BOM, semicolon separator, and neutralizes formulas", () => {
    const csv = buildCsv(
      ["Protocolo", "Observações"],
      [
        ["NAT-AB12C", "=cmd|' /C calc'!A0"],
        ["NAT-XY89Z", "Texto com; ponto e vírgula"],
      ]
    );

    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("Protocolo;Observações");
    expect(csv).toContain("NAT-AB12C;'=cmd|' /C calc'!A0");
    expect(csv).toContain('"Texto com; ponto e vírgula"');
  });
});

describe("admin & promoter auth helpers", () => {
  it("creates and verifies HMAC session tokens for both roles", () => {
    const adminToken = createSessionToken("admin");
    expect(verifySessionToken(adminToken)).toBe(true);
    expect(getSessionRoleFromToken(adminToken)).toBe("admin");
    expect(verifySessionToken(`${adminToken}tampered`)).toBe(false);

    const promoterToken = createSessionToken("promoter");
    expect(verifySessionToken(promoterToken)).toBe(true);
    expect(getSessionRoleFromToken(promoterToken)).toBe("promoter");
    expect(getSessionRoleFromToken(`${promoterToken}tampered`)).toBeNull();
    expect(verifySessionToken(undefined)).toBe(false);
  });

  it("authenticates admin and promoter passwords using constant-time comparison", () => {
    expect(authenticatePassword("admin123")).toBe("admin");
    expect(authenticatePassword("promotora123")).toBe("promoter");
    expect(authenticatePassword("wrong-pass")).toBeNull();

    expect(verifyPassword("admin123")).toBe(true);
    expect(verifyPassword("promotora123")).toBe(false);
    expect(verifyPassword("wrong-pass")).toBe(false);
  });
});
