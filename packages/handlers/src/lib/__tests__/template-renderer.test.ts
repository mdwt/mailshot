import { vi } from "vitest";

const mockSend = vi.fn();
vi.mock("@aws-sdk/client-s3", () => ({
  S3Client: class {
    send = mockSend;
  },
  GetObjectCommand: class {
    input: unknown;
    constructor(input: unknown) {
      this.input = input;
    }
  },
}));

const { renderTemplate, renderTemplateBundle } = await import("../template-renderer.js");

beforeEach(() => {
  mockSend.mockReset();
});

describe("renderTemplate", () => {
  it("fetches template from S3 and renders with LiquidJS", async () => {
    mockSend.mockResolvedValueOnce({
      Body: {
        transformToString: () => Promise.resolve("<h1>Hello {{ firstName }}</h1>"),
      },
    });

    const result = await renderTemplate("my-bucket", "welcome", {
      email: "user@example.com",
      firstName: "Jane",
      unsubscribeUrl: "https://unsub.example.com",
      currentYear: 2026,
    });

    expect(result).toBe("<h1>Hello Jane</h1>");
  });

  it("fetches template with .html extension", async () => {
    mockSend.mockResolvedValueOnce({
      Body: {
        transformToString: () => Promise.resolve("<p>Hi</p>"),
      },
    });

    await renderTemplate("my-bucket", "onboarding/step1", {
      email: "user@example.com",
      firstName: "Jane",
      unsubscribeUrl: "https://unsub.example.com",
      currentYear: 2026,
    });

    const cmd = mockSend.mock.calls[0][0];
    expect(cmd.input.Bucket).toBe("my-bucket");
    expect(cmd.input.Key).toBe("onboarding/step1.html");
  });

  it("renders multiple Liquid variables", async () => {
    mockSend.mockResolvedValueOnce({
      Body: {
        transformToString: () =>
          Promise.resolve(
            "Hi {{ firstName }}, your email is {{ email }}. Year: {{ currentYear }}. <a href='{{ unsubscribeUrl }}'>Unsub</a>",
          ),
      },
    });

    const result = await renderTemplate("my-bucket", "multi-var", {
      email: "jane@example.com",
      firstName: "Jane",
      unsubscribeUrl: "https://unsub.example.com?token=abc",
      currentYear: 2026,
    });

    expect(result).toContain("Jane");
    expect(result).toContain("jane@example.com");
    expect(result).toContain("2026");
    expect(result).toContain("https://unsub.example.com?token=abc");
  });

  it("handles empty template body gracefully", async () => {
    mockSend.mockResolvedValueOnce({
      Body: { transformToString: () => Promise.resolve("") },
    });

    const result = await renderTemplate("my-bucket", "empty", {
      email: "user@example.com",
      firstName: "Jane",
      unsubscribeUrl: "https://unsub.example.com",
      currentYear: 2026,
    });

    expect(result).toBe("");
  });
});

describe("renderTemplateBundle", () => {
  const ctx = {
    email: "jane@example.com",
    firstName: "Jane",
    unsubscribeUrl: "https://unsub.example.com?token=abc",
    currentYear: 2026,
  };

  it("renders both .html and .txt templates with LiquidJS when .txt exists", async () => {
    mockSend.mockImplementation((cmd: { input: { Key: string } }) => {
      if (cmd.input.Key === "bundle-both.html") {
        return Promise.resolve({
          Body: { transformToString: () => Promise.resolve("<h1>Hello {{ firstName }}</h1>") },
        });
      }
      if (cmd.input.Key === "bundle-both.txt") {
        return Promise.resolve({
          Body: { transformToString: () => Promise.resolve("Plain hello {{ firstName }}!") },
        });
      }
      return Promise.reject(new Error(`Unexpected key: ${cmd.input.Key}`));
    });

    const result = await renderTemplateBundle("my-bucket", "bundle-both", ctx);

    expect(result).toEqual({
      html: "<h1>Hello Jane</h1>",
      text: "Plain hello Jane!",
    });
  });

  it("falls back to htmlToPlainText when .txt is missing (NoSuchKey) and caches the miss", async () => {
    mockSend.mockImplementation((cmd: { input: { Key: string } }) => {
      if (cmd.input.Key === "bundle-fallback.html") {
        return Promise.resolve({
          Body: {
            transformToString: () =>
              Promise.resolve(
                '<h1>Welcome {{ firstName }}</h1><p>Click <a href="https://example.com">here</a>.</p>',
              ),
          },
        });
      }
      if (cmd.input.Key === "bundle-fallback.txt") {
        return Promise.reject(Object.assign(new Error("Not found"), { name: "NoSuchKey" }));
      }
      return Promise.reject(new Error(`Unexpected key: ${cmd.input.Key}`));
    });

    const first = await renderTemplateBundle("my-bucket", "bundle-fallback", ctx);

    expect(first.html).toBe(
      '<h1>Welcome Jane</h1><p>Click <a href="https://example.com">here</a>.</p>',
    );
    expect(first.text).toContain("Welcome Jane");
    expect(first.text).toContain("here (https://example.com)");
    expect(mockSend).toHaveBeenCalledTimes(2);

    // Second invocation should hit both HTML and negative text cache
    const second = await renderTemplateBundle("my-bucket", "bundle-fallback", {
      ...ctx,
      firstName: "Alex",
    });
    expect(second.html).toContain("Welcome Alex");
    expect(second.text).toContain("Welcome Alex");
    expect(mockSend).toHaveBeenCalledTimes(2);
  });
});
