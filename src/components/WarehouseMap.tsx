import React, { useMemo } from 'react';
import {
  PathwayEdge,
  RobotRecord,
  RouteResult,
  WarehouseLocation,
} from '../engine/types';

interface WarehouseMapProps {
  locations: WarehouseLocation[];
  pathways: PathwayEdge[];
  robots: RobotRecord[];
  isDark?: boolean;
  highlightedRoute?: RouteResult | null;
  selectedLocationId?: string | null;
  onSelectLocation?: (id: string) => void;
  onTogglePathway?: (from: string, to: string, currentStatus: 'OPEN' | 'BLOCKED') => void;
  compact?: boolean;
}

const PRESET_COORDS: Record<string, { x: number; y: number }> = {
  W01: { x: 95, y: 210 },
  R01: { x: 255, y: 80 },
  R02: { x: 295, y: 210 },
  R03: { x: 265, y: 345 },
  C01: { x: 115, y: 365 },
  R04: { x: 480, y: 175 },
  R05: { x: 485, y: 325 },
  R06: { x: 645, y: 270 },
  P01: { x: 520, y: 55 },
  P02: { x: 765, y: 185 },
};

export const WarehouseMap: React.FC<WarehouseMapProps> = ({
  locations,
  pathways,
  robots,
  isDark = false,
  highlightedRoute,
  selectedLocationId,
  onSelectLocation,
  onTogglePathway,
  compact = false,
}) => {
  const coords = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    let extraIndex = 0;
    for (const loc of locations) {
      if (PRESET_COORDS[loc.id]) {
        map.set(loc.id, PRESET_COORDS[loc.id]);
      } else {
        const col = extraIndex % 4;
        const row = Math.floor(extraIndex / 4);
        map.set(loc.id, {
          x: 160 + col * 170,
          y: 425 + row * 65,
        });
        extraIndex++;
      }
    }
    return map;
  }, [locations]);

  const highlightedEdges = useMemo(() => {
    const set = new Set<string>();
    if (highlightedRoute?.found && highlightedRoute.path.length > 1) {
      for (let i = 0; i < highlightedRoute.path.length - 1; i++) {
        const a = highlightedRoute.path[i];
        const b = highlightedRoute.path[i + 1];
        set.add(a < b ? `${a}::${b}` : `${b}::${a}`);
      }
    }
    return set;
  }, [highlightedRoute]);

  const highlightedNodes = useMemo(() => {
    return new Set(highlightedRoute?.found ? highlightedRoute.path : []);
  }, [highlightedRoute]);

  const robotsByLocation = useMemo(() => {
    const map = new Map<string, RobotRecord[]>();
    for (const r of robots) {
      const list = map.get(r.locationId) ?? [];
      list.push(r);
      map.set(r.locationId, list);
    }
    return map;
  }, [robots]);

  const extraRows = Math.max(
    0,
    Math.ceil(locations.filter((l) => !PRESET_COORDS[l.id]).length / 4)
  );
  const viewBoxHeight = 435 + extraRows * 68;

  const dotColor = isDark ? '#1e293b' : '#e2e8f0';
  const canvasBg = isDark ? '#0b1120' : '#f8fafc';
  const defaultEdge = isDark ? '#334155' : '#cbd5e1';
  const blockedEdge = isDark ? '#f87171' : '#dc2626';
  const activeEdge = isDark ? '#3b82f6' : '#2563eb';
  const labelText = isDark ? '#cbd5e1' : '#334155';

  return (
    <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Warehouse Floor Graph
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {onTogglePathway
              ? 'Click any pathway distance label to block or reopen the corridor. Click a node to inspect.'
              : 'Live node topology, pathway status, and robot locations.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-slate-800 dark:bg-slate-600 inline-block" />
            Rack
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-blue-600 dark:bg-blue-500 inline-block" />
            Packing
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 dark:bg-emerald-500 inline-block" />
            Charging
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-4 h-0.5 bg-red-500 dark:bg-red-400 inline-block" />
            Blocked
          </span>
        </div>
      </div>

      <div className={compact ? 'p-2.5' : 'p-4'}>
        <svg
          viewBox={`0 0 860 ${viewBoxHeight}`}
          className="w-full h-auto block select-none rounded-lg"
          role="img"
          aria-label="Warehouse layout network graph"
        >
          <defs>
            <pattern
              id={isDark ? 'grid-dots-dark' : 'grid-dots-light'}
              width="24"
              height="24"
              patternUnits="userSpaceOnUse"
            >
              <circle cx="2" cy="2" r="1.1" fill={dotColor} />
            </pattern>
          </defs>
          <rect
            x="0"
            y="0"
            width="860"
            height={viewBoxHeight}
            fill={canvasBg}
            rx="8"
          />
          <rect
            x="0"
            y="0"
            width="860"
            height={viewBoxHeight}
            fill={`url(#${isDark ? 'grid-dots-dark' : 'grid-dots-light'})`}
            rx="8"
          />

          {/* Pathways */}
          {pathways.map((edge) => {
            const p1 = coords.get(edge.from);
            const p2 = coords.get(edge.to);
            if (!p1 || !p2) return null;
            const key =
              edge.from < edge.to
                ? `${edge.from}::${edge.to}`
                : `${edge.to}::${edge.from}`;
            const isHighlighted = highlightedEdges.has(key);
            const isBlocked = edge.status === 'BLOCKED';
            const mx = (p1.x + p2.x) / 2;
            const my = (p1.y + p2.y) / 2;

            return (
              <g key={key}>
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={
                    isBlocked
                      ? blockedEdge
                      : isHighlighted
                        ? activeEdge
                        : defaultEdge
                  }
                  strokeWidth={isHighlighted ? 4 : isBlocked ? 2.5 : 2}
                  strokeDasharray={isBlocked ? '6 5' : undefined}
                />
                <g
                  onClick={() =>
                    onTogglePathway?.(edge.from, edge.to, edge.status)
                  }
                  className={onTogglePathway ? 'cursor-pointer' : undefined}
                >
                  <rect
                    x={mx - 16}
                    y={my - 10}
                    width="32"
                    height="20"
                    rx="5"
                    fill={
                      isBlocked
                        ? isDark
                          ? '#450a0a'
                          : '#fef2f2'
                        : isHighlighted
                          ? isDark
                            ? '#172554'
                            : '#eff6ff'
                          : isDark
                            ? '#111827'
                            : '#ffffff'
                    }
                    stroke={
                      isBlocked
                        ? isDark
                          ? '#f87171'
                          : '#fca5a5'
                        : isHighlighted
                          ? '#3b82f6'
                          : isDark
                            ? '#334155'
                            : '#cbd5e1'
                    }
                    strokeWidth="1"
                  />
                  <text
                    x={mx}
                    y={my + 4}
                    textAnchor="middle"
                    className="font-mono text-[10px] font-semibold"
                    fill={
                      isBlocked
                        ? isDark
                          ? '#fca5a5'
                          : '#b91c1c'
                        : isHighlighted
                          ? isDark
                            ? '#93c5fd'
                            : '#1d4ed8'
                          : isDark
                            ? '#cbd5e1'
                            : '#475569'
                    }
                  >
                    {isBlocked ? 'BLK' : `${edge.distance}m`}
                  </text>
                </g>
              </g>
            );
          })}

          {/* Location Nodes */}
          {locations.map((loc) => {
            const pos = coords.get(loc.id);
            if (!pos) return null;
            const isSelected = selectedLocationId === loc.id;
            const isHighlighted = highlightedNodes.has(loc.id);
            const stationedRobots = robotsByLocation.get(loc.id) ?? [];

            const fillColor =
              loc.type === 'PACKING'
                ? '#2563eb'
                : loc.type === 'CHARGING'
                  ? '#059669'
                  : isDark
                    ? '#1e293b'
                    : '#0f172a';

            const nodeBorder =
              loc.type === 'RACK' && isDark ? '#475569' : 'none';

            return (
              <g
                key={loc.id}
                transform={`translate(${pos.x}, ${pos.y})`}
                onClick={() => onSelectLocation?.(loc.id)}
                className={onSelectLocation ? 'cursor-pointer' : undefined}
              >
                {(isSelected || isHighlighted) && (
                  <rect
                    x="-33"
                    y="-23"
                    width="66"
                    height="46"
                    rx="10"
                    fill="none"
                    stroke={
                      isSelected
                        ? isDark
                          ? '#f8fafc'
                          : '#0f172a'
                        : '#3b82f6'
                    }
                    strokeWidth="2"
                  />
                )}
                <rect
                  x="-28"
                  y="-18"
                  width="56"
                  height="36"
                  rx="7"
                  fill={fillColor}
                  stroke={nodeBorder}
                  strokeWidth="1.2"
                />
                <text
                  x="0"
                  y="4"
                  textAnchor="middle"
                  fill="#ffffff"
                  className="font-mono text-xs font-semibold"
                >
                  {loc.id}
                </text>
                <text
                  x="0"
                  y="32"
                  textAnchor="middle"
                  fill={labelText}
                  className="text-[10px] font-medium"
                >
                  {loc.name.length > 22 ? `${loc.name.slice(0, 20)}...` : loc.name}
                </text>

                {/* Robots currently stationed at this node */}
                {stationedRobots.map((robot, idx) => {
                  const offsetX = (idx - (stationedRobots.length - 1) / 2) * 44;
                  const lowBatt = robot.battery < 20;
                  const isAvailable = robot.status === 'AVAILABLE' && !lowBatt;
                  return (
                    <g
                      key={robot.robotId}
                      transform={`translate(${offsetX}, -32)`}
                    >
                      <rect
                        x="-20"
                        y="-10"
                        width="40"
                        height="18"
                        rx="4"
                        fill={
                          robot.status === 'ASSIGNED'
                            ? '#2563eb'
                            : robot.status === 'CHARGING'
                              ? '#059669'
                              : robot.status === 'UNAVAILABLE'
                                ? '#64748b'
                                : lowBatt
                                  ? '#d97706'
                                  : isDark
                                    ? '#0f172a'
                                    : '#ffffff'
                        }
                        stroke={
                          isAvailable
                            ? isDark
                              ? '#94a3b8'
                              : '#0f172a'
                            : 'none'
                        }
                        strokeWidth="1.2"
                      />
                      <text
                        x="0"
                        y="2"
                        textAnchor="middle"
                        className="font-mono text-[9px] font-semibold"
                        fill={
                          isAvailable
                            ? isDark
                              ? '#f8fafc'
                              : '#0f172a'
                            : '#ffffff'
                        }
                      >
                        {robot.robotId}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
