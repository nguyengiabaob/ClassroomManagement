import {
  Bell,
  Clock,
  Flag,
  GitBranch,
  GitFork,
  Link2,
  Play,
  Plus,
  UserCheck,
  Workflow,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import React, { useMemo, useRef, useState } from "react";

import { formatVnd } from "./workflowEngine";
import {
  NODE_CATALOG_MAP,
  WORKFLOW_USERS,
  type ValidationIssue,
  type WorkflowNode,
  type WorkflowNodeType,
  type WorkflowTransition,
} from "./workflowTypes";

const NODE_WIDTH = 208;
const NODE_HEIGHT = 82;
const SNAP = 16;

export function WorkflowNodeIcon({
  type,
  size = 14,
}: {
  type: WorkflowNodeType;
  size?: number;
}) {
  switch (type) {
    case "Start":
      return <Play size={size} />;
    case "Approval":
      return <UserCheck size={size} />;
    case "Condition":
      return <GitBranch size={size} />;
    case "Notification":
      return <Bell size={size} />;
    case "End":
      return <Flag size={size} />;
    case "Parallel":
      return <GitFork size={size} />;
    case "Delay":
      return <Clock size={size} />;
    case "SubWorkflow":
      return <Workflow size={size} />;
  }
}

function summarizeNode(node: WorkflowNode): string {
  if (node.type === "Approval") {
    const a = node.assignment;
    if (!a) return "Chưa chọn người duyệt";
    if (a.sourceType === "SpecificUser") {
      const u = WORKFLOW_USERS.find((user) => user.id === a.value);
      return u ? `${u.name} (Id=${u.id})` : `UserId = ${a.value || "?"}`;
    }
    if (a.sourceType === "SystemRole") return a.value || "System Role";
    if (a.sourceType === "ProjectRole") return `${a.value || "Project Role"} của dự án`;
    if (a.sourceType === "DepartmentHead") return "Trưởng phòng người tạo";
    if (a.sourceType === "RequestOwnerManager") return "Quản lý trực tiếp";
    return `Từ trường ${a.value || "?"}`;
  }
  if (node.type === "Condition") {
    const first = node.condition?.rules?.[0];
    if (!first) return "Chưa có điều kiện";
    const num = Number(first.value);
    const valStr =
      first.operator === "IsEmpty" || first.operator === "IsNotEmpty"
        ? ""
        : first.field.includes("Amount") && !Number.isNaN(num) && first.value !== ""
          ? ` ${formatVnd(num)}`
          : ` ${first.value}`;
    const extra =
      (node.condition?.rules.length ?? 0) > 1
        ? ` (+${node.condition!.rules.length - 1})`
        : "";
    return `${first.field} ${first.operator}${valStr}${extra}`;
  }
  if (node.type === "Notification") {
    return node.notification?.title || "Thông báo nội bộ";
  }
  if (node.type === "Delay") {
    if (!node.delay) return "Chưa đặt thời gian chờ";
    if (node.delay.mode === "untilDate") return node.delay.untilIso || "Chờ đến ngày";
    const unitLabel =
      node.delay.mode === "minutes"
        ? "phút"
        : node.delay.mode === "days"
          ? "ngày"
          : "giờ";
    return `Chờ ${node.delay.amount} ${unitLabel}`;
  }
  if (node.type === "Parallel") {
    return "Chạy đồng thời các nhánh";
  }
  if (node.type === "SubWorkflow") {
    return node.subWorkflow?.targetDefinitionId
      ? "Gọi quy trình con Published"
      : "Chưa chọn quy trình con";
  }
  if (node.type === "End") {
    return node.endOutcome === "Rejected"
      ? "Từ chối"
      : node.endOutcome === "Returned"
        ? "Trả lại"
        : "Đã hoàn tất";
  }
  return "Khởi tạo instance";
}

interface WorkflowCanvasProps {
  nodes: WorkflowNode[];
  transitions: WorkflowTransition[];
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  connectingFromId: string | null;
  readOnly: boolean;
  issues: ValidationIssue[];
  onSelectNode: (nodeId: string | null) => void;
  onSelectEdge: (edgeId: string | null) => void;
  onMoveNode: (nodeId: string, x: number, y: number) => void;
  onDropNewNode: (type: WorkflowNodeType, x: number, y: number) => void;
  onStartConnect: (fromNodeId: string) => void;
  onCompleteConnect: (toNodeId: string) => void;
  onCancelConnect: () => void;
}

export function WorkflowCanvas({
  nodes,
  transitions,
  selectedNodeId,
  selectedEdgeId,
  connectingFromId,
  readOnly,
  issues,
  onSelectNode,
  onSelectEdge,
  onMoveNode,
  onDropNewNode,
  onStartConnect,
  onCompleteConnect,
  onCancelConnect,
}: WorkflowCanvasProps) {
  const [zoom, setZoom] = useState(1);
  const [isPanning, setIsPanning] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const didPanRef = useRef(false);
  const panRef = useRef<{
    startClientX: number;
    startClientY: number;
    originScrollLeft: number;
    originScrollTop: number;
    moved: boolean;
  } | null>(null);
  const dragRef = useRef<{
    nodeId: string;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
  } | null>(null);

  const errorNodeIds = useMemo(() => {
    const set = new Set<string>();
    for (const issue of issues) {
      if (issue.severity === "error" && issue.nodeId) set.add(issue.nodeId);
    }
    return set;
  }, [issues]);

  const stageSize = useMemo(() => {
    let maxX = 1220;
    let maxY = 480;
    for (const n of nodes) {
      maxX = Math.max(maxX, n.x + NODE_WIDTH + 140);
      maxY = Math.max(maxY, n.y + NODE_HEIGHT + 120);
    }
    return { width: maxX, height: maxY };
  }, [nodes]);

  const nodeMap = useMemo(
    () => new Map(nodes.map((n) => [n.id, n])),
    [nodes],
  );

  const handlePointerDownNode = (
    event: React.PointerEvent<HTMLDivElement>,
    node: WorkflowNode,
  ) => {
    if (event.button === 1) return;
    event.stopPropagation();
    if (connectingFromId && connectingFromId !== node.id && !readOnly) {
      onCompleteConnect(node.id);
      return;
    }
    onSelectNode(node.id);
    if (readOnly || event.button !== 0) return;

    dragRef.current = {
      nodeId: node.id,
      startClientX: event.clientX,
      startClientY: event.clientY,
      originX: node.x,
      originY: node.y,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMoveNode = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = (event.clientX - drag.startClientX) / zoom;
    const dy = (event.clientY - drag.startClientY) / zoom;
    const nextX = Math.max(16, Math.round((drag.originX + dx) / SNAP) * SNAP);
    const nextY = Math.max(16, Math.round((drag.originY + dy) / SNAP) * SNAP);
    onMoveNode(drag.nodeId, nextX, nextY);
  };

  const handlePointerUpNode = () => {
    dragRef.current = null;
  };

  const handleCanvasPointerDown = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    const el = scrollRef.current;
    if (!el) return;
    const isMiddle = event.button === 1;
    const target = event.target as Element;
    const isEmptyCanvas =
      target === el ||
      target === stageRef.current ||
      target.classList.contains("wfd-edges-svg");
    if (!isMiddle && (event.button !== 0 || !isEmptyCanvas)) return;

    event.preventDefault();
    didPanRef.current = false;
    panRef.current = {
      startClientX: event.clientX,
      startClientY: event.clientY,
      originScrollLeft: el.scrollLeft,
      originScrollTop: el.scrollTop,
      moved: false,
    };
    setIsPanning(true);
    el.setPointerCapture(event.pointerId);
  };

  const handleCanvasPointerMove = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    const pan = panRef.current;
    const el = scrollRef.current;
    if (!pan || !el) return;
    const dx = event.clientX - pan.startClientX;
    const dy = event.clientY - pan.startClientY;
    if (!pan.moved && Math.hypot(dx, dy) > 4) {
      pan.moved = true;
    }
    el.scrollLeft = pan.originScrollLeft - dx;
    el.scrollTop = pan.originScrollTop - dy;
  };

  const handleCanvasPointerUp = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    const pan = panRef.current;
    if (!pan) return;
    didPanRef.current = pan.moved;
    panRef.current = null;
    setIsPanning(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handleCanvasDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    if (readOnly) return;
    if (event.dataTransfer.types.includes("application/x-wf-node-type")) {
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
    }
  };

  const handleCanvasDrop = (event: React.DragEvent<HTMLDivElement>) => {
    if (readOnly) return;
    const type = event.dataTransfer.getData("application/x-wf-node-type") as WorkflowNodeType;
    if (!type || !stageRef.current) return;
    event.preventDefault();
    const rect = stageRef.current.getBoundingClientRect();
    const x = Math.max(16, Math.round(((event.clientX - rect.left) / zoom - NODE_WIDTH / 2) / SNAP) * SNAP);
    const y = Math.max(16, Math.round(((event.clientY - rect.top) / zoom - NODE_HEIGHT / 2) / SNAP) * SNAP);
    onDropNewNode(type, x, y);
  };

  return (
    <div className="wfd-canvas-col">
      <div className="wfd-canvas-bar">
        <div className="flex flex-wrap items-center gap-2">
          {connectingFromId ? (
            <>
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#1d4ed8]">
                <Link2 size={14} />
                Chọn node đích để tạo đường nối
              </span>
              <button
                type="button"
                className="wf-btn wf-btn-sm"
                onClick={onCancelConnect}
              >
                Hủy nối
              </button>
            </>
          ) : (
            <span>
              {readOnly
                ? "Kéo nền để di chuyển sơ đồ (bản chỉ đọc)"
                : "Kéo nền để di chuyển sơ đồ · Kéo node để sắp xếp · Bấm (+) để nối"}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            className="wf-btn wf-btn-sm"
            aria-label="Thu nhỏ"
            onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.1).toFixed(2))))}
          >
            <ZoomOut size={13} />
          </button>
          <span className="wf-num min-w-[44px] text-center text-xs font-semibold">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            className="wf-btn wf-btn-sm"
            aria-label="Phóng to"
            onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
          >
            <ZoomIn size={13} />
          </button>
          <button
            type="button"
            className="wf-btn wf-btn-sm"
            onClick={() => setZoom(1)}
          >
            100%
          </button>
        </div>
      </div>

      <div
        ref={scrollRef}
        className={`wfd-canvas-scroll ${isPanning ? "is-panning" : ""}`}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
        onDragOver={handleCanvasDragOver}
        onDrop={handleCanvasDrop}
        onClick={() => {
          if (didPanRef.current) {
            didPanRef.current = false;
            return;
          }
          if (connectingFromId) {
            onCancelConnect();
          } else {
            onSelectNode(null);
            onSelectEdge(null);
          }
        }}
      >
        <div
          ref={stageRef}
          className="wfd-canvas-stage"
          style={{
            width: stageSize.width,
            height: stageSize.height,
            transform: `scale(${zoom})`,
          }}
        >
          <svg
            className="wfd-edges-svg"
            width={stageSize.width}
            height={stageSize.height}
          >
            <defs>
              <marker id="wf-arrow-default" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0,0 L8,4 L0,8 Z" fill="#8b949e" />
              </marker>
              <marker id="wf-arrow-true" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0,0 L8,4 L0,8 Z" fill="#1e7b4f" />
              </marker>
              <marker id="wf-arrow-false" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0,0 L8,4 L0,8 Z" fill="#b45309" />
              </marker>
              <marker id="wf-arrow-selected" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0,0 L8,4 L0,8 Z" fill="#2563eb" />
              </marker>
            </defs>

            {transitions.map((edge) => {
              const from = nodeMap.get(edge.fromNodeId);
              const to = nodeMap.get(edge.toNodeId);
              if (!from || !to) return null;

              const sx = from.x + NODE_WIDTH;
              const sy = from.y + NODE_HEIGHT / 2;
              const tx = to.x;
              const ty = to.y + NODE_HEIGHT / 2;
              const dx = Math.max(56, Math.abs(tx - sx) * 0.5);
              const d = `M ${sx} ${sy} C ${sx + dx} ${sy}, ${tx - dx} ${ty}, ${tx} ${ty}`;

              const isSelected = selectedEdgeId === edge.id;
              const stroke = isSelected
                ? "#2563eb"
                : edge.branchType === "true"
                  ? "#1e7b4f"
                  : edge.branchType === "false"
                    ? "#b45309"
                    : "#8b949e";
              const marker = isSelected
                ? "url(#wf-arrow-selected)"
                : edge.branchType === "true"
                  ? "url(#wf-arrow-true)"
                  : edge.branchType === "false"
                    ? "url(#wf-arrow-false)"
                    : "url(#wf-arrow-default)";

              return (
                <g key={edge.id}>
                  <path
                    d={d}
                    className="wfd-edge-path"
                    stroke={stroke}
                    markerEnd={marker}
                  />
                  <path
                    d={d}
                    className="wfd-edge-hit"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectEdge(edge.id);
                    }}
                  />
                </g>
              );
            })}
          </svg>

          {transitions.map((edge) => {
            const from = nodeMap.get(edge.fromNodeId);
            const to = nodeMap.get(edge.toNodeId);
            if (!from || !to) return null;
            const label =
              edge.label ||
              (edge.branchType === "true"
                ? "TRUE"
                : edge.branchType === "false"
                  ? "FALSE"
                  : "");
            if (!label && selectedEdgeId !== edge.id) return null;
            const mx = (from.x + NODE_WIDTH + to.x) / 2;
            const my = (from.y + NODE_HEIGHT / 2 + to.y + NODE_HEIGHT / 2) / 2;
            const gap = to.x - (from.x + NODE_WIDTH);
            const pillTitle = label || "Nhánh";

            return (
              <button
                key={`lbl-${edge.id}`}
                type="button"
                title={pillTitle}
                className={`wfd-edge-label-pill ${
                  edge.branchType === "true"
                    ? "is-true"
                    : edge.branchType === "false"
                      ? "is-false"
                      : ""
                } ${selectedEdgeId === edge.id ? "is-selected" : ""}`}
                style={{
                  left: mx,
                  top: my,
                  maxWidth: gap > 0 ? Math.max(52, gap - 10) : undefined,
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectEdge(edge.id);
                }}
              >
                {pillTitle}
              </button>
            );
          })}

          {nodes.map((node) => {
            const meta = NODE_CATALOG_MAP[node.type];
            const isSelected = selectedNodeId === node.id;
            const hasError = errorNodeIds.has(node.id);
            const isTarget =
              Boolean(connectingFromId) && connectingFromId !== node.id && !readOnly;

            return (
              <div
                key={node.id}
                role="button"
                tabIndex={0}
                className={`wfd-node ${isSelected ? "is-selected" : ""} ${
                  hasError ? "has-error" : ""
                } ${isTarget ? "is-connect-target" : ""}`}
                style={{ left: node.x, top: node.y }}
                onPointerDown={(e) => handlePointerDownNode(e, node)}
                onPointerMove={handlePointerMoveNode}
                onPointerUp={handlePointerUpNode}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    if (isTarget) onCompleteConnect(node.id);
                    else onSelectNode(node.id);
                  }
                }}
              >
                {node.type !== "Start" && (
                  <button
                    type="button"
                    aria-label={`Cổng vào ${node.title}`}
                    className={`wfd-port wfd-port-in ${isTarget ? "is-active" : ""}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isTarget) onCompleteConnect(node.id);
                    }}
                  />
                )}

                <div
                  className="wfd-node-head"
                  style={{ backgroundColor: meta.softBg, color: meta.accentColor }}
                >
                  <WorkflowNodeIcon type={node.type} size={13} />
                  <span className="wfd-node-type">{meta.label}</span>
                  <span className="wfd-node-code">{node.code}</span>
                </div>
                <div className="wfd-node-body">
                  <div className="wfd-node-title">{node.title}</div>
                  <div className="wfd-node-summary">{summarizeNode(node)}</div>
                </div>

                {node.type !== "End" && !readOnly && (
                  <button
                    type="button"
                    aria-label={`Tạo đường nối từ ${node.title}`}
                    title="Kết nối tới bước tiếp theo"
                    className={`wfd-port wfd-port-out ${
                      connectingFromId === node.id ? "is-active" : ""
                    }`}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (connectingFromId === node.id) onCancelConnect();
                      else onStartConnect(node.id);
                    }}
                  >
                    <Plus size={10} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
