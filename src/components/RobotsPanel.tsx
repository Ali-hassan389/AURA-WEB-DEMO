import React, { useState } from 'react';
import {
  ActionFeedback,
  CONSTANTS,
  RobotStatus,
  RobotType,
  WarehouseSnapshot,
  getBatteryRate,
} from '../engine/types';
import { WarehouseEngine } from '../engine/warehouseEngine';

interface RobotsPanelProps {
  snapshot: WarehouseSnapshot;
  engine: WarehouseEngine;
  onAction: (feedback: ActionFeedback) => void;
}

const STATUS_STYLE: Record<RobotStatus, string> = {
  AVAILABLE: 'text-emerald-700 dark:text-emerald-400',
  ASSIGNED: 'text-blue-700 dark:text-blue-400',
  WAITING_FOR_CHARGING: 'text-amber-700 dark:text-amber-400',
  CHARGING: 'text-sky-700 dark:text-sky-400',
  UNAVAILABLE: 'text-slate-500 dark:text-slate-400',
};

const FIELD_CLASS =
  'w-full h-9 px-2.5 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600';

export const RobotsPanel: React.FC<RobotsPanelProps> = ({
  snapshot,
  engine,
  onAction,
}) => {
  const [filterAvailable, setFilterAvailable] = useState(false);
  const [batteryDrafts, setBatteryDrafts] = useState<Record<string, string>>({});

  const [robotId, setRobotId] = useState('RB05');
  const [robotType, setRobotType] = useState<RobotType>('CARRIER');
  const [locationId, setLocationId] = useState(
    snapshot.locations[0]?.id ?? 'W01'
  );
  const [battery, setBattery] = useState('92');
  const [capacity, setCapacity] = useState('24');

  const visibleRobots = filterAvailable
    ? snapshot.robots.filter((r) => r.status === 'AVAILABLE')
    : snapshot.robots;

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    const res = engine.registerRobot(
      robotId,
      robotType,
      locationId,
      Number.parseFloat(battery),
      Number.parseFloat(capacity)
    );
    onAction(res);
    if (res.ok) {
      const nextNum = snapshot.robots.length + 2;
      setRobotId(`RB${String(nextNum).padStart(2, '0')}`);
    }
  };

  const handleTypeChange = (type: RobotType) => {
    setRobotType(type);
    if (type === 'PICKER') setCapacity('12');
    else if (type === 'CARRIER') setCapacity('24');
    else setCapacity('50');
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        {/* Fleet Table */}
        <div className="xl:col-span-2 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="p-4 sm:px-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Robot Fleet ({visibleRobots.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Picker (&le;15 kg, 0.20/m) · Carrier (15–30 kg, 0.25/m) · Heavy-duty (&le;60 kg, 0.35/m)
              </p>
            </div>
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setFilterAvailable(false)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  !filterAvailable
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                All Fleet
              </button>
              <button
                type="button"
                onClick={() => setFilterAvailable(true)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  filterAvailable
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Available Only
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4">Robot</th>
                  <th className="py-2.5 px-4">Location</th>
                  <th className="py-2.5 px-4 text-right">Capacity</th>
                  <th className="py-2.5 px-4">Battery</th>
                  <th className="py-2.5 px-4">Status &amp; Task</th>
                  <th className="py-2.5 px-4 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {visibleRobots.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                    >
                      No robots match the current view.
                    </td>
                  </tr>
                ) : (
                  visibleRobots.map((robot) => {
                    const lowBatt = robot.battery < CONSTANTS.LOW_BATTERY_LIMIT;
                    const draft =
                      batteryDrafts[robot.robotId] ?? robot.battery.toFixed(0);
                    return (
                      <tr
                        key={robot.robotId}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3 px-4">
                          <div className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                            {robot.robotId}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {robot.type} · {getBatteryRate(robot.type).toFixed(2)}%/m
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-800 dark:text-slate-200">
                          {robot.locationId}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                          {robot.maxCapacity.toFixed(1)} kg
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <div className="w-20 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  lowBatt
                                    ? 'bg-red-500'
                                    : robot.battery < 45
                                      ? 'bg-amber-500'
                                      : 'bg-emerald-600 dark:bg-emerald-500'
                                }`}
                                style={{
                                  width: `${Math.min(100, Math.max(0, robot.battery))}%`,
                                }}
                              />
                            </div>
                            <span
                              className={`font-mono text-xs tabular-nums font-medium ${
                                lowBatt
                                  ? 'text-red-700 dark:text-red-400'
                                  : 'text-slate-800 dark:text-slate-200'
                              }`}
                            >
                              {robot.battery.toFixed(1)}%
                            </span>
                          </div>
                          {lowBatt && (
                            <div className="text-[11px] text-red-700 dark:text-red-400 font-medium mt-0.5">
                              Needs charging
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <div className={`font-semibold ${STATUS_STYLE[robot.status]}`}>
                            {robot.status.replace(/_/g, ' ')}
                          </div>
                          {robot.assignedTask && (
                            <div className="font-mono text-slate-600 dark:text-slate-400 mt-0.5">
                              Order {robot.assignedTask}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-2">
                            <input
                              type="number"
                              min="0"
                              max="100"
                              value={draft}
                              onChange={(e) =>
                                setBatteryDrafts((prev) => ({
                                  ...prev,
                                  [robot.robotId]: e.target.value,
                                }))
                              }
                              aria-label={`Battery for ${robot.robotId}`}
                              className="w-16 h-7 px-2 text-xs font-mono tabular-nums bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-md"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                onAction(
                                  engine.updateRobotBattery(
                                    robot.robotId,
                                    Number.parseFloat(draft)
                                  )
                                )
                              }
                              className="px-2 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md cursor-pointer whitespace-nowrap"
                            >
                              Set %
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onAction(
                                  engine.toggleRobotMaintenance(robot.robotId)
                                )
                              }
                              className="px-2.5 py-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
                            >
                              {robot.status === 'UNAVAILABLE'
                                ? 'End Maintenance'
                                : 'Maintenance'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Register Robot Form */}
        <form
          onSubmit={handleRegister}
          className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
        >
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Register New Robot
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Capacity is validated strictly against class specifications.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Robot ID
              </label>
              <input
                type="text"
                required
                value={robotId}
                onChange={(e) => setRobotId(e.target.value)}
                className={`${FIELD_CLASS} font-mono`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Class
              </label>
              <select
                value={robotType}
                onChange={(e) => handleTypeChange(e.target.value as RobotType)}
                className={FIELD_CLASS}
              >
                <option value="PICKER">PICKER (&le;15 kg)</option>
                <option value="CARRIER">CARRIER (15–30 kg)</option>
                <option value="HEAVY">HEAVY (&le;60 kg)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Starting Location
            </label>
            <select
              value={locationId}
              onChange={(e) => setLocationId(e.target.value)}
              className={`${FIELD_CLASS} font-mono`}
            >
              {snapshot.locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.id} — {l.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Battery (0–100%)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                required
                value={battery}
                onChange={(e) => setBattery(e.target.value)}
                className={`${FIELD_CLASS} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Capacity (kg)
              </label>
              <input
                type="number"
                min="0.1"
                max="60"
                step="0.5"
                required
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className={`${FIELD_CLASS} font-mono tabular-nums`}
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-2 px-4 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 rounded-lg transition-colors cursor-pointer"
          >
            Register Robot
          </button>
        </form>
      </div>
    </div>
  );
};
