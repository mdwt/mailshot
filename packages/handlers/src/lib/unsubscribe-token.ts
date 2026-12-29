import { createHmac, timingSafeEqual } from "node:crypto";
import { normalizeEmail, type UnsubscribeTokenPayload } from "@mailshot/shared";

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

function verifySignature(payload: string, signature: string, secret: string): boolean {
  if (!/^[0-9a-f]+$/i.test(signature) || signature.length % 2 !== 0) {
    return false;
  }

  const expectedHex = sign(payload, secret);
  const sigBuf = Buffer.from(signature, "hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");

  if (sigBuf.length !== expectedBuf.length) {
    return false;
  }

  return timingSafeEqual(sigBuf, expectedBuf);
}

function sanitizeField(value: string | undefined): string {
  return (value ?? "").replace(/\|/g, "");
}

// Unsubscribe tokens never expire: a subscriber must be able to opt out from
// any email they still hold, and Gmail/Yahoo one-click unsubscribe POSTs to the
// URL in the List-Unsubscribe header at any time.
export function generateToken(
  email: string,
  secret: string,
  sequenceId?: string,
  templateKey?: string,
): string {
  const normalized = normalizeEmail(email);
  const sendTimestamp = new Date().toISOString();
  const cleanSeq = sanitizeField(sequenceId);
  const cleanTpl = sanitizeField(templateKey);

  const payload =
    cleanSeq || cleanTpl
      ? `${normalized}|${sendTimestamp}|${cleanSeq}|${cleanTpl}`
      : `${normalized}|${sendTimestamp}`;

  return Buffer.from(`${payload}|${sign(payload, secret)}`).toString("base64url");
}

export interface ValidatedToken extends UnsubscribeTokenPayload {
  valid: true;
}

export interface InvalidToken {
  valid: false;
  reason: string;
}

export function validateToken(token: string, secret: string): ValidatedToken | InvalidToken {
  try {
    if (!token) {
      return { valid: false, reason: "malformed token" };
    }

    const decoded = Buffer.from(token, "base64url").toString("utf8");
    const parts = decoded.split("|");

    // Supported formats:
    // - 3 parts (legacy / minimal): email|sendTimestamp|signature
    // - 4 parts (legacy pre-expiry-removal): email|sendTimestamp|expiryTimestamp|signature (expiry ignored)
    // - 5 parts (current with attribution): email|sendTimestamp|sequenceId|templateKey|signature
    if (parts.length < 3 || parts.length > 5) {
      return { valid: false, reason: "malformed token" };
    }

    const signature = parts[parts.length - 1];
    const payload = parts.slice(0, -1).join("|");

    if (!verifySignature(payload, signature, secret)) {
      return { valid: false, reason: "invalid signature" };
    }

    const email = normalizeEmail(parts[0]);
    if (!email) {
      return { valid: false, reason: "missing email" };
    }

    const sendTimestamp = parts[1];
    if (parts.length === 5) {
      const sequenceId = parts[2] || undefined;
      const templateKey = parts[3] || undefined;
      return {
        valid: true,
        email,
        sendTimestamp,
        ...(sequenceId ? { sequenceId } : {}),
        ...(templateKey ? { templateKey } : {}),
      };
    }

    return { valid: true, email, sendTimestamp };
  } catch {
    return { valid: false, reason: "invalid token format" };
  }
}
