# AURA — Autonomous Universal Robotic Architecture (Web Simulator)

AURA is an interactive warehouse robotics simulator migrated from the original C++20 console application into a React, TypeScript, and Vite web application. It preserves all eight core operational modules and loads the original Pakistani grocery warehouse dataset (`locations.txt`, `pathways.txt`, `racks.txt`, `products.txt`, `inventory.txt`, `orders.txt`, `robots.txt`, `charging_stations.txt`).

## Core Modules

1. **Warehouse Layout & Pathways**: Interactive floor network graph, add/remove/block/reopen pathways, BFS connectivity checks, and deterministic Dijkstra shortest routes.
2. **Inventory Management (AVL)**: Self-balancing AVL product catalog, multi-rack stock records, low-stock filtering, undoable quantity edits, and smart rack allocation.
3. **Order Management**: Permanent order history, FIFO pending queue, multi-product order creation, item additions, and order cancellation with automatic resource release.
4. **Robot Fleet**: Picker, Carrier, and Heavy-duty classes with capacity and weight eligibility checks, battery management, and undoable maintenance toggles.
5. **Planning & Reservations**: Deterministic robot ranking (fewest trips, smallest distance, smallest ID), multi-trip route generation, partial stock planning, and atomic stock reservation.
6. **Execute Assigned Orders**: Pre-trip validation (open pathways, robot location, battery + 10% safety reserve, capacity, reserved stock), step-by-step trip execution, live route recalculation, and assignment cancellation.
7. **Charging Operations**: Charging station slots, FIFO waiting queues, low-battery detection (<20%), reachable station routing, and automatic next-robot docking on charge completion.
8. **Undo History**: LIFO undo stack safely reverting inventory quantity updates, blocked pathways, and robot maintenance state changes.

## Running Locally

```bash
npm install
npm run dev
```

The development server runs on `http://0.0.0.0:3000`.
