import React, { useMemo, useState } from 'react';
import {
  ActionFeedback,
  RouteResult,
  WarehouseSnapshot,
} from '../engine/types';
import { WarehouseEngine } from '../engine/warehouseEngine';
import { WarehouseMap } from './WarehouseMap';

interface PlanningPanelProps {
  snapshot: WarehouseSnapshot;
  engine: WarehouseEngine;
  isDark: boolean;
  initialOrderId: string | null;
  onAction: (feedback: ActionFeedback) => void;
  onNavigateExecution: () => void;
}

export const PlanningPanel: React.FC<PlanningPanelProps> = ({
  snapshot,
  engine,
  isDark,
  initialOrderId,
  onAction,
  onNavigateExecution,
}) => {
  const [selectedOrderId, setSelectedOrderId] = useState<string>(
    initialOrderId || snapshot.pendingQueueIds[0] || ''
  );
  const [allowPartial, setAllowPartial] = useState(false);

  const effectiveOrderId = snapshot.pendingQueueIds.includes(selectedOrderId)
    ? selectedOrderId
    : snapshot.pendingQueueIds[0] ?? '';

  const proposal = useMemo(() => {
    if (!effectiveOrderId) return null;
    return engine.proposePlan(effectiveOrderId, allowPartial);
  }, [engine, snapshot, effectiveOrderId, allowPartial]);

  const combinedRoute: RouteResult | null = useMemo(() => {
    if (!proposal?.plan || proposal.plan.trips.length === 0) return null;
    const path: string[] = [];
    for (const trip of proposal.plan.trips) {
      for (const leg of trip.legs) {
        if (leg.route.path.length === 0) continue;
        if (path.length === 0) {
          path.push(...leg.route.path);
        } else {
          path.push(...leg.route.path.slice(1));
        }
      }
    }
    return {
      found: path.length > 0,
      path,
      totalDistance: proposal.plan.totalDistance,
    };
  }, [proposal]);

  const handleConfirm = () => {
    if (!proposal?.plan) return;
    const res = engine.confirmPlan(proposal.plan);
    onAction(res);
    if (res.ok) {
      setAllowPartial(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Selector Bar */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Picking Plan Generator &amp; Stock Reservation
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Evaluates all available robots and ranks feasible plans by fewest trips, smallest distance, and smallest robot ID.
            </p>
          </div>
          {snapshot.pendingQueueIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Queued Order
                </label>
                <select
                  value={effectiveOrderId}
                  onChange={(e) => {
                    setSelectedOrderId(e.target.value);
                    setAllowPartial(false);
                  }}
                  className="h-9 px-3 text-xs font-mono bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {snapshot.pendingQueueIds.map((id, idx) => (
                    <option key={id} value={id}>
                      #{idx + 1} · {id}
                    </option>
                  ))}
                </select>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowPartial}
                  onChange={(e) => setAllowPartial(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-700 accent-blue-600"
                />
                Allow partial stock
              </label>
            </div>
          )}
        </div>
      </div>

      {snapshot.pendingQueueIds.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-2">
          <p className="text-sm font-medium text-slate-900 dark:text-white">
            No pending orders in queue
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            All queued orders have been planned or completed.{' '}
            {snapshot.activePlans.length > 0
              ? `You have ${snapshot.activePlans.length} active assigned plan(s) ready for execution.`
              : 'Create a new order in Order Management to generate a picking plan.'}
          </p>
          {snapshot.activePlans.length > 0 && (
            <div className="pt-2">
              <button
                type="button"
                onClick={onNavigateExecution}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500 rounded-lg transition-colors cursor-pointer"
              >
                Go to Execute Assigned Orders
              </button>
            </div>
          )}
        </div>
      ) : proposal ? (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
          {/* Plan Details & Confirmation */}
          <div className="xl:col-span-2 space-y-6">
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono text-base font-semibold text-slate-900 dark:text-white">
                      {proposal.order.orderId}
                    </span>
                    <span>·</span>
                    <span>{proposal.order.customerId}</span>
                    {!proposal.hasFullStock && (
                      <>
                        <span>·</span>
                        <span className="text-amber-700 dark:text-amber-400 font-medium">
                          Partial Stock Available
                        </span>
                      </>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                    {proposal.message}
                  </p>
                </div>

                {proposal.plan && (
                  <button
                    type="button"
                    onClick={handleConfirm}
                    className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Confirm Plan &amp; Reserve Stock
                  </button>
                )}
              </div>

              {!proposal.hasFullStock && !allowPartial && (
                <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
                  <span>
                    Current rack inventory cannot satisfy 100% of remaining order quantities.
                  </span>
                  <button
                    type="button"
                    onClick={() => setAllowPartial(true)}
                    className="px-3 py-1.5 bg-amber-700 text-white font-medium rounded-md hover:bg-amber-800 cursor-pointer"
                  >
                    Enable Partial Plan
                  </button>
                </div>
              )}

              {proposal.plan && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-2 border-b border-slate-100 dark:border-slate-800">
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Selected Robot
                      </div>
                      <div className="font-mono text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                        {proposal.plan.robotId}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Trips
                      </div>
                      <div className="font-mono text-base font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
                        {proposal.plan.tripCount}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Total Distance
                      </div>
                      <div className="font-mono text-base font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
                        {proposal.plan.totalDistance} m
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Est. Battery
                      </div>
                      <div className="font-mono text-base font-semibold text-blue-700 dark:text-blue-400 tabular-nums mt-0.5">
                        {proposal.plan.totalBattery.toFixed(1)}%
                      </div>
                    </div>
                  </div>

                  {/* Trips breakdown */}
                  <div className="space-y-4">
                    {proposal.plan.trips.map((trip) => (
                      <div
                        key={trip.tripNumber}
                        className="border border-slate-200 dark:border-slate-800 rounded-lg p-4 bg-slate-50/50 dark:bg-slate-900/50 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            Trip {trip.tripNumber}:{' '}
                            <span className="font-mono">
                              {trip.startLocationId} &rarr; {trip.packingStationId}
                            </span>
                          </span>
                          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                            {trip.totalWeight.toFixed(2)} kg · {trip.totalDistance} m ·{' '}
                            {trip.totalBattery.toFixed(1)}% battery
                          </span>
                        </div>

                        <div className="space-y-1">
                          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Collection Stops
                          </div>
                          {trip.stops.map((stop, idx) => (
                            <div
                              key={`${stop.rackId}-${stop.productId}-${idx}`}
                              className="flex flex-wrap items-center justify-between text-xs bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-md px-3 py-1.5"
                            >
                              <span className="font-mono text-slate-900 dark:text-slate-100">
                                {stop.rackId} ({stop.rackLocationId}) — collect{' '}
                                <strong>{stop.quantity}</strong> &times; {stop.productId}
                              </span>
                              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                {(stop.quantity * stop.unitWeight).toFixed(2)} kg
                              </span>
                            </div>
                          ))}
                        </div>

                        <div className="space-y-1">
                          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Route Legs
                          </div>
                          {trip.legs.map((leg, idx) => (
                            <div
                              key={idx}
                              className="flex flex-wrap items-center justify-between text-xs text-slate-600 dark:text-slate-400 font-mono"
                            >
                              <span>{leg.route.path.join(' -> ')}</span>
                              <span className="tabular-nums">
                                {leg.distance}m · load {leg.carriedWeight.toFixed(2)}kg ·{' '}
                                {leg.battery.toFixed(2)}%
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {combinedRoute && (
              <WarehouseMap
                locations={snapshot.locations}
                pathways={snapshot.pathways}
                robots={snapshot.robots}
                isDark={isDark}
                highlightedRoute={combinedRoute}
                compact
              />
            )}
          </div>

          {/* Robot Comparison Ranking */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="p-4 sm:px-5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Fleet Eligibility &amp; Ranking
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Deterministic comparison across all registered robots.
              </p>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {proposal.evaluations.length === 0 ? (
                <div className="p-5 text-xs text-slate-500 dark:text-slate-400">
                  Enable partial fulfillment or replenish stock to evaluate robots.
                </div>
              ) : (
                proposal.evaluations.map((ev) => {
                  const isWinner = ev.robotId === proposal.selectedRobotId;
                  return (
                    <div
                      key={ev.robotId}
                      className={`p-4 text-xs space-y-1 ${
                        isWinner ? 'bg-blue-50/70 dark:bg-blue-950/40' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-semibold text-slate-900 dark:text-white">
                          {ev.robotId}{' '}
                          <span className="font-sans font-normal text-slate-500 dark:text-slate-400">
                            · {ev.type}
                          </span>
                        </span>
                        {isWinner ? (
                          <span className="text-blue-700 dark:text-blue-400 font-semibold">
                            Selected
                          </span>
                        ) : ev.feasible ? (
                          <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                            Feasible
                          </span>
                        ) : (
                          <span className="text-slate-500 dark:text-slate-400">
                            Ineligible
                          </span>
                        )}
                      </div>
                      {ev.feasible ? (
                        <div className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          {ev.tripCount} trip(s) · {ev.totalDistance} m ·{' '}
                          {ev.totalBattery?.toFixed(1)}% battery
                        </div>
                      ) : (
                        <div className="text-slate-500 dark:text-slate-400">
                          {ev.reason}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
