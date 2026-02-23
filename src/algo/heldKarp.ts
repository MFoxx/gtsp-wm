import type { OptimizationResult, PickNode, Point, Product } from "../types/index.js";
import { euclidean } from "../utils/distance.js";

/**
 * Safety guard — do not call for n > this value.
 * Time complexity O(n² × 2ⁿ × p²): at n=12, p≈3 this is ~1.5M operations, acceptable.
 */
const HELD_KARP_MAX_PRODUCTS = 12;

/** Sentinel for uninitialized DP cells */
const UNINITIALIZED = Number.POSITIVE_INFINITY;

type ParentEntry = { previousProductIndex: number; previousPositionIndex: number };

/**
 * Exact GTSP solver using the Held-Karp bitmask DP algorithm.
 * Uses a 3D DP state dp[mask][lastProduct][lastPosition] to correctly track
 * the departure location for each state — necessary for GTSP where each product
 * has multiple candidate positions.
 *
 * Time complexity:  O(n² × 2ⁿ × p²) where n = products, p = avg positions per product.
 * Space complexity: O(n × p × 2ⁿ)
 *
 * @param origin   - Worker's starting position
 * @param products - List of products, each with one or more candidate positions
 * @returns Exact optimal pick sequence with total distance
 */
export function heldKarp(origin: Point, products: Product[]): OptimizationResult {
	const productCount = products.length;

	if (productCount > HELD_KARP_MAX_PRODUCTS) {
		throw new Error(
			`heldKarp called with ${productCount} products; maximum is ${HELD_KARP_MAX_PRODUCTS}.`,
		);
	}

	const stateCount = 1 << productCount;

	// dp[mask][productIndex][positionIndex] = min cost to visit `mask`, arriving at positionIndex
	const dpTable = buildDpTable(products, stateCount);

	// parentTable[mask][productIndex][positionIndex] = predecessor state
	const parentTable = buildParentTable(products, stateCount);

	initializeBaseCase(dpTable, parentTable, products, origin);
	fillTransitions(dpTable, parentTable, products, productCount, stateCount);

	return reconstructPath(dpTable, parentTable, products, productCount, stateCount);
}

/** Allocates the 3D DP table, initialised to UNINITIALIZED. */
function buildDpTable(products: Product[], stateCount: number): number[][][] {
	return Array.from({ length: stateCount }, () =>
		products.map((product) =>
			new Array<number>(product.positions.length).fill(UNINITIALIZED),
		),
	);
}

/** Allocates the 3D parent table, initialised to null. */
function buildParentTable(
	products: Product[],
	stateCount: number,
): Array<Array<Array<ParentEntry | null>>> {
	return Array.from({ length: stateCount }, () =>
		products.map((product) =>
			new Array<ParentEntry | null>(product.positions.length).fill(null),
		),
	);
}

/**
 * Base cases: cost of visiting each product first, directly from origin.
 * Each position of each product gets its own entry.
 */
function initializeBaseCase(
	dpTable: number[][][],
	parentTable: Array<Array<Array<ParentEntry | null>>>,
	products: Product[],
	origin: Point,
): void {
	for (
		let productIndex = 0;
		productIndex < products.length;
		productIndex++
	) {
		const product = products[productIndex];
		if (!product) continue;

		const mask = 1 << productIndex;

		for (
			let positionIndex = 0;
			positionIndex < product.positions.length;
			positionIndex++
		) {
			const position = product.positions[positionIndex];
			if (!position) continue;

			const productDp = dpTable[mask]?.[productIndex];
			const productParent = parentTable[mask]?.[productIndex];
			if (!productDp || !productParent) continue;

			productDp[positionIndex] = euclidean(origin, position);
			productParent[positionIndex] = {
				previousProductIndex: -1,
				previousPositionIndex: -1,
			};
		}
	}
}

/**
 * Fills the DP transition table.
 * For every reachable state (mask, lastProduct, lastPosIndex), tries extending
 * to each unvisited product via each of its positions.
 */
function fillTransitions(
	dpTable: number[][][],
	parentTable: Array<Array<Array<ParentEntry | null>>>,
	products: Product[],
	productCount: number,
	stateCount: number,
): void {
	for (let mask = 1; mask < stateCount; mask++) {
		for (
			let lastProductIndex = 0;
			lastProductIndex < productCount;
			lastProductIndex++
		) {
			if (!(mask & (1 << lastProductIndex))) continue;

			const lastProduct = products[lastProductIndex];
			if (!lastProduct) continue;

			for (
				let lastPosIndex = 0;
				lastPosIndex < lastProduct.positions.length;
				lastPosIndex++
			) {
				const currentCost =
					dpTable[mask]?.[lastProductIndex]?.[lastPosIndex] ?? UNINITIALIZED;
				if (currentCost === UNINITIALIZED) continue;

				const lastPosition = lastProduct.positions[lastPosIndex];
				if (!lastPosition) continue;

				for (
					let nextProductIndex = 0;
					nextProductIndex < productCount;
					nextProductIndex++
				) {
					if (mask & (1 << nextProductIndex)) continue;

					extendToProduct(
						dpTable,
						parentTable,
						products,
						mask,
						lastProductIndex,
						lastPosIndex,
						nextProductIndex,
						currentCost,
						lastPosition,
					);
				}
			}
		}
	}
}

/** Updates dp and parent for all positions of nextProduct from the current state. */
function extendToProduct(
	dpTable: number[][][],
	parentTable: Array<Array<Array<ParentEntry | null>>>,
	products: Product[],
	mask: number,
	lastProductIndex: number,
	lastPosIndex: number,
	nextProductIndex: number,
	currentCost: number,
	lastPosition: Point,
): void {
	const nextProduct = products[nextProductIndex];
	if (!nextProduct) return;

	const newMask = mask | (1 << nextProductIndex);

	for (
		let nextPosIndex = 0;
		nextPosIndex < nextProduct.positions.length;
		nextPosIndex++
	) {
		const nextPosition = nextProduct.positions[nextPosIndex];
		if (!nextPosition) continue;

		const newCost = currentCost + euclidean(lastPosition, nextPosition);
		const existing =
			dpTable[newMask]?.[nextProductIndex]?.[nextPosIndex] ?? UNINITIALIZED;

		if (newCost < existing) {
			const productDp = dpTable[newMask]?.[nextProductIndex];
			const productParent = parentTable[newMask]?.[nextProductIndex];
			if (!productDp || !productParent) continue;

			productDp[nextPosIndex] = newCost;
			productParent[nextPosIndex] = {
				previousProductIndex: lastProductIndex,
				previousPositionIndex: lastPosIndex,
			};
		}
	}
}

/**
 * Finds the globally minimum (lastProduct, lastPosition) across the full-mask row
 * and backtracks through the parent table to reconstruct the optimal path.
 */
function reconstructPath(
	dpTable: number[][][],
	parentTable: Array<Array<Array<ParentEntry | null>>>,
	products: Product[],
	productCount: number,
	stateCount: number,
): OptimizationResult {
	const fullMask = stateCount - 1;

	let bestDistance = UNINITIALIZED;
	let bestLastProductIndex = -1;
	let bestLastPosIndex = -1;

	for (
		let productIndex = 0;
		productIndex < productCount;
		productIndex++
	) {
		const product = products[productIndex];
		if (!product) continue;

		for (
			let posIndex = 0;
			posIndex < product.positions.length;
			posIndex++
		) {
			const cost = dpTable[fullMask]?.[productIndex]?.[posIndex] ?? UNINITIALIZED;
			if (cost < bestDistance) {
				bestDistance = cost;
				bestLastProductIndex = productIndex;
				bestLastPosIndex = posIndex;
			}
		}
	}

	if (bestLastProductIndex === -1) {
		return { status: "optimal", path: [], distance: 0 };
	}

	return {
		status: "optimal",
		path: backtrackPath(
			parentTable,
			products,
			fullMask,
			bestLastProductIndex,
			bestLastPosIndex,
		),
		distance: bestDistance,
	};
}

/**
 * Backtracks through the parent table to produce the ordered PickNode path.
 * Collects nodes in reverse order, then reverses before returning.
 */
function backtrackPath(
	parentTable: Array<Array<Array<ParentEntry | null>>>,
	products: Product[],
	fullMask: number,
	lastProductIndex: number,
	lastPosIndex: number,
): PickNode[] {
	const reversedPath: PickNode[] = [];
	let currentMask = fullMask;
	let currentProductIndex = lastProductIndex;
	let currentPosIndex = lastPosIndex;

	while (currentProductIndex !== -1) {
		const parent =
			parentTable[currentMask]?.[currentProductIndex]?.[currentPosIndex];
		if (!parent) break;

		const product = products[currentProductIndex];
		const position = product?.positions[currentPosIndex];
		if (!product || !position) break;

		reversedPath.push({
			productId: product.productId,
			positionId: position.positionId,
			x: position.x,
			y: position.y,
			z: position.z,
		});

		currentMask = currentMask ^ (1 << currentProductIndex);
		const nextProductIndex = parent.previousProductIndex;
		const nextPosIndex = parent.previousPositionIndex;
		currentProductIndex = nextProductIndex;
		currentPosIndex = nextPosIndex;
	}

	return reversedPath.reverse();
}
