import { createHmac } from "node:crypto";
import { generateToken, validateToken } from "../unsubscribe-token.js";

const SECRET = "test-secret-key";

describe("unsubscribe-token", () => {
  describe("generateToken", () => {
    it("returns a base64url-encoded string", () => {
      const token = generateToken("user@example.com", SECRET);
      expect(token).toBeTruthy();
      expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    });

    it("produces different tokens for different emails", () => {
      const t1 = generateToken("a@example.com", SECRET);
      const t2 = generateToken("b@example.com", SECRET);
      expect(t1).not.toBe(t2);
    });

    it("produces different tokens for different secrets", () => {
      const t1 = generateToken("user@example.com", "secret-1");
      const t2 = generateToken("user@example.com", "secret-2");
      expect(t1).not.toBe(t2);
    });

    it("encodes email, send timestamp and signature with no expiry when attribution omitted", () => {
      const token = generateToken("user@example.com", SECRET);
      const parts = Buffer.from(token, "base64url").toString("utf8").split("|");
      expect(parts).toHaveLength(3);
      expect(parts[0]).toBe("user@example.com");
    });

    it("normalizes email casing and whitespace when generating token", () => {
      const token = generateToken("  Alice@Example.COM  ", SECRET);
      const result = validateToken(token, SECRET);
      expect(result.valid).toBe(true);
      if (result.valid) {
        expect(result.email).toBe("alice@example.com");
      }
    });

    it("encodes optional sequenceId and templateKey", () => {
      const token = generateToken("user@example.com", SECRET, "onboarding", "onboarding/welcome");
      const parts = Buffer.from(token, "base64url").toString("utf8").split("|");
      expect(parts).toHaveLength(5);
      expect(parts[0]).toBe("user@example.com");
      expect(parts[2]).toBe("onboarding");
      expect(parts[3]).toBe("onboarding/welcome");

      const result = validateToken(token, SECRET);
      expect(result.valid).toBe(true);
      if (result.valid) {
        expect(result.email).toBe("user@example.com");
        expect(result.sequenceId).toBe("onboarding");
        expect(result.templateKey).toBe("onboarding/welcome");
      }
    });

    it("supports sequenceId without templateKey and vice versa", () => {
      const onlySeq = generateToken("user@example.com", SECRET, "bc-1");
      const r1 = validateToken(onlySeq, SECRET);
      expect(r1.valid).toBe(true);
      if (r1.valid) {
        expect(r1.sequenceId).toBe("bc-1");
        expect(r1.templateKey).toBeUndefined();
      }

      const onlyTpl = generateToken("user@example.com", SECRET, undefined, "promo/sale");
      const r2 = validateToken(onlyTpl, SECRET);
      expect(r2.valid).toBe(true);
      if (r2.valid) {
        expect(r2.sequenceId).toBeUndefined();
        expect(r2.templateKey).toBe("promo/sale");
      }
    });
  });

  describe("validateToken", () => {
    it("validates a freshly generated token", () => {
      const token = generateToken("user@example.com", SECRET);
      const result = validateToken(token, SECRET);
      expect(result.valid).toBe(true);
      if (result.valid) {
        expect(result.email).toBe("user@example.com");
        expect(result.sendTimestamp).toBeTruthy();
      }
    });

    it("rejects token with wrong secret (constant-time comparison)", () => {
      const token = generateToken("user@example.com", SECRET);
      const result = validateToken(token, "wrong-secret");
      expect(result.valid).toBe(false);
      if (!result.valid) {
        expect(result.reason).toBe("invalid signature");
      }
    });

    it("safely rejects non-hex and wrong-length signatures without throwing", () => {
      const shortSig = Buffer.from("user@example.com|2026-01-01T00:00:00.000Z|abcd").toString(
        "base64url",
      );
      expect(validateToken(shortSig, SECRET)).toEqual({
        valid: false,
        reason: "invalid signature",
      });

      const nonHexSig = Buffer.from(
        "user@example.com|2026-01-01T00:00:00.000Z|zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz",
      ).toString("base64url");
      expect(validateToken(nonHexSig, SECRET)).toEqual({
        valid: false,
        reason: "invalid signature",
      });
    });

    it("rejects token with empty email even if validly signed", () => {
      const payload = "   |2026-01-01T00:00:00.000Z";
      const sig = createHmac("sha256", SECRET).update(payload).digest("hex");
      const token = Buffer.from(`${payload}|${sig}`).toString("base64url");

      expect(validateToken(token, SECRET)).toEqual({
        valid: false,
        reason: "missing email",
      });
    });

    it("rejects malformed token", () => {
      const result = validateToken("not-a-valid-token", SECRET);
      expect(result.valid).toBe(false);
    });

    it("accepts a legacy three-part token (email|sendTimestamp|signature)", () => {
      const email = "Alice@Example.com";
      const sendTimestamp = "2024-06-01T00:00:00.000Z";
      const payload = `${email}|${sendTimestamp}`;
      const signature = createHmac("sha256", SECRET).update(payload).digest("hex");
      const token = Buffer.from(`${payload}|${signature}`).toString("base64url");

      const result = validateToken(token, SECRET);
      expect(result).toEqual({
        valid: true,
        email: "alice@example.com",
        sendTimestamp,
      });
    });

    it("accepts a legacy four-part token whose expiry has passed", () => {
      const email = "user@example.com";
      const sendTimestamp = "2020-01-01T00:00:00.000Z";
      const expiryTimestamp = "2020-04-01T00:00:00.000Z";
      const payload = `${email}|${sendTimestamp}|${expiryTimestamp}`;
      const signature = createHmac("sha256", SECRET).update(payload).digest("hex");
      const token = Buffer.from(`${payload}|${signature}`).toString("base64url");

      const result = validateToken(token, SECRET);
      expect(result.valid).toBe(true);
      if (result.valid) {
        expect(result.email).toBe(email);
        expect(result.sendTimestamp).toBe(sendTimestamp);
      }
    });

    it("rejects a legacy four-part token with a bad signature", () => {
      const payload = "user@example.com|2020-01-01T00:00:00.000Z|2020-04-01T00:00:00.000Z";
      const token = Buffer.from(`${payload}|deadbeef`).toString("base64url");
      const result = validateToken(token, SECRET);
      expect(result.valid).toBe(false);
      if (!result.valid) {
        expect(result.reason).toBe("invalid signature");
      }
    });

    it("rejects token with wrong part count (> 5 parts)", () => {
      const token = Buffer.from("a|b|c|d|e|f").toString("base64url");
      const result = validateToken(token, SECRET);
      expect(result.valid).toBe(false);
      if (!result.valid) {
        expect(result.reason).toBe("malformed token");
      }
    });
  });
});
