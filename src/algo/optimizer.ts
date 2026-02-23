import type {
	OptimizationResult,
	PickNode,
	Point,
	Product,
} from "../types/index.js";
import { euclidean } from "../utils/distance.js";
import { adaptedLK } from "./adaptedLK.js";
import { heldKarp } from "./heldKarp.js";

/**
 * Maximum product count for which Held-Karp runs in acceptable time.
 * HK is O(n² × 2ⁿ) — reasonably safe up to n=12, degrades at n=13+.
 */
const HELD_KARP_MAX_PRODUCTS = 12;

/**
 * Orchestrator — selects which algorithm to run based on input size.
 * Contains zero algorithmic logic. Distance calculations and loop structures
 * belong in the individual algorithm files.
 *
 * Adding a new algorithm requires changes in exactly two places:
 * 1. The new algorithm file
 * 2. One line in this orchestrator
 *
 * @param origin - Worker's starting position
 * @param products - List of products, each with one or more candidate positions
 * @returns Optimization result from the selected algorithm tier
 */
export function optimize(
	origin: Point,
	products: Product[],
): OptimizationResult {
	const productCount = products.length;

	if (productCount === 0) {
		return { status: "optimal", path: [], distance: 0 };
	}

	const firstProduct = products[0];
	if (productCount === 1 && firstProduct) {
		return solveTrivial(origin, firstProduct);
	}

	if (productCount > HELD_KARP_MAX_PRODUCTS) {
		return adaptedLK(origin, products);
	}

	return heldKarp(origin, products);
}

/**
 * Handles the trivial single-product case.
 * Selects the position closest to the origin from the product's candidates.
 *
 * @param origin - Worker's starting position
 * @param product - The single product to pick
 * @returns Optimal result for one product
 */
function solveTrivial(origin: Point, product: Product): OptimizationResult {
	let bestDistance = Number.POSITIVE_INFINITY;
	let bestPickNode: PickNode | null = null;

	for (const position of product.positions) {
		const candidateDistance = euclidean(origin, position);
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

	if (!bestPickNode) {
		// A product with zero positions should not reach this code path.
		// The API layer validates that all products have at least one position.
		return { status: "optimal", path: [], distance: 0 };
	}

	return {
		status: "optimal",
		path: [bestPickNode],
		distance: bestDistance,
	};
}
