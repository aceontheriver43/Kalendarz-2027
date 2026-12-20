import "server-only";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "crypto";

/**
 * AES-256-GCM dla refresh tokenów Google.
 * Klucz: TOKEN_ENCRYPTION_KEY (32 bajty base64). Gdy go brak, klucz jest wyprowadzany (HKDF-SHA256)
 * z tajnego klucza serwisowego Supabase, który i tak istnieje wyłącznie po stronie serwera.
 */
function key() {
  const explicit = process.env.TOKEN_ENCRYPTION_KEY;
  if (explicit) {
    const k = Buffer.from(explicit, "base64");
    if (k.length !== 32) throw new Error("TOKEN_ENCRYPTION_KEY musi mieć 32 bajty (base64)");
    return k;
  }
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("Brak klucza do szyfrowania tokenów");
  return Buffer.from(hkdfSync("sha256", secret, "mylife-2027", "google-refresh-token", 32));
}

export function encrypt(plain: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString("base64")).join(".");
}

export function decrypt(payload: string) {
  const [iv, tag, enc] = payload.split(".").map((s) => Buffer.from(s, "base64"));
  const d = createDecipheriv("aes-256-gcm", key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString("utf8");
}
