// [Input] Mock S3 client and server-owned HTTP agents.
// [Output] Storage and proxy wiring contracts without network access.
// [Pos] S3 adapter tests.
import { globalAgent as httpAgent } from "node:http";
import { globalAgent as httpsAgent } from "node:https";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@aws-sdk/s3-request-presigner", () => ({
  getSignedUrl: vi.fn(
    async (_c: unknown, _cmd: unknown, { expiresIn }: { expiresIn: number }) =>
      `https://example.com/presigned?exp=${expiresIn}`,
  ),
}));

const sendMock = vi.fn();
const clientConfig = vi.fn();

vi.mock("@aws-sdk/client-s3", () => {
  class BaseCmd {
    input: Record<string, unknown>;
    constructor(input: Record<string, unknown>) {
      this.input = input;
    }
  }
  
  // Create a proper mock class for S3Client
  class MockS3Client {
    send = sendMock;
    constructor(_config: Record<string, unknown>) {
      clientConfig(_config);
    }
  }
  
  return {
    S3Client: MockS3Client,
    PutObjectCommand: class extends BaseCmd {},
    GetObjectCommand: class extends BaseCmd {},
    DeleteObjectCommand: class extends BaseCmd {},
    HeadObjectCommand: class extends BaseCmd {},
  };
});

import { createS3FileStorage } from "./s3-file-storage";

describe("s3-file-storage", () => {
  beforeEach(() => {
    sendMock.mockReset();
    clientConfig.mockClear();
    process.env.FILE_STORAGE_S3_BUCKET = "my-bucket";
    process.env.FILE_STORAGE_S3_REGION = "us-east-2";
    process.env.FILE_STORAGE_PREFIX = "uploads";
    delete process.env.FILE_STORAGE_S3_PUBLIC_BASE_URL;
    delete process.env.FILE_STORAGE_S3_ENDPOINT;
    delete process.env.FILE_STORAGE_S3_FORCE_PATH_STYLE;
  });

  it("uses Node's environment-aware agents for both S3 transports", () => {
    createS3FileStorage();
    expect(clientConfig).toHaveBeenCalledWith(expect.objectContaining({ requestHandler: { httpAgent, httpsAgent } }));
  });

  it("uploads and returns sourceUrl + metadata", async () => {
    // PutObject ok
    sendMock.mockResolvedValueOnce({});
    const storage = createS3FileStorage();
    const res = await storage.upload(Buffer.from("abc"), {
      filename: "file.txt",
      contentType: "text/plain",
    });
    expect(res.key).toMatch(/^uploads\//);
    expect(res.sourceUrl).toMatch(
      /^https:\/\/my-bucket\.s3\.us-east-2\.amazonaws\.com\//,
    );
    expect(res.metadata.size).toBe(3);
  });

  it("createUploadUrl returns PUT and headers", async () => {
    const storage = createS3FileStorage();
    const out = await storage.createUploadUrl!({
      filename: "img.png",
      contentType: "image/png",
      expiresInSeconds: 600,
    });
    expect(out?.method).toBe("PUT");
    expect(out?.headers).toEqual({ "Content-Type": "image/png" });
    expect(out?.url).toContain("exp=600");
  });

  it("exists returns true/false via HeadObject", async () => {
    const storage = createS3FileStorage();
    // true
    sendMock.mockResolvedValueOnce({});
    expect(await storage.exists("uploads/a.txt")).toBe(true);
    // false
    const err: Error & { $metadata?: { httpStatusCode?: number } } = new Error("not found");
    err.$metadata = { httpStatusCode: 404 };
    sendMock.mockRejectedValueOnce(err);
    expect(await storage.exists("uploads/missing.txt")).toBe(false);
  });

  it("exists throws on non-404 errors", async () => {
    const storage = createS3FileStorage();
    const err = new Error("network error");
    sendMock.mockRejectedValueOnce(err);
    await expect(storage.exists("uploads/a.txt")).rejects.toThrow("network error");
  });

  it("getMetadata maps fields", async () => {
    const storage = createS3FileStorage();
    sendMock.mockResolvedValueOnce({
      ContentType: "text/plain",
      ContentLength: 10,
      LastModified: new Date("2020-01-01"),
    });
    const meta = await storage.getMetadata("uploads/x.txt");
    expect(meta?.contentType).toBe("text/plain");
    expect(meta?.size).toBe(10);
  });

  it("getSourceUrl respects PUBLIC_BASE_URL when set", async () => {
    process.env.FILE_STORAGE_S3_PUBLIC_BASE_URL = "https://cdn.example.com";
    const storage = createS3FileStorage();
    const url = await storage.getSourceUrl("uploads/x.txt");
    expect(url).toBe("https://cdn.example.com/uploads/x.txt");
  });
});
