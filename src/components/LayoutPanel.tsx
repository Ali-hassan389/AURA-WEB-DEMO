import React, { useState } from 'react';
import {
  ActionFeedback,
  LocationType,
  PathStatus,
  RouteResult,
  WarehouseSnapshot,
} from '../engine/types';
import { WarehouseEngine } from '../engine/warehouseEngine';
import { WarehouseMap } from './WarehouseMap';

interface LayoutPanelProps {
  snapshot: WarehouseSnapshot;
  engine: WarehouseEngine;
  isDark: boolean;
  onAction: (feedback: ActionFeedback) => void;
}

const INPUT_CLASS =
  'w-full h-9 px-2.5 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600';

export const LayoutPanel: React.FC<LayoutPanelProps> = ({
  snapshot,
  engine,
  isDark,
  onAction,
}) => {
  const [selectedLocId, setSelectedLocId] = useState<string>(
    snapshot.locations[0]?.id ?? 'W01'
  );
  const [routeFrom, setRouteFrom] = useState<string>('W01');
  const [routeTo, setRouteTo] = useState<string>('P02');
  const [routeResult, setRouteResult] = useState<RouteResult | null>(null);
  const [bfsResult, setBfsResult] = useState<string | null>(null);

  const [newLocId, setNewLocId] = useState('');
  const [newLocName, setNewLocName] = useState('');
  const [newLocType, setNewLocType] = useState<LocationType>('RACK');

  const [edgeA, setEdgeA] = useState(snapshot.locations[0]?.id ?? 'W01');
  const [edgeB, setEdgeB] = useState(snapshot.locations[1]?.id ?? 'R01');
  const [edgeDist, setEdgeDist] = useState('5');
  const [edgeStatus, setEdgeStatus] = useState<PathStatus>('OPEN');

  const handleFindRoute = (e: React.FormEvent) => {
    e.preventDefault();
    const res = engine.findShortestRoute(routeFrom, routeTo);
    setRouteResult(res);
    setBfsResult(null);
  };

  const handleCheckBfs = () => {
    const check = engine.checkConnectivity(routeFrom, routeTo);
    setRouteResult(null);
    if (!check.valid) {
      setBfsResult('One or both locations do not exist.');
    } else if (check.connected) {
      setBfsResult(`BFS confirmed: an open path connects ${routeFrom} and ${routeTo}.`);
    } else {
      setBfsResult(`BFS result: no open path connects ${routeFrom} and ${routeTo}.`);
    }
  };

  const handleTogglePathway = (
    from: string,
    to: string,
    status: 'OPEN' | 'BLOCKED'
  ) => {
    const res =
      status === 'OPEN'
        ? engine.blockPathway(from, to)
        : engine.reopenPathway(from, to);
    onAction(res);
    if (routeResult) {
      setRouteResult(engine.findShortestRoute(routeFrom, routeTo));
    }
  };

  const handleAddLocation = (e: React.FormEvent) => {
    e.preventDefault();
    const res = engine.addLocation(newLocId, newLocName, newLocType);
    onAction(res);
    if (res.ok) {
      setNewLocId('');
      setNewLocName('');
    }
  };

  const handleAddPathway = (e: React.FormEvent) => {
    e.preventDefault();
    const dist = Number.parseInt(edgeDist, 10);
    const res = engine.addPathway(edgeA, edgeB, dist, edgeStatus);
    onAction(res);
  };

  const selectedLocation = snapshot.locations.find(
    (l) => l.id === selectedLocId
  );
  const selectedEdges = snapshot.pathways.filter(
    (p) => p.from === selectedLocId || p.to === selectedLocId
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <div className="xl:col-span-2">
          <WarehouseMap
            locations={snapshot.locations}
            pathways={snapshot.pathways}
            robots={snapshot.robots}
            isDark={isDark}
            highlightedRoute={routeResult}
            selectedLocationId={selectedLocId}
            onSelectLocation={setSelectedLocId}
            onTogglePathway={handleTogglePathway}
          />
        </div>

        <div className="space-y-6">
          {/* Route & Connectivity Inspector */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Shortest Route &amp; BFS Connectivity
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Deterministic Dijkstra (distance, fewest hops, smallest node ID).
            </p>
            <form onSubmit={handleFindRoute} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Start
                  </label>
                  <select
                    value={routeFrom}
                    onChange={(e) => setRouteFrom(e.target.value)}
                    className={`${INPUT_CLASS} font-mono`}
                  >
                    {snapshot.locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.id} — {l.type}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Destination
                  </label>
                  <select
                    value={routeTo}
                    onChange={(e) => setRouteTo(e.target.value)}
                    className={`${INPUT_CLASS} font-mono`}
                  >
                    {snapshot.locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.id} — {l.type}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Find Shortest Route
                </button>
                <button
                  type="button"
                  onClick={handleCheckBfs}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Check BFS
                </button>
                {routeResult && (
                  <button
                    type="button"
                    onClick={() => setRouteResult(null)}
                    className="px-2.5 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </form>

            {routeResult && (
              <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs">
                {routeResult.found ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                      <span>Shortest Distance</span>
                      <span className="font-mono font-semibold text-blue-700 dark:text-blue-400 tabular-nums">
                        {routeResult.totalDistance} m ({routeResult.path.length} stops)
                      </span>
                    </div>
                    <div className="font-mono text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-2">
                      {routeResult.path.join(' -> ')}
                    </div>
                  </div>
                ) : (
                  <p className="text-red-700 dark:text-red-400 font-medium">
                    No open route exists between {routeFrom} and {routeTo}.
                  </p>
                )}
              </div>
            )}

            {bfsResult && (
              <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200 font-medium">
                {bfsResult}
              </div>
            )}
          </div>

          {/* Selected Location Details */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Location Inspector
            </h3>
            {selectedLocation ? (
              <div className="mt-3 space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-base font-semibold text-slate-900 dark:text-white">
                    {selectedLocation.id}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedLocation.type}
                  </span>
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-300">
                  {selectedLocation.name}
                </p>
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                    Connected Corridors ({selectedEdges.length})
                  </div>
                  {selectedEdges.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      No pathways connected.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {selectedEdges.map((edge) => {
                        const neighbor =
                          edge.from === selectedLocation.id ? edge.to : edge.from;
                        return (
                          <div
                            key={`${edge.from}-${edge.to}`}
                            className="py-1.5 flex items-center justify-between text-xs"
                          >
                            <span className="font-mono text-slate-800 dark:text-slate-200">
                              {neighbor}{' '}
                              <span className="text-slate-400 dark:text-slate-500 tabular-nums">
                                ({edge.distance}m)
                              </span>
                            </span>
                            <div className="flex items-center gap-2">
                              <span
                                className={
                                  edge.status === 'OPEN'
                                    ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                    : 'text-red-700 dark:text-red-400 font-medium'
                                }
                              >
                                {edge.status}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleTogglePathway(
                                    edge.from,
                                    edge.to,
                                    edge.status
                                  )
                                }
                                className="text-blue-700 dark:text-blue-400 hover:underline font-medium cursor-pointer"
                              >
                                {edge.status === 'OPEN' ? 'Block' : 'Reopen'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                Select a node on the map to inspect its connections.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Pathways Table + Add Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              All Warehouse Pathways
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {snapshot.pathways.length} corridors ·{' '}
              {snapshot.pathways.filter((p) => p.status === 'BLOCKED').length} blocked
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4">Corridor</th>
                  <th className="py-2.5 px-4 text-right">Distance</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {snapshot.pathways.map((edge) => (
                  <tr
                    key={`${edge.from}-${edge.to}`}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 px-4 font-mono text-slate-900 dark:text-slate-100">
                      {edge.from} &harr; {edge.to}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {edge.distance} m
                    </td>
                    <td className="py-2.5 px-4 text-xs font-medium">
                      <span
                        className={
                          edge.status === 'OPEN'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-700 dark:text-red-400'
                        }
                      >
                        {edge.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <div className="inline-flex items-center gap-3 text-xs font-medium">
                        <button
                          type="button"
                          onClick={() =>
                            handleTogglePathway(edge.from, edge.to, edge.status)
                          }
                          className="text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          {edge.status === 'OPEN' ? 'Block' : 'Reopen'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onAction(engine.removePathway(edge.from, edge.to))
                          }
                          className="text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Add Location & Pathway Forms */}
        <div className="space-y-6">
          <form
            onSubmit={handleAddLocation}
            className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Add Warehouse Location
            </h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Location ID
              </label>
              <input
                type="text"
                required
                placeholder="e.g. R07"
                value={newLocId}
                onChange={(e) => setNewLocId(e.target.value)}
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Name
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Cold Storage Rack"
                value={newLocName}
                onChange={(e) => setNewLocName(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Type
              </label>
              <select
                value={newLocType}
                onChange={(e) => setNewLocType(e.target.value as LocationType)}
                className={INPUT_CLASS}
              >
                <option value="RACK">RACK</option>
                <option value="PACKING">PACKING</option>
                <option value="CHARGING">CHARGING</option>
              </select>
            </div>
            <button
              type="submit"
              className="w-full py-2 px-4 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 rounded-lg transition-colors cursor-pointer"
            >
              Add Location
            </button>
          </form>

          <form
            onSubmit={handleAddPathway}
            className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Add Bidirectional Pathway
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  From
                </label>
                <select
                  value={edgeA}
                  onChange={(e) => setEdgeA(e.target.value)}
                  className={`${INPUT_CLASS} font-mono`}
                >
                  {snapshot.locations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.id}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  To
                </label>
                <select
                  value={edgeB}
                  onChange={(e) => setEdgeB(e.target.value)}
                  className={`${INPUT_CLASS} font-mono`}
                >
                  {snapshot.locations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.id}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Distance (m)
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={edgeDist}
                  onChange={(e) => setEdgeDist(e.target.value)}
                  className={`${INPUT_CLASS} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Initial Status
                </label>
                <select
                  value={edgeStatus}
                  onChange={(e) => setEdgeStatus(e.target.value as PathStatus)}
                  className={INPUT_CLASS}
                >
                  <option value="OPEN">OPEN</option>
                  <option value="BLOCKED">BLOCKED</option>
                </select>
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-2 px-4 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 rounded-lg transition-colors cursor-pointer"
            >
              Add Pathway
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
