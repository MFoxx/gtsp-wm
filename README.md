# Warehouse Picking Optimizer

An HTTP service that computes the optimal or near optimal product-picking sequence for a warehouse worker. Given a list of products and a starting position, it returns the shortest-distance path through the warehouse that picks exactly one shelf position per product.

## Algorithm Design

### Problem Formulation

Order picking optimization is a variant of the **Generalized Travelling Salesman Problem (GTSP)** — a harder extension of the classical TSP where each "city" is replaced by a cluster of candidate locations, and exactly one location per cluster must be visited. In this context, each product is a cluster and its warehouse positions are the candidates.

This distinction matters. A naive reduction to TSP (pre-select one position per product, then solve TSP) produces suboptimal results because position selection and visit ordering are coupled — the best position for a product depends on which products come before and after it in the route. Karapetyan & Gutin (2011) prove this formally and show that joint optimization is essential.

The problem is also a **Hamiltonian path**, that starts at a fixed position and ends at the last pick (in the current implementation).

### Why Three Tiers

Exact algorithms for TSP/GTSP are exponential in the number of products. For small orders this is fine — exhaustive search finds the provably optimal solution quickly. For larger orders it becomes infeasible, and heuristics are necessary. The three-tier design uses the best tool for each regime:

| Products | Algorithm | Guarantee |
|---|---|---|
| 1 | Trivial (closest position) | Optimal |
| 2–12 | **Held-Karp DP** | Exact optimal |
| 13+ | **Iterated Lin-Kernighan** | Heuristic, timeout-bounded |

The n=12 threshold was chosen empirically — Held-Karp's O(n² × 2ⁿ) complexity remains fast up to n=12 on modern hardware and degrades sharply beyond n=13-14.

<p>
  <img src="images/chart-runtime-p5.svg" width="49%" alt="HK vs LK runtime (p=5)" />
  <img src="images/chart-runtime-p10.svg" width="49%" alt="HK vs LK runtime (p=10)" />
</p>

The exponential growth in Held-Karp runtime is visible past n=13 regardless of position count. Lin-Kernighan's runtime stays flat by comparison.

---

### Tier 1 — Held-Karp Exact DP (n ≤ 12)

Held-Karp solves TSP exactly via bitmask dynamic programming over visited subsets. The state `dp[visitedMask][lastProduct]` stores the minimum distance to reach that configuration.

The standard algorithm was extended for GTSP: at each DP transition, all candidate positions of the next product are evaluated and the minimum-cost option is selected. A parallel parent table tracks which position was chosen at each state, enabling full path reconstruction via backtracking.

The result is a provably optimal solution — the shortest possible path visiting every product exactly once, with optimal position selection throughout.

**Complexity:** O(n² × 2ⁿ × p) time, O(n × 2ⁿ) space, where p is the average number of positions per product.

Held-Karp also serves a secondary role: it acts as **ground truth for validating heuristic quality** on small instances during testing.

---

### Tier 2 — Iterated Lin-Kernighan (n > 13)

For larger orders, exact methods are infeasible. The heuristic tier implements the **C₅²co variant** from Karapetyan & Gutin (2011) — their empirical evaluation across the full GTSPLIB benchmark suite identifies this variant as achieving the best quality-to-runtime tradeoff, with only 12% deviation from the Memetic Algorithm optimum while running 60% faster.

The implementation extends the paper's algorithm with **iterated local search via double-bridge perturbation**, inspired by Applegate, Bixby, Chvátal & Cook's work on the Concorde TSP solver.

**The algorithm proceeds as follows:**

**1. Greedy initialization**
A GTSP-aware nearest-neighbor heuristic constructs the initial tour. At each step, the globally closest position across all unvisited products is selected — simultaneously determining visit order and position selection in one pass.

**2. Cluster Optimization (CO) via DP**
Given a fixed product ordering, CO finds the globally optimal position selection via dynamic programming. This is O(n × p²) and replaces the greedy forward sweep used in simpler implementations. CO is applied after every accepted LK improvement, ensuring position selections stay optimal for the current ordering.

**3. Lin-Kernighan local search**
2-opt moves with α=2 backtracking improve the tour ordering. Candidate lists of size 25 restrict each move search to the 25 nearest neighbors of the current node — focusing computation on geometrically promising swaps rather than exhaustive O(n) search. Candidate lists are rebuilt after every CO pass to reflect updated position selections.

**4. Double-bridge perturbation**
LK is a local search — it converges to a local optimum and stops. Running it again from the same starting point finds the same local optimum. To escape, a **double-bridge move** cuts the path at 3 random positions into 4 segments and reconnects them as A→C→B→D instead of A→B→C→D. This is a 4-opt move that cannot be achieved by any sequence of 2-opt moves, guaranteeing the search lands in a genuinely different basin. The concept originates from Applegate et al. (2006) and Martin, Otto & Felten (1991).

**5. Iterated restart**
After each LK convergence, the global best solution is perturbed via double-bridge and LK is re-run from the new starting point. The loop repeats until timeout. Crucially, perturbation always applies to the **global best**, not the last local optimum — keeping the search anchored near the best solution found while still exploring new territory.

**Parameter tuning**
The candidate list size (25) and restart count (3) were determined empirically through systematic comparison of six configurations across 50 trials each on synthetic warehouse instances with realistic constraints (n=115, p=25). The configuration was validated against Held-Karp ground truth on small instances and against greedy on large ones. Since this was done purely on synthetic data, results may vary.

**Timeout safety net**
LK has no proven polynomial bound — specific problem constructions can cause non-polynomial runtime. The implementation checks elapsed time every 500 iterations and falls back to the greedy solution if the timeout fires. This guarantees a valid response regardless of input structure.

For instances beyond n=132, Karapetyan & Gutin recommend their Memetic Algorithm as the state-of-the-art. This is out of scope for the current implementation but documented as the natural next step for very large warehouse orders.

---

### Benchmarks

**Large instances** (n=115 products, p=25 positions, 50 random trials):

| Metric | Result |
|---|---|
| Avg improvement over greedy | **7.46%** |
| Wins over greedy | **50 / 50** |
| Avg runtime | **294 ms** |
| Worst-case improvement | 0.85% |
| Best-case improvement | 19.75% |

**Small instances** (n=8, 50 trials, validated against Held-Karp exact optimal):

| Metric | Result |
|---|---|
| Avg deviation from optimal | **2.78%** |
| Matches exact optimal | 21 / 50 (42%) |
| Wins over greedy | 46 / 50 |
| Wins or ties over greedy | 50/50 |

<p>
  <img src="images/chart-quality.svg" width="49%" alt="LK vs Greedy solution quality" />
  <img src="images/chart-improvement.svg" width="49%" alt="LK % improvement over greedy" />
</p>

---

### References

- Karapetyan, D. & Gutin, G. (2011). *Lin-Kernighan Heuristic Adaptations for the Generalized Traveling Salesman Problem.* European Journal of Operational Research, 208(3), 221–232. https://arxiv.org/abs/1003.5330
- Applegate, D., Bixby, R., Chvátal, V. & Cook, W. (2006). *The Traveling Salesman Problem: A Computational Study.* Princeton University Press.
- Martin, O., Otto, S. & Felten, E. (1991). *Large-Step Markov Chains for the Traveling Salesman Problem.* Complex Systems, 5(3), 299–326.

## API

### `POST /`

```json
{
  "products": ["product-abc", "product-xyz", "product-123"],
  "startingPosition": { "x": 0.0, "y": 0.0, "z": 0.0 }
}
```

**Response `200 OK`:**
```json
{
  "pickingOrder": [
    { "productId": "product-abc", "positionId": "shelf-A4" },
    { "productId": "product-123", "positionId": "shelf-B2" },
    { "productId": "product-xyz", "positionId": "shelf-C7" }
  ],
  "distance": 42.7
}
```

**Error responses:**

| Status | Cause |
|---|---|
| `400` | Invalid request body (Zod validation) |
| `400` | Duplicate product IDs in request |
| `404` | Product not found / no available positions (quantity = 0) |
| `502` | Upstream warehouse API error |
| `504` | Warehouse API timeout |

**Constraints:**
- Each product ID must appear **exactly once** in the `products` array. Duplicate IDs are rejected with a 400 error.
- Every ordered product must have at least one warehouse position with `quantity > 0`. Products with all positions out of stock are rejected with a 404 error.

### Warehouse Client

Product positions are fetched from an external warehouse API in parallel (`Promise.all`). The client implements:

- **5-second request timeout** per product via `AbortController`
- **Typed error hierarchy** — `ProductNotFoundError`, `WarehouseApiError`, `WarehouseTimeoutError` — propagated cleanly to the HTTP error handler

## Project Structure

```
src/
  algo/
    optimizer.ts      # Orchestrator — selects algorithm, zero algorithmic logic
    heldKarp.ts       # Exact GTSP via bitmask DP
    adaptedLK.ts      # Iterated LK with double-bridge (C₅²co variant)
    greedyFallback.ts # Nearest-neighbor seed / standalone fallback
  api/
    server.ts         # Fastify setup and centralized error handling
    routes/           # Route registration (no business logic)
    handlers/         # Request validation, client calls, response mapping
  client/
    warehouseClient.ts  # External API client with retry/timeout
    warehouseSchemas.ts # Zod schemas for API responses
  types/              # Shared TypeScript interfaces
  utils/
    distance.ts       # Euclidean distance (knows nothing about products)
    errors.ts         # Typed error classes
tests/
  algo/               # Unit and integration tests for all algorithms
  api/                # Route handler tests
  client/             # Warehouse client mock tests
```

Adding a new algorithm requires changes in exactly two places: the algorithm file, and one line in `optimizer.ts`.

## Setup

**Requirements:** Node.js 20+, pnpm

```bash
pnpm install
```

Copy `.env.example` to `.env` and set:

```env
WAREHOUSE_API_BASE_URL=https://your-warehouse-api.example.com
WAREHOUSE_API_KEY=your-api-key
PORT=3000
```

## Running

```bash
# Development (watch mode)
pnpm dev

# Production
pnpm start
```

## Testing

```bash
# Run all tests
pnpm test

# Watch mode
pnpm test:watch

# Coverage report
pnpm test:coverage
```

## Tech Stack

- **Runtime:** Node.js with `tsx`
- **Framework:** Fastify 5
- **Validation:** Zod 4
- **Language:** TypeScript 5 (strict mode, no `any`)
- **Linting:** Biome
- **Testing:** Vitest
- **Package manager:** pnpm
