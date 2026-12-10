import crypto from "crypto";
import fs from "fs/promises";
import path from "path";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const EXT_TO_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export function getUploadDir(): string {
  const configured = process.env.UPLOAD_DIR?.trim();
  return configured
    ? path.resolve(configured)
    : path.join(process.cwd(), "uploads", "natal");
}

export function parseImageDataUrl(dataUrl: string): {
  mime: string;
  ext: string;
  buffer: Buffer;
} {
  const match =
    /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
      dataUrl.trim()
    );
  if (!match) {
    throw new Error("INVALID_IMAGE_FORMAT");
  }

  const mime = match[1];
  const ext = MIME_TO_EXT[mime];
  const buffer = Buffer.from(match[2], "base64");

  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
    throw new Error("IMAGE_TOO_LARGE");
  }

  return { mime, ext, buffer };
}

export async function saveImageDataUrl(
  dataUrl: string,
  code: string,
  kind: "voucher" | "receipt" | "document"
): Promise<string> {
  const { ext, buffer } = parseImageDataUrl(dataUrl);
  const dir = getUploadDir();
  await fs.mkdir(dir, { recursive: true });

  const safeCode = code.replace(/[^A-Za-z0-9-]/g, "");
  const unique = crypto.randomBytes(4).toString("hex");
  const filename = `${safeCode}-${kind}-${unique}.${ext}`;
  const fullPath = path.join(dir, filename);

  await fs.writeFile(fullPath, buffer);
  return filename;
}

export async function readImageFile(
  filename: string
): Promise<{ buffer: Buffer; mime: string } | null> {
  const safeName = path.basename(filename);
  if (safeName !== filename || !/^[A-Za-z0-9._-]+$/.test(safeName)) {
    return null;
  }

  const ext = safeName.split(".").pop()?.toLowerCase() ?? "";
  const mime = EXT_TO_MIME[ext];
  if (!mime) return null;

  try {
    const buffer = await fs.readFile(path.join(getUploadDir(), safeName));
    return { buffer, mime };
  } catch {
    return null;
  }
}

export async function deleteImageFile(filename: string | null | undefined) {
  if (!filename) return;
  const safeName = path.basename(filename);
  if (safeName !== filename) return;
  try {
    await fs.unlink(path.join(getUploadDir(), safeName));
  } catch {
    // Ignore if already removed
  }
}
