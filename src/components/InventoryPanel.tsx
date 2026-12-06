import React, { useMemo, useState } from 'react';
import {
  ActionFeedback,
  AllocationResult,
  WarehouseSnapshot,
} from '../engine/types';
import { WarehouseEngine } from '../engine/warehouseEngine';

interface InventoryPanelProps {
  snapshot: WarehouseSnapshot;
  engine: WarehouseEngine;
  onAction: (feedback: ActionFeedback) => void;
}

const FIELD_CLASS =
  'w-full h-9 px-2.5 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600';

export const InventoryPanel: React.FC<InventoryPanelProps> = ({
  snapshot,
  engine,
  onAction,
}) => {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'low' | 'reserved'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(
    snapshot.products[0]?.productId ?? null
  );

  const [qtyEdits, setQtyEdits] = useState<Record<string, string>>({});

  const [newProdId, setNewProdId] = useState('');
  const [newProdName, setNewProdName] = useState('');
  const [newProdWeight, setNewProdWeight] = useState('0.50');
  const [newProdReorder, setNewProdReorder] = useState('20');

  const [entryProdId, setEntryProdId] = useState(
    snapshot.products[0]?.productId ?? 'DAIRY01'
  );
  const [entryRackId, setEntryRackId] = useState(
    snapshot.racks[0]?.rackId ?? 'RK01'
  );
  const [entryQty, setEntryQty] = useState('40');

  const [allocProdId, setAllocProdId] = useState(
    snapshot.products[0]?.productId ?? 'DAIRY01'
  );
  const [allocQty, setAllocQty] = useState('140');
  const [allocRefLoc, setAllocRefLoc] = useState('R01');
  const [allocResult, setAllocResult] = useState<AllocationResult | null>(null);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.products.filter((p) => {
      const total = p.racks.reduce((s, r) => s + r.totalQty, 0);
      const reserved = p.racks.reduce((s, r) => s + r.reservedQty, 0);
      if (filterMode === 'low' && total > p.reorderLevel) return false;
      if (filterMode === 'reserved' && reserved === 0) return false;
      if (!q) return true;
      return (
        p.productId.toLowerCase().includes(q) ||
        p.productName.toLowerCase().includes(q)
      );
    });
  }, [snapshot.products, search, filterMode]);

  const rackLocMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const r of snapshot.racks) m.set(r.rackId, r.locationId);
    return m;
  }, [snapshot.racks]);

  const handleInsertProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const res = engine.insertProduct(
      newProdId,
      newProdName,
      Number.parseFloat(newProdWeight),
      Number.parseInt(newProdReorder, 10)
    );
    onAction(res);
    if (res.ok) {
      setNewProdId('');
      setNewProdName('');
    }
  };

  const handleAddRackEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const res = engine.addRackEntry(
      entryProdId,
      entryRackId,
      Number.parseInt(entryQty, 10)
    );
    onAction(res);
  };

  const handleUpdateQty = (productId: string, rackId: string, currentQty: number) => {
    const key = `${productId}::${rackId}`;
    const raw = qtyEdits[key] ?? String(currentQty);
    const parsed = Number.parseInt(raw, 10);
    const res = engine.setRackQuantity(productId, rackId, parsed, true);
    onAction(res);
  };

  const handleTestAllocation = (e: React.FormEvent) => {
    e.preventDefault();
    const res = engine.allocateStock(
      allocProdId,
      Number.parseInt(allocQty, 10),
      allocRefLoc
    );
    setAllocResult(res);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        {/* AVL Catalog Table */}
        <div className="xl:col-span-2 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="p-4 sm:px-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                AVL Product Inventory
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {snapshot.products.length} products sorted in-order · AVL tree height{' '}
                {engine.getAvlHeight()}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                placeholder="Search ID or name..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-8 px-3 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 w-44"
              />
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-lg">
                {(['all', 'low', 'reserved'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setFilterMode(mode)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      filterMode === mode
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {mode === 'all'
                      ? 'All'
                      : mode === 'low'
                        ? 'Low Stock'
                        : 'Reserved'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4">Product</th>
                  <th className="py-2.5 px-4 text-right">Weight</th>
                  <th className="py-2.5 px-4 text-right">Total</th>
                  <th className="py-2.5 px-4 text-right">Reserved</th>
                  <th className="py-2.5 px-4 text-right">Available</th>
                  <th className="py-2.5 px-4 text-right">Reorder</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {filteredProducts.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                    >
                      No products match the current filter.
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((product) => {
                    const total = product.racks.reduce((s, r) => s + r.totalQty, 0);
                    const reserved = product.racks.reduce(
                      (s, r) => s + r.reservedQty,
                      0
                    );
                    const avail = total - reserved;
                    const isLow = total <= product.reorderLevel;
                    const isExpanded = expandedId === product.productId;

                    return (
                      <React.Fragment key={product.productId}>
                        <tr
                          className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${
                            isExpanded ? 'bg-slate-50/70 dark:bg-slate-800/30' : ''
                          }`}
                        >
                          <td className="py-2.5 px-4">
                            <div className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                              {product.productId}
                            </div>
                            <div className="text-xs text-slate-600 dark:text-slate-400">
                              {product.productName}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                            {product.unitWeight.toFixed(2)} kg
                          </td>
                          <td
                            className={`py-2.5 px-4 text-right font-mono text-xs tabular-nums font-medium ${
                              isLow
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {total}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-blue-700 dark:text-blue-400">
                            {reserved}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                            {avail}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                            {product.reorderLevel}
                            {isLow && (
                              <span className="ml-1.5 text-amber-700 dark:text-amber-400 font-sans font-medium">
                                Low
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <div className="inline-flex items-center gap-3 text-xs font-medium">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedId(
                                    isExpanded ? null : product.productId
                                  )
                                }
                                className="text-blue-700 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
                              >
                                {isExpanded
                                  ? 'Hide Racks'
                                  : `Racks (${product.racks.length})`}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onAction(engine.deleteProduct(product.productId))
                                }
                                className="text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr className="bg-slate-50/50 dark:bg-slate-900/40">
                            <td colSpan={7} className="px-4 py-3">
                              {product.racks.length === 0 ? (
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                  No rack entries yet. Add stock using the form on the right.
                                </p>
                              ) : (
                                <div className="space-y-2">
                                  <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
                                    Rack Breakdown for {product.productId} (quantity edits are undoable)
                                  </div>
                                  <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] rounded-lg">
                                    {product.racks.map((rack) => {
                                      const editKey = `${product.productId}::${rack.rackId}`;
                                      const inputVal =
                                        qtyEdits[editKey] ?? String(rack.totalQty);
                                      return (
                                        <div
                                          key={rack.rackId}
                                          className="px-3 py-2 flex flex-wrap items-center justify-between gap-3 text-xs"
                                        >
                                          <div className="flex flex-wrap items-center gap-3">
                                            <span className="font-mono font-semibold text-slate-900 dark:text-white">
                                              {rack.rackId}
                                            </span>
                                            <span className="text-slate-500 dark:text-slate-400">
                                              Location {rackLocMap.get(rack.rackId) ?? '—'}
                                            </span>
                                            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                                              Reserved: {rack.reservedQty} · Avail:{' '}
                                              {rack.totalQty - rack.reservedQty}
                                            </span>
                                            {rack.reservations.length > 0 && (
                                              <span className="text-blue-700 dark:text-blue-400 font-mono">
                                                [
                                                {rack.reservations
                                                  .map((r) => `${r.orderId}:${r.quantity}`)
                                                  .join(', ')}
                                                ]
                                              </span>
                                            )}
                                          </div>
                                          <div className="flex items-center gap-2">
                                            <input
                                              type="number"
                                              min="0"
                                              value={inputVal}
                                              onChange={(e) =>
                                                setQtyEdits((prev) => ({
                                                  ...prev,
                                                  [editKey]: e.target.value,
                                                }))
                                              }
                                              className="w-20 h-7 px-2 font-mono tabular-nums bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-md text-xs"
                                            />
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleUpdateQty(
                                                  product.productId,
                                                  rack.rackId,
                                                  rack.totalQty
                                                )
                                              }
                                              className="px-2.5 py-1 bg-slate-900 dark:bg-blue-600 text-white rounded-md text-xs font-medium hover:bg-slate-800 dark:hover:bg-blue-500 cursor-pointer"
                                            >
                                              Save Qty
                                            </button>
                                            {rack.totalQty === 0 &&
                                              rack.reservedQty === 0 && (
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    onAction(
                                                      engine.removeRackEntry(
                                                        product.productId,
                                                        rack.rackId
                                                      )
                                                    )
                                                  }
                                                  className="text-red-600 dark:text-red-400 hover:underline font-medium cursor-pointer"
                                                >
                                                  Remove
                                                </button>
                                              )}
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Forms */}
        <div className="space-y-6">
          <form
            onSubmit={handleTestAllocation}
            className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Smart Stock Allocation Tester
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Prefers a single reachable rack supplying all units, then shortest distance, higher stock, smaller rack ID.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Product
                </label>
                <select
                  value={allocProdId}
                  onChange={(e) => setAllocProdId(e.target.value)}
                  className={`${FIELD_CLASS} font-mono`}
                >
                  {snapshot.products.map((p) => (
                    <option key={p.productId} value={p.productId}>
                      {p.productId}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Quantity
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={allocQty}
                  onChange={(e) => setAllocQty(e.target.value)}
                  className={`${FIELD_CLASS} font-mono tabular-nums`}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Robot Reference Location
              </label>
              <select
                value={allocRefLoc}
                onChange={(e) => setAllocRefLoc(e.target.value)}
                className={`${FIELD_CLASS} font-mono`}
              >
                {snapshot.locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.id} — {l.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="w-full py-2 px-4 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500 rounded-lg transition-colors cursor-pointer"
            >
              Simulate Allocation
            </button>
            {allocResult && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-400">
                    Allocated Total
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                    {allocResult.totalAllocated} units
                    {allocResult.shortage ? ' (Shortage)' : ''}
                  </span>
                </div>
                {allocResult.lines.map((line) => (
                  <div
                    key={line.rackId}
                    className="flex items-center justify-between font-mono bg-slate-50 dark:bg-slate-900/80 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200"
                  >
                    <span>
                      {line.rackId} ({rackLocMap.get(line.rackId)})
                    </span>
                    <span className="tabular-nums font-semibold">
                      {line.quantity} units
                    </span>
                  </div>
                ))}
              </div>
            )}
          </form>

          <form
            onSubmit={handleAddRackEntry}
            className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Add Rack Stock Entry
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Product
                </label>
                <select
                  value={entryProdId}
                  onChange={(e) => setEntryProdId(e.target.value)}
                  className={`${FIELD_CLASS} font-mono`}
                >
                  {snapshot.products.map((p) => (
                    <option key={p.productId} value={p.productId}>
                      {p.productId}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Rack
                </label>
                <select
                  value={entryRackId}
                  onChange={(e) => setEntryRackId(e.target.value)}
                  className={`${FIELD_CLASS} font-mono`}
                >
                  {snapshot.racks.map((r) => (
                    <option key={r.rackId} value={r.rackId}>
                      {r.rackId} ({r.locationId})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Initial Quantity
              </label>
              <input
                type="number"
                min="0"
                required
                value={entryQty}
                onChange={(e) => setEntryQty(e.target.value)}
                className={`${FIELD_CLASS} font-mono tabular-nums`}
              />
            </div>
            <button
              type="submit"
              className="w-full py-2 px-4 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 rounded-lg transition-colors cursor-pointer"
            >
              Assign Stock to Rack
            </button>
          </form>

          <form
            onSubmit={handleInsertProduct}
            className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Insert New Product (AVL)
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Product ID
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. OLPER01"
                  value={newProdId}
                  onChange={(e) => setNewProdId(e.target.value)}
                  className={`${FIELD_CLASS} font-mono`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Unit Weight (kg)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={newProdWeight}
                  onChange={(e) => setNewProdWeight(e.target.value)}
                  className={`${FIELD_CLASS} font-mono tabular-nums`}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Product Name
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Olpers Milk 1L"
                value={newProdName}
                onChange={(e) => setNewProdName(e.target.value)}
                className={FIELD_CLASS}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Reorder Threshold
              </label>
              <input
                type="number"
                min="0"
                required
                value={newProdReorder}
                onChange={(e) => setNewProdReorder(e.target.value)}
                className={`${FIELD_CLASS} font-mono tabular-nums`}
              />
            </div>
            <button
              type="submit"
              className="w-full py-2 px-4 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 rounded-lg transition-colors cursor-pointer"
            >
              Insert Product
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
