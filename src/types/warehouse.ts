/**
 * Shared warehouse domain types.
 * Used by both the API layer and the algo layer.
 */

/**
 * A 3D position in the warehouse coordinate system.
 */
export interface Position {
	x: number;
	y: number;
	z: number;
}

/**
 * A warehouse shelf position where a product is stored.
 */
export interface ProductPosition extends Position {
	positionId: string;
	productId: string;
	quantity: number;
}

/**
 * Input to the optimization algorithm.
 * Maps product IDs to available positions where they can be picked.
 */
export interface OptimizationInput {
	productPositions: Map<string, ProductPosition[]>;
	startingPosition: Position;
}

/**
 * A single pick in the optimized sequence.
 */
export interface Pick {
	productId: string;
	positionId: string;
}

/**
 * Output from the optimization algorithm.
 */
export interface OptimizationResult {
	picks: Pick[];
	totalDistance: number;
}
