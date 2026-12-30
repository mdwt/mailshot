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

const { renderString, renderTemplateBundle } = await import("../template-renderer.js");

beforeEach(() => {
  mockSend.mockReset();
});

describe("renderString", () => {
  it("renders multiple Liquid variables in a subject or string", async () => {
    const result = await renderString(
      "Hi {{ firstName }}, your email is {{ email }}. Year: {{ currentYear }}.",
      {
        email: "jane@example.com",
        firstName: "Jane",
        unsubscribeUrl: "https://unsub.example.com?token=abc",
        currentYear: 2026,
      },
    );

    expect(result).toBe("Hi Jane, your email is jane@example.com. Year: 2026.");
  });
});

describe("renderTemplateBundle", () => {
  const ctx = {
    email: "jane@example.com",
    firstName: "Jane",
    unsubscribeUrl: "https://unsub.example.com?token=abc",
    currentYear: 2026,
  };

  it("fetches .html and .txt keys from the configured bucket", async () => {
    mockSend.mockImplementation((cmd: { input: { Key: string } }) => {
      if (cmd.input.Key === "onboarding/step1.html") {
        return Promise.resolve({
          Body: { transformToString: () => Promise.resolve("<p>Hi {{ firstName }}</p>") },
        });
      }
      if (cmd.input.Key === "onboarding/step1.txt") {
        return Promise.reject(Object.assign(new Error("Not found"), { name: "NoSuchKey" }));
      }
      return Promise.reject(new Error(`Unexpected key: ${cmd.input.Key}`));
    });

    const result = await renderTemplateBundle("my-bucket", "onboarding/step1", ctx);

    expect(result.html).toBe("<p>Hi Jane</p>");
    expect(result.text).toBe("Hi Jane");
    const keys = mockSend.mock.calls.map((c) => c[0].input.Key);
    expect(keys).toContain("onboarding/step1.html");
    expect(keys).toContain("onboarding/step1.txt");
    expect(mockSend.mock.calls[0][0].input.Bucket).toBe("my-bucket");
  });

  it("handles empty template body gracefully", async () => {
    mockSend.mockImplementation((cmd: { input: { Key: string } }) => {
      if (cmd.input.Key === "empty.html") {
        return Promise.resolve({
          Body: { transformToString: () => Promise.resolve("") },
        });
      }
      return Promise.reject(Object.assign(new Error("Not found"), { name: "NoSuchKey" }));
    });

    const result = await renderTemplateBundle("my-bucket", "empty", ctx);

    expect(result).toEqual({ html: "", text: "" });
  });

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
