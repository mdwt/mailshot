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

const { resolveDisplayNames } = await import("../display-names.js");

beforeEach(() => {
  mockSend.mockReset();
});

describe("resolveDisplayNames", () => {
  const displayNameMap = {
    platformName: {
      web: "Web App",
      ios: "iPhone App",
      android: "Android App",
    },
    roleName: {
      admin: "Administrator",
      user: "Standard User",
    },
  };

  it("resolves known values to display names", () => {
    const result = resolveDisplayNames(displayNameMap, {
      platform: "web",
      role: "admin",
    });
    expect(result).toEqual({
      platformName: "Web App",
      roleName: "Administrator",
    });
  });

  it("falls back to raw value if no mapping exists", () => {
    const result = resolveDisplayNames(displayNameMap, {
      platform: "desktop",
    });
    expect(result).toEqual({ platformName: "desktop" });
  });

  it("skips non-string attribute values", () => {
    const result = resolveDisplayNames(displayNameMap, {
      platform: 123,
    });
    expect(result).toEqual({});
  });

  it("returns empty object when no attributes match", () => {
    const result = resolveDisplayNames(displayNameMap, {
      unrelatedField: "value",
    });
    expect(result).toEqual({});
  });

  it("handles empty inputs", () => {
    expect(resolveDisplayNames({}, {})).toEqual({});
    expect(resolveDisplayNames(displayNameMap, {})).toEqual({});
  });
});

describe("loadDisplayNames", () => {
  it("treats NoSuchKey as missing optional file without warning", async () => {
    vi.resetModules();
    const stderrSpy = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    const stdoutSpy = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    mockSend.mockRejectedValueOnce(Object.assign(new Error("NoSuchKey"), { name: "NoSuchKey" }));

    try {
      const { loadDisplayNames } = await import("../display-names.js");
      const result = await loadDisplayNames("my-bucket");
      expect(result).toEqual({});
      const combined = [...stdoutSpy.mock.calls, ...stderrSpy.mock.calls]
        .map((c) => String(c[0]))
        .join("\n");
      expect(combined).not.toContain('"level":"WARN"');
    } finally {
      stdoutSpy.mockRestore();
      stderrSpy.mockRestore();
    }
  });

  it("logs a warning with errorName and errorMessage on unexpected S3 errors", async () => {
    vi.resetModules();
    const stderrSpy = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    const stdoutSpy = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    mockSend.mockRejectedValueOnce(
      Object.assign(new Error("Access Denied"), { name: "AccessDenied" }),
    );

    try {
      const { loadDisplayNames } = await import("../display-names.js");
      const result = await loadDisplayNames("my-bucket");
      expect(result).toEqual({});
      const combined = [...stdoutSpy.mock.calls, ...stderrSpy.mock.calls]
        .map((c) => String(c[0]))
        .join("\n");
      expect(combined).toContain('"level":"WARN"');
      expect(combined).toContain('"errorName":"AccessDenied"');
      expect(combined).toContain('"errorMessage":"Access Denied"');
    } finally {
      stdoutSpy.mockRestore();
      stderrSpy.mockRestore();
    }
  });
});
