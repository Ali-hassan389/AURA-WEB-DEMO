import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BatteryCharging,
  Bot,
  Boxes,
  ClipboardList,
  Compass,
  Menu,
  Moon,
  Play,
  RotateCcw,
  Route,
  Sun,
  Undo2,
  X,
} from 'lucide-react';
import { ActionFeedback } from './engine/types';
import { WarehouseEngine } from './engine/warehouseEngine';
import { AuraLogo } from './components/AuraLogo';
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
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { key: 'layout', label: 'Layout & Pathways', icon: Route },
  { key: 'inventory', label: 'Inventory (AVL)', icon: Boxes },
  { key: 'orders', label: 'Order Management', icon: ClipboardList },
  { key: 'robots', label: 'Robot Fleet', icon: Bot },
  { key: 'planning', label: 'Planning & Reservations', icon: Compass },
  { key: 'execution', label: 'Execute Orders', icon: Play },
  { key: 'charging', label: 'Charging Operations', icon: BatteryCharging },
  { key: 'undo', label: 'Undo History', icon: Undo2 },
];

function getInitialTheme(): 'light' | 'dark' {
  if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
    return 'dark';
  }
  return 'light';
}

export default function App() {
  const engineRef = useRef<WarehouseEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new WarehouseEngine();
  }
  const engine = engineRef.current;

  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);
  const [revision, setRevision] = useState(0);
  const [activeModule, setActiveModule] = useState<ModuleKey>('layout');
  const [planTargetOrderId, setPlanTargetOrderId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<ActionFeedback | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('aura-theme', theme);
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const isDark = theme === 'dark';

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

  const renderNavButtons = (closeMobile = false) =>
    NAV_ITEMS.map((item) => {
      const Icon = item.icon;
      const isActive = activeModule === item.key;
      const count = getBadgeCount(item.key);
      return (
        <button
          key={item.key}
          type="button"
          onClick={() => {
            setActiveModule(item.key);
            if (closeMobile) setMobileNavOpen(false);
          }}
          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
            isActive
              ? 'bg-slate-900 dark:bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <span className="flex items-center gap-2.5 truncate">
            <Icon className="w-4 h-4 shrink-0" />
            <span className="truncate">{item.label}</span>
          </span>
          {count !== null && (
            <span
              className={`font-mono text-xs tabular-nums ${
                isActive
                  ? 'text-slate-300 dark:text-blue-100'
                  : 'text-slate-400 dark:text-slate-500'
              }`}
            >
              {count}
            </span>
          )}
        </button>
      );
    });

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#0b1120] text-slate-900 dark:text-slate-100 transition-colors duration-150">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white dark:bg-[#111827] border-r border-slate-200 dark:border-slate-800 z-20">
        <div className="h-15 px-5 flex items-center gap-3 border-b border-slate-200 dark:border-slate-800">
          <AuraLogo className="w-8 h-8 shrink-0" />
          <div className="min-w-0 leading-tight">
            <div className="text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              AURA
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Robotics Simulator
            </div>
          </div>
        </div>

        <nav
          className="flex-1 px-3 py-4 space-y-1 overflow-y-auto"
          aria-label="Warehouse modules"
        >
          {renderNavButtons(false)}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 space-y-1">
          <div className="font-medium text-slate-700 dark:text-slate-200">
            Pakistan Warehouse Dataset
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
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white dark:bg-[#111827] h-full flex flex-col border-r border-slate-200 dark:border-slate-800 z-50">
            <div className="h-15 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <AuraLogo className="w-7 h-7 shrink-0" />
                <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                  AURA
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation"
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {renderNavButtons(true)}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb on left, 2 compact actions on right */}
        <header className="h-15 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-10">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                AURA
              </span>
              <span className="text-slate-300 dark:text-slate-700">/</span>
              <h1 className="font-semibold text-slate-900 dark:text-white truncate">
                {currentNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              {isDark ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  <span>Light</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-slate-600" />
                  <span>Dark</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Dataset</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto space-y-6">
          {/* Action Feedback Banner */}
          {feedback && (
            <div
              role="status"
              className={`px-4 py-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-4 ${
                feedback.ok
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-200'
                  : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800/70 text-red-900 dark:text-red-200'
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
            <button
              type="button"
              onClick={() => setActiveModule('orders')}
              className="text-left bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-xl px-4 py-4 transition-colors cursor-pointer"
            >
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Pending Order Queue
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <span className="font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
                  {metrics.pendingQueue}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {metrics.completedOrders}/{metrics.totalOrders} completed
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveModule('execution')}
              className="text-left bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-xl px-4 py-4 transition-colors cursor-pointer"
            >
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Active Assigned Plans
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <span className="font-mono text-2xl font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
                  {metrics.activePlans}
                </span>
                <span className="text-xs font-medium text-blue-600 dark:text-blue-400">
                  View execution
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveModule('robots')}
              className="text-left bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-xl px-4 py-4 transition-colors cursor-pointer"
            >
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Available Robots
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <span className="font-mono text-2xl font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {metrics.availableRobots}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  of {metrics.totalRobots} fleet
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveModule('inventory')}
              className="text-left bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-xl px-4 py-4 transition-colors cursor-pointer"
            >
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Warehouse Stock Units
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <span className="font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
                  {metrics.totalUnits}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {metrics.reservedUnits} reserved
                </span>
              </div>
            </button>
          </div>

          {/* Active Module Viewport */}
          {activeModule === 'layout' && (
            <LayoutPanel
              snapshot={snapshot}
              engine={engine}
              isDark={isDark}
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
              isDark={isDark}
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
