import {
  LocationType,
  PathStatus,
  PathwayEdge,
  RouteResult,
  WarehouseLocation,
  normalizeId,
} from './types';

interface AdjEdge {
  to: string;
  distance: number;
  status: PathStatus;
}

export class WarehouseGraph {
  private locations = new Map<string, WarehouseLocation>();
  private locationOrder: string[] = [];
  private adj = new Map<string, AdjEdge[]>();

  addLocation(rawId: string, rawName: string, type: LocationType): boolean {
    const id = normalizeId(rawId);
    const name = rawName.trim();
    if (!id || !name || this.locations.has(id)) return false;
    this.locations.set(id, { id, name, type });
    this.locationOrder.push(id);
    this.adj.set(id, []);
    return true;
  }

  locationExists(rawId: string): boolean {
    return this.locations.has(normalizeId(rawId));
  }

  getLocation(rawId: string): WarehouseLocation | undefined {
    return this.locations.get(normalizeId(rawId));
  }

  getLocationType(rawId: string): LocationType | null {
    return this.locations.get(normalizeId(rawId))?.type ?? null;
  }

  getAllLocations(): WarehouseLocation[] {
    return this.locationOrder
      .map((id) => this.locations.get(id)!)
      .filter(Boolean);
  }

  private findEdge(from: string, to: string): AdjEdge | undefined {
    const list = this.adj.get(from);
    if (!list) return undefined;
    return list.find((e) => e.to === to);
  }

  addPathway(
    rawA: string,
    rawB: string,
    distance: number,
    status: PathStatus = 'OPEN'
  ): boolean {
    const a = normalizeId(rawA);
    const b = normalizeId(rawB);
    if (
      !this.locations.has(a) ||
      !this.locations.has(b) ||
      a === b ||
      !Number.isInteger(distance) ||
      distance <= 0 ||
      this.findEdge(a, b) ||
      this.findEdge(b, a)
    ) {
      return false;
    }
    this.adj.get(a)!.unshift({ to: b, distance, status });
    this.adj.get(b)!.unshift({ to: a, distance, status });
    return true;
  }

  removePathway(rawA: string, rawB: string): boolean {
    const a = normalizeId(rawA);
    const b = normalizeId(rawB);
    if (!this.findEdge(a, b) || !this.findEdge(b, a)) return false;
    this.adj.set(
      a,
      this.adj.get(a)!.filter((e) => e.to !== b)
    );
    this.adj.set(
      b,
      this.adj.get(b)!.filter((e) => e.to !== a)
    );
    return true;
  }

  blockPathway(rawA: string, rawB: string): { ok: boolean; oldStatus?: PathStatus } {
    const a = normalizeId(rawA);
    const b = normalizeId(rawB);
    const e1 = this.findEdge(a, b);
    const e2 = this.findEdge(b, a);
    if (!e1 || !e2) return { ok: false };
    const oldStatus = e1.status;
    e1.status = 'BLOCKED';
    e2.status = 'BLOCKED';
    return { ok: true, oldStatus };
  }

  reopenPathway(rawA: string, rawB: string): boolean {
    return this.setPathwayStatus(rawA, rawB, 'OPEN');
  }

  setPathwayStatus(rawA: string, rawB: string, status: PathStatus): boolean {
    const a = normalizeId(rawA);
    const b = normalizeId(rawB);
    const e1 = this.findEdge(a, b);
    const e2 = this.findEdge(b, a);
    if (!e1 || !e2) return false;
    e1.status = status;
    e2.status = status;
    return true;
  }

  getAllPathways(): PathwayEdge[] {
    const seen = new Set<string>();
    const edges: PathwayEdge[] = [];
    for (const id of this.locationOrder) {
      const list = this.adj.get(id) ?? [];
      for (const edge of list) {
        const key = id < edge.to ? `${id}::${edge.to}` : `${edge.to}::${id}`;
        if (!seen.has(key)) {
          seen.add(key);
          edges.push({
            from: id,
            to: edge.to,
            distance: edge.distance,
            status: edge.status,
          });
        }
      }
    }
    return edges;
  }

  getConnections(rawId: string): AdjEdge[] {
    const id = normalizeId(rawId);
    return (this.adj.get(id) ?? []).map((e) => ({ ...e }));
  }

  // BFS connectivity check over OPEN pathways
  isConnected(rawFrom: string, rawTo: string): boolean {
    const from = normalizeId(rawFrom);
    const to = normalizeId(rawTo);
    if (!this.locations.has(from) || !this.locations.has(to)) return false;
    if (from === to) return true;

    const visited = new Set<string>([from]);
    const queue: string[] = [from];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const edge of this.adj.get(curr) ?? []) {
        if (edge.status !== 'OPEN') continue;
        if (!visited.has(edge.to)) {
          if (edge.to === to) return true;
          visited.add(edge.to);
          queue.push(edge.to);
        }
      }
    }
    return false;
  }

  // Deterministic Dijkstra matching Graph.cpp tie-breakers:
  // 1. smallest distance -> 2. fewest hops -> 3. lexicographically smallest ID
  private runDijkstra(sourceId: string): {
    dist: Map<string, number>;
    hops: Map<string, number>;
    parent: Map<string, string | null>;
  } {
    const dist = new Map<string, number>();
    const hops = new Map<string, number>();
    const parent = new Map<string, string | null>();
    const visited = new Set<string>();

    for (const id of this.locationOrder) {
      dist.set(id, Number.POSITIVE_INFINITY);
      hops.set(id, Number.POSITIVE_INFINITY);
      parent.set(id, null);
    }

    dist.set(sourceId, 0);
    hops.set(sourceId, 1);

    while (true) {
      let current: string | null = null;
      for (const id of this.locationOrder) {
        if (visited.has(id)) continue;
        const d = dist.get(id)!;
        if (!Number.isFinite(d)) continue;
        if (current === null) {
          current = id;
        } else {
          const curD = dist.get(current)!;
          const h = hops.get(id)!;
          const curH = hops.get(current)!;
          if (
            d < curD ||
            (d === curD && h < curH) ||
            (d === curD && h === curH && id < current)
          ) {
            current = id;
          }
        }
      }

      if (current === null) break;
      visited.add(current);

      const curD = dist.get(current)!;
      const curH = hops.get(current)!;

      for (const edge of this.adj.get(current) ?? []) {
        if (edge.status !== 'OPEN' || visited.has(edge.to)) continue;
        const newDist = curD + edge.distance;
        const newHops = curH + 1;
        const nDist = dist.get(edge.to)!;
        const nHops = hops.get(edge.to)!;
        const nParent = parent.get(edge.to) ?? null;

        const better =
          newDist < nDist ||
          (newDist === nDist && newHops < nHops) ||
          (newDist === nDist &&
            newHops === nHops &&
            (nParent === null || current < nParent));

        if (better) {
          dist.set(edge.to, newDist);
          hops.set(edge.to, newHops);
          parent.set(edge.to, current);
        }
      }
    }

    return { dist, hops, parent };
  }

  shortestRoute(rawFrom: string, rawTo: string): RouteResult {
    const from = normalizeId(rawFrom);
    const to = normalizeId(rawTo);
    if (!this.locations.has(from) || !this.locations.has(to)) {
      return { found: false, path: [], totalDistance: 0 };
    }
    const { dist, parent } = this.runDijkstra(from);
    const targetDist = dist.get(to)!;
    if (!Number.isFinite(targetDist)) {
      return { found: false, path: [], totalDistance: 0 };
    }

    const path: string[] = [];
    let curr: string | null = to;
    while (curr !== null) {
      path.push(curr);
      curr = parent.get(curr) ?? null;
    }
    path.reverse();
    return {
      found: true,
      path,
      totalDistance: targetDist,
    };
  }

  shortestDistance(rawFrom: string, rawTo: string): number {
    const from = normalizeId(rawFrom);
    const to = normalizeId(rawTo);
    if (!this.locations.has(from) || !this.locations.has(to)) return -1;
    const { dist } = this.runDijkstra(from);
    const d = dist.get(to)!;
    return Number.isFinite(d) ? d : -1;
  }

  nearestOfType(
    rawFrom: string,
    type: LocationType
  ): { found: boolean; locationId: string; distance: number } {
    const from = normalizeId(rawFrom);
    if (!this.locations.has(from)) {
      return { found: false, locationId: '', distance: -1 };
    }
    const { dist } = this.runDijkstra(from);
    let bestId: string | null = null;
    let bestDist = Number.POSITIVE_INFINITY;

    for (const id of this.locationOrder) {
      const loc = this.locations.get(id)!;
      const d = dist.get(id)!;
      if (loc.type !== type || !Number.isFinite(d)) continue;
      if (bestId === null || d < bestDist || (d === bestDist && id < bestId)) {
        bestId = id;
        bestDist = d;
      }
    }

    if (bestId === null) {
      return { found: false, locationId: '', distance: -1 };
    }
    return { found: true, locationId: bestId, distance: bestDist };
  }

  isRouteStillOpen(route: RouteResult): boolean {
    if (!route.found || route.path.length === 0) return false;
    for (let i = 0; i < route.path.length - 1; i++) {
      const edge = this.findEdge(route.path[i], route.path[i + 1]);
      if (!edge || edge.status !== 'OPEN') return false;
    }
    return true;
  }
}
