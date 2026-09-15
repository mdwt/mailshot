import { createHmac } from "node:crypto";
import { generateToken, validateToken } from "../unsubscribe-token.js";

const SECRET = "test-secret-key";

describe("unsubscribe-token", () => {
  describe("generateToken", () => {
    it("returns a base64url-encoded string", () => {
      const token = generateToken("user@example.com", SECRET);
      expect(token).toBeTruthy();
      // base64url chars only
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

    it("encodes email, send timestamp and signature with no expiry", () => {
      const token = generateToken("user@example.com", SECRET);
      const parts = Buffer.from(token, "base64url").toString("utf8").split("|");
      expect(parts).toHaveLength(3);
      expect(parts[0]).toBe("user@example.com");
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

    it("rejects token with wrong secret", () => {
      const token = generateToken("user@example.com", SECRET);
      const result = validateToken(token, "wrong-secret");
      expect(result.valid).toBe(false);
      if (!result.valid) {
        expect(result.reason).toBe("invalid signature");
      }
    });

    it("rejects malformed token", () => {
      const result = validateToken("not-a-valid-token", SECRET);
      expect(result.valid).toBe(false);
    });

    it("accepts a legacy four-part token whose expiry has passed", () => {
      // Tokens issued before expiry was removed carry an expiryTimestamp field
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

    it("rejects token with wrong part count", () => {
      const token = Buffer.from("a|b|c|d|e").toString("base64url");
      const result = validateToken(token, SECRET);
      expect(result.valid).toBe(false);
      if (!result.valid) {
        expect(result.reason).toBe("malformed token");
      }
    });
  });
});
