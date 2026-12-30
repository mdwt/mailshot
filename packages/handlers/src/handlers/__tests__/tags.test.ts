import { vi } from "vitest";

const mockResolveConfig = vi.fn();
const mockAddSubscriberTags = vi.fn();
const mockRemoveSubscriberTags = vi.fn();

vi.mock("../../lib/config.js", () => ({
  resolveConfig: () => mockResolveConfig(),
}));

vi.mock("../../lib/tags.js", () => ({
  addSubscriberTags: (...args: unknown[]) => mockAddSubscriberTags(...args),
  removeSubscriberTags: (...args: unknown[]) => mockRemoveSubscriberTags(...args),
}));

const { handler } = await import("../tags.js");

beforeEach(() => {
  mockResolveConfig.mockReset().mockReturnValue({ tableName: "TestTable" });
  mockAddSubscriberTags.mockReset().mockResolvedValue(["a", "b"]);
  mockRemoveSubscriberTags.mockReset().mockResolvedValue(["a"]);
});

describe("tags handler", () => {
  it("add unions tags and returns the resulting set", async () => {
    const result = await handler({ email: "user@example.com", action: "add", tags: ["b"] });

    expect(mockAddSubscriberTags).toHaveBeenCalledWith("TestTable", "user@example.com", ["b"]);
    expect(result).toEqual({ email: "user@example.com", tags: ["a", "b"] });
  });

  it("merge unions tags the same way as add", async () => {
    const result = await handler({ email: "user@example.com", action: "merge", tags: ["b"] });

    expect(mockAddSubscriberTags).toHaveBeenCalledWith("TestTable", "user@example.com", ["b"]);
    expect(mockRemoveSubscriberTags).not.toHaveBeenCalled();
    expect(result).toEqual({ email: "user@example.com", tags: ["a", "b"] });
  });

  it("delete removes tags and returns the resulting set", async () => {
    const result = await handler({ email: "user@example.com", action: "delete", tags: ["b"] });

    expect(mockRemoveSubscriberTags).toHaveBeenCalledWith("TestTable", "user@example.com", ["b"]);
    expect(result).toEqual({ email: "user@example.com", tags: ["a"] });
  });

  it("normalizes mixed-case email before calling tag operations", async () => {
    const result = await handler({ email: "  Alice@Example.COM ", action: "add", tags: ["b"] });

    expect(mockAddSubscriberTags).toHaveBeenCalledWith("TestTable", "alice@example.com", ["b"]);
    expect(result).toEqual({ email: "alice@example.com", tags: ["a", "b"] });
  });

  it("rejects an unknown action", async () => {
    await expect(
      handler({ email: "user@example.com", action: "rename" as never, tags: ["b"] }),
    ).rejects.toThrow('Unknown action "rename"');
    expect(mockAddSubscriberTags).not.toHaveBeenCalled();
  });

  it("rejects a missing email", async () => {
    await expect(handler({ email: "", action: "add", tags: ["b"] })).rejects.toThrow(
      "email is required",
    );
  });

  it("rejects when tags is not a non-empty array", async () => {
    await expect(
      handler({ email: "user@example.com", action: "add", tags: "b" as never }),
    ).rejects.toThrow("tags must be a non-empty array");
    await expect(handler({ email: "user@example.com", action: "add", tags: [] })).rejects.toThrow(
      "tags must be a non-empty array",
    );
  });
});
