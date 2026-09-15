import { createHmac } from "node:crypto";

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

// Unsubscribe tokens never expire: a subscriber must be able to opt out from
// any email they still hold, and Gmail/Yahoo one-click unsubscribe POSTs to the
// URL in the List-Unsubscribe header at any time.
export function generateToken(email: string, secret: string): string {
  const sendTimestamp = new Date().toISOString();
  const payload = `${email}|${sendTimestamp}`;
  return Buffer.from(`${payload}|${sign(payload, secret)}`).toString("base64url");
}

export interface ValidatedToken {
  valid: true;
  email: string;
  sendTimestamp: string;
}

export interface InvalidToken {
  valid: false;
  reason: string;
}

export function validateToken(token: string, secret: string): ValidatedToken | InvalidToken {
  try {
    const decoded = Buffer.from(token, "base64url").toString("utf8");
    const parts = decoded.split("|");

    // Current format: email|sendTimestamp|signature
    // Legacy format (pre-expiry-removal): email|sendTimestamp|expiryTimestamp|signature
    // Legacy tokens are still honoured; their expiryTimestamp is ignored.
    if (parts.length !== 3 && parts.length !== 4) {
      return { valid: false, reason: "malformed token" };
    }

    const signature = parts[parts.length - 1];
    const payload = parts.slice(0, -1).join("|");

    if (signature !== sign(payload, secret)) {
      return { valid: false, reason: "invalid signature" };
    }

    return { valid: true, email: parts[0], sendTimestamp: parts[1] };
  } catch {
    return { valid: false, reason: "invalid token format" };
  }
}
