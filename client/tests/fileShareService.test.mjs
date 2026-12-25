import assert from "node:assert/strict";
import test from "node:test";

import {
  buildShareUrl,
  getPublicFileContentUrl,
  getPublicFileMeta,
  isPreviewablePublicImage,
  isPreviewablePublicPdf,
  parseRetryAfterSeconds,
  PublicFileError,
} from "../src/features/FilesPage/fileShareService.ts";

test("buildShareUrl builds /share/:token using provided origin and encodes token", () => {
  assert.equal(
    buildShareUrl("abc123", "https://app.example.com"),
    "https://app.example.com/share/abc123",
  );
  assert.equal(
    buildShareUrl("  tok/en+1  ", "https://app.example.com/"),
    "https://app.example.com/share/tok%2Fen%2B1",
  );
});

test("buildShareUrl uses window.location.origin when origin argument is omitted", () => {
  const prevWindow = globalThis.window;
  globalThis.window = { location: { origin: "http://localhost:5173" } };
  try {
    assert.equal(
      buildShareUrl("raw-token-xyz"),
      "http://localhost:5173/share/raw-token-xyz",
    );
  } finally {
    globalThis.window = prevWindow;
  }
});

test("isPreviewablePublicImage allows safe raster images and strictly rejects svg/html/xhtml/js", () => {
  assert.equal(isPreviewablePublicImage("image/png", "photo.png"), true);
  assert.equal(isPreviewablePublicImage("image/jpeg", "site.jpg"), true);
  assert.equal(isPreviewablePublicImage("image/jpeg", "site.jpeg"), true);
  assert.equal(isPreviewablePublicImage("image/webp", "render.webp"), true);
  assert.equal(isPreviewablePublicImage("image/gif", "anim.gif"), true);
  assert.equal(isPreviewablePublicImage(null, "fallback.PNG"), true);
  assert.equal(
    isPreviewablePublicImage("application/octet-stream", "photo.jpg"),
    true,
  );

  // Must block SVG / SVGZ / HTML / XHTML / XML / JS / text/* regardless of extension
  assert.equal(isPreviewablePublicImage("image/svg+xml", "icon.svg"), false);
  assert.equal(isPreviewablePublicImage("image/png", "disguised.svg"), false);
  assert.equal(isPreviewablePublicImage("image/svg+xml", "disguised.png"), false);
  assert.equal(
    isPreviewablePublicImage("image/svg+xml; charset=utf-8", "disguised.png"),
    false,
  );
  assert.equal(isPreviewablePublicImage(null, "vector.svgz"), false);
  assert.equal(isPreviewablePublicImage("text/html", "page.html"), false);
  assert.equal(
    isPreviewablePublicImage("application/xhtml+xml", "fake.png"),
    false,
  );
  assert.equal(isPreviewablePublicImage("text/xml", "fake.png"), false);
  assert.equal(
    isPreviewablePublicImage("application/javascript", "fake.png"),
    false,
  );
  assert.equal(isPreviewablePublicImage("application/pdf", "doc.pdf"), false);
});

test("isPreviewablePublicPdf allows real PDFs and rejects active markup disguised as .pdf", () => {
  assert.equal(isPreviewablePublicPdf("application/pdf", "contract"), true);
  assert.equal(
    isPreviewablePublicPdf("application/pdf; charset=binary", "contract.bin"),
    true,
  );
  assert.equal(isPreviewablePublicPdf(null, "blueprint.PDF"), true);
  assert.equal(
    isPreviewablePublicPdf("application/octet-stream", "blueprint.pdf"),
    true,
  );

  assert.equal(isPreviewablePublicPdf("text/html", "evil.pdf"), false);
  assert.equal(
    isPreviewablePublicPdf("text/html; charset=utf-8", "evil.pdf"),
    false,
  );
  assert.equal(isPreviewablePublicPdf("image/svg+xml", "evil.pdf"), false);
  assert.equal(
    isPreviewablePublicPdf("application/xhtml+xml", "evil.pdf"),
    false,
  );
  assert.equal(isPreviewablePublicPdf("text/xml", "evil.pdf"), false);
  assert.equal(
    isPreviewablePublicPdf("application/javascript", "evil.pdf"),
    false,
  );
  assert.equal(isPreviewablePublicPdf("image/png", "photo.png"), false);
});

test("parseRetryAfterSeconds parses integer seconds and HTTP-date headers", () => {
  assert.equal(parseRetryAfterSeconds("12"), 12);
  assert.equal(parseRetryAfterSeconds("0"), 0);
  assert.equal(parseRetryAfterSeconds(""), undefined);
  assert.equal(parseRetryAfterSeconds("invalid"), undefined);

  const now = Date.parse("2026-12-25T02:00:00Z");
  assert.equal(
    parseRetryAfterSeconds("Fri, 25 Dec 2026 02:00:15 GMT", now),
    15,
  );
  assert.equal(
    parseRetryAfterSeconds("Fri, 25 Dec 2026 01:59:50 GMT", now),
    0,
  );
});

test("getPublicFileContentUrl returns view and download URLs with encoded token", () => {
  assert.equal(
    getPublicFileContentUrl("tok/1", undefined, "http://localhost:3000/"),
    "http://localhost:3000/api/public/files/tok%2F1/content",
  );
  assert.equal(
    getPublicFileContentUrl("tok 2", { download: true }, "https://api.ldn.vn"),
    "https://api.ldn.vn/api/public/files/tok%202/content?download=1",
  );
  assert.equal(
    getPublicFileContentUrl("plain", { download: false }, "http://localhost:3000"),
    "http://localhost:3000/api/public/files/plain/content",
  );
});

test("getPublicFileMeta sends no Authorization header and maps 404/410/429 + Retry-After", async () => {
  const prevFetch = globalThis.fetch;
  try {
    let seenHeaders;
    globalThis.fetch = async (_url, init) => {
      seenHeaders = init?.headers;
      return new Response(
        JSON.stringify({
          fileName: "plan.pdf",
          mimeType: "application/pdf",
          size: 1024,
          allowDownload: true,
          expiresAt: null,
          viewCount: 3,
          createdAt: "2026-12-25T00:00:00Z",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    const meta = await getPublicFileMeta(
      "ok-token",
      undefined,
      "http://localhost:3000",
    );
    assert.equal(meta.fileName, "plan.pdf");
    assert.equal(seenHeaders?.Authorization, undefined);
    assert.equal(seenHeaders?.authorization, undefined);

    globalThis.fetch = async () =>
      new Response(JSON.stringify({ message: "Not found" }), { status: 404 });
    await assert.rejects(
      () => getPublicFileMeta("bad", undefined, "http://localhost:3000"),
      (err) => err instanceof PublicFileError && err.status === 404,
    );

    globalThis.fetch = async () =>
      new Response(JSON.stringify({ message: "Expired" }), { status: 410 });
    await assert.rejects(
      () => getPublicFileMeta("old", undefined, "http://localhost:3000"),
      (err) => err instanceof PublicFileError && err.status === 410,
    );

    globalThis.fetch = async () =>
      new Response(JSON.stringify({ message: "Rate limited" }), {
        status: 429,
        headers: { "Retry-After": "9" },
      });
    await assert.rejects(
      () => getPublicFileMeta("busy", undefined, "http://localhost:3000"),
      (err) =>
        err instanceof PublicFileError &&
        err.status === 429 &&
        err.retryAfterSeconds === 9,
    );
  } finally {
    globalThis.fetch = prevFetch;
  }
});
