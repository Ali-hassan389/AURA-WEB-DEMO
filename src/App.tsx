import React, { useMemo, useRef, useState } from 'react';
import {
  BatteryCharging,
  Boxes,
  ClipboardList,
  Compass,
  Menu,
  Play,
  RotateCcw,
  Route,
  Undo2,
  X,
  Bot,
} from 'lucide-react';
import { ActionFeedback } from './engine/types';
import { WarehouseEngine } from './engine/warehouseEngine';
import { LayoutPanel } from './components/LayoutPanel';
import { InventoryPanel } from './components/InventoryPanel';
import { OrdersPanel } from './components/OrdersPanel';
import { RobotsPanel } from './components/RobotsPanel';
import { PlanningPanel } from './components/PlanningPanel';
import { ExecutionPanel } from './components/ExecutionPanel';
import { ChargingPanel } from './components/ChargingPanel';
import { UndoPanel } from './components/UndoPanel';

type ModuleKey =
  | 'layout'
  | 'inventory'
  | 'orders'
  | 'robots'
  | 'planning'
  | 'execution'
  | 'charging'
  | 'undo';

interface NavItem {
  key: ModuleKey;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { key: 'layout', label: 'Layout & Pathways', shortLabel: 'Layout', icon: Route },
  { key: 'inventory', label: 'Inventory (AVL)', shortLabel: 'Inventory', icon: Boxes },
  { key: 'orders', label: 'Order Management', shortLabel: 'Orders', icon: ClipboardList },
  { key: 'robots', label: 'Robot Fleet', shortLabel: 'Robots', icon: Bot },
  { key: 'planning', label: 'Planning & Reservations', shortLabel: 'Planning', icon: Compass },
  { key: 'execution', label: 'Execute Orders', shortLabel: 'Execution', icon: Play },
  { key: 'charging', label: 'Charging Operations', shortLabel: 'Charging', icon: BatteryCharging },
  { key: 'undo', label: 'Undo History', shortLabel: 'Undo', icon: Undo2 },
];

export default function App() {
  const engineRef = useRef<WarehouseEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new WarehouseEngine();
  }
  const engine = engineRef.current;

  const [revision, setRevision] = useState(0);
  const [activeModule, setActiveModule] = useState<ModuleKey>('layout');
  const [planTargetOrderId, setPlanTargetOrderId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<ActionFeedback | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const snapshot = useMemo(() => {
    void revision;
    return engine.getSnapshot();
  }, [engine, revision]);

  const handleAction = (res: ActionFeedback) => {
    setFeedback(res);
    setRevision((r) => r + 1);
  };

  const handleReset = () => {
    const res = engine.reset();
    setPlanTargetOrderId(null);
    handleAction(res);
  };

  const handlePlanSpecificOrder = (orderId: string) => {
    setPlanTargetOrderId(orderId);
    setActiveModule('planning');
  };

  const currentNav = NAV_ITEMS.find((n) => n.key === activeModule) ?? NAV_ITEMS[0];

  const metrics = useMemo(() => {
    const availableRobots = snapshot.robots.filter(
      (r) => r.status === 'AVAILABLE'
    ).length;
    const totalUnits = snapshot.products.reduce(
      (sum, p) => sum + p.racks.reduce((rs, r) => rs + r.totalQty, 0),
      0
    );
    const reservedUnits = snapshot.products.reduce(
      (sum, p) => sum + p.racks.reduce((rs, r) => rs + r.reservedQty, 0),
      0
    );
    const completedOrders = snapshot.orders.filter(
      (o) => o.status === 'COMPLETED'
    ).length;
    return {
      pendingQueue: snapshot.pendingQueueIds.length,
      activePlans: snapshot.activePlans.length,
      availableRobots,
      totalRobots: snapshot.robots.length,
      totalUnits,
      reservedUnits,
      completedOrders,
      totalOrders: snapshot.orders.length,
    };
  }, [snapshot]);

  const getBadgeCount = (key: ModuleKey): number | null => {
    if (key === 'orders') return snapshot.pendingQueueIds.length || null;
    if (key === 'execution') return snapshot.activePlans.length || null;
    if (key === 'undo') return snapshot.undoHistory.length || null;
    return null;
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-20">
        <div className="h-14 px-5 flex items-center border-b border-slate-200">
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            AURA Warehouse
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Warehouse modules">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeModule === item.key;
            const count = getBadgeCount(item.key);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveModule(item.key)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-md text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {count !== null && (
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      isActive ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 text-xs text-slate-500 space-y-1">
          <div className="font-medium text-slate-700">
            Pakistan Grocery Dataset
          </div>
          <div className="tabular-nums">
            {snapshot.locations.length} nodes · {snapshot.pathways.length} pathways ·{' '}
            {snapshot.products.length} SKUs
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white h-full flex flex-col border-r border-slate-200 z-50">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200">
              <span className="text-base font-bold tracking-tight text-slate-900">
                AURA Warehouse
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation"
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeModule === item.key;
                const count = getBadgeCount(item.key);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setActiveModule(item.key);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-md text-sm font-medium transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {count !== null && (
                      <span className="font-mono text-xs tabular-nums">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb on left, 1 primary action on right */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-10">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-500 whitespace-nowrap shrink-0">
                AURA
              </span>
              <span className="text-slate-300">/</span>
              <h1 className="font-semibold text-slate-900 truncate">
                {currentNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Dataset
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto space-y-6">
          {/* Action Feedback Banner */}
          {feedback && (
            <div
              role="status"
              className={`px-4 py-3 rounded-lg border text-xs font-medium flex items-center justify-between gap-4 ${
                feedback.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              <span>{feedback.message}</span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                aria-label="Dismiss message"
                className="p-0.5 hover:opacity-70 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-lg px-4 py-3.5">
              <div className="text-xs text-slate-500">Pending Order Queue</div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                  {metrics.pendingQueue}
                </span>
                <span className="text-xs text-slate-500 tabular-nums">
                  {metrics.completedOrders}/{metrics.totalOrders} completed
                </span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg px-4 py-3.5">
              <div className="text-xs text-slate-500">Active Assigned Plans</div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="font-mono text-2xl font-semibold text-blue-700 tabular-nums">
                  {metrics.activePlans}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveModule('execution')}
                  className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
                >
                  Inspect
                </button>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg px-4 py-3.5">
              <div className="text-xs text-slate-500">Available Robots</div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
                  {metrics.availableRobots}
                </span>
                <span className="text-xs text-slate-500 tabular-nums">
                  of {metrics.totalRobots} registered
                </span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg px-4 py-3.5">
              <div className="text-xs text-slate-500">Warehouse Stock Units</div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                  {metrics.totalUnits}
                </span>
                <span className="text-xs text-slate-500 tabular-nums">
                  {metrics.reservedUnits} reserved
                </span>
              </div>
            </div>
          </div>

          {/* Active Module Viewport */}
          {activeModule === 'layout' && (
            <LayoutPanel
              snapshot={snapshot}
              engine={engine}
              onAction={handleAction}
            />
          )}
          {activeModule === 'inventory' && (
            <InventoryPanel
              snapshot={snapshot}
              engine={engine}
              onAction={handleAction}
            />
          )}
          {activeModule === 'orders' && (
            <OrdersPanel
              snapshot={snapshot}
              engine={engine}
              onAction={handleAction}
              onPlanOrder={handlePlanSpecificOrder}
            />
          )}
          {activeModule === 'robots' && (
            <RobotsPanel
              snapshot={snapshot}
              engine={engine}
              onAction={handleAction}
            />
          )}
          {activeModule === 'planning' && (
            <PlanningPanel
              snapshot={snapshot}
              engine={engine}
              initialOrderId={planTargetOrderId}
              onAction={handleAction}
              onNavigateExecution={() => setActiveModule('execution')}
            />
          )}
          {activeModule === 'execution' && (
            <ExecutionPanel
              snapshot={snapshot}
              engine={engine}
              onAction={handleAction}
              onNavigatePlanning={() => setActiveModule('planning')}
            />
          )}
          {activeModule === 'charging' && (
            <ChargingPanel
              snapshot={snapshot}
              engine={engine}
              onAction={handleAction}
            />
          )}
          {activeModule === 'undo' && (
            <UndoPanel
              snapshot={snapshot}
              engine={engine}
              onAction={handleAction}
            />
          )}
        </main>
      </div>
    </div>
  );
}
