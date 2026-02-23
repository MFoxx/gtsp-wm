/**
 * Algo-internal domain types.
 * Used exclusively within src/algo/ and src/utils/distance.ts.
 * The API layer uses src/types/warehouse.ts — bridged via the adapter in src/algo/index.ts.
 */

export interface Point {
	x: number;
	y: number;
	z: number;
}

export interface Position extends Point {
	positionId: string;
	productId: string;
	quantity: number;
}

export interface Product {
	productId: string;
	positions: Position[];
}

export interface PickNode {
	productId: string;
	positionId: string;
	x: number;
	y: number;
	z: number;
}

/**
 * Discriminated union — caller always knows which tier produced the result.
 * - "optimal": Held-Karp exact solution (n ≤ 12)
 * - "heuristic": Adapted LK completed within timeout
 * - "fallback": Greedy nearest neighbor (safety net or LK timeout)
 */
export type OptimizationResult =
	| { status: "optimal"; path: PickNode[]; distance: number }
	| { status: "heuristic"; path: PickNode[]; distance: number }
	| { status: "fallback"; path: PickNode[]; distance: number };
