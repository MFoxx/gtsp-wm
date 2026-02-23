import type {
	OptimizationResult,
	PickNode,
	Point,
	Product,
} from "../types/index.js";
import { euclidean } from "../utils/distance.js";

/**
 * GTSP-aware nearest neighbor greedy algorithm.
 *
 * At each step, considers all candidate positions of all unvisited products
 * and selects the globally closest one. This simultaneously selects the next
 * product to visit AND which position of that product to pick from.
 *
 * Serves two roles:
 * 1. Safety net when Adapted LK times out
 * 2. Initial tour constructor for Adapted LK
 *
 * Time complexity: O(n² × p) where n = number of products, p = average positions per product.
 * Always polynomial. Always terminates.
 *
 * @param origin - Worker's starting position
 * @param products - List of products, each with one or more candidate positions
 * @returns Fallback pick sequence with total distance
 */
export function greedyFallback(
	origin: Point,
	products: Product[],
): OptimizationResult {
	if (products.length === 0) {
		return { status: "fallback", path: [], distance: 0 };
	}

	const unvisitedProductIds = new Set(
		products.map((product) => product.productId),
	);

	const pickedPath: PickNode[] = [];
	let currentPosition: Point = origin;
	let accumulatedDistance = 0;

	while (unvisitedProductIds.size > 0) {
		const bestNode = findClosestNode(
			currentPosition,
			products,
			unvisitedProductIds,
		);

		if (!bestNode) break;

		accumulatedDistance += euclidean(currentPosition, bestNode);
		pickedPath.push(bestNode);
		currentPosition = bestNode;
		unvisitedProductIds.delete(bestNode.productId);
	}

	return {
		status: "fallback",
		path: pickedPath,
		distance: accumulatedDistance,
	};
}

/**
 * Finds the closest position among all unvisited products.
 * Tiebreaks deterministically by first encountered (product array order, then position array order).
 *
 * @param currentPosition - The current position to measure distances from
 * @param products - All products in the problem
 * @param unvisitedProductIds - Set of product IDs not yet visited
 * @returns The closest PickNode, or null if no unvisited products remain
 */
function findClosestNode(
	currentPosition: Point,
	products: Product[],
	unvisitedProductIds: Set<string>,
): PickNode | null {
	let bestDistance = Number.POSITIVE_INFINITY;
	let bestPickNode: PickNode | null = null;

	for (const product of products) {
		if (!unvisitedProductIds.has(product.productId)) continue;

		for (const position of product.positions) {
			const candidateDistance = euclidean(currentPosition, position);

			if (candidateDistance < bestDistance) {
				bestDistance = candidateDistance;
				bestPickNode = {
					productId: position.productId,
					positionId: position.positionId,
					x: position.x,
					y: position.y,
					z: position.z,
				};
			}
		}
	}

	return bestPickNode;
}
