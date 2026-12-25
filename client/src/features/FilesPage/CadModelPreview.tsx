import { isAxiosError } from "axios";
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  Clock,
  Download,
  Info,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  MousePointerClick,
  RefreshCw,
  RotateCcw,
  X,
} from "lucide-react";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

import { useLanguage } from "@/features/Language/LanguageContext";
import {
  fetchAuthenticatedFileBlob,
  generateFilePreview,
  getCadFormat,
  hasRasterCadThumbnail,
  resolve3dPreviewSource,
  type CadFormat,
  type CadPreviewSource,
  type FileConversionStatus,
  type FilePreviewMeta,
  type fileItem,
} from "./fileService";

export interface CadModelPreviewProps {
  item: fileItem;
  onPreviewUpdated?: (updated: fileItem) => void;
  onDownload?: (item: fileItem) => void;
}

interface ModelTelemetry {
  meshCount: number;
  triangleCount: number;
  elementCount?: number;
}

interface InspectedIfcElement {
  expressID: number;
  typeName: string;
  name?: string;
  objectType?: string;
  globalId?: string;
  tag?: string;
}

interface ViewerHandle {
  resetCamera: () => void;
  setWireframe: (enabled: boolean) => void;
  clearSelection: () => void;
}

const VIEWPORT_BG = 0xfaf8f4;
const HIGHLIGHT_COLOR = 0xdeb975;
const HIGHLIGHT_EMISSIVE = 0x855f1b;

const formatCompactCount = (value: number): string => {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return String(value);
};

const extractIfcFieldValue = (field: unknown): string | undefined => {
  if (field === null || field === undefined) return undefined;
  if (typeof field === "string") {
    const trimmed = field.trim();
    return trimmed || undefined;
  }
  if (typeof field === "number") return String(field);
  if (typeof field === "object" && "value" in field) {
    return extractIfcFieldValue((field as { value?: unknown }).value);
  }
  return undefined;
};

const disposeMaterial = (material: THREE.Material) => {
  for (const value of Object.values(material)) {
    if (value && typeof value === "object" && "isTexture" in value) {
      (value as THREE.Texture).dispose();
    }
  }
  material.dispose();
};

const disposeObject3D = (root: THREE.Object3D) => {
  const disposedMaterials = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      for (const m of mat) {
        if (m && !disposedMaterials.has(m)) {
          disposedMaterials.add(m);
          disposeMaterial(m);
        }
      }
    } else if (mat && !disposedMaterials.has(mat)) {
      disposedMaterials.add(mat);
      disposeMaterial(mat);
    }
  });
};

const countMeshStats = (
  root: THREE.Object3D,
): { meshCount: number; triangleCount: number } => {
  let meshCount = 0;
  let triangleCount = 0;
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      meshCount += 1;
      const geom = (obj as THREE.Mesh).geometry;
      if (geom) {
        if (geom.index) {
          triangleCount += Math.floor(geom.index.count / 3);
        } else {
          const pos = geom.getAttribute("position");
          if (pos) triangleCount += Math.floor(pos.count / 3);
        }
      }
    }
  });
  return { meshCount, triangleCount };
};

const fitCameraToObject = (
  object: THREE.Object3D,
  camera: THREE.PerspectiveCamera,
  controls: OrbitControls,
): { position: THREE.Vector3; target: THREE.Vector3; gridSize: number } => {
  const box = new THREE.Box3().setFromObject(object);
  if (box.isEmpty()) {
    const fallbackPos = new THREE.Vector3(6, 4.5, 6);
    const fallbackTarget = new THREE.Vector3(0, 0, 0);
    camera.position.copy(fallbackPos);
    controls.target.copy(fallbackTarget);
    controls.update();
    return { position: fallbackPos, target: fallbackTarget, gridSize: 12 };
  }

  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());

  // Shift model so its center sits at X=0, Z=0 and base rests on Y=0
  object.position.x -= center.x;
  object.position.z -= center.z;
  object.position.y -= box.min.y;

  const maxDim = Math.max(size.x, size.y, size.z, 0.1);
  const target = new THREE.Vector3(0, size.y * 0.45, 0);
  const fovRad = THREE.MathUtils.degToRad(camera.fov);
  const distance = (maxDim / (2 * Math.tan(fovRad / 2))) * 1.45;
  const position = new THREE.Vector3(
    target.x + distance * 0.78,
    target.y + distance * 0.56,
    target.z + distance * 0.78,
  );

  camera.near = Math.max(maxDim / 1000, 0.01);
  camera.far = Math.max(maxDim * 80, 1000);
  camera.position.copy(position);
  camera.updateProjectionMatrix();

  controls.target.copy(target);
  controls.minDistance = maxDim * 0.15;
  controls.maxDistance = maxDim * 12;
  controls.update();

  return {
    position,
    target,
    gridSize: Math.max(maxDim * 2.2, 4),
  };
};

const getStatusBadgeMeta = (
  status: FileConversionStatus | undefined,
  isEn: boolean,
): {
  label: string;
  tone: "ready" | "partial" | "pending" | "failed" | "none";
} => {
  switch (status) {
    case "READY":
      return { label: isEn ? "3D Ready" : "Sẵn sàng 3D", tone: "ready" };
    case "PARTIAL":
      return {
        label: isEn ? "Thumbnail & Metadata" : "Ảnh xem trước & Thông số",
        tone: "partial",
      };
    case "PENDING":
      return { label: isEn ? "Converting..." : "Đang chuyển đổi", tone: "pending" };
    case "FAILED":
      return { label: isEn ? "Conversion failed" : "Chuyển đổi lỗi", tone: "failed" };
    default:
      return { label: isEn ? "Not generated" : "Chưa tạo bản xem trước", tone: "none" };
  }
};

const getMetadataRows = (
  meta: FilePreviewMeta | null | undefined,
  isEn: boolean,
): Array<{ label: string; value: string }> => {
  if (!meta) return [];
  const rows: Array<{ label: string; value: string }> = [];
  if (meta.revitVersion) {
    rows.push({ label: isEn ? "Revit Version" : "Phiên bản Revit", value: meta.revitVersion });
  }
  if (meta.build) {
    rows.push({ label: "Build", value: meta.build });
  }
  if (meta.worksharing) {
    rows.push({ label: "Worksharing", value: meta.worksharing });
  }
  if (meta.username) {
    rows.push({ label: isEn ? "Author" : "Tác giả", value: meta.username });
  }
  if (meta.centralFileName) {
    rows.push({
      label: isEn ? "Central file" : "Tệp trung tâm",
      value: meta.centralFileName,
    });
  }
  if (meta.locale) {
    rows.push({ label: isEn ? "Locale" : "Ngôn ngữ tệp", value: meta.locale });
  }
  if (meta.format) {
    rows.push({ label: isEn ? "Format" : "Định dạng", value: meta.format });
  }
  if (meta.converter) {
    rows.push({ label: isEn ? "Converter" : "Bộ chuyển đổi", value: meta.converter });
  }
  return rows;
};

const MetadataCard = ({
  meta,
  conversionStatus,
  conversionError,
  compact = false,
  isEn,
}: {
  meta?: FilePreviewMeta | null;
  conversionStatus?: FileConversionStatus;
  conversionError?: string | null;
  compact?: boolean;
  isEn: boolean;
}) => {
  const rows = getMetadataRows(meta, isEn);
  const note = meta?.note?.trim();
  const errorText = conversionError?.trim();
  const statusInfo = getStatusBadgeMeta(conversionStatus, isEn);

  if (rows.length === 0 && !note && !errorText && compact) {
    return null;
  }

  return (
    <div className={`fp-cad-meta-card ${compact ? "is-compact" : ""}`}>
      <div className="fp-cad-meta-head">
        <span className="fp-cad-meta-title">
          <Info size={13} aria-hidden="true" />
          {isEn ? "Technical Metadata" : "Thông số kỹ thuật BIM / CAD"}
        </span>
        {conversionStatus && (
          <span className={`fp-cad-status-pill is-${statusInfo.tone}`}>
            {statusInfo.tone === "ready" && (
              <CheckCircle2 size={11} aria-hidden="true" />
            )}
            {statusInfo.tone === "pending" && (
              <Clock size={11} aria-hidden="true" />
            )}
            {statusInfo.tone === "failed" && (
              <AlertTriangle size={11} aria-hidden="true" />
            )}
            {statusInfo.label}
          </span>
        )}
      </div>

      {rows.length > 0 && (
        <dl className="fp-cad-meta-grid">
          {rows.map((row) => (
            <div key={row.label} className="fp-cad-meta-cell">
              <dt>{row.label}</dt>
              <dd title={row.value}>{row.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {note && <p className="fp-cad-meta-note">{note}</p>}

      {errorText && (
        <div className="fp-cad-meta-error" role="alert">
          <AlertTriangle size={13} aria-hidden="true" className="shrink-0" />
          <span>{errorText}</span>
        </div>
      )}
    </div>
  );
};

interface Cad3dCanvasProps {
  item: fileItem;
  format: CadFormat;
  source: CadPreviewSource;
  isEn: boolean;
  regenerating: boolean;
  onRegenerate?: () => void;
  onDownload?: (item: fileItem) => void;
}

const Cad3dCanvas = ({
  item,
  format,
  source,
  isEn,
  regenerating,
  onRegenerate,
  onDownload,
}: Cad3dCanvasProps) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<ViewerHandle | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [wireframe, setWireframe] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [telemetry, setTelemetry] = useState<ModelTelemetry | null>(null);
  const [inspected, setInspected] = useState<InspectedIfcElement | null>(null);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === stageRef.current);
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () =>
      document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const controller = new AbortController();
    let disposed = false;
    let rafId = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    let controls: OrbitControls | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let rootGroup: THREE.Group | null = null;
    let highlightMaterial: THREE.MeshStandardMaterial | null = null;
    let selectedMesh: THREE.Mesh | null = null;
    let selectedOriginalMaterial: THREE.Material | THREE.Material[] | null =
      null;
    let ifcApiInstance: import("web-ifc").IfcAPI | null = null;
    let ifcModelId: number | null = null;

    const cleanupPointerListeners: Array<() => void> = [];

    const restoreSelection = () => {
      if (selectedMesh && selectedOriginalMaterial) {
        selectedMesh.material = selectedOriginalMaterial;
      }
      selectedMesh = null;
      selectedOriginalMaterial = null;
    };

    const initViewer = async () => {
      try {
        const { blob } = await fetchAuthenticatedFileBlob(
          item.id,
          source.variant,
          controller.signal,
        );
        if (disposed || controller.signal.aborted) return;

        const arrayBuffer = await blob.arrayBuffer();
        if (disposed || controller.signal.aborted) return;

        const width = Math.max(container.clientWidth, 280);
        const height = Math.max(container.clientHeight, 260);

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(VIEWPORT_BG);

        const camera = new THREE.PerspectiveCamera(45, width / height, 0.05, 5000);
        camera.position.set(6, 4.5, 6);

        renderer = new THREE.WebGLRenderer({
          antialias: true,
          powerPreference: "high-performance",
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.05;

        container.replaceChildren(renderer.domElement);

        // Warm studio lighting balanced for architectural models
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.72);
        scene.add(ambientLight);

        const hemiLight = new THREE.HemisphereLight(0xfffdf7, 0xd8d0c0, 0.75);
        hemiLight.position.set(0, 50, 0);
        scene.add(hemiLight);

        const keyLight = new THREE.DirectionalLight(0xfff9ed, 1.1);
        keyLight.position.set(16, 28, 18);
        scene.add(keyLight);

        const fillLight = new THREE.DirectionalLight(0xeef4ff, 0.45);
        fillLight.position.set(-18, 14, -14);
        scene.add(fillLight);

        controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.08;
        controls.screenSpacePanning = true;

        rootGroup = new THREE.Group();
        scene.add(rootGroup);

        let loadedTelemetry: ModelTelemetry;

        if (source.kind === "gltf") {
          const loader = new GLTFLoader();
          const gltf = await new Promise<
            import("three/examples/jsm/loaders/GLTFLoader.js").GLTF
          >((resolve, reject) => {
            loader.parse(arrayBuffer, "", resolve, reject);
          });
          if (disposed) {
            disposeObject3D(gltf.scene);
            return;
          }

          rootGroup.add(gltf.scene);
          const stats = countMeshStats(gltf.scene);
          loadedTelemetry = stats;
        } else {
          // Interactive BIM .ifc Mode via web-ifc WASM
          const WebIFC = await import("web-ifc");
          if (disposed) return;

          const ifcApi = new WebIFC.IfcAPI();
          ifcApi.SetWasmPath("/web-ifc/", true);
          await ifcApi.Init(undefined, true);
          if (disposed) {
            ifcApi.Dispose();
            return;
          }
          ifcApiInstance = ifcApi;

          const ifcBytes = new Uint8Array(arrayBuffer);
          const modelID = ifcApi.OpenModel(ifcBytes, {
            COORDINATE_TO_ORIGIN: true,
          });
          if (modelID < 0) {
            throw new Error(
              isEn
                ? "Could not parse this IFC file."
                : "Không thể giải mã tệp IFC này.",
            );
          }
          ifcModelId = modelID;

          const materialCache = new Map<string, THREE.MeshStandardMaterial>();
          const seenElements = new Set<number>();
          let meshCount = 0;
          let triangleCount = 0;

          ifcApi.StreamAllMeshes(modelID, (flatMesh) => {
            try {
              const placedCount = flatMesh.geometries.size();
              if (placedCount === 0) return;

              for (let i = 0; i < placedCount; i += 1) {
                const placed = flatMesh.geometries.get(i);
                if (
                  placed.geomType !== undefined &&
                  placed.geomType !== WebIFC.GEOM_TRIANGLES
                ) {
                  continue;
                }

                const geom = ifcApi.GetGeometry(modelID, placed.geometryExpressID);
                try {
                  const vertSize = geom.GetVertexDataSize();
                  const indexSize = geom.GetIndexDataSize();
                  if (vertSize === 0 || indexSize === 0) continue;

                  const interleaved = ifcApi.GetVertexArray(
                    geom.GetVertexData(),
                    vertSize,
                  );
                  const rawIndices = ifcApi.GetIndexArray(
                    geom.GetIndexData(),
                    indexSize,
                  );

                  const vertexCount = Math.floor(interleaved.length / 6);
                  if (vertexCount === 0) continue;

                  const positions = new Float32Array(vertexCount * 3);
                  const normals = new Float32Array(vertexCount * 3);
                  for (let v = 0; v < vertexCount; v += 1) {
                    const srcOffset = v * 6;
                    const dstOffset = v * 3;
                    positions[dstOffset] = interleaved[srcOffset];
                    positions[dstOffset + 1] = interleaved[srcOffset + 1];
                    positions[dstOffset + 2] = interleaved[srcOffset + 2];
                    normals[dstOffset] = interleaved[srcOffset + 3];
                    normals[dstOffset + 1] = interleaved[srcOffset + 4];
                    normals[dstOffset + 2] = interleaved[srcOffset + 5];
                  }

                  const indices = Uint32Array.from(rawIndices);
                  const bufferGeometry = new THREE.BufferGeometry();
                  bufferGeometry.setAttribute(
                    "position",
                    new THREE.BufferAttribute(positions, 3),
                  );
                  bufferGeometry.setAttribute(
                    "normal",
                    new THREE.BufferAttribute(normals, 3),
                  );
                  bufferGeometry.setIndex(
                    new THREE.BufferAttribute(indices, 1),
                  );

                  const { x: r, y: g, z: b, w: a } = placed.color;
                  const colorKey = `${r.toFixed(3)}:${g.toFixed(3)}:${b.toFixed(3)}:${a.toFixed(3)}`;
                  let material = materialCache.get(colorKey);
                  if (!material) {
                    const isTransparent = a < 0.99;
                    material = new THREE.MeshStandardMaterial({
                      color: new THREE.Color(r, g, b),
                      opacity: a,
                      transparent: isTransparent,
                      depthWrite: !isTransparent,
                      roughness: 0.65,
                      metalness: 0.08,
                      side: THREE.DoubleSide,
                    });
                    materialCache.set(colorKey, material);
                  }

                  const mesh = new THREE.Mesh(bufferGeometry, material);
                  const matrix = new THREE.Matrix4().fromArray(
                    placed.flatTransformation,
                  );
                  mesh.applyMatrix4(matrix);
                  mesh.userData = { expressID: flatMesh.expressID };

                  rootGroup?.add(mesh);
                  seenElements.add(flatMesh.expressID);
                  meshCount += 1;
                  triangleCount += Math.floor(indices.length / 3);
                } finally {
                  geom.delete();
                }
              }
            } finally {
              flatMesh.delete();
            }
          });

          if (meshCount === 0) {
            throw new Error(
              isEn
                ? "This IFC file does not contain renderable 3D geometry."
                : "Tệp IFC này không có hình học 3D để hiển thị.",
            );
          }

          loadedTelemetry = {
            meshCount,
            triangleCount,
            elementCount: seenElements.size,
          };

          // Click-to-inspect IFC element
          highlightMaterial = new THREE.MeshStandardMaterial({
            color: HIGHLIGHT_COLOR,
            emissive: HIGHLIGHT_EMISSIVE,
            emissiveIntensity: 0.35,
            roughness: 0.45,
            metalness: 0.1,
            side: THREE.DoubleSide,
          });

          const raycaster = new THREE.Raycaster();
          const pointer = new THREE.Vector2();
          let downX = 0;
          let downY = 0;
          const canvasEl = renderer.domElement;

          const onPointerDown = (event: PointerEvent) => {
            downX = event.clientX;
            downY = event.clientY;
          };

          const onPointerUp = (event: PointerEvent) => {
            const moved = Math.hypot(
              event.clientX - downX,
              event.clientY - downY,
            );
            if (moved > 5 || !rootGroup || ifcModelId === null || !ifcApiInstance) {
              return;
            }

            const rect = canvasEl.getBoundingClientRect();
            pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
            pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
            raycaster.setFromCamera(pointer, camera);

            const hits = raycaster.intersectObjects(rootGroup.children, true);
            const hitMesh = hits.find(
              (h) =>
                (h.object as THREE.Mesh).isMesh &&
                typeof h.object.userData?.expressID === "number",
            )?.object as THREE.Mesh | undefined;

            restoreSelection();

            if (!hitMesh) {
              setInspected(null);
              return;
            }

            const expressID = Number(hitMesh.userData.expressID);
            selectedMesh = hitMesh;
            selectedOriginalMaterial = hitMesh.material;
            if (highlightMaterial) {
              hitMesh.material = highlightMaterial;
            }

            try {
              const line = ifcApiInstance.GetLine(ifcModelId, expressID) as
                | Record<string, unknown>
                | undefined;
              const typeCode =
                typeof line?.type === "number"
                  ? line.type
                  : Number(ifcApiInstance.GetLineType(ifcModelId, expressID));
              const typeName =
                (Number.isFinite(typeCode)
                  ? ifcApiInstance.GetNameFromTypeCode(typeCode)
                  : "") || "IFCELEMENT";

              setInspected({
                expressID,
                typeName,
                name: extractIfcFieldValue(line?.Name),
                objectType: extractIfcFieldValue(line?.ObjectType),
                globalId: extractIfcFieldValue(line?.GlobalId),
                tag: extractIfcFieldValue(line?.Tag),
              });
            } catch {
              setInspected({
                expressID,
                typeName: "IFCELEMENT",
              });
            }
          };

          canvasEl.addEventListener("pointerdown", onPointerDown);
          canvasEl.addEventListener("pointerup", onPointerUp);
          cleanupPointerListeners.push(() => {
            canvasEl.removeEventListener("pointerdown", onPointerDown);
            canvasEl.removeEventListener("pointerup", onPointerUp);
          });
        }

        const fit = fitCameraToObject(rootGroup, camera, controls);
        const grid = new THREE.GridHelper(
          fit.gridSize,
          16,
          0xd8c9a8,
          0xe9e2d2,
        );
        grid.position.y = -0.002;
        scene.add(grid);

        viewerRef.current = {
          resetCamera: () => {
            camera.position.copy(fit.position);
            controls?.target.copy(fit.target);
            controls?.update();
          },
          setWireframe: (enabled: boolean) => {
            rootGroup?.traverse((obj) => {
              const mesh = obj as THREE.Mesh;
              if (!mesh.isMesh) return;
              const mats = Array.isArray(mesh.material)
                ? mesh.material
                : [mesh.material];
              for (const mat of mats) {
                if ("wireframe" in mat) {
                  (mat as THREE.MeshStandardMaterial).wireframe = enabled;
                }
              }
            });
            if (highlightMaterial) {
              highlightMaterial.wireframe = enabled;
            }
          },
          clearSelection: () => {
            restoreSelection();
            setInspected(null);
          },
        };

        resizeObserver = new ResizeObserver((entries) => {
          const entry = entries[0];
          if (!entry || !renderer) return;
          const nextW = Math.max(Math.floor(entry.contentRect.width), 200);
          const nextH = Math.max(Math.floor(entry.contentRect.height), 200);
          camera.aspect = nextW / nextH;
          camera.updateProjectionMatrix();
          renderer.setSize(nextW, nextH);
        });
        resizeObserver.observe(container);

        const renderLoop = () => {
          if (disposed || !renderer) return;
          rafId = window.requestAnimationFrame(renderLoop);
          controls?.update();
          renderer.render(scene, camera);
        };
        renderLoop();

        setTelemetry(loadedTelemetry);
        setLoading(false);
      } catch (err: unknown) {
        if (disposed || controller.signal.aborted) return;
        const status = isAxiosError(err) ? err.response?.status : undefined;
        let msg: string;
        if (status === 403) {
          msg = isEn
            ? "You do not have permission to view this 3D model."
            : "Bạn không có quyền xem mô hình 3D này.";
        } else if (status === 404) {
          msg = isEn
            ? "Model file or converted preview was not found on the server."
            : "Không tìm thấy tệp mô hình hoặc bản xem trước 3D trên máy chủ.";
        } else if (err instanceof Error && err.message) {
          msg = err.message;
        } else {
          msg = isEn
            ? "Failed to load 3D model preview."
            : "Không thể tải bản xem trước mô hình 3D.";
        }
        setErrorMessage(msg);
        setLoading(false);
      }
    };

    void initViewer();

    return () => {
      disposed = true;
      controller.abort();
      viewerRef.current = null;
      if (rafId) window.cancelAnimationFrame(rafId);
      for (const off of cleanupPointerListeners) off();
      resizeObserver?.disconnect();
      restoreSelection();
      if (highlightMaterial) {
        highlightMaterial.dispose();
      }
      if (rootGroup) {
        disposeObject3D(rootGroup);
      }
      controls?.dispose();
      if (renderer) {
        renderer.dispose();
        renderer.domElement.remove();
      }
      if (ifcApiInstance) {
        try {
          if (ifcModelId !== null && ifcApiInstance.IsModelOpen(ifcModelId)) {
            ifcApiInstance.CloseModel(ifcModelId);
          }
          ifcApiInstance.Dispose();
        } catch {
          // Ignore WASM teardown errors
        }
      }
    };
  }, [item.id, source.kind, source.variant, isEn]);

  const handleToggleWireframe = () => {
    const next = !wireframe;
    setWireframe(next);
    viewerRef.current?.setWireframe(next);
  };

  const handleResetView = () => {
    viewerRef.current?.resetCamera();
  };

  const handleToggleFullscreen = async () => {
    const el = stageRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement === el) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      }
    } catch {
      toast.info(
        isEn
          ? "Fullscreen mode is not supported in this browser."
          : "Trình duyệt hiện không hỗ trợ chế độ toàn màn hình.",
      );
    }
  };

  const isBimFormat = format === "ifc" || format === "rvt" || format === "rfa";
  const formatLabel =
    source.variant === "preview"
      ? `${format.toUpperCase()} · 3D`
      : format.toUpperCase();

  return (
    <div className="fp-cad-wrap">
      <div
        ref={stageRef}
        className={`fp-cad-stage ${isFullscreen ? "is-fullscreen" : ""}`}
      >
        <div
          ref={mountRef}
          className="fp-cad-canvas-host"
          aria-label={
            isEn
              ? `Interactive 3D viewer for ${item.name}`
              : `Trình xem 3D tương tác cho ${item.name}`
          }
        />

        {/* Top-left Format & Geometry Telemetry Pills */}
        <div className="fp-cad-hud-left">
          <span className="fp-cad-pill is-format fp-mono">
            {isBimFormat ? (
              <Layers size={12} aria-hidden="true" />
            ) : (
              <Box size={12} aria-hidden="true" />
            )}
            {formatLabel}
          </span>

          {telemetry && !loading && !errorMessage && (
            <span className="fp-cad-pill fp-num">
              {source.kind === "ifc" && telemetry.elementCount !== undefined
                ? isEn
                  ? `${formatCompactCount(telemetry.elementCount)} elements · ${formatCompactCount(telemetry.triangleCount)} tris`
                  : `${formatCompactCount(telemetry.elementCount)} đối tượng · ${formatCompactCount(telemetry.triangleCount)} tam giác`
                : isEn
                  ? `${formatCompactCount(telemetry.meshCount)} meshes · ${formatCompactCount(telemetry.triangleCount)} tris`
                  : `${formatCompactCount(telemetry.meshCount)} lưới · ${formatCompactCount(telemetry.triangleCount)} tam giác`}
            </span>
          )}
        </div>

        {/* Top-right Compact 3D Toolbar */}
        {!loading && !errorMessage && (
          <div
            className="fp-cad-toolbar"
            role="toolbar"
            aria-label={isEn ? "3D viewer controls" : "Điều khiển trình xem 3D"}
          >
            <button
              type="button"
              className="fp-cad-tool-btn"
              onClick={handleResetView}
              title={isEn ? "Reset view" : "Đặt lại góc nhìn"}
              aria-label={isEn ? "Reset view" : "Đặt lại góc nhìn"}
            >
              <RotateCcw size={14} />
            </button>
            <button
              type="button"
              className={`fp-cad-tool-btn ${wireframe ? "is-active" : ""}`}
              onClick={handleToggleWireframe}
              aria-pressed={wireframe}
              title={isEn ? "Toggle wireframe" : "Chế độ khung dây"}
              aria-label={isEn ? "Toggle wireframe" : "Chế độ khung dây"}
            >
              <Box size={14} />
            </button>
            {source.variant === "preview" && onRegenerate && (
              <button
                type="button"
                className="fp-cad-tool-btn"
                disabled={regenerating}
                onClick={onRegenerate}
                title={isEn ? "Regenerate preview" : "Tạo lại xem trước"}
                aria-label={isEn ? "Regenerate preview" : "Tạo lại xem trước"}
              >
                <RefreshCw
                  size={14}
                  className={regenerating ? "animate-spin" : ""}
                />
              </button>
            )}
            <button
              type="button"
              className="fp-cad-tool-btn"
              onClick={() => void handleToggleFullscreen()}
              title={
                isFullscreen
                  ? isEn
                    ? "Exit fullscreen"
                    : "Thoát toàn màn hình"
                  : isEn
                    ? "Fullscreen"
                    : "Toàn màn hình"
              }
              aria-label={
                isFullscreen
                  ? isEn
                    ? "Exit fullscreen"
                    : "Thoát toàn màn hình"
                  : isEn
                    ? "Fullscreen"
                    : "Toàn màn hình"
              }
            >
              {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            </button>
          </div>
        )}

        {/* IFC Click-to-Inspect Card */}
        {inspected && !loading && !errorMessage && (
          <div className="fp-cad-inspector" role="status">
            <div className="fp-cad-inspector-head">
              <div className="fp-cad-inspector-tags">
                <span className="fp-cad-pill is-format fp-mono">
                  {inspected.typeName}
                </span>
                <span className="fp-cad-inspector-id fp-mono">
                  #{inspected.expressID}
                </span>
              </div>
              <button
                type="button"
                className="fp-cad-inspector-close"
                onClick={() => viewerRef.current?.clearSelection()}
                aria-label={isEn ? "Close inspector" : "Đóng chi tiết đối tượng"}
              >
                <X size={13} />
              </button>
            </div>
            {inspected.name && (
              <div className="fp-cad-inspector-name">{inspected.name}</div>
            )}
            {(inspected.objectType || inspected.tag || inspected.globalId) && (
              <div className="fp-cad-inspector-meta">
                {inspected.objectType && (
                  <span>
                    {isEn ? "Type" : "Loại"}: <strong>{inspected.objectType}</strong>
                  </span>
                )}
                {inspected.tag && (
                  <span>
                    Tag: <strong className="fp-mono">{inspected.tag}</strong>
                  </span>
                )}
                {inspected.globalId && (
                  <span className="fp-mono truncate" title={inspected.globalId}>
                    GUID: {inspected.globalId}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Bottom Interaction Hint */}
        {!loading && !errorMessage && !inspected && (
          <div className="fp-cad-hint">
            <MousePointerClick size={12} aria-hidden="true" />
            <span>
              {source.kind === "ifc"
                ? isEn
                  ? "Drag to orbit · Scroll to zoom · Click object to inspect"
                  : "Kéo để xoay · Cuộn để thu phóng · Nhấp đối tượng để xem"
                : isEn
                  ? "Drag to orbit · Right-drag to pan · Scroll to zoom"
                  : "Kéo để xoay · Chuột phải để dịch · Cuộn để thu phóng"}
            </span>
          </div>
        )}

        {/* Loading Overlay */}
        {loading && (
          <div className="fp-cad-overlay" aria-busy="true">
            <Loader2 size={24} className="animate-spin text-[#855f1b]" />
            <p className="fp-cad-overlay-title">
              {source.kind === "ifc"
                ? isEn
                  ? "Loading BIM IFC model..."
                  : "Đang phân tích mô hình BIM IFC..."
                : isEn
                  ? "Loading 3D model..."
                  : "Đang tải mô hình 3D..."}
            </p>
          </div>
        )}

        {/* Error Overlay */}
        {!loading && errorMessage && (
          <div className="fp-cad-overlay is-error" role="alert">
            <div className="fp-cad-error-icon">
              <AlertTriangle size={22} aria-hidden="true" />
            </div>
            <p className="fp-cad-overlay-title">
              {isEn
                ? "Unable to render 3D preview"
                : "Không thể hiển thị bản xem trước 3D"}
            </p>
            <p className="fp-cad-overlay-desc">{errorMessage}</p>
            <div className="fp-cad-overlay-actions">
              {source.variant === "preview" && onRegenerate && (
                <button
                  type="button"
                  disabled={regenerating}
                  className="fp-btn fp-btn-secondary fp-btn-sm"
                  onClick={onRegenerate}
                >
                  <RefreshCw
                    size={14}
                    className={regenerating ? "animate-spin" : ""}
                  />
                  {isEn ? "Regenerate preview" : "Tạo lại xem trước"}
                </button>
              )}
              {onDownload && (
                <button
                  type="button"
                  className="fp-btn fp-btn-action fp-btn-sm"
                  onClick={() => onDownload(item)}
                >
                  <Download size={14} />
                  {isEn ? "Download original" : "Tải file gốc"}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Optional compact Revit / SketchUp metadata bar under 3D viewport */}
      <MetadataCard
        meta={item.previewMetaJson}
        conversionStatus={item.conversionStatus}
        conversionError={item.conversionError}
        compact
        isEn={isEn}
      />
    </div>
  );
};

interface CadThumbnailStageProps {
  item: fileItem;
  format: CadFormat;
  isEn: boolean;
}

const CadThumbnailStage = ({ item, format, isEn }: CadThumbnailStageProps) => {
  const [thumbUrl, setThumbUrl] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [failed, setFailed] = useState<boolean>(false);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    let objectUrl = "";

    const loadThumb = async () => {
      try {
        const { blob } = await fetchAuthenticatedFileBlob(
          item.id,
          "preview",
          controller.signal,
        );
        if (cancelled || controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setThumbUrl(objectUrl);
        setLoading(false);
      } catch {
        if (cancelled || controller.signal.aborted) return;
        setFailed(true);
        setLoading(false);
      }
    };

    void loadThumb();
    return () => {
      cancelled = true;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [item.id, item.previewUrl]);

  if (loading) {
    return (
      <div className="fp-cad-thumb-box" aria-busy="true">
        <Loader2 size={22} className="animate-spin text-[#855f1b]" />
        <span className="mt-2 text-xs text-[#5d6974]">
          {isEn ? "Loading preview image..." : "Đang tải ảnh xem trước..."}
        </span>
      </div>
    );
  }

  if (!failed && thumbUrl) {
    return (
      <div className="fp-cad-thumb-frame">
        <span className="fp-cad-pill is-format fp-mono fp-cad-thumb-badge">
          <Layers size={12} aria-hidden="true" />
          {format.toUpperCase()}
        </span>
        <img
          src={thumbUrl}
          alt={item.name}
          className="fp-cad-thumb-img"
          onError={() => setFailed(true)}
        />
      </div>
    );
  }

  return (
    <div className="fp-cad-thumb-box">
      <div className="fp-cad-placeholder-icon">
        <Layers size={24} aria-hidden="true" />
      </div>
      <span className="mt-2 text-xs text-[#5d6974]">
        {isEn
          ? "Preview thumbnail could not be loaded."
          : "Không thể tải ảnh xem trước của tệp."}
      </span>
    </div>
  );
};

export const CadModelPreview: React.FC<CadModelPreviewProps> = ({
  item,
  onPreviewUpdated,
  onDownload,
}) => {
  const { language } = useLanguage();
  const isEn = language.toLowerCase().startsWith("en");

  const [regenerating, setRegenerating] = useState<boolean>(false);
  const [reloadTick, setReloadTick] = useState<number>(0);

  const format = getCadFormat(item.originalName || item.name, item.mimeType);
  const source = resolve3dPreviewSource(item);
  const showRasterThumb = hasRasterCadThumbnail(item);

  const handleRegeneratePreview = useCallback(async () => {
    if (!item.id || item.id <= 0 || regenerating) return;
    setRegenerating(true);
    const toastId = toast.loading(
      isEn
        ? "Generating 3D / CAD preview..."
        : "Đang tạo bản xem trước 3D / CAD...",
    );
    try {
      const updated = await generateFilePreview(item.id);
      const merged: fileItem = {
        ...item,
        ...updated,
        // Preserve display owner & folder context if backend response omits them
        owner: updated.owner && updated.owner !== "-" ? updated.owner : item.owner,
        initials:
          updated.initials && updated.initials !== "-"
            ? updated.initials
            : item.initials,
        folder: updated.folder || item.folder,
      };
      onPreviewUpdated?.(merged);
      setReloadTick((n) => n + 1);
      toast.success(
        isEn
          ? "Preview updated successfully."
          : "Đã cập nhật bản xem trước thành công.",
        { id: toastId },
      );
    } catch (err: unknown) {
      const apiMsg = isAxiosError(err)
        ? (err.response?.data as { message?: string } | undefined)?.message
        : undefined;
      toast.error(
        apiMsg ||
          (isEn
            ? "Could not regenerate preview. Please try again."
            : "Không thể tạo lại bản xem trước. Vui lòng thử lại."),
        { id: toastId },
      );
    } finally {
      setRegenerating(false);
    }
  }, [item, isEn, onPreviewUpdated, regenerating]);

  if (!format) return null;

  // Mode 1 & 2: Interactive 3D (.glb/.gltf, converted .skp/.rvt/.rfa, or BIM .ifc)
  if (source) {
    return (
      <Cad3dCanvas
        key={`${item.id}-${source.kind}-${source.variant}-${item.previewUrl ?? ""}-${reloadTick}`}
        item={item}
        format={format}
        source={source}
        isEn={isEn}
        regenerating={regenerating}
        onRegenerate={
          source.variant === "preview"
            ? () => void handleRegeneratePreview()
            : undefined
        }
        onDownload={onDownload}
      />
    );
  }

  // Mode 3: Raster Thumbnail & Technical Metadata Fallback (.rvt/.rfa PARTIAL or .skp PENDING/FAILED/NONE)
  const isBimFormat = format === "rvt" || format === "rfa" || format === "ifc";
  const statusInfo = getStatusBadgeMeta(item.conversionStatus, isEn);

  return (
    <div className="fp-cad-wrap">
      {showRasterThumb ? (
        <CadThumbnailStage
          key={`${item.id}-${item.previewUrl ?? ""}-${reloadTick}`}
          item={item}
          format={format}
          isEn={isEn}
        />
      ) : (
        <div className="fp-cad-thumb-box">
          <div className="fp-cad-placeholder-icon">
            {isBimFormat ? (
              <Layers size={26} aria-hidden="true" />
            ) : (
              <Box size={26} aria-hidden="true" />
            )}
          </div>
          <div className="fp-cad-placeholder-badges">
            <span className="fp-cad-pill is-format fp-mono">
              {format.toUpperCase()}
            </span>
            <span className={`fp-cad-status-pill is-${statusInfo.tone}`}>
              {statusInfo.label}
            </span>
          </div>
          <p className="fp-cad-placeholder-copy">
            {item.conversionStatus === "PENDING"
              ? isEn
                ? "The 3D preview is being processed on the server. Click Regenerate to refresh status."
                : "Bản xem trước 3D đang được xử lý trên máy chủ. Bấm tạo lại để kiểm tra."
              : item.conversionStatus === "FAILED"
                ? isEn
                  ? "Automatic 3D conversion did not succeed. You can retry or download the original file."
                  : "Chuyển đổi 3D tự động chưa thành công. Bạn có thể thử lại hoặc tải file gốc."
                : isEn
                  ? "No interactive 3D preview is available yet for this model."
                  : "Chưa có bản xem trước 3D tương tác cho tệp mô hình này."}
          </p>
        </div>
      )}

      <MetadataCard
        meta={item.previewMetaJson}
        conversionStatus={item.conversionStatus}
        conversionError={item.conversionError}
        isEn={isEn}
      />

      <div className="fp-cad-fallback-actions">
        <button
          type="button"
          disabled={regenerating}
          className="fp-btn fp-btn-action fp-btn-sm"
          onClick={() => void handleRegeneratePreview()}
        >
          <RefreshCw
            size={14}
            className={regenerating ? "animate-spin" : ""}
          />
          {regenerating
            ? isEn
              ? "Generating..."
              : "Đang tạo..."
            : isEn
              ? "Regenerate preview"
              : "Tạo lại xem trước"}
        </button>

        {onDownload && (
          <button
            type="button"
            className="fp-btn fp-btn-secondary fp-btn-sm"
            onClick={() => onDownload(item)}
          >
            <Download size={14} />
            {isEn ? "Download original" : "Tải file gốc"}
          </button>
        )}
      </div>
    </div>
  );
};

export default CadModelPreview;
