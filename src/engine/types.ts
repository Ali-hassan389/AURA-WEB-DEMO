export type LocationType = 'RACK' | 'PACKING' | 'CHARGING';
export type PathStatus = 'OPEN' | 'BLOCKED';
export type OrderStatus =
  | 'PENDING'
  | 'RESERVED'
  | 'ASSIGNED'
  | 'PARTIALLY_FULFILLED'
  | 'COMPLETED'
  | 'CANCELLED';
export type RobotStatus =
  | 'AVAILABLE'
  | 'ASSIGNED'
  | 'WAITING_FOR_CHARGING'
  | 'CHARGING'
  | 'UNAVAILABLE';
export type RobotType = 'PICKER' | 'CARRIER' | 'HEAVY';
export type UndoActionType = 'QTY_UPDATE' | 'PATH_BLOCK' | 'ROBOT_MAINTENANCE';

export const CONSTANTS = {
  RATE_PICKER: 0.20,
  RATE_CARRIER: 0.25,
  RATE_HEAVY: 0.35,
  SAFETY_RESERVE: 10.0,
  LOW_BATTERY_LIMIT: 20.0,
  FULL_BATTERY: 100.0,
  PICKER_MAX_CAPACITY: 15,
  CARRIER_MIN_CAPACITY: 15,
  CARRIER_MAX_CAPACITY: 30,
  HEAVY_MAX_CAPACITY: 60,
  PICKER_MAX_UNIT_WEIGHT: 5,
  HEAVY_MIN_ORDER_WEIGHT: 15,
  HEAVY_MIN_UNIT_WEIGHT: 10,
  MAX_SLOTS_PER_STATION: 10,
} as const;

export function normalizeId(raw: string): string {
  return raw.trim().toUpperCase();
}

export function getBatteryRate(type: RobotType): number {
  if (type === 'PICKER') return CONSTANTS.RATE_PICKER;
  if (type === 'CARRIER') return CONSTANTS.RATE_CARRIER;
  return CONSTANTS.RATE_HEAVY;
}

export function legConsumption(
  distance: number,
  rate: number,
  carriedWeight: number,
  maxCapacity: number
): number {
  if (distance < 0 || carriedWeight < 0) return -1;
  if (maxCapacity <= 0) return distance * rate;
  return distance * rate * (1.0 + 0.5 * (carriedWeight / maxCapacity));
}

export function isRobotCapacityValid(type: RobotType, capacity: number): boolean {
  if (!Number.isFinite(capacity) || capacity <= 0) return false;
  if (type === 'PICKER') return capacity <= CONSTANTS.PICKER_MAX_CAPACITY;
  if (type === 'CARRIER') {
    return (
      capacity >= CONSTANTS.CARRIER_MIN_CAPACITY &&
      capacity <= CONSTANTS.CARRIER_MAX_CAPACITY
    );
  }
  return capacity <= CONSTANTS.HEAVY_MAX_CAPACITY;
}

export function canRobotCarryUnit(
  type: RobotType,
  maxCapacity: number,
  unitWeight: number
): boolean {
  if (unitWeight <= 0 || unitWeight > maxCapacity) return false;
  if (type === 'PICKER') return unitWeight <= CONSTANTS.PICKER_MAX_UNIT_WEIGHT;
  return true;
}

export function isRobotEligibleForOrder(
  type: RobotType,
  maxCapacity: number,
  orderWeight: number,
  heaviestUnit: number
): boolean {
  if (type === 'PICKER') {
    return (
      heaviestUnit <= CONSTANTS.PICKER_MAX_UNIT_WEIGHT &&
      canRobotCarryUnit(type, maxCapacity, heaviestUnit)
    );
  }
  if (type === 'CARRIER') {
    return canRobotCarryUnit(type, maxCapacity, heaviestUnit);
  }
  return (
    (orderWeight > CONSTANTS.HEAVY_MIN_ORDER_WEIGHT ||
      heaviestUnit > CONSTANTS.HEAVY_MIN_UNIT_WEIGHT) &&
    canRobotCarryUnit(type, maxCapacity, heaviestUnit)
  );
}

export interface WarehouseLocation {
  id: string;
  name: string;
  type: LocationType;
}

export interface PathwayEdge {
  from: string;
  to: string;
  distance: number;
  status: PathStatus;
}

export interface RouteResult {
  found: boolean;
  path: string[];
  totalDistance: number;
}

export interface RackDefinition {
  rackId: string;
  locationId: string;
}

export interface ReservationRecord {
  orderId: string;
  quantity: number;
}

export interface RackStockEntry {
  rackId: string;
  totalQty: number;
  reservedQty: number;
  reservations: ReservationRecord[];
}

export interface ProductRecord {
  productId: string;
  productName: string;
  unitWeight: number;
  reorderLevel: number;
  racks: RackStockEntry[];
}

export interface AllocationLine {
  rackId: string;
  quantity: number;
}

export interface AllocationResult {
  lines: AllocationLine[];
  totalAllocated: number;
  shortage: boolean;
}

export interface OrderItem {
  productId: string;
  quantity: number;
  deliveredQty: number;
}

export interface OrderRecord {
  orderId: string;
  customerId: string;
  status: OrderStatus;
  assignedRobotId: string;
  inQueue: boolean;
  items: OrderItem[];
}

export interface RobotRecord {
  robotId: string;
  type: RobotType;
  locationId: string;
  battery: number;
  maxCapacity: number;
  status: RobotStatus;
  assignedTask: string;
}

export interface PlanStop {
  rackId: string;
  rackLocationId: string;
  productId: string;
  quantity: number;
  unitWeight: number;
  collected: boolean;
}

export interface RouteLeg {
  fromId: string;
  toId: string;
  route: RouteResult;
  distance: number;
  carriedWeight: number;
  battery: number;
}

export interface PlanTrip {
  tripNumber: number;
  startLocationId: string;
  packingStationId: string;
  stops: PlanStop[];
  legs: RouteLeg[];
  totalWeight: number;
  totalDistance: number;
  totalBattery: number;
  executed: boolean;
}

export interface PickingPlan {
  orderId: string;
  robotId: string;
  trips: PlanTrip[];
  tripCount: number;
  totalDistance: number;
  totalBattery: number;
}

export interface ChargingStationRecord {
  stationId: string;
  locationId: string;
  totalSlots: number;
  occupiedBy: string[];
  waitingQueue: string[];
}

export interface UndoRecord {
  id: string;
  type: UndoActionType;
  timestamp: string;
  productId?: string;
  rackId?: string;
  oldQty?: number;
  newQty?: number;
  pathA?: string;
  pathB?: string;
  oldPathStatus?: PathStatus;
  robotId?: string;
  oldRobotStatus?: RobotStatus;
}

export interface RobotEvaluationDetail {
  robotId: string;
  type: RobotType;
  feasible: boolean;
  reason?: string;
  tripCount?: number;
  totalDistance?: number;
  totalBattery?: number;
}

export interface PlanProposal {
  order: OrderRecord;
  plan: PickingPlan | null;
  selectedRobotId: string | null;
  hasFullStock: boolean;
  partialApplied: boolean;
  evaluations: RobotEvaluationDetail[];
  message: string;
}

export interface ActionFeedback {
  ok: boolean;
  message: string;
}

export interface WarehouseSnapshot {
  locations: WarehouseLocation[];
  pathways: PathwayEdge[];
  racks: RackDefinition[];
  products: ProductRecord[];
  orders: OrderRecord[];
  pendingQueueIds: string[];
  robots: RobotRecord[];
  activePlans: PickingPlan[];
  chargingStations: ChargingStationRecord[];
  undoHistory: UndoRecord[];
}
