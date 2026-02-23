import type { Point, Position, Product } from "../types/index.js";
import type {
	OptimizationInput,
	OptimizationResult,
} from "../types/warehouse.js";
import { optimize } from "./optimizer.js";

/**
 * Adapter between the node server types and the algo types.
 *
 * Converts OptimizationInput (Map-based) to Product[] + Point,
 * delegates to the algo orchestrator, and converts back.
 * 
 * This guaruantes future extensibility: changes to the external API would be changed here, 
 * and only here, as well as changing the algos or their output, it would be remaped here
 *
 * @param input - Product positions and starting position
 * @returns Optimized picking sequence and total distance
 */
export function optimizePickingOrder(
	input: OptimizationInput,
): OptimizationResult {
	const products: Product[] = [];

	for (const [productId, productPositions] of input.productPositions) {
		const positions: Position[] = productPositions.map((productPosition) => ({
			positionId: productPosition.positionId,
			productId: productPosition.productId,
			quantity: productPosition.quantity,
			x: productPosition.x,
			y: productPosition.y,
			z: productPosition.z,
		}));
		products.push({ productId, positions });
	}

	const origin: Point = {
		x: input.startingPosition.x,
		y: input.startingPosition.y,
		z: input.startingPosition.z,
	};

	const algoResult = optimize(origin, products);

	// The status field is intentionally dropped as it's not
	// specified in the output
	return {
		picks: algoResult.path.map((node) => ({
			productId: node.productId,
			positionId: node.positionId,
		})),
		totalDistance: algoResult.distance,
	};
}
