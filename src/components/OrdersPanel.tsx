import React, { useMemo, useState } from 'react';
import {
  ActionFeedback,
  OrderStatus,
  WarehouseSnapshot,
} from '../engine/types';
import { WarehouseEngine } from '../engine/warehouseEngine';

interface OrdersPanelProps {
  snapshot: WarehouseSnapshot;
  engine: WarehouseEngine;
  onAction: (feedback: ActionFeedback) => void;
  onPlanOrder: (orderId: string) => void;
}

const STATUS_TEXT_COLOR: Record<OrderStatus, string> = {
  PENDING: 'text-amber-700 dark:text-amber-400',
  RESERVED: 'text-indigo-700 dark:text-indigo-400',
  ASSIGNED: 'text-blue-700 dark:text-blue-400',
  PARTIALLY_FULFILLED: 'text-sky-700 dark:text-sky-400',
  COMPLETED: 'text-emerald-700 dark:text-emerald-400',
  CANCELLED: 'text-slate-500 dark:text-slate-400',
};

const FIELD_CLASS =
  'w-full h-9 px-2.5 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600';

export const OrdersPanel: React.FC<OrdersPanelProps> = ({
  snapshot,
  engine,
  onAction,
  onPlanOrder,
}) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStatus>('ALL');

  const [orderId, setOrderId] = useState('ORD005');
  const [customerId, setCustomerId] = useState('ZAIN_LAHORE');
  const [draftItems, setDraftItems] = useState<
    Array<{ productId: string; quantity: number }>
  >([
    {
      productId: snapshot.products[0]?.productId ?? 'DAIRY01',
      quantity: 10,
    },
  ]);

  const pendingOrders = snapshot.orders.filter((o) => o.status === 'PENDING');
  const [targetOrderId, setTargetOrderId] = useState(
    pendingOrders[0]?.orderId ?? ''
  );
  const [addProdId, setAddProdId] = useState(
    snapshot.products[0]?.productId ?? 'DAIRY01'
  );
  const [addQty, setAddQty] = useState('5');

  const filteredOrders = useMemo(() => {
    if (statusFilter === 'ALL') return snapshot.orders;
    return snapshot.orders.filter((o) => o.status === statusFilter);
  }, [snapshot.orders, statusFilter]);

  const handleCreateOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const res = engine.createOrder(orderId, customerId, draftItems, true);
    onAction(res);
    if (res.ok) {
      const nextNum = snapshot.orders.length + 2;
      setOrderId(`ORD${String(nextNum).padStart(3, '0')}`);
    }
  };

  const handleAddItemToExisting = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedId = targetOrderId || pendingOrders[0]?.orderId;
    if (!resolvedId) return;
    const res = engine.addItemToOrder(
      resolvedId,
      addProdId,
      Number.parseInt(addQty, 10)
    );
    onAction(res);
  };

  return (
    <div className="space-y-6">
      {/* FIFO Pending Queue Strip */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              FIFO Pending Order Queue
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Orders are processed front-to-back during planning. Cancelled assignments re-enter at the front.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onAction(engine.enqueuePendingOrders())}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Enqueue Unqueued Pending
          </button>
        </div>

        <div className="mt-4">
          {snapshot.pendingQueueIds.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pending queue is empty. Create a new order below to queue work.
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              {snapshot.pendingQueueIds.map((id, idx) => {
                const ord = snapshot.orders.find((o) => o.orderId === id);
                return (
                  <div
                    key={id}
                    className="flex items-center gap-2 border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900/70 rounded-lg px-3 py-2 text-xs"
                  >
                    <span className="font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                      #{idx + 1}
                    </span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">
                      {id}
                    </span>
                    {ord && (
                      <span className="text-slate-500 dark:text-slate-400">
                        · {ord.customerId} ({ord.items.length} items)
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onPlanOrder(id)}
                      className="ml-1 text-blue-700 dark:text-blue-400 font-medium hover:underline cursor-pointer"
                    >
                      Plan
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        {/* Permanent Order History Table */}
        <div className="xl:col-span-2 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="p-4 sm:px-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Permanent Order Records ({filteredOrders.length})
            </h3>
            <div className="flex flex-wrap items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-lg">
              {(
                [
                  'ALL',
                  'PENDING',
                  'ASSIGNED',
                  'PARTIALLY_FULFILLED',
                  'COMPLETED',
                  'CANCELLED',
                ] as const
              ).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    statusFilter === st
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {st === 'ALL'
                    ? 'All'
                    : st === 'PARTIALLY_FULFILLED'
                      ? 'Partial'
                      : st.charAt(0) + st.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {filteredOrders.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                No orders with status {statusFilter}.
              </div>
            ) : (
              filteredOrders.map((order) => (
                <div key={order.orderId} className="p-4 sm:px-5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                        {order.orderId}
                      </span>
                      <span className="text-slate-400 dark:text-slate-600">·</span>
                      <span className="text-slate-700 dark:text-slate-300 font-medium">
                        {order.customerId}
                      </span>
                      <span className="text-slate-400 dark:text-slate-600">·</span>
                      <span
                        className={`font-semibold ${STATUS_TEXT_COLOR[order.status]}`}
                      >
                        {order.status.replace('_', ' ')}
                      </span>
                      {order.assignedRobotId && (
                        <>
                          <span className="text-slate-400 dark:text-slate-600">·</span>
                          <span className="font-mono text-slate-700 dark:text-slate-300">
                            Robot {order.assignedRobotId}
                          </span>
                        </>
                      )}
                      {order.inQueue && (
                        <>
                          <span className="text-slate-400 dark:text-slate-600">·</span>
                          <span className="text-slate-500 dark:text-slate-400">
                            Queued
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-xs font-medium">
                      {order.status === 'PENDING' && order.items.length > 0 && (
                        <button
                          type="button"
                          onClick={() => onPlanOrder(order.orderId)}
                          className="text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          Plan Order
                        </button>
                      )}
                      {(order.status === 'PENDING' ||
                        order.status === 'RESERVED' ||
                        order.status === 'ASSIGNED') && (
                        <button
                          type="button"
                          onClick={() => onAction(engine.cancelOrder(order.orderId))}
                          className="text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                        >
                          Cancel Order
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {order.items.map((item) => {
                      const pct =
                        item.quantity > 0
                          ? Math.round((item.deliveredQty / item.quantity) * 100)
                          : 0;
                      return (
                        <div
                          key={item.productId}
                          className="flex items-center justify-between bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 text-xs"
                        >
                          <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
                            {item.productId}
                          </span>
                          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                            {item.deliveredQty} / {item.quantity} ({pct}%)
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Order Forms */}
        <div className="space-y-6">
          <form
            onSubmit={handleCreateOrder}
            className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Create Customer Order
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Order ID
                </label>
                <input
                  type="text"
                  required
                  value={orderId}
                  onChange={(e) => setOrderId(e.target.value)}
                  className={`${FIELD_CLASS} font-mono`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Customer ID
                </label>
                <input
                  type="text"
                  required
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className={`${FIELD_CLASS} font-mono`}
                />
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Order Items
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setDraftItems((prev) => [
                      ...prev,
                      {
                        productId: snapshot.products[0]?.productId ?? 'DAIRY01',
                        quantity: 5,
                      },
                    ])
                  }
                  className="text-xs text-blue-700 dark:text-blue-400 font-medium hover:underline cursor-pointer"
                >
                  + Add Line
                </button>
              </div>
              {draftItems.map((line, i) => (
                <div key={i} className="flex items-center gap-2">
                  <select
                    value={line.productId}
                    onChange={(e) =>
                      setDraftItems((prev) =>
                        prev.map((item, idx) =>
                          idx === i
                            ? { ...item, productId: e.target.value }
                            : item
                        )
                      )
                    }
                    className="flex-1 h-8 px-2 text-xs font-mono bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  >
                    {snapshot.products.map((p) => (
                      <option key={p.productId} value={p.productId}>
                        {p.productId}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="1"
                    value={line.quantity}
                    onChange={(e) =>
                      setDraftItems((prev) =>
                        prev.map((item, idx) =>
                          idx === i
                            ? {
                                ...item,
                                quantity: Number.parseInt(e.target.value, 10) || 1,
                              }
                            : item
                        )
                      )
                    }
                    className="w-20 h-8 px-2 text-xs font-mono tabular-nums bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                  {draftItems.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraftItems((prev) => prev.filter((_, idx) => idx !== i))
                      }
                      className="text-xs text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))}
            </div>

            <button
              type="submit"
              className="w-full py-2 px-4 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 rounded-lg transition-colors cursor-pointer"
            >
              Create &amp; Enqueue Order
            </button>
          </form>

          {pendingOrders.length > 0 && (
            <form
              onSubmit={handleAddItemToExisting}
              className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
            >
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Add Item to Pending Order
              </h3>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Pending Order
                </label>
                <select
                  value={targetOrderId || pendingOrders[0].orderId}
                  onChange={(e) => setTargetOrderId(e.target.value)}
                  className={`${FIELD_CLASS} font-mono`}
                >
                  {pendingOrders.map((o) => (
                    <option key={o.orderId} value={o.orderId}>
                      {o.orderId} — {o.customerId}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Product
                  </label>
                  <select
                    value={addProdId}
                    onChange={(e) => setAddProdId(e.target.value)}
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
                    Qty
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={addQty}
                    onChange={(e) => setAddQty(e.target.value)}
                    className={`${FIELD_CLASS} font-mono tabular-nums`}
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-2 px-4 text-xs font-medium text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
              >
                Add Item Line
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
