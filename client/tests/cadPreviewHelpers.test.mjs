import assert from "node:assert/strict";
import test from "node:test";

import {
  getCadFormat,
  hasRasterCadThumbnail,
  normalizeConversionStatus,
  parsePreviewMetaJson,
  resolve3dPreviewSource,
} from "../src/features/FilesPage/cadPreviewHelpers.ts";

test("getCadFormat detects supported 3D/BIM/CAD formats by filename and MIME type", () => {
  assert.equal(getCadFormat("tower.glb"), "glb");
  assert.equal(getCadFormat("site-plan.GLTF?v=2"), "gltf");
  assert.equal(getCadFormat("structure.ifc"), "ifc");
  assert.equal(getCadFormat("Villa_A.RVT"), "rvt");
  assert.equal(getCadFormat("Column_Family.rfa"), "rfa");
  assert.equal(getCadFormat("Interior_Concept.skp"), "skp");

  assert.equal(getCadFormat("unnamed", "model/gltf-binary"), "glb");
  assert.equal(getCadFormat("unnamed", "model/gltf+json"), "gltf");
  assert.equal(getCadFormat("unnamed", "application/x-step"), "ifc");
  assert.equal(getCadFormat("unnamed", "model/ifc"), "ifc");

  assert.equal(getCadFormat("drawing.pdf", "application/pdf"), null);
  assert.equal(getCadFormat("photo.png", "image/png"), null);
  assert.equal(getCadFormat("floorplan.dwg", "application/acad"), null);
  assert.equal(getCadFormat(null, null), null);
});

test("resolve3dPreviewSource resolves original glb/gltf/ifc and converted skp/rvt/rfa previews", () => {
  assert.deepEqual(
    resolve3dPreviewSource({ name: "building.glb", mimeType: "model/gltf-binary" }),
    { kind: "gltf", variant: "original" },
  );

  assert.deepEqual(
    resolve3dPreviewSource({ originalName: "scene.gltf", mimeType: "model/gltf+json" }),
    { kind: "gltf", variant: "original" },
  );

  assert.deepEqual(
    resolve3dPreviewSource({ name: "mep-model.ifc", mimeType: "application/x-step" }),
    { kind: "ifc", variant: "original" },
  );

  assert.deepEqual(
    resolve3dPreviewSource({
      name: "house.skp",
      previewMimeType: "model/gltf-binary",
      conversionStatus: "READY",
    }),
    { kind: "gltf", variant: "preview" },
  );

  assert.deepEqual(
    resolve3dPreviewSource({
      originalName: "office-tower.rvt",
      previewUrl: "/uploads/previews/office-tower.glb?token=123",
      conversionStatus: "READY",
    }),
    { kind: "gltf", variant: "preview" },
  );

  assert.deepEqual(
    resolve3dPreviewSource({
      name: "door.rfa",
      previewMimeType: "model/gltf-binary",
      conversionStatus: "READY",
    }),
    { kind: "gltf", variant: "preview" },
  );
});

test("resolve3dPreviewSource returns null for partial/unconverted rvt/skp and non-CAD files", () => {
  assert.equal(
    resolve3dPreviewSource({
      name: "architecture.rvt",
      previewUrl: "/uploads/previews/architecture.png",
      previewMimeType: "image/png",
      conversionStatus: "PARTIAL",
    }),
    null,
  );

  assert.equal(
    resolve3dPreviewSource({
      name: "concept.skp",
      previewUrl: null,
      previewMimeType: null,
      conversionStatus: "PENDING",
    }),
    null,
  );

  assert.equal(
    resolve3dPreviewSource({
      name: "broken.skp",
      conversionStatus: "FAILED",
    }),
    null,
  );

  assert.equal(
    resolve3dPreviewSource({
      name: "report.pdf",
      previewMimeType: "model/gltf-binary",
    }),
    null,
  );
});

test("hasRasterCadThumbnail detects PNG preview thumbnails without confusing 3D glb previews", () => {
  assert.equal(
    hasRasterCadThumbnail({
      name: "architecture.rvt",
      previewUrl: "/uploads/previews/arch.png",
      previewMimeType: "image/png",
      conversionStatus: "PARTIAL",
    }),
    true,
  );

  assert.equal(
    hasRasterCadThumbnail({
      name: "window.rfa",
      previewMimeType: "image/png",
    }),
    true,
  );

  assert.equal(
    hasRasterCadThumbnail({
      name: "converted.rvt",
      previewUrl: "/uploads/previews/converted.glb",
      previewMimeType: "model/gltf-binary",
      conversionStatus: "READY",
    }),
    false,
  );

  assert.equal(
    hasRasterCadThumbnail({
      name: "mixed.rvt",
      previewUrl: "/uploads/previews/mixed.glb",
      previewMimeType: "image/png",
    }),
    false,
  );

  assert.equal(
    hasRasterCadThumbnail({
      name: "pending.rvt",
      previewMimeType: null,
    }),
    false,
  );
});

test("parsePreviewMetaJson and normalizeConversionStatus handle raw backend payloads", () => {
  assert.deepEqual(
    parsePreviewMetaJson(
      JSON.stringify({ revitVersion: "2024", build: "20240308", has3d: false }),
    ),
    { revitVersion: "2024", build: "20240308", has3d: false },
  );
  assert.deepEqual(parsePreviewMetaJson({ converter: "assimp" }), {
    converter: "assimp",
  });
  assert.equal(parsePreviewMetaJson("{invalid json"), null);
  assert.equal(parsePreviewMetaJson(null), null);

  assert.equal(normalizeConversionStatus("partial"), "PARTIAL");
  assert.equal(normalizeConversionStatus("READY"), "READY");
  assert.equal(normalizeConversionStatus("UNKNOWN"), undefined);
});
