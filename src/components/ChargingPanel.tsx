import React, { useState } from 'react';
import { ActionFeedback, CONSTANTS, WarehouseSnapshot } from '../engine/types';
import { WarehouseEngine } from '../engine/warehouseEngine';

interface ChargingPanelProps {
  snapshot: WarehouseSnapshot;
  engine: WarehouseEngine;
  onAction: (feedback: ActionFeedback) => void;
}

const FIELD_CLASS =
  'w-full h-9 px-2.5 text-xs font-mono bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600';

export const ChargingPanel: React.FC<ChargingPanelProps> = ({
  snapshot,
  engine,
  onAction,
}) => {
  const [selectedRobotId, setSelectedRobotId] = useState(
    snapshot.robots[0]?.robotId ?? ''
  );
  const [batteryLevel, setBatteryLevel] = useState('15');

  const lowBatteryRobots = snapshot.robots.filter(
    (r) =>
      r.battery < CONSTANTS.LOW_BATTERY_LIMIT &&
      (r.status === 'AVAILABLE' || r.status === 'WAITING_FOR_CHARGING')
  );

  const unavailableRobots = snapshot.robots.filter(
    (r) => r.status === 'UNAVAILABLE'
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        {/* Charging Stations & Slots */}
        <div className="xl:col-span-2 space-y-6">
          {snapshot.chargingStations.map((station) => {
            const freeSlots = station.totalSlots - station.occupiedBy.length;
            return (
              <div
                key={station.stationId}
                className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
              >
                <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Station {station.stationId} · Location {station.locationId}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      {station.occupiedBy.length} of {station.totalSlots} slots occupied ·{' '}
                      {freeSlots} free
                    </p>
                  </div>
                </div>

                <div className="p-5 space-y-5">
                  <div>
                    <div className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
                      Charging Bays
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {Array.from({ length: station.totalSlots }).map((_, idx) => {
                        const occupantId = station.occupiedBy[idx];
                        const occupant = occupantId
                          ? snapshot.robots.find((r) => r.robotId === occupantId)
                          : null;

                        return (
                          <div
                            key={idx}
                            className={`border rounded-lg p-3.5 flex items-center justify-between gap-3 ${
                              occupant
                                ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/30'
                                : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50'
                            }`}
                          >
                            <div className="text-xs">
                              <div className="font-mono font-semibold text-slate-900 dark:text-white">
                                Slot {idx + 1}: {occupant ? occupant.robotId : 'Empty'}
                              </div>
                              {occupant ? (
                                <div className="text-slate-600 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                                  {occupant.type} · {occupant.battery.toFixed(1)}% &rarr; 100%
                                </div>
                              ) : (
                                <div className="text-slate-400 dark:text-slate-500 mt-0.5">
                                  Ready for docking
                                </div>
                              )}
                            </div>
                            {occupant && (
                              <button
                                type="button"
                                onClick={() =>
                                  onAction(
                                    engine.completeCharging(
                                      station.stationId,
                                      occupant.robotId
                                    )
                                  )
                                }
                                className="px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                Complete Charge
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* FIFO Waiting Queue */}
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                    <div className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
                      FIFO Waiting Queue ({station.waitingQueue.length})
                    </div>
                    {station.waitingQueue.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        No robots waiting in queue. When a charging slot frees up, the front robot docks automatically.
                      </p>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        {station.waitingQueue.map((rid, idx) => (
                          <div
                            key={rid}
                            className="flex items-center gap-2 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 rounded-lg px-3 py-1.5 text-xs"
                          >
                            <span className="font-mono text-amber-700 dark:text-amber-400 tabular-nums">
                              #{idx + 1}
                            </span>
                            <span className="font-mono font-semibold text-slate-900 dark:text-white">
                              {rid}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onAction(engine.removeFromChargingQueue(rid))
                              }
                              className="text-red-700 dark:text-red-400 hover:underline font-medium cursor-pointer ml-1"
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {/* Low Battery Robots List */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="p-4 sm:px-5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Robots Below {CONSTANTS.LOW_BATTERY_LIMIT}% Battery
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Eligible robots can request docking at the nearest reachable station with sufficient travel charge.
              </p>
            </div>
            {lowBatteryRobots.length === 0 ? (
              <div className="p-5 text-xs text-slate-500 dark:text-slate-400">
                No Available or Waiting robots are currently below {CONSTANTS.LOW_BATTERY_LIMIT}% battery. Lower a robot&apos;s battery using the test panel on the right to simulate charging queues.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {lowBatteryRobots.map((robot) => (
                  <div
                    key={robot.robotId}
                    className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        {robot.robotId}
                      </span>
                      <span className="text-slate-400 dark:text-slate-600">·</span>
                      <span className="text-slate-600 dark:text-slate-400">
                        {robot.type}
                      </span>
                      <span className="text-slate-400 dark:text-slate-600">·</span>
                      <span className="font-mono text-slate-700 dark:text-slate-300">
                        Location {robot.locationId}
                      </span>
                      <span className="text-slate-400 dark:text-slate-600">·</span>
                      <span className="font-mono font-semibold text-red-700 dark:text-red-400 tabular-nums">
                        {robot.battery.toFixed(1)}%
                      </span>
                      <span className="text-slate-400 dark:text-slate-600">·</span>
                      <span className="text-slate-600 dark:text-slate-400">
                        {robot.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onAction(engine.requestCharging(robot.robotId, false))
                        }
                        className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500 rounded-lg transition-colors cursor-pointer"
                      >
                        Request Charging
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Battery & Recovery Controls */}
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Quick Battery Adjustment
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Simulate low battery (&lt;20%) to test station routing, slot limits, and FIFO waiting queues.
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Robot
              </label>
              <select
                value={selectedRobotId}
                onChange={(e) => setSelectedRobotId(e.target.value)}
                className={FIELD_CLASS}
              >
                {snapshot.robots.map((r) => (
                  <option key={r.robotId} value={r.robotId}>
                    {r.robotId} ({r.battery.toFixed(1)}% · {r.status})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                New Battery (%)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                value={batteryLevel}
                onChange={(e) => setBatteryLevel(e.target.value)}
                className={`${FIELD_CLASS} tabular-nums`}
              />
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  onAction(
                    engine.updateRobotBattery(
                      selectedRobotId,
                      Number.parseFloat(batteryLevel)
                    )
                  )
                }
                className="flex-1 py-2 px-3 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 rounded-lg transition-colors cursor-pointer"
              >
                Update Battery
              </button>
              <button
                type="button"
                onClick={() =>
                  onAction(engine.requestCharging(selectedRobotId, false))
                }
                className="flex-1 py-2 px-3 text-xs font-medium text-blue-700 dark:text-blue-400 bg-white dark:bg-slate-900 border border-blue-300 dark:border-blue-800 hover:bg-blue-50 dark:hover:bg-blue-950/50 rounded-lg transition-colors cursor-pointer"
              >
                Send to Charge
              </button>
            </div>
          </div>

          {unavailableRobots.length > 0 && (
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Unavailable Robots
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {unavailableRobots.map((r) => (
                  <div
                    key={r.robotId}
                    className="py-2 flex items-center justify-between text-xs"
                  >
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {r.robotId} ({r.battery.toFixed(1)}%)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onAction(engine.returnRobotToAvailable(r.robotId))
                      }
                      className="text-blue-700 dark:text-blue-400 font-medium hover:underline cursor-pointer"
                    >
                      Return to Available
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
