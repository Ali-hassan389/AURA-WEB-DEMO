import React from 'react';
import { ActionFeedback, WarehouseSnapshot } from '../engine/types';
import { WarehouseEngine } from '../engine/warehouseEngine';

interface ExecutionPanelProps {
  snapshot: WarehouseSnapshot;
  engine: WarehouseEngine;
  onAction: (feedback: ActionFeedback) => void;
  onNavigatePlanning: () => void;
}

export const ExecutionPanel: React.FC<ExecutionPanelProps> = ({
  snapshot,
  engine,
  onAction,
  onNavigatePlanning,
}) => {
  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
          Active Assigned Plans ({snapshot.activePlans.length})
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Execute one trip at a time. Each trip validates open pathways, robot position, battery + 10% safety reserve, capacity, and reserved stock before mutating state.
        </p>
      </div>

      {snapshot.activePlans.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-2">
          <p className="text-sm font-medium text-slate-900 dark:text-white">
            No active assigned orders
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Confirm a picking plan in Planning &amp; Reservations to assign a robot and lock inventory.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onNavigatePlanning}
              className="px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 rounded-lg transition-colors cursor-pointer"
            >
              Open Planning &amp; Reservations
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {snapshot.activePlans.map((plan) => {
            const order = snapshot.orders.find((o) => o.orderId === plan.orderId);
            const robot = snapshot.robots.find((r) => r.robotId === plan.robotId);
            const validation = engine.validateNextTrip(plan.orderId);
            const doneTrips = plan.trips.filter((t) => t.executed).length;

            return (
              <div
                key={plan.orderId}
                className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
              >
                <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono text-base font-semibold text-slate-900 dark:text-white">
                        {plan.orderId}
                      </span>
                      <span className="text-slate-400 dark:text-slate-600">·</span>
                      <span className="text-slate-700 dark:text-slate-300 font-medium">
                        {order?.customerId ?? '—'}
                      </span>
                      <span className="text-slate-400 dark:text-slate-600">·</span>
                      <span className="font-mono text-blue-700 dark:text-blue-400 font-semibold">
                        Robot {plan.robotId}
                      </span>
                      {robot && (
                        <>
                          <span className="text-slate-400 dark:text-slate-600">·</span>
                          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                            At {robot.locationId} ({robot.battery.toFixed(1)}% battery)
                          </span>
                        </>
                      )}
                      <span className="text-slate-400 dark:text-slate-600">·</span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        Trips {doneTrips}/{plan.tripCount}
                      </span>
                    </div>
                    {!validation.valid && (
                      <p className="text-xs font-medium text-red-700 dark:text-red-400">
                        Pre-check blocked: {validation.reason}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onAction(engine.executeNextTrip(plan.orderId))
                      }
                      className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Execute Next Trip
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onAction(engine.recalculatePlanRoutes(plan.orderId))
                      }
                      className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Recalculate Route
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onAction(engine.cancelAssignment(plan.orderId))
                      }
                      className="px-3.5 py-2 text-xs font-medium text-red-700 dark:text-red-400 bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/70 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Cancel Assignment
                    </button>
                  </div>
                </div>

                <div className="p-5 space-y-3">
                  {plan.trips.map((trip) => (
                    <div
                      key={trip.tripNumber}
                      className={`border rounded-lg p-4 space-y-2 ${
                        trip.executed
                          ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/30'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            Trip {trip.tripNumber}
                          </span>
                          <span className="font-mono text-slate-600 dark:text-slate-400">
                            {trip.startLocationId} &rarr; {trip.packingStationId}
                          </span>
                          <span
                            className={`font-semibold ${
                              trip.executed
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {trip.executed ? 'EXECUTED' : 'PENDING'}
                          </span>
                        </div>
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          {trip.totalWeight.toFixed(2)} kg · {trip.totalDistance} m ·{' '}
                          {trip.totalBattery.toFixed(1)}% battery
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                        {trip.stops.map((stop, idx) => (
                          <div
                            key={`${stop.rackId}-${stop.productId}-${idx}`}
                            className="flex items-center justify-between text-xs bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-md px-3 py-1.5"
                          >
                            <span className="font-mono text-slate-800 dark:text-slate-200">
                              {stop.rackId} ({stop.rackLocationId}) · {stop.quantity} &times;{' '}
                              {stop.productId}
                            </span>
                            <span
                              className={`text-[11px] font-medium ${
                                stop.collected
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {stop.collected ? 'Collected' : 'Waiting'}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="pt-1 space-y-0.5 text-xs font-mono text-slate-500 dark:text-slate-400">
                        {trip.legs.map((leg, i) => (
                          <div key={i} className="flex items-center justify-between">
                            <span>{leg.route.path.join(' -> ')}</span>
                            <span className="tabular-nums">
                              {leg.distance}m ({leg.battery.toFixed(2)}%)
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
