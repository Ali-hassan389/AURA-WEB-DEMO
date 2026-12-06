import locationsRaw from '../../locations.txt?raw';
import pathwaysRaw from '../../pathways.txt?raw';
import racksRaw from '../../racks.txt?raw';
import productsRaw from '../../products.txt?raw';
import inventoryRaw from '../../inventory.txt?raw';
import ordersRaw from '../../orders.txt?raw';
import robotsRaw from '../../robots.txt?raw';
import chargingStationsRaw from '../../charging_stations.txt?raw';

import { ProductAVL } from './avl';
import { WarehouseGraph } from './graph';
import {
  ActionFeedback,
  AllocationResult,
  ChargingStationRecord,
  CONSTANTS,
  LocationType,
  OrderRecord,
  OrderStatus,
  PathStatus,
  PickingPlan,
  PlanProposal,
  PlanStop,
  PlanTrip,
  ProductRecord,
  RackDefinition,
  RackStockEntry,
  RobotEvaluationDetail,
  RobotRecord,
  RobotStatus,
  RobotType,
  RouteLeg,
  RouteResult,
  UndoRecord,
  WarehouseSnapshot,
  canRobotCarryUnit,
  getBatteryRate,
  isRobotCapacityValid,
  isRobotEligibleForOrder,
  legConsumption,
  normalizeId,
} from './types';

function parseCsvLines(raw: string): string[][] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'))
    .map((line) => line.split(',').map((field) => field.trim()));
}

function nowTimeString(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function clonePlan(plan: PickingPlan): PickingPlan {
  return {
    ...plan,
    trips: plan.trips.map((t) => ({
      ...t,
      stops: t.stops.map((s) => ({ ...s })),
      legs: t.legs.map((l) => ({
        ...l,
        route: { ...l.route, path: [...l.route.path] },
      })),
    })),
  };
}

export class WarehouseEngine {
  private graph = new WarehouseGraph();
  private rackMap = new Map<string, string>(); // rackId -> locationId
  private rackOrder: string[] = [];
  private products = new ProductAVL();
  private orders: OrderRecord[] = [];
  private pendingQueue: string[] = []; // FIFO order IDs
  private robots: RobotRecord[] = [];
  private activePlans: PickingPlan[] = [];
  private chargingStations: ChargingStationRecord[] = [];
  private undoStack: UndoRecord[] = []; // LIFO: end of array is top
  private undoSeq = 1;

  constructor() {
    this.loadInitialData();
  }

  reset(): ActionFeedback {
    this.graph = new WarehouseGraph();
    this.rackMap.clear();
    this.rackOrder = [];
    this.products = new ProductAVL();
    this.orders = [];
    this.pendingQueue = [];
    this.robots = [];
    this.activePlans = [];
    this.chargingStations = [];
    this.undoStack = [];
    this.undoSeq = 1;
    this.loadInitialData();
    return { ok: true, message: 'Warehouse state reset to initial dataset.' };
  }

  private loadInitialData(): void {
    // 1. Locations
    for (const fields of parseCsvLines(locationsRaw)) {
      if (fields.length !== 3) continue;
      const type = normalizeId(fields[1]) as LocationType;
      if (type === 'RACK' || type === 'PACKING' || type === 'CHARGING') {
        this.graph.addLocation(fields[0], fields[2], type);
      }
    }

    // 2. Pathways
    for (const fields of parseCsvLines(pathwaysRaw)) {
      if (fields.length !== 4) continue;
      const dist = Number.parseInt(fields[2], 10);
      const status = normalizeId(fields[3]) as PathStatus;
      if (Number.isInteger(dist) && dist > 0 && (status === 'OPEN' || status === 'BLOCKED')) {
        this.graph.addPathway(fields[0], fields[1], dist, status);
      }
    }

    // 3. Racks
    for (const fields of parseCsvLines(racksRaw)) {
      if (fields.length !== 2) continue;
      const rackId = normalizeId(fields[0]);
      const locId = normalizeId(fields[1]);
      if (
        rackId &&
        !this.rackMap.has(rackId) &&
        this.graph.locationExists(locId) &&
        this.graph.getLocationType(locId) === 'RACK'
      ) {
        this.rackMap.set(rackId, locId);
        this.rackOrder.push(rackId);
      }
    }

    // 4. Products (AVL)
    for (const fields of parseCsvLines(productsRaw)) {
      if (fields.length !== 4) continue;
      const weight = Number.parseFloat(fields[2]);
      const reorder = Number.parseInt(fields[3], 10);
      if (Number.isFinite(weight) && weight > 0 && Number.isInteger(reorder) && reorder >= 0) {
        this.products.insert({
          productId: normalizeId(fields[0]),
          productName: fields[1],
          unitWeight: weight,
          reorderLevel: reorder,
          racks: [],
        });
      }
    }

    // 5. Inventory
    for (const fields of parseCsvLines(inventoryRaw)) {
      if (fields.length !== 3) continue;
      const qty = Number.parseInt(fields[2], 10);
      if (Number.isInteger(qty) && qty >= 0) {
        this.addRackEntryInternal(fields[0], fields[1], qty);
      }
    }

    // 6. Orders
    for (const fields of parseCsvLines(ordersRaw)) {
      if (fields.length !== 4) continue;
      const orderId = normalizeId(fields[0]);
      const customerId = normalizeId(fields[1]);
      const productId = normalizeId(fields[2]);
      const qty = Number.parseInt(fields[3], 10);
      if (!orderId || !customerId || !productId || !Number.isInteger(qty) || qty <= 0) continue;
      if (!this.products.search(productId)) continue;

      let order = this.findOrderInternal(orderId);
      if (!order) {
        order = {
          orderId,
          customerId,
          status: 'PENDING',
          assignedRobotId: '',
          inQueue: false,
          items: [],
        };
        this.orders.push(order);
      }
      if (order.status !== 'PENDING') continue;
      this.addOrderItemInternal(order, productId, qty);
      if (!order.inQueue) {
        this.pendingQueue.push(order.orderId);
        order.inQueue = true;
      }
    }

    // 7. Robots
    for (const fields of parseCsvLines(robotsRaw)) {
      if (fields.length !== 5) continue;
      const type = normalizeId(fields[1]) as RobotType;
      const battery = Number.parseFloat(fields[3]);
      const capacity = Number.parseFloat(fields[4]);
      if (
        (type === 'PICKER' || type === 'CARRIER' || type === 'HEAVY') &&
        Number.isFinite(battery) &&
        Number.isFinite(capacity)
      ) {
        this.registerRobot(fields[0], type, fields[2], battery, capacity);
      }
    }

    // 8. Charging stations
    for (const fields of parseCsvLines(chargingStationsRaw)) {
      if (fields.length !== 3) continue;
      const stationId = normalizeId(fields[0]);
      const locId = normalizeId(fields[1]);
      const slots = Number.parseInt(fields[2], 10);
      if (
        stationId &&
        !this.chargingStations.some((s) => s.stationId === stationId) &&
        Number.isInteger(slots) &&
        slots >= 1 &&
        slots <= CONSTANTS.MAX_SLOTS_PER_STATION &&
        this.graph.locationExists(locId) &&
        this.graph.getLocationType(locId) === 'CHARGING'
      ) {
        this.chargingStations.push({
          stationId,
          locationId: locId,
          totalSlots: slots,
          occupiedBy: [],
          waitingQueue: [],
        });
      }
    }
  }

  // ==================== SNAPSHOT ====================

  getSnapshot(): WarehouseSnapshot {
    return {
      locations: this.graph.getAllLocations().map((l) => ({ ...l })),
      pathways: this.graph.getAllPathways().map((p) => ({ ...p })),
      racks: this.rackOrder.map((rackId) => ({
        rackId,
        locationId: this.rackMap.get(rackId)!,
      })),
      products: this.products.inorder().map((p) => ({
        ...p,
        racks: p.racks.map((r) => ({
          ...r,
          reservations: r.reservations.map((res) => ({ ...res })),
        })),
      })),
      orders: this.orders.map((o) => ({
        ...o,
        items: o.items.map((i) => ({ ...i })),
      })),
      pendingQueueIds: [...this.pendingQueue],
      robots: this.robots.map((r) => ({ ...r })),
      activePlans: this.activePlans.map(clonePlan),
      chargingStations: this.chargingStations.map((s) => ({
        ...s,
        occupiedBy: [...s.occupiedBy],
        waitingQueue: [...s.waitingQueue],
      })),
      undoHistory: [...this.undoStack].reverse().map((u) => ({ ...u })),
    };
  }

  getAvlHeight(): number {
    return this.products.getTreeHeight();
  }

  // ==================== MODULE 1: GRAPH & PATHWAYS ====================

  addLocation(id: string, name: string, type: LocationType): ActionFeedback {
    const ok = this.graph.addLocation(id, name, type);
    if (!ok) {
      return {
        ok: false,
        message: `Could not add location ${normalizeId(id)} (duplicate ID or invalid input).`,
      };
    }
    return { ok: true, message: `Location ${normalizeId(id)} added.` };
  }

  addPathway(
    from: string,
    to: string,
    distance: number,
    status: PathStatus = 'OPEN'
  ): ActionFeedback {
    const ok = this.graph.addPathway(from, to, distance, status);
    if (!ok) {
      return {
        ok: false,
        message: 'Could not add pathway. Check location IDs, positive integer distance, and duplicates.',
      };
    }
    return {
      ok: true,
      message: `Pathway ${normalizeId(from)} <-> ${normalizeId(to)} (${distance}m, ${status}) added.`,
    };
  }

  removePathway(from: string, to: string): ActionFeedback {
    const ok = this.graph.removePathway(from, to);
    if (!ok) return { ok: false, message: 'Pathway not found.' };
    return {
      ok: true,
      message: `Pathway ${normalizeId(from)} <-> ${normalizeId(to)} removed.`,
    };
  }

  blockPathway(from: string, to: string): ActionFeedback {
    const res = this.graph.blockPathway(from, to);
    if (!res.ok || !res.oldStatus) {
      return { ok: false, message: 'Pathway not found.' };
    }
    const a = normalizeId(from);
    const b = normalizeId(to);
    this.undoStack.push({
      id: `UNDO-${this.undoSeq++}`,
      type: 'PATH_BLOCK',
      timestamp: nowTimeString(),
      pathA: a,
      pathB: b,
      oldPathStatus: res.oldStatus,
    });
    return {
      ok: true,
      message: `Pathway ${a} <-> ${b} blocked (recorded to undo history).`,
    };
  }

  reopenPathway(from: string, to: string): ActionFeedback {
    const ok = this.graph.reopenPathway(from, to);
    if (!ok) return { ok: false, message: 'Pathway not found.' };
    return {
      ok: true,
      message: `Pathway ${normalizeId(from)} <-> ${normalizeId(to)} reopened.`,
    };
  }

  checkConnectivity(from: string, to: string): { valid: boolean; connected: boolean } {
    if (!this.graph.locationExists(from) || !this.graph.locationExists(to)) {
      return { valid: false, connected: false };
    }
    return { valid: true, connected: this.graph.isConnected(from, to) };
  }

  findShortestRoute(from: string, to: string): RouteResult {
    return this.graph.shortestRoute(from, to);
  }

  // ==================== MODULE 2: INVENTORY (AVL + RACKS) ====================

  private addRackEntryInternal(productId: string, rackId: string, qty: number): boolean {
    const product = this.products.search(productId);
    const cleanRack = normalizeId(rackId);
    if (!product || !this.rackMap.has(cleanRack) || qty < 0) return false;
    if (product.racks.some((r) => r.rackId === cleanRack)) return false;
    product.racks.push({
      rackId: cleanRack,
      totalQty: qty,
      reservedQty: 0,
      reservations: [],
    });
    return true;
  }

  insertProduct(
    id: string,
    name: string,
    unitWeight: number,
    reorderLevel: number
  ): ActionFeedback {
    const cleanId = normalizeId(id);
    if (!cleanId || !name.trim() || !Number.isFinite(unitWeight) || unitWeight <= 0 || reorderLevel < 0) {
      return { ok: false, message: 'Invalid product details.' };
    }
    const ok = this.products.insert({
      productId: cleanId,
      productName: name.trim(),
      unitWeight,
      reorderLevel,
      racks: [],
    });
    if (!ok) return { ok: false, message: `Product ${cleanId} already exists.` };
    return { ok: true, message: `Product ${cleanId} inserted into AVL catalog.` };
  }

  deleteProduct(id: string): ActionFeedback {
    const cleanId = normalizeId(id);
    const product = this.products.search(cleanId);
    if (!product) return { ok: false, message: `Product ${cleanId} not found.` };
    if (product.racks.some((r) => r.reservedQty > 0)) {
      return {
        ok: false,
        message: `Cannot delete ${cleanId}: units are currently reserved for an order.`,
      };
    }
    this.products.remove(cleanId);
    return { ok: true, message: `Product ${cleanId} deleted from AVL catalog.` };
  }

  addRackEntry(productId: string, rackId: string, qty: number): ActionFeedback {
    const ok = this.addRackEntryInternal(productId, rackId, qty);
    if (!ok) {
      return {
        ok: false,
        message: 'Could not add rack entry (check product ID, valid rack ID, quantity, or duplicate).',
      };
    }
    return {
      ok: true,
      message: `Added ${qty} units of ${normalizeId(productId)} to rack ${normalizeId(rackId)}.`,
    };
  }

  removeRackEntry(productId: string, rackId: string): ActionFeedback {
    const product = this.products.search(productId);
    const cleanRack = normalizeId(rackId);
    if (!product) return { ok: false, message: 'Product not found.' };
    const entry = product.racks.find((r) => r.rackId === cleanRack);
    if (!entry) return { ok: false, message: 'Rack entry not found.' };
    if (entry.totalQty !== 0 || entry.reservedQty !== 0) {
      return {
        ok: false,
        message: 'Rack entry can only be removed when total and reserved quantities are both 0.',
      };
    }
    product.racks = product.racks.filter((r) => r.rackId !== cleanRack);
    return {
      ok: true,
      message: `Removed rack ${cleanRack} from ${product.productId}.`,
    };
  }

  setRackQuantity(
    productId: string,
    rackId: string,
    newTotal: number,
    recordUndo = true
  ): ActionFeedback {
    const cleanProd = normalizeId(productId);
    const cleanRack = normalizeId(rackId);
    const product = this.products.search(cleanProd);
    if (!product) return { ok: false, message: 'Product not found.' };
    const entry = product.racks.find((r) => r.rackId === cleanRack);
    if (!entry) return { ok: false, message: 'Rack entry not found.' };
    if (!Number.isInteger(newTotal) || newTotal < 0) {
      return { ok: false, message: 'Quantity must be a non-negative integer.' };
    }
    if (newTotal < entry.reservedQty) {
      return {
        ok: false,
        message: `New total (${newTotal}) cannot be less than reserved quantity (${entry.reservedQty}).`,
      };
    }
    const oldTotal = entry.totalQty;
    entry.totalQty = newTotal;
    if (recordUndo) {
      this.undoStack.push({
        id: `UNDO-${this.undoSeq++}`,
        type: 'QTY_UPDATE',
        timestamp: nowTimeString(),
        productId: cleanProd,
        rackId: cleanRack,
        oldQty: oldTotal,
        newQty: newTotal,
      });
    }
    return {
      ok: true,
      message: `${cleanProd} at ${cleanRack} updated from ${oldTotal} to ${newTotal}${recordUndo ? ' (recorded to undo history)' : ''}.`,
    };
  }

  totalAvailable(productId: string): number {
    const product = this.products.search(productId);
    if (!product) return 0;
    return product.racks.reduce((sum, r) => sum + (r.totalQty - r.reservedQty), 0);
  }

  totalStock(productId: string): number {
    const product = this.products.search(productId);
    if (!product) return 0;
    return product.racks.reduce((sum, r) => sum + r.totalQty, 0);
  }

  // Exact allocation algorithm from InventoryManager.cpp
  allocateStock(
    productId: string,
    qty: number,
    referenceLocationId: string
  ): AllocationResult {
    const result: AllocationResult = { lines: [], totalAllocated: 0, shortage: false };
    if (qty <= 0) {
      result.shortage = true;
      return result;
    }
    const product = this.products.search(productId);
    if (!product) {
      result.shortage = true;
      return result;
    }

    const tempTaken = new Map<string, number>();
    let remaining = qty;

    while (remaining > 0) {
      let bestRack: RackStockEntry | null = null;
      let bestDistance = Number.POSITIVE_INFINITY;
      let bestAvailable = -1;
      let bestRackId = '';

      for (const rack of product.racks) {
        const availableNow =
          rack.totalQty - rack.reservedQty - (tempTaken.get(rack.rackId) ?? 0);
        if (availableNow <= 0) continue;
        const rackLoc = this.rackMap.get(rack.rackId);
        if (!rackLoc) continue;
        const dist = this.graph.shortestDistance(referenceLocationId, rackLoc);
        if (dist === -1) continue;

        const candidateCanSupplyAll = availableNow >= remaining;
        const currentBestCanSupplyAll =
          bestRack !== null && bestAvailable >= remaining;

        let isBetter = false;
        if (bestRack === null) {
          isBetter = true;
        } else if (candidateCanSupplyAll && !currentBestCanSupplyAll) {
          isBetter = true;
        } else if (candidateCanSupplyAll === currentBestCanSupplyAll) {
          if (dist < bestDistance) {
            isBetter = true;
          } else if (dist === bestDistance && availableNow > bestAvailable) {
            isBetter = true;
          } else if (
            dist === bestDistance &&
            availableNow === bestAvailable &&
            rack.rackId < bestRackId
          ) {
            isBetter = true;
          }
        }

        if (isBetter) {
          bestRack = rack;
          bestDistance = dist;
          bestAvailable = availableNow;
          bestRackId = rack.rackId;
        }
      }

      if (!bestRack) {
        result.shortage = true;
        break;
      }

      const takeQty = Math.min(remaining, bestAvailable);
      result.lines.push({ rackId: bestRack.rackId, quantity: takeQty });
      result.totalAllocated += takeQty;
      tempTaken.set(bestRack.rackId, (tempTaken.get(bestRack.rackId) ?? 0) + takeQty);
      remaining -= takeQty;
    }

    return result;
  }

  private reserveStock(
    orderId: string,
    productId: string,
    rackId: string,
    qty: number
  ): boolean {
    const cleanOrder = normalizeId(orderId);
    const product = this.products.search(productId);
    const cleanRack = normalizeId(rackId);
    if (!product || qty <= 0) return false;
    const entry = product.racks.find((r) => r.rackId === cleanRack);
    if (!entry) return false;
    const avail = entry.totalQty - entry.reservedQty;
    if (qty > avail) return false;

    const existing = entry.reservations.find((r) => r.orderId === cleanOrder);
    if (existing) {
      existing.quantity += qty;
    } else {
      entry.reservations.unshift({ orderId: cleanOrder, quantity: qty });
    }
    entry.reservedQty += qty;
    return true;
  }

  private releaseAllReservations(orderId: string): void {
    const cleanOrder = normalizeId(orderId);
    for (const product of this.products.inorder()) {
      for (const entry of product.racks) {
        const idx = entry.reservations.findIndex((r) => r.orderId === cleanOrder);
        if (idx !== -1) {
          const [removed] = entry.reservations.splice(idx, 1);
          entry.reservedQty -= removed.quantity;
        }
      }
    }
  }

  private canCollect(
    orderId: string,
    productId: string,
    rackId: string,
    qty: number
  ): boolean {
    const cleanOrder = normalizeId(orderId);
    const product = this.products.search(productId);
    const cleanRack = normalizeId(rackId);
    if (!product || qty <= 0) return false;
    const entry = product.racks.find((r) => r.rackId === cleanRack);
    if (!entry || entry.totalQty < qty) return false;
    const res = entry.reservations.find((r) => r.orderId === cleanOrder);
    return !!res && res.quantity >= qty;
  }

  private collectStock(
    orderId: string,
    productId: string,
    rackId: string,
    qty: number
  ): boolean {
    if (!this.canCollect(orderId, productId, rackId, qty)) return false;
    const cleanOrder = normalizeId(orderId);
    const product = this.products.search(productId)!;
    const entry = product.racks.find((r) => r.rackId === normalizeId(rackId))!;
    const res = entry.reservations.find((r) => r.orderId === cleanOrder)!;
    res.quantity -= qty;
    if (res.quantity === 0) {
      entry.reservations = entry.reservations.filter((r) => r.orderId !== cleanOrder);
    }
    entry.reservedQty -= qty;
    entry.totalQty -= qty;
    return true;
  }

  // ==================== MODULE 3: ORDERS ====================

  private findOrderInternal(orderId: string): OrderRecord | undefined {
    const clean = normalizeId(orderId);
    return this.orders.find((o) => o.orderId === clean);
  }

  private addOrderItemInternal(order: OrderRecord, productId: string, qty: number): void {
    const cleanProd = normalizeId(productId);
    const existing = order.items.find((i) => i.productId === cleanProd);
    if (existing) {
      existing.quantity += qty;
    } else {
      order.items.push({ productId: cleanProd, quantity: qty, deliveredQty: 0 });
    }
  }

  createOrder(
    orderId: string,
    customerId: string,
    items: Array<{ productId: string; quantity: number }>,
    autoEnqueue = true
  ): ActionFeedback {
    const cleanOrder = normalizeId(orderId);
    const cleanCustomer = normalizeId(customerId);
    if (!cleanOrder || !cleanCustomer) {
      return { ok: false, message: 'Order ID and Customer ID cannot be empty.' };
    }
    if (this.findOrderInternal(cleanOrder)) {
      return { ok: false, message: `Order ${cleanOrder} already exists.` };
    }
    for (const item of items) {
      if (!this.products.search(item.productId)) {
        return { ok: false, message: `Product ${normalizeId(item.productId)} does not exist.` };
      }
      if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
        return { ok: false, message: 'Item quantities must be positive integers.' };
      }
    }

    const order: OrderRecord = {
      orderId: cleanOrder,
      customerId: cleanCustomer,
      status: 'PENDING',
      assignedRobotId: '',
      inQueue: false,
      items: [],
    };
    for (const item of items) {
      this.addOrderItemInternal(order, item.productId, item.quantity);
    }
    this.orders.push(order);

    if (autoEnqueue && order.items.length > 0) {
      this.pendingQueue.push(order.orderId);
      order.inQueue = true;
    }

    return {
      ok: true,
      message: `Order ${cleanOrder} created${order.inQueue ? ' and enqueued' : ''}.`,
    };
  }

  addItemToOrder(orderId: string, productId: string, qty: number): ActionFeedback {
    const order = this.findOrderInternal(orderId);
    if (!order) return { ok: false, message: `Order ${normalizeId(orderId)} does not exist.` };
    if (order.status !== 'PENDING') {
      return { ok: false, message: 'Items can only be added to a Pending order.' };
    }
    if (!this.products.search(productId)) {
      return { ok: false, message: `Product ${normalizeId(productId)} does not exist.` };
    }
    if (!Number.isInteger(qty) || qty <= 0) {
      return { ok: false, message: 'Quantity must be above 0.' };
    }
    this.addOrderItemInternal(order, productId, qty);
    return {
      ok: true,
      message: `Added ${qty} x ${normalizeId(productId)} to ${order.orderId}.`,
    };
  }

  enqueuePendingOrders(): ActionFeedback {
    let added = 0;
    for (const order of this.orders) {
      if (order.status === 'PENDING' && !order.inQueue && order.items.length > 0) {
        this.pendingQueue.push(order.orderId);
        order.inQueue = true;
        added++;
      }
    }
    return {
      ok: true,
      message: `${added} pending order(s) added to the FIFO queue.`,
    };
  }

  private updateOrderStatusInternal(orderId: string, newStatus: OrderStatus): boolean {
    const order = this.findOrderInternal(orderId);
    if (!order) return false;
    const old = order.status;
    let legal = false;
    if (old === 'PENDING') {
      legal = newStatus === 'RESERVED' || newStatus === 'CANCELLED';
    } else if (old === 'RESERVED') {
      legal =
        newStatus === 'ASSIGNED' ||
        newStatus === 'PENDING' ||
        newStatus === 'CANCELLED';
    } else if (old === 'ASSIGNED') {
      legal =
        newStatus === 'PARTIALLY_FULFILLED' ||
        newStatus === 'COMPLETED' ||
        newStatus === 'PENDING' ||
        newStatus === 'CANCELLED';
    } else if (old === 'PARTIALLY_FULFILLED') {
      legal = newStatus === 'COMPLETED' || newStatus === 'PENDING';
    }
    if (!legal) return false;
    order.status = newStatus;
    return true;
  }

  cancelOrder(orderId: string): ActionFeedback {
    const cleanId = normalizeId(orderId);
    const order = this.findOrderInternal(cleanId);
    if (!order) return { ok: false, message: `Order ${cleanId} does not exist.` };
    if (
      order.status === 'PARTIALLY_FULFILLED' ||
      order.status === 'COMPLETED' ||
      order.status === 'CANCELLED'
    ) {
      return {
        ok: false,
        message: `Order ${cleanId} is ${order.status} and cannot be cancelled.`,
      };
    }

    if (order.status === 'PENDING') {
      if (order.inQueue) {
        this.pendingQueue = this.pendingQueue.filter((id) => id !== cleanId);
        order.inQueue = false;
      }
    } else {
      this.releaseAllReservations(cleanId);
      if (order.assignedRobotId) {
        this.releaseRobotInternal(order.assignedRobotId);
        order.assignedRobotId = '';
      }
      this.activePlans = this.activePlans.filter((p) => p.orderId !== cleanId);
    }

    order.status = 'CANCELLED';
    return { ok: true, message: `Order ${cleanId} cancelled and resources released.` };
  }

  private orderRemainingWeight(order: OrderRecord): number {
    let total = 0;
    for (const item of order.items) {
      const rem = Math.max(0, item.quantity - item.deliveredQty);
      const prod = this.products.search(item.productId);
      if (rem > 0 && prod) total += rem * prod.unitWeight;
    }
    return total;
  }

  private orderHeaviestUnit(order: OrderRecord): number {
    let heaviest = 0;
    for (const item of order.items) {
      const rem = Math.max(0, item.quantity - item.deliveredQty);
      const prod = this.products.search(item.productId);
      if (rem > 0 && prod && prod.unitWeight > heaviest) {
        heaviest = prod.unitWeight;
      }
    }
    return heaviest;
  }

  // ==================== MODULE 4: ROBOTS ====================

  private findRobotInternal(robotId: string): RobotRecord | undefined {
    const clean = normalizeId(robotId);
    return this.robots.find((r) => r.robotId === clean);
  }

  registerRobot(
    rawId: string,
    type: RobotType,
    rawLocation: string,
    battery: number,
    capacity: number
  ): ActionFeedback {
    const id = normalizeId(rawId);
    const loc = normalizeId(rawLocation);
    if (!id || !loc) return { ok: false, message: 'Robot ID and location are required.' };
    if (this.findRobotInternal(id)) {
      return { ok: false, message: `Robot ${id} already exists.` };
    }
    if (!this.graph.locationExists(loc)) {
      return { ok: false, message: `Location ${loc} does not exist.` };
    }
    if (!Number.isFinite(battery) || battery < 0 || battery > CONSTANTS.FULL_BATTERY) {
      return { ok: false, message: 'Battery must be between 0% and 100%.' };
    }
    if (!isRobotCapacityValid(type, capacity)) {
      return {
        ok: false,
        message: `Capacity ${capacity} kg violates ${type} limits (Picker <=15, Carrier 15-30, Heavy <=60).`,
      };
    }

    this.robots.push({
      robotId: id,
      type,
      locationId: loc,
      battery,
      maxCapacity: capacity,
      status: 'AVAILABLE',
      assignedTask: '',
    });
    return { ok: true, message: `Robot ${id} (${type}) registered at ${loc}.` };
  }

  updateRobotBattery(robotId: string, level: number): ActionFeedback {
    const robot = this.findRobotInternal(robotId);
    if (!robot) return { ok: false, message: 'Robot not found.' };
    if (!Number.isFinite(level) || level < 0 || level > CONSTANTS.FULL_BATTERY) {
      return { ok: false, message: 'Battery must be between 0% and 100%.' };
    }
    robot.battery = level;
    return { ok: true, message: `Robot ${robot.robotId} battery set to ${level.toFixed(1)}%.` };
  }

  private assignRobotInternal(robotId: string, taskId: string): boolean {
    const robot = this.findRobotInternal(robotId);
    if (!robot || !taskId || robot.status !== 'AVAILABLE' || robot.assignedTask) return false;
    robot.status = 'ASSIGNED';
    robot.assignedTask = taskId;
    return true;
  }

  private releaseRobotInternal(robotId: string): boolean {
    const robot = this.findRobotInternal(robotId);
    if (!robot || robot.status !== 'ASSIGNED') return false;
    robot.status = 'AVAILABLE';
    robot.assignedTask = '';
    return true;
  }

  toggleRobotMaintenance(robotId: string): ActionFeedback {
    const robot = this.findRobotInternal(robotId);
    if (!robot) return { ok: false, message: 'Robot not found.' };
    const oldStatus = robot.status;
    const toMaintenance = oldStatus !== 'UNAVAILABLE';
    if (toMaintenance) {
      if (
        oldStatus === 'ASSIGNED' ||
        oldStatus === 'CHARGING' ||
        oldStatus === 'WAITING_FOR_CHARGING' ||
        robot.assignedTask
      ) {
        return {
          ok: false,
          message: `Cannot put ${robot.robotId} into maintenance while ${oldStatus}.`,
        };
      }
      robot.status = 'UNAVAILABLE';
    } else {
      robot.status = 'AVAILABLE';
    }

    this.undoStack.push({
      id: `UNDO-${this.undoSeq++}`,
      type: 'ROBOT_MAINTENANCE',
      timestamp: nowTimeString(),
      robotId: robot.robotId,
      oldRobotStatus: oldStatus,
    });
    return {
      ok: true,
      message: toMaintenance
        ? `Robot ${robot.robotId} placed in maintenance (recorded to undo history).`
        : `Robot ${robot.robotId} returned to Available (recorded to undo history).`,
    };
  }

  // ==================== MODULE 5: PLANNING & RESERVATIONS ====================

  hasFullStockForOrder(orderId: string): boolean {
    const order = this.findOrderInternal(orderId);
    if (!order) return false;
    for (const item of order.items) {
      const rem = Math.max(0, item.quantity - item.deliveredQty);
      if (rem > 0 && this.totalAvailable(item.productId) < rem) {
        return false;
      }
    }
    return true;
  }

  private buildPlanForRobot(
    order: OrderRecord,
    robot: RobotRecord
  ): { plan: PickingPlan | null; failReason?: string } {
    // 1. Allocate all items with remaining quantity
    interface CollectionItem {
      rackId: string;
      rackLocationId: string;
      productId: string;
      quantity: number;
      unitWeight: number;
      visited: boolean;
    }

    const items: CollectionItem[] = [];
    for (const orderItem of order.items) {
      const required = Math.max(0, orderItem.quantity - orderItem.deliveredQty);
      if (required <= 0) continue;
      const available = this.totalAvailable(orderItem.productId);
      const requested = Math.min(required, available);
      if (requested <= 0) {
        return { plan: null, failReason: `No available stock for ${orderItem.productId}` };
      }
      const alloc = this.allocateStock(
        orderItem.productId,
        requested,
        robot.locationId
      );
      if (alloc.totalAllocated <= 0) {
        return {
          plan: null,
          failReason: `No reachable rack holding ${orderItem.productId}`,
        };
      }
      const prod = this.products.search(orderItem.productId)!;
      for (const line of alloc.lines) {
        items.push({
          rackId: line.rackId,
          rackLocationId: this.rackMap.get(line.rackId)!,
          productId: orderItem.productId,
          quantity: line.quantity,
          unitWeight: prod.unitWeight,
          visited: false,
        });
      }
    }

    if (items.length === 0) {
      return { plan: null, failReason: 'No remaining items to collect' };
    }

    // 2. Greedy nearest-rack visit sequence (exact tie-breaker: distance -> rackId)
    const sequence: CollectionItem[] = [];
    let currLoc = robot.locationId;
    while (true) {
      let best: CollectionItem | null = null;
      let bestDist = Number.POSITIVE_INFINITY;

      for (const item of items) {
        if (item.visited || item.quantity <= 0) continue;
        const d = this.graph.shortestDistance(currLoc, item.rackLocationId);
        if (d !== -1) {
          if (
            !best ||
            d < bestDist ||
            (d === bestDist && item.rackId < best.rackId)
          ) {
            best = item;
            bestDist = d;
          }
        }
      }

      if (!best) {
        if (items.some((i) => !i.visited && i.quantity > 0)) {
          return { plan: null, failReason: 'Unreachable rack along visit sequence' };
        }
        break;
      }

      const selectedRack = best.rackId;
      const selectedLoc = best.rackLocationId;
      for (const item of items) {
        if (!item.visited && item.quantity > 0 && item.rackId === selectedRack) {
          sequence.push({ ...item, visited: true });
          item.visited = true;
        }
      }
      currLoc = selectedLoc;
    }

    // 3. Build capacity-constrained trips ending at nearest Packing Station
    const trips: PlanTrip[] = [];
    let currentTrip: PlanTrip | null = null;
    let currentLocation = robot.locationId;
    let nextTripNumber = 1;
    let carriedWeight = 0;
    const rate = getBatteryRate(robot.type);

    const appendLeg = (
      trip: PlanTrip,
      fromId: string,
      toId: string,
      weight: number
    ): boolean => {
      const route = this.graph.shortestRoute(fromId, toId);
      if (!route.found) return false;
      const battery = legConsumption(route.totalDistance, rate, weight, robot.maxCapacity);
      const leg: RouteLeg = {
        fromId,
        toId,
        route,
        distance: route.totalDistance,
        carriedWeight: weight,
        battery,
      };
      trip.legs.push(leg);
      trip.totalDistance += leg.distance;
      trip.totalBattery += leg.battery;
      return true;
    };

    const closeTrip = (): boolean => {
      if (!currentTrip || currentTrip.stops.length === 0) return false;
      const nearestPacking = this.graph.nearestOfType(currentLocation, 'PACKING');
      if (!nearestPacking.found) return false;
      if (!appendLeg(currentTrip, currentLocation, nearestPacking.locationId, carriedWeight)) {
        return false;
      }
      currentTrip.packingStationId = nearestPacking.locationId;
      trips.push(currentTrip);
      currentLocation = nearestPacking.locationId;
      currentTrip = null;
      nextTripNumber++;
      carriedWeight = 0;
      return true;
    };

    for (const item of sequence) {
      while (item.quantity > 0) {
        if (!currentTrip) {
          currentTrip = {
            tripNumber: nextTripNumber,
            startLocationId: currentLocation,
            packingStationId: '',
            stops: [],
            legs: [],
            totalWeight: 0,
            totalDistance: 0,
            totalBattery: 0,
            executed: false,
          };
          carriedWeight = 0;
        }

        if (item.unitWeight <= 0 || item.unitWeight > robot.maxCapacity) {
          return { plan: null, failReason: 'Unit weight exceeds robot capacity' };
        }

        const remainingCapacity = robot.maxCapacity - carriedWeight;
        const fit = Math.floor((remainingCapacity + 1e-9) / item.unitWeight);

        if (fit <= 0) {
          if (!closeTrip()) {
            return { plan: null, failReason: 'No reachable packing station' };
          }
          continue;
        }

        const take = Math.min(item.quantity, fit);
        if (!appendLeg(currentTrip, currentLocation, item.rackLocationId, carriedWeight)) {
          return { plan: null, failReason: `No route to rack ${item.rackId}` };
        }

        const stop: PlanStop = {
          rackId: item.rackId,
          rackLocationId: item.rackLocationId,
          productId: item.productId,
          quantity: take,
          unitWeight: item.unitWeight,
          collected: false,
        };
        currentTrip.stops.push(stop);
        carriedWeight += take * item.unitWeight;
        if (carriedWeight > currentTrip.totalWeight) {
          currentTrip.totalWeight = carriedWeight;
        }
        item.quantity -= take;
        currentLocation = item.rackLocationId;

        if (item.quantity > 0) {
          if (!closeTrip()) {
            return { plan: null, failReason: 'No reachable packing station' };
          }
        }
      }
    }

    if (currentTrip) {
      if (!closeTrip()) {
        return { plan: null, failReason: 'No reachable packing station' };
      }
    }

    const totalDistance = trips.reduce((sum, t) => sum + t.totalDistance, 0);
    const totalBattery = trips.reduce((sum, t) => sum + t.totalBattery, 0);

    if (robot.battery < totalBattery + CONSTANTS.SAFETY_RESERVE) {
      return {
        plan: null,
        failReason: `Insufficient battery (${robot.battery.toFixed(1)}% < ${(totalBattery + CONSTANTS.SAFETY_RESERVE).toFixed(1)}% needed with 10% reserve)`,
      };
    }

    return {
      plan: {
        orderId: order.orderId,
        robotId: robot.robotId,
        trips,
        tripCount: trips.length,
        totalDistance,
        totalBattery,
      },
    };
  }

  private isBetterPlan(candidate: PickingPlan, best: PickingPlan | null): boolean {
    if (!best) return true;
    if (candidate.tripCount !== best.tripCount) {
      return candidate.tripCount < best.tripCount;
    }
    if (candidate.totalDistance !== best.totalDistance) {
      return candidate.totalDistance < best.totalDistance;
    }
    return candidate.robotId < best.robotId;
  }

  proposePlan(orderId?: string, allowPartial = false): PlanProposal | null {
    const targetId = orderId ? normalizeId(orderId) : this.pendingQueue[0];
    if (!targetId) return null;
    const order = this.findOrderInternal(targetId);
    if (!order || order.status !== 'PENDING') return null;

    const hasFullStock = this.hasFullStockForOrder(order.orderId);
    if (!hasFullStock && !allowPartial) {
      return {
        order: { ...order, items: order.items.map((i) => ({ ...i })) },
        plan: null,
        selectedRobotId: null,
        hasFullStock: false,
        partialApplied: false,
        evaluations: [],
        message: `Order ${order.orderId} does not have full stock available. Enable partial fulfillment to plan available quantities.`,
      };
    }

    const orderWeight = this.orderRemainingWeight(order);
    const heaviestUnit = this.orderHeaviestUnit(order);
    const evaluations: RobotEvaluationDetail[] = [];
    let bestPlan: PickingPlan | null = null;

    for (const robot of this.robots) {
      if (robot.status !== 'AVAILABLE') {
        evaluations.push({
          robotId: robot.robotId,
          type: robot.type,
          feasible: false,
          reason: `Status is ${robot.status}`,
        });
        continue;
      }

      if (
        !isRobotEligibleForOrder(
          robot.type,
          robot.maxCapacity,
          orderWeight,
          heaviestUnit
        )
      ) {
        evaluations.push({
          robotId: robot.robotId,
          type: robot.type,
          feasible: false,
          reason:
            robot.type === 'HEAVY'
              ? `Heavy-duty requires order > ${CONSTANTS.HEAVY_MIN_ORDER_WEIGHT} kg or unit > ${CONSTANTS.HEAVY_MIN_UNIT_WEIGHT} kg`
              : `Ineligible for unit weight ${heaviestUnit.toFixed(2)} kg`,
        });
        continue;
      }

      if (!canRobotCarryUnit(robot.type, robot.maxCapacity, heaviestUnit)) {
        evaluations.push({
          robotId: robot.robotId,
          type: robot.type,
          feasible: false,
          reason: `Capacity ${robot.maxCapacity} kg cannot carry unit ${heaviestUnit.toFixed(2)} kg`,
        });
        continue;
      }

      const built = this.buildPlanForRobot(order, robot);
      if (!built.plan) {
        evaluations.push({
          robotId: robot.robotId,
          type: robot.type,
          feasible: false,
          reason: built.failReason ?? 'Plan could not be generated',
        });
        continue;
      }

      evaluations.push({
        robotId: robot.robotId,
        type: robot.type,
        feasible: true,
        tripCount: built.plan.tripCount,
        totalDistance: built.plan.totalDistance,
        totalBattery: built.plan.totalBattery,
      });

      if (this.isBetterPlan(built.plan, bestPlan)) {
        bestPlan = built.plan;
      }
    }

    return {
      order: { ...order, items: order.items.map((i) => ({ ...i })) },
      plan: bestPlan ? clonePlan(bestPlan) : null,
      selectedRobotId: bestPlan?.robotId ?? null,
      hasFullStock,
      partialApplied: !hasFullStock && allowPartial,
      evaluations,
      message: bestPlan
        ? `Optimal robot ${bestPlan.robotId} selected (${bestPlan.tripCount} trip(s), ${bestPlan.totalDistance}m, ${bestPlan.totalBattery.toFixed(1)}% battery).`
        : 'No robot can currently complete this order.',
    };
  }

  confirmPlan(plan: PickingPlan): ActionFeedback {
    const order = this.findOrderInternal(plan.orderId);
    if (!order || order.status !== 'PENDING') {
      return { ok: false, message: 'Order is no longer Pending.' };
    }
    const robot = this.findRobotInternal(plan.robotId);
    if (!robot || robot.status !== 'AVAILABLE') {
      return { ok: false, message: `Robot ${plan.robotId} is no longer Available.` };
    }

    // Reserve all stops atomically
    let reservationFailed = false;
    for (const trip of plan.trips) {
      for (const stop of trip.stops) {
        if (!this.reserveStock(order.orderId, stop.productId, stop.rackId, stop.quantity)) {
          reservationFailed = true;
          break;
        }
      }
      if (reservationFailed) break;
    }

    if (reservationFailed) {
      this.releaseAllReservations(order.orderId);
      return {
        ok: false,
        message: 'Reservation failed due to stock change; all reservations rolled back.',
      };
    }

    // Remove from pending queue
    const idx = this.pendingQueue.indexOf(order.orderId);
    if (idx === -1) {
      this.releaseAllReservations(order.orderId);
      return { ok: false, message: 'Order was not in the pending queue.' };
    }
    this.pendingQueue.splice(idx, 1);
    order.inQueue = false;

    if (
      !this.updateOrderStatusInternal(order.orderId, 'RESERVED') ||
      !this.assignRobotInternal(plan.robotId, order.orderId)
    ) {
      this.releaseAllReservations(order.orderId);
      order.status = 'PENDING';
      this.pendingQueue.unshift(order.orderId);
      order.inQueue = true;
      return { ok: false, message: 'Failed to assign robot; rolled back.' };
    }

    order.assignedRobotId = plan.robotId;
    this.updateOrderStatusInternal(order.orderId, 'ASSIGNED');
    this.activePlans.unshift(clonePlan(plan));

    return {
      ok: true,
      message: `Plan confirmed: stock reserved and ${plan.robotId} assigned to ${order.orderId}.`,
    };
  }

  // ==================== MODULE 6: EXECUTION ====================

  validateNextTrip(orderId: string): {
    valid: boolean;
    reason?: string;
    trip?: PlanTrip;
  } {
    const cleanId = normalizeId(orderId);
    const plan = this.activePlans.find((p) => p.orderId === cleanId);
    const order = this.findOrderInternal(cleanId);
    if (!plan || !order) {
      return { valid: false, reason: 'No active plan found for this order.' };
    }
    const robot = this.findRobotInternal(plan.robotId);
    if (!robot) {
      return { valid: false, reason: 'Assigned robot no longer exists.' };
    }
    const trip = plan.trips.find((t) => !t.executed);
    if (!trip) {
      return { valid: false, reason: 'All trips for this order are already executed.' };
    }
    if (robot.status !== 'ASSIGNED') {
      return {
        valid: false,
        reason: `Robot ${robot.robotId} is not in the Assigned state.`,
      };
    }

    // Check 1: open pathways on every leg
    for (const leg of trip.legs) {
      if (!this.graph.isRouteStillOpen(leg.route)) {
        return {
          valid: false,
          reason: `Route ${leg.fromId} -> ${leg.toId} is blocked or removed. Use Recalculate Route.`,
          trip,
        };
      }
    }

    // Check 2: robot at start location
    if (robot.locationId !== trip.startLocationId) {
      return {
        valid: false,
        reason: `Robot is at ${robot.locationId} but trip starts at ${trip.startLocationId}.`,
        trip,
      };
    }

    // Check 3: battery + safety reserve
    const needed = trip.totalBattery + CONSTANTS.SAFETY_RESERVE;
    if (robot.battery < needed) {
      return {
        valid: false,
        reason: `Battery too low: needs ${needed.toFixed(1)}% (trip + 10% reserve), robot has ${robot.battery.toFixed(1)}%.`,
        trip,
      };
    }

    // Check 4: weight capacity
    if (trip.totalWeight > robot.maxCapacity) {
      return {
        valid: false,
        reason: `Trip weight ${trip.totalWeight.toFixed(2)} kg exceeds capacity ${robot.maxCapacity} kg.`,
        trip,
      };
    }

    // Check 5: reserved stock ready to collect
    for (const stop of trip.stops) {
      if (stop.collected) {
        return { valid: false, reason: `Stop at rack ${stop.rackId} already collected.`, trip };
      }
      if (!this.canCollect(order.orderId, stop.productId, stop.rackId, stop.quantity)) {
        return {
          valid: false,
          reason: `Reserved stock for ${stop.productId} at ${stop.rackId} is unavailable.`,
          trip,
        };
      }
    }

    return { valid: true, trip };
  }

  executeNextTrip(orderId: string): ActionFeedback {
    const cleanId = normalizeId(orderId);
    const check = this.validateNextTrip(cleanId);
    if (!check.valid || !check.trip) {
      return { ok: false, message: `Trip rejected: ${check.reason}` };
    }

    const plan = this.activePlans.find((p) => p.orderId === cleanId)!;
    const order = this.findOrderInternal(cleanId)!;
    const robot = this.findRobotInternal(plan.robotId)!;
    const trip = check.trip;

    // Step 1: collect all stops
    for (const stop of trip.stops) {
      this.collectStock(order.orderId, stop.productId, stop.rackId, stop.quantity);
      stop.collected = true;
    }

    // Step 2: move robot and deduct battery
    robot.locationId = trip.packingStationId;
    robot.battery = Math.max(0, robot.battery - trip.totalBattery);

    // Step 3: update delivered quantities
    for (const stop of trip.stops) {
      const orderItem = order.items.find((i) => i.productId === stop.productId);
      if (orderItem) orderItem.deliveredQty += stop.quantity;
    }

    // Step 4: mark trip executed
    trip.executed = true;

    // Step 5: update order status
    const fullyDelivered =
      order.items.length > 0 &&
      order.items.every((i) => i.deliveredQty === i.quantity);
    const nextStatus: OrderStatus = fullyDelivered
      ? 'COMPLETED'
      : 'PARTIALLY_FULFILLED';
    if (order.status !== nextStatus) {
      this.updateOrderStatusInternal(cleanId, nextStatus);
    }

    // Step 6: if all trips done, release robot and discard plan
    const remainingTrips = plan.trips.filter((t) => !t.executed).length;
    let completionNote = '';
    if (remainingTrips === 0) {
      this.releaseRobotInternal(plan.robotId);
      order.assignedRobotId = '';
      this.activePlans = this.activePlans.filter((p) => p.orderId !== cleanId);
      completionNote = ` All trips finished — ${robot.robotId} released. Order status: ${order.status}.`;
    }

    return {
      ok: true,
      message: `Trip ${trip.tripNumber} executed for ${cleanId}. ${robot.robotId} delivered to ${trip.packingStationId} (battery ${robot.battery.toFixed(1)}%).${completionNote}`,
    };
  }

  recalculatePlanRoutes(orderId: string): ActionFeedback {
    const cleanId = normalizeId(orderId);
    const plan = this.activePlans.find((p) => p.orderId === cleanId);
    if (!plan) return { ok: false, message: 'No active plan found for this order.' };
    const robot = this.findRobotInternal(plan.robotId);
    if (!robot) return { ok: false, message: 'Assigned robot not found.' };

    // Pass 1: validate every leg still has an open route
    for (const trip of plan.trips) {
      if (trip.executed) continue;
      for (const leg of trip.legs) {
        const newRoute = this.graph.shortestRoute(leg.fromId, leg.toId);
        if (!newRoute.found) {
          return {
            ok: false,
            message: `No open route from ${leg.fromId} to ${leg.toId}. Plan unchanged — cancel assignment to replan.`,
          };
        }
      }
    }

    // Pass 2: rebuild legs & totals
    const rate = getBatteryRate(robot.type);
    for (const trip of plan.trips) {
      if (trip.executed) continue;
      trip.totalDistance = 0;
      trip.totalBattery = 0;
      for (const leg of trip.legs) {
        const newRoute = this.graph.shortestRoute(leg.fromId, leg.toId);
        leg.route = newRoute;
        leg.distance = newRoute.totalDistance;
        leg.battery = legConsumption(
          newRoute.totalDistance,
          rate,
          leg.carriedWeight,
          robot.maxCapacity
        );
        trip.totalDistance += leg.distance;
        trip.totalBattery += leg.battery;
      }
    }

    plan.totalDistance = plan.trips.reduce((sum, t) => sum + t.totalDistance, 0);
    plan.totalBattery = plan.trips.reduce((sum, t) => sum + t.totalBattery, 0);

    return {
      ok: true,
      message: `Routes recalculated for ${cleanId}: ${plan.totalDistance}m total, ${plan.totalBattery.toFixed(1)}% battery.`,
    };
  }

  cancelAssignment(orderId: string): ActionFeedback {
    const cleanId = normalizeId(orderId);
    const plan = this.activePlans.find((p) => p.orderId === cleanId);
    const order = this.findOrderInternal(cleanId);
    if (!plan || !order) {
      return { ok: false, message: 'No active plan found for this order.' };
    }
    if (order.status !== 'ASSIGNED' && order.status !== 'PARTIALLY_FULFILLED') {
      return { ok: false, message: 'Order has no active assignment to cancel.' };
    }

    const robotId = plan.robotId;
    this.releaseAllReservations(cleanId);
    this.releaseRobotInternal(robotId);
    order.assignedRobotId = '';
    this.activePlans = this.activePlans.filter((p) => p.orderId !== cleanId);
    this.updateOrderStatusInternal(cleanId, 'PENDING');
    if (!this.pendingQueue.includes(cleanId)) {
      this.pendingQueue.unshift(cleanId);
    }
    order.inQueue = true;

    return {
      ok: true,
      message: `Assignment cancelled. Order ${cleanId} returned to front of pending queue (already delivered items preserved).`,
    };
  }

  // ==================== MODULE 7: CHARGING ====================

  private robotInAnySlot(robotId: string): boolean {
    return this.chargingStations.some((s) => s.occupiedBy.includes(robotId));
  }

  private robotInAnyQueue(robotId: string): boolean {
    return this.chargingStations.some((s) => s.waitingQueue.includes(robotId));
  }

  requestCharging(robotId: string, markUnavailableIfUnreachable = false): ActionFeedback {
    const cleanId = normalizeId(robotId);
    const robot = this.findRobotInternal(cleanId);
    if (!robot) return { ok: false, message: 'Robot not found.' };
    if (robot.status === 'ASSIGNED' || robot.assignedTask) {
      return { ok: false, message: 'An assigned robot cannot be sent for charging.' };
    }
    if (robot.status === 'CHARGING' || this.robotInAnySlot(cleanId)) {
      return { ok: false, message: 'Robot is already charging.' };
    }
    if (robot.battery >= CONSTANTS.LOW_BATTERY_LIMIT) {
      return {
        ok: false,
        message: `Robot battery (${robot.battery.toFixed(1)}%) must be below ${CONSTANTS.LOW_BATTERY_LIMIT}% to request charging.`,
      };
    }
    if (robot.status !== 'AVAILABLE' && robot.status !== 'WAITING_FOR_CHARGING') {
      return { ok: false, message: 'Robot must be Available or Waiting for Charging.' };
    }
    if (this.robotInAnyQueue(cleanId)) {
      return { ok: false, message: 'Robot is already in a charging queue.' };
    }

    // Find nearest reachable station with free slot, or nearest reachable station overall
    let nearestFree: ChargingStationRecord | null = null;
    let nearestAny: ChargingStationRecord | null = null;
    let freeDist = Number.POSITIVE_INFINITY;
    let anyDist = Number.POSITIVE_INFINITY;
    const rate = getBatteryRate(robot.type);

    for (const station of this.chargingStations) {
      const dist = this.graph.shortestDistance(robot.locationId, station.locationId);
      if (dist < 0) continue;
      const reqBatt = legConsumption(dist, rate, 0, robot.maxCapacity);
      if (reqBatt < 0 || robot.battery < reqBatt) continue;

      if (
        dist < anyDist ||
        (dist === anyDist && (!nearestAny || station.stationId < nearestAny.stationId))
      ) {
        anyDist = dist;
        nearestAny = station;
      }

      if (
        station.occupiedBy.length < station.totalSlots &&
        (dist < freeDist ||
          (dist === freeDist && (!nearestFree || station.stationId < nearestFree.stationId)))
      ) {
        freeDist = dist;
        nearestFree = station;
      }
    }

    if (!nearestFree && !nearestAny) {
      if (markUnavailableIfUnreachable) {
        robot.status = 'UNAVAILABLE';
        return {
          ok: false,
          message: `${cleanId} cannot reach any charging station with current battery and was marked UNAVAILABLE.`,
        };
      }
      return {
        ok: false,
        message: `${cleanId} cannot reach any charging station (blocked route or battery too low to travel). Handle manually.`,
      };
    }

    if (nearestFree) {
      nearestFree.occupiedBy.push(cleanId);
      robot.status = 'CHARGING';
      robot.locationId = nearestFree.locationId;
      return {
        ok: true,
        message: `Robot ${cleanId} started charging at ${nearestFree.stationId} (${nearestFree.locationId}).`,
      };
    }

    nearestAny!.waitingQueue.push(cleanId);
    robot.status = 'WAITING_FOR_CHARGING';
    return {
      ok: true,
      message: `All reachable slots are full. Robot ${cleanId} added to ${nearestAny!.stationId} FIFO waiting queue.`,
    };
  }

  completeCharging(stationId: string, robotId: string): ActionFeedback {
    const cleanStation = normalizeId(stationId);
    const cleanRobot = normalizeId(robotId);
    const station = this.chargingStations.find((s) => s.stationId === cleanStation);
    if (!station) return { ok: false, message: 'Charging station not found.' };
    if (!station.occupiedBy.includes(cleanRobot)) {
      return { ok: false, message: `Robot ${cleanRobot} is not charging at ${cleanStation}.` };
    }
    const robot = this.findRobotInternal(cleanRobot);
    if (!robot) return { ok: false, message: 'Robot not found.' };

    robot.battery = CONSTANTS.FULL_BATTERY;
    station.occupiedBy = station.occupiedBy.filter((id) => id !== cleanRobot);
    robot.locationId = station.locationId;
    robot.status = 'AVAILABLE';

    let nextStarted = '';
    while (station.waitingQueue.length > 0 && station.occupiedBy.length < station.totalSlots) {
      const nextId = station.waitingQueue.shift()!;
      const nextRobot = this.findRobotInternal(nextId);
      if (nextRobot && nextRobot.status === 'WAITING_FOR_CHARGING') {
        station.occupiedBy.push(nextId);
        nextRobot.status = 'CHARGING';
        nextRobot.locationId = station.locationId;
        nextStarted = ` Next in queue (${nextId}) automatically started charging.`;
        break;
      }
    }

    return {
      ok: true,
      message: `Robot ${cleanRobot} fully charged (100%) and Available.${nextStarted}`,
    };
  }

  removeFromChargingQueue(robotId: string): ActionFeedback {
    const cleanId = normalizeId(robotId);
    for (const station of this.chargingStations) {
      const idx = station.waitingQueue.indexOf(cleanId);
      if (idx !== -1) {
        station.waitingQueue.splice(idx, 1);
        const robot = this.findRobotInternal(cleanId);
        if (robot) robot.status = 'AVAILABLE';
        return {
          ok: true,
          message: `Robot ${cleanId} removed from ${station.stationId} queue and set to Available.`,
        };
      }
    }
    return { ok: false, message: `Robot ${cleanId} is not in any charging queue.` };
  }

  returnRobotToAvailable(robotId: string): ActionFeedback {
    const robot = this.findRobotInternal(robotId);
    if (!robot) return { ok: false, message: 'Robot not found.' };
    if (
      robot.status === 'ASSIGNED' ||
      robot.status === 'CHARGING' ||
      robot.status === 'WAITING_FOR_CHARGING'
    ) {
      return {
        ok: false,
        message: `Cannot force ${robot.robotId} to Available while ${robot.status}.`,
      };
    }
    robot.status = 'AVAILABLE';
    return { ok: true, message: `Robot ${robot.robotId} is now Available.` };
  }

  // ==================== MODULE 8: UNDO HISTORY (LIFO) ====================

  undoLast(): ActionFeedback {
    if (this.undoStack.length === 0) {
      return { ok: false, message: 'Undo history is empty.' };
    }
    const record = this.undoStack[this.undoStack.length - 1];

    if (record.type === 'QTY_UPDATE') {
      const product = this.products.search(record.productId!);
      const entry = product?.racks.find((r) => r.rackId === record.rackId);
      if (!entry) {
        return { ok: false, message: 'Undo rejected: rack entry no longer exists.' };
      }
      if (record.oldQty! < entry.reservedQty) {
        return {
          ok: false,
          message: `Undo rejected: previous quantity (${record.oldQty}) is below currently reserved quantity (${entry.reservedQty}).`,
        };
      }
      entry.totalQty = record.oldQty!;
      this.undoStack.pop();
      return {
        ok: true,
        message: `Undid quantity change: ${record.productId} at ${record.rackId} restored from ${record.newQty} to ${record.oldQty}.`,
      };
    }

    if (record.type === 'PATH_BLOCK') {
      const restored = this.graph.setPathwayStatus(
        record.pathA!,
        record.pathB!,
        record.oldPathStatus!
      );
      this.undoStack.pop();
      return {
        ok: true,
        message: restored
          ? `Undid pathway block: ${record.pathA} <-> ${record.pathB} restored to ${record.oldPathStatus}.`
          : `Pathway ${record.pathA} <-> ${record.pathB} no longer exists; undo record removed.`,
      };
    }

    if (record.type === 'ROBOT_MAINTENANCE') {
      const robot = this.findRobotInternal(record.robotId!);
      if (!robot) {
        return { ok: false, message: 'Undo rejected: robot no longer exists.' };
      }
      if (
        robot.status === 'ASSIGNED' ||
        robot.status === 'CHARGING' ||
        robot.status === 'WAITING_FOR_CHARGING'
      ) {
        return {
          ok: false,
          message: `Undo rejected: robot ${robot.robotId} is currently ${robot.status}.`,
        };
      }
      robot.status = record.oldRobotStatus!;
      if (robot.status !== 'ASSIGNED') robot.assignedTask = '';
      this.undoStack.pop();
      return {
        ok: true,
        message: `Undid maintenance change: ${robot.robotId} restored to ${record.oldRobotStatus}.`,
      };
    }

    return { ok: false, message: 'Unknown undo record type.' };
  }

  discardTopUndo(): ActionFeedback {
    if (this.undoStack.length === 0) {
      return { ok: false, message: 'Nothing to discard.' };
    }
    this.undoStack.pop();
    return { ok: true, message: 'Most recent undo record discarded.' };
  }
}
