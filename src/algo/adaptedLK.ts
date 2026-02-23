import type {
	OptimizationResult,
	PickNode,
	Point,
	Product,
} from "../types/index.js";
import { euclidean } from "../utils/distance.js";
import { greedyFallback } from "./greedyFallback.js";

/** Milliseconds before LK is considered non-converging and fallback triggers */
const LK_TIMEOUT_MS = 5000;

/** How often (in outer iterations) to check elapsed time against timeout */
const TIMEOUT_CHECK_INTERVAL = 500;

/** Maximum backtracking depth for LK moves = α */
const BACKTRACK_DEPTH = 2;

/** Number of nearest neighbors in the candidate list = x parameter */
const CANDIDATE_LIST_SIZE = 25;

/** Maximum number of iterated LK restarts with double-bridge perturbation */
const MAX_ITERATED_RESTARTS = 3;

/** Minimum path length for double-bridge to produce a meaningful 4-segment perturbation */
const DOUBLE_BRIDGE_MIN_LENGTH = 8;

/**
 * Double-bridge perturbation for iterated LK.
 *
 * Splits the path into 4 segments at 3 random cut points and reconnects
 * as A + C + B + D. This is a non-sequential move that cannot be reached
 * by any sequence of 2-opt or 3-opt moves, making it effective at escaping
 * local optima
 *
 * Returns a copy of the input unchanged if the path has fewer than
 * DOUBLE_BRIDGE_MIN_LENGTH nodes, since meaningful 4-segment perturbation
 * requires sufficient length.
 *
 * @param productOrder - Current tour permutation (not mutated)
 * @returns A new permuted array with double-bridge applied
 */
export function doubleBridge(productOrder: number[]): number[] {
	const orderLength = productOrder.length;

	if (orderLength < DOUBLE_BRIDGE_MIN_LENGTH) {
		return [...productOrder];
	}

	// Pick 3 distinct cut points in [1, orderLength-1] to create 4 non-empty segments
	const cutPoints: number[] = [];
	while (cutPoints.length < 3) {
		const cut = 1 + Math.floor(Math.random() * (orderLength - 1));
		if (!cutPoints.includes(cut)) {
			cutPoints.push(cut);
		}
	}
	cutPoints.sort((first, second) => first - second);

	const [cut1, cut2, cut3] = cutPoints as [number, number, number];

	const segmentA = productOrder.slice(0, cut1);
	const segmentB = productOrder.slice(cut1, cut2);
	const segmentC = productOrder.slice(cut2, cut3);
	const segmentD = productOrder.slice(cut3);

	// Reconnect as A + C + B + D (standard double-bridge perturbation)
	return [...segmentA, ...segmentC, ...segmentB, ...segmentD];
}

/**
 * Adapted Lin-Kernighan heuristic for GTSP (C_5^{2co} variant).
 *
 * Uses greedy nearest neighbor as the initial solution, then iteratively
 * applies 2-opt moves with LK-style backtracking (α=2) restricted to
 * the 5 nearest neighbors (candidate list). After each accepted improvement,
 * Cluster Optimization re-selects optimal positions and candidate lists
 * are rebuilt.
 *
 * Wrapped in an iterated loop with double-bridge perturbation: after each
 * LK convergence, the global best path is perturbed and LK restarts.
 * Capped at MAX_ITERATED_RESTARTS restarts or timeout.
 *
 * Time complexity: O(restarts × n × x² × α) per full run, bounded by timeout.
 *
 * @param origin   - Worker's starting position
 * @param products - List of products, each with one or more candidate positions
 * @returns Heuristic pick sequence with total distance
 */
export function adaptedLK(
	origin: Point,
	products: Product[],
): OptimizationResult {
	const productCount = products.length;

	if (productCount === 0) {
		return { status: "heuristic", path: [], distance: 0 };
	}

	const greedyResult = greedyFallback(origin, products);

	if (productCount === 1) {
		return {
			status: "heuristic",
			path: greedyResult.path,
			distance: greedyResult.distance,
		};
	}

	const { productOrder } = extractTourState(products, greedyResult.path);

	// Apply CO to the greedy ordering to get optimal positions before LK begins
	const initialCO = clusterOptimize(origin, products, productOrder);
	let currentPositionIndices = initialCO.positionIndices;
	let currentDistance = initialCO.distance;

	// Build initial candidate lists from CO-optimized positions
	let candidateLists = buildCandidateLists(
		products,
		productOrder,
		currentPositionIndices,
	);


	const startTime = Date.now();

	// Track global best across all iterated restarts
	let globalBestOrder = [...productOrder];
	let globalBestPositionIndices = [...currentPositionIndices];
	let globalBestDistance = currentDistance;
	let timedOut = false;

	for (
		let restartIndex = 0;
		restartIndex < MAX_ITERATED_RESTARTS;
		restartIndex++
	) {

		const convergenceResult = runLKToConvergence(
			origin,
			products,
			productOrder,
			currentPositionIndices,
			candidateLists,
			currentDistance,
			startTime,
		);

		// Update global best if this restart found a shorter path
		if (convergenceResult.distance < globalBestDistance) {
			globalBestDistance = convergenceResult.distance;
			globalBestOrder = [...productOrder];
			globalBestPositionIndices = [...convergenceResult.positionIndices];
		}

		if (convergenceResult.timedOut) {
			timedOut = true;
			break;
		}

		// Last restart — no perturbation needed
		if (restartIndex === MAX_ITERATED_RESTARTS - 1) break;

		// Perturb from global best (not last local optimum)
		const perturbedOrder = doubleBridge(globalBestOrder);
		for (let index = 0; index < perturbedOrder.length; index++) {
			productOrder[index] = perturbedOrder[index] as number;
		}

		// CO re-optimizes positions for the perturbed ordering
		const coResult = clusterOptimize(origin, products, productOrder);
		currentPositionIndices = coResult.positionIndices;
		currentDistance = coResult.distance;

		candidateLists = buildCandidateLists(
			products,
			productOrder,
			currentPositionIndices,
		);
	}


	const path = buildPickNodes(
		products,
		globalBestOrder,
		globalBestPositionIndices,
	);

	return {
		status: timedOut ? "fallback" : "heuristic",
		path,
		distance: globalBestDistance,
	};
}

/**
 * Runs a single LK convergence pass: iterates over edges applying 2-opt moves
 * with backtracking until no further improvement is found (idle counter reaches
 * productCount) or timeout fires.
 *
 * Mutates productOrder in place via apply2OptInPlace. Returns the final
 * positionIndices and distance after convergence.
 *
 * @param origin              - Worker starting position
 * @param products            - Product list
 * @param productOrder        - Tour permutation (mutated in place)
 * @param initialPositionIndices - Position selections at start of this pass
 * @param initialCandidateLists  - Candidate lists at start of this pass
 * @param initialDistance     - Total distance at start of this pass
 * @param startTime           - Timestamp from the outer iterated loop (for timeout)
 * @returns Final position indices, distance, and whether timeout occurred
 */
function runLKToConvergence(
	origin: Point,
	products: Product[],
	productOrder: number[],
	initialPositionIndices: number[],
	initialCandidateLists: number[][],
	initialDistance: number,
	startTime: number,
): { positionIndices: number[]; distance: number; timedOut: boolean } {
	const productCount = productOrder.length;
	let currentPositionIndices = initialPositionIndices;
	let candidateLists = initialCandidateLists;
	let currentDistance = initialDistance;

	let idleCount = 0;
	let outerIteration = 0;
	let edgeIndex = 0;
	let improvementCount = 0;

	while (idleCount < productCount) {
		if (outerIteration % TIMEOUT_CHECK_INTERVAL === 0) {
			if (Date.now() - startTime > LK_TIMEOUT_MS) {
				return {
					positionIndices: currentPositionIndices,
					distance: currentDistance,
					timedOut: true,
				};
			}
		}

		const improved = improvePath(
			origin,
			products,
			productOrder,
			currentPositionIndices,
			candidateLists,
			currentDistance,
			currentDistance,
			edgeIndex,
			1,
		);

		if (improved !== null) {
			improvementCount++;

			// Improvement found — apply CO and rebuild candidate lists
			const coResult = clusterOptimize(origin, products, productOrder);
			currentPositionIndices = coResult.positionIndices;
			currentDistance = coResult.distance;

			candidateLists = buildCandidateLists(
				products,
				productOrder,
				currentPositionIndices,
			);

			idleCount = 0;
		} else {
			idleCount++;
		}

		edgeIndex = (edgeIndex + 1) % productCount;
		outerIteration++;
	}


	return {
		positionIndices: currentPositionIndices,
		distance: currentDistance,
		timedOut: false,
	};
}

/**
 * Builds candidate lists for each tour slot.
 *
 * For each slot, computes the Euclidean distance to all other slots using
 * their currently selected positions, then keeps the CANDIDATE_LIST_SIZE
 * nearest as candidates for 2-opt moves.
 *
 * Rebuilt after every CO pass since CO may change positionIndices.
 *
 * Time: O(n² log n) due to sorting per slot (dominated by sort, not distance calc).
 *
 * @param products        - Product list
 * @param productOrder    - Current tour permutation
 * @param positionIndices - Current position selections (from CO)
 * @returns candidateLists[slotIndex] = array of up to CANDIDATE_LIST_SIZE nearest slot indices
 */
function buildCandidateLists(
	products: Product[],
	productOrder: number[],
	positionIndices: number[],
): number[][] {
	const tourLength = productOrder.length;
	const candidateLists: number[][] = [];

	for (let slotIndex = 0; slotIndex < tourLength; slotIndex++) {
		const slotPoint = getSlotPoint(
			products,
			productOrder,
			positionIndices,
			slotIndex,
		);

		const neighbors: { otherSlot: number; distance: number }[] = [];
		for (let otherSlot = 0; otherSlot < tourLength; otherSlot++) {
			if (otherSlot === slotIndex) continue;
			const otherPoint = getSlotPoint(
				products,
				productOrder,
				positionIndices,
				otherSlot,
			);
			neighbors.push({
				otherSlot,
				distance: euclidean(slotPoint, otherPoint),
			});
		}

		neighbors.sort(
			(neighborA, neighborB) => neighborA.distance - neighborB.distance,
		);
		const listSize = Math.min(CANDIDATE_LIST_SIZE, neighbors.length);
		const candidates: number[] = [];
		for (let neighborIndex = 0; neighborIndex < listSize; neighborIndex++) {
			const neighbor = neighbors[neighborIndex];
			if (neighbor) {
				candidates.push(neighbor.otherSlot);
			}
		}

		candidateLists.push(candidates);
	}

	return candidateLists;
}

/**
 * Extracts internal tour representation from a PickNode path.
 * Maps each PickNode back to its product index and position index within that product.
 *
 * @param products - Product list defining the index space
 * @param path     - Ordered PickNode sequence from greedy or previous solution
 * @returns Parallel arrays of product order and position indices
 */
function extractTourState(
	products: Product[],
	path: PickNode[],
): { productOrder: number[]; positionIndices: number[] } {
	const productIdToIndex = new Map<string, number>();
	for (let productIndex = 0; productIndex < products.length; productIndex++) {
		const product = products[productIndex];
		if (product) {
			productIdToIndex.set(product.productId, productIndex);
		}
	}

	const productOrder: number[] = [];
	const positionIndices: number[] = [];

	for (const node of path) {
		const productIndex = productIdToIndex.get(node.productId);
		if (productIndex === undefined) continue;

		const product = products[productIndex];
		if (!product) continue;

		const positionIndex = product.positions.findIndex(
			(position) => position.positionId === node.positionId,
		);

		productOrder.push(productIndex);
		positionIndices.push(positionIndex === -1 ? 0 : positionIndex);
	}

	return { productOrder, positionIndices };
}

/**
 * Builds a PickNode path from internal tour representation.
 *
 * @param products        - Product list
 * @param productOrder    - Permutation of product indices
 * @param positionIndices - Position index per product slot
 * @returns Ordered PickNode sequence
 */
function buildPickNodes(
	products: Product[],
	productOrder: number[],
	positionIndices: number[],
): PickNode[] {
	const path: PickNode[] = [];

	for (let slotIndex = 0; slotIndex < productOrder.length; slotIndex++) {
		const productIndex = productOrder[slotIndex];
		const posIndex = positionIndices[slotIndex];
		if (productIndex === undefined || posIndex === undefined) continue;

		const product = products[productIndex];
		if (!product) continue;

		const position = product.positions[posIndex];
		if (!position) continue;

		path.push({
			productId: product.productId,
			positionId: position.positionId,
			x: position.x,
			y: position.y,
			z: position.z,
		});
	}

	return path;
}

/**
 * Gets the 3D coordinates of a tour slot given the internal representation.
 *
 * @param products        - Product list
 * @param productOrder    - Tour permutation
 * @param positionIndices - Position selections
 * @param slotIndex       - Which slot to look up
 * @returns The Point for that slot
 */
function getSlotPoint(
	products: Product[],
	productOrder: number[],
	positionIndices: number[],
	slotIndex: number,
): Point {
	const productIndex = productOrder[slotIndex];
	const posIndex = positionIndices[slotIndex];
	if (productIndex === undefined || posIndex === undefined) {
		return { x: 0, y: 0, z: 0 };
	}
	const product = products[productIndex];
	if (!product) return { x: 0, y: 0, z: 0 };
	const position = product.positions[posIndex];
	if (!position) return { x: 0, y: 0, z: 0 };
	return position;
}

/**
 * Computes the distance delta from applying a 2-opt reversal of segment [segStart, segEnd].
 *
 * For a Hamiltonian path (no return to origin):
 * - Removes edges entering segStart and leaving segEnd
 * - Adds edges entering the reversed segment and leaving it
 * - Boundary cases: segStart=0 changes edge from origin; segEnd=n-1 has no right edge
 *
 * @returns The change in total distance (negative means improvement)
 */
function compute2OptDelta(
	origin: Point,
	products: Product[],
	productOrder: number[],
	positionIndices: number[],
	segStart: number,
	segEnd: number,
): number {
	const tourLength = productOrder.length;

	const segStartPoint = getSlotPoint(
		products,
		productOrder,
		positionIndices,
		segStart,
	);
	const segEndPoint = getSlotPoint(
		products,
		productOrder,
		positionIndices,
		segEnd,
	);

	// Left side: the point before segStart (origin if segStart === 0)
	const leftPoint =
		segStart === 0
			? origin
			: getSlotPoint(products, productOrder, positionIndices, segStart - 1);

	// Old left edge: leftPoint → tour[segStart]
	// New left edge: leftPoint → tour[segEnd] (after reversal, segEnd becomes first in segment)
	const oldLeftEdge = euclidean(leftPoint, segStartPoint);
	const newLeftEdge = euclidean(leftPoint, segEndPoint);

	let delta = newLeftEdge - oldLeftEdge;

	// Right side: the point after segEnd (if segEnd < tourLength - 1)
	if (segEnd < tourLength - 1) {
		const rightPoint = getSlotPoint(
			products,
			productOrder,
			positionIndices,
			segEnd + 1,
		);

		// Old right edge: tour[segEnd] → rightPoint
		// New right edge: tour[segStart] → rightPoint (after reversal, segStart becomes last)
		const oldRightEdge = euclidean(segEndPoint, rightPoint);
		const newRightEdge = euclidean(segStartPoint, rightPoint);

		delta += newRightEdge - oldRightEdge;
	}

	return delta;
}

/**
 * Applies a 2-opt segment reversal in-place on both parallel arrays.
 * Reverses the sub-arrays productOrder[segStart..segEnd] and positionIndices[segStart..segEnd].
 */
function apply2OptInPlace(
	productOrder: number[],
	positionIndices: number[],
	segStart: number,
	segEnd: number,
): void {
	let left = segStart;
	let right = segEnd;

	while (left < right) {
		const tempProduct = productOrder[left];
		const tempPosition = positionIndices[left];

		productOrder[left] = productOrder[right] as number;
		positionIndices[left] = positionIndices[right] as number;
		productOrder[right] = tempProduct as number;
		positionIndices[right] = tempPosition as number;

		left++;
		right--;
	}
}

/**
 * Recursive LK improvement procedure with backtracking depth α,
 * restricted to the candidate list of the open edge (C_5 variant).
 *
 * At depth ≤ BACKTRACK_DEPTH: iterates over candidate list exhaustively.
 * At depth > BACKTRACK_DEPTH: picks the single best from candidate list (greedy).
 *
 * When an improvement is found (total distance decreases vs original), the move is kept
 * and the function returns the new distance. Otherwise, all moves are undone.
 *
 * Two distance values are tracked:
 * - originalDistance: the distance before any moves in this improvement attempt (acceptance criterion)
 * - accumulatedDistance: the distance after all moves applied so far (for computing next delta result)
 *
 * @param origin              - Worker starting position
 * @param products            - Product list
 * @param productOrder        - Current tour ordering (mutated in place on success)
 * @param positionIndices     - Current position selections (mutated in place on success)
 * @param candidateLists      - Precomputed nearest-neighbor lists per slot
 * @param originalDistance    - Distance before any moves (used for acceptance check)
 * @param accumulatedDistance - Distance after all moves applied so far at previous depths
 * @param openEdgeIndex       - The tour slot index where the search begins
 * @param depth               - Current recursion depth
 * @returns New total distance if improvement found, null otherwise
 */
function improvePath(
	origin: Point,
	products: Product[],
	productOrder: number[],
	positionIndices: number[],
	candidateLists: number[][],
	originalDistance: number,
	accumulatedDistance: number,
	openEdgeIndex: number,
	depth: number,
): number | null {
	const candidates = candidateLists[openEdgeIndex] ?? [];


	if (depth <= BACKTRACK_DEPTH) {
		// Exhaustive: try all candidates from the candidate list
		for (const candidateSlot of candidates) {
			const segStart = Math.min(openEdgeIndex, candidateSlot);
			const actualSegEnd = Math.max(openEdgeIndex, candidateSlot);

			// Skip trivial moves (no reversal or single element)
			if (actualSegEnd - segStart < 1) continue;

			const delta = compute2OptDelta(
				origin,
				products,
				productOrder,
				positionIndices,
				segStart,
				actualSegEnd,
			);

			// Apply the move
			apply2OptInPlace(productOrder, positionIndices, segStart, actualSegEnd);
			const newDistance = accumulatedDistance + delta;


			// Check if cumulative improvement beats the original distance
			if (newDistance < originalDistance - 1e-10) {
				return newDistance;
			}

			// Try deeper if within backtracking depth
			if (depth < BACKTRACK_DEPTH) {
				const deeperResult = improvePath(
					origin,
					products,
					productOrder,
					positionIndices,
					candidateLists,
					originalDistance,
					newDistance,
					actualSegEnd,
					depth + 1,
				);
				if (deeperResult !== null) {
					return deeperResult;
				}
			}

			// Undo the move
			apply2OptInPlace(productOrder, positionIndices, segStart, actualSegEnd);
		}
	} else {
		// Beyond backtracking depth: pick single best from candidate list
		let bestDelta = 0;
		let bestSegStart = -1;
		let bestSegEnd = -1;

		for (const candidateSlot of candidates) {
			const segStart = Math.min(openEdgeIndex, candidateSlot);
			const actualSegEnd = Math.max(openEdgeIndex, candidateSlot);

			if (actualSegEnd - segStart < 1) continue;

			const delta = compute2OptDelta(
				origin,
				products,
				productOrder,
				positionIndices,
				segStart,
				actualSegEnd,
			);

			if (delta < bestDelta) {
				bestDelta = delta;
				bestSegStart = segStart;
				bestSegEnd = actualSegEnd;
			}
		}


		if (bestSegStart !== -1 && bestSegEnd !== -1) {
			apply2OptInPlace(productOrder, positionIndices, bestSegStart, bestSegEnd);
			const newDistance = accumulatedDistance + bestDelta;

			// Check cumulative improvement against original distance
			if (newDistance < originalDistance - 1e-10) {
				return newDistance;
			}

			// Undo
			apply2OptInPlace(productOrder, positionIndices, bestSegStart, bestSegEnd);
		}
	}

	return null;
}

/**
 * Cluster Optimization via dynamic programming.
 *
 * Given a fixed product ordering, finds the optimal position selection per product
 * that minimizes total path distance from origin through all products in order.
 *
 * Time:  O(n × p²) where n = product count, p = max positions per product
 * Space: O(n × p) for the parent table
 *
 * @param origin       - Worker starting position
 * @param products     - Product list
 * @param productOrder - Fixed permutation of product indices
 * @returns Optimal position indices and total distance for the given ordering
 */
function clusterOptimize(
	origin: Point,
	products: Product[],
	productOrder: number[],
): { positionIndices: number[]; distance: number } {
	const stepCount = productOrder.length;

	if (stepCount === 0) {
		return { positionIndices: [], distance: 0 };
	}

	const firstProductIndex = productOrder[0];
	if (firstProductIndex === undefined) {
		return { positionIndices: [], distance: 0 };
	}

	const firstProduct = products[firstProductIndex];
	if (!firstProduct) {
		return { positionIndices: [], distance: 0 };
	}

	// dp[posIdx] = min distance from origin through order[0..currentStep],
	// arriving at that position index of the current step's product
	let previousDp: number[] = [];
	const parentTable: number[][] = [];

	// Base case: step 0 — distance from origin to each position of the first product
	const firstPositionCount = firstProduct.positions.length;
	previousDp = new Array<number>(firstPositionCount);
	parentTable.push(new Array<number>(firstPositionCount).fill(-1));

	for (let posIndex = 0; posIndex < firstPositionCount; posIndex++) {
		const position = firstProduct.positions[posIndex];
		if (!position) {
			previousDp[posIndex] = Number.POSITIVE_INFINITY;
			continue;
		}
		previousDp[posIndex] = euclidean(origin, position);
	}

	// Transition: for each subsequent step, find optimal predecessor position
	for (let step = 1; step < stepCount; step++) {
		const currentProductIndex = productOrder[step];
		if (currentProductIndex === undefined) continue;

		const currentProduct = products[currentProductIndex];
		if (!currentProduct) continue;

		const previousProductIndex = productOrder[step - 1];
		if (previousProductIndex === undefined) continue;

		const previousProduct = products[previousProductIndex];
		if (!previousProduct) continue;

		const currentPositionCount = currentProduct.positions.length;
		const currentDp = new Array<number>(currentPositionCount).fill(
			Number.POSITIVE_INFINITY,
		);
		const currentParent = new Array<number>(currentPositionCount).fill(0);

		for (
			let currentPosIndex = 0;
			currentPosIndex < currentPositionCount;
			currentPosIndex++
		) {
			const currentPosition = currentProduct.positions[currentPosIndex];
			if (!currentPosition) continue;

			for (
				let prevPosIndex = 0;
				prevPosIndex < previousProduct.positions.length;
				prevPosIndex++
			) {
				const previousPosition = previousProduct.positions[prevPosIndex];
				if (!previousPosition) continue;

				const prevCost = previousDp[prevPosIndex];
				if (prevCost === undefined || prevCost === Number.POSITIVE_INFINITY)
					continue;

				const candidateCost =
					prevCost + euclidean(previousPosition, currentPosition);

				const currentBest =
					currentDp[currentPosIndex] ?? Number.POSITIVE_INFINITY;
				if (candidateCost < currentBest) {
					currentDp[currentPosIndex] = candidateCost;
					currentParent[currentPosIndex] = prevPosIndex;
				}
			}
		}

		previousDp = currentDp;
		parentTable.push(currentParent);
	}

	// Find the best final position
	let bestFinalCost = Number.POSITIVE_INFINITY;
	let bestFinalPosIndex = 0;

	for (let posIndex = 0; posIndex < previousDp.length; posIndex++) {
		const cost = previousDp[posIndex];
		if (cost !== undefined && cost < bestFinalCost) {
			bestFinalCost = cost;
			bestFinalPosIndex = posIndex;
		}
	}

	// Backtrack to reconstruct position indices
	const positionIndices = new Array<number>(stepCount);
	positionIndices[stepCount - 1] = bestFinalPosIndex;

	for (let step = stepCount - 1; step > 0; step--) {
		const parent = parentTable[step];
		const currentPosIndex = positionIndices[step];
		if (!parent || currentPosIndex === undefined) continue;
		positionIndices[step - 1] = parent[currentPosIndex] ?? 0;
	}


	return { positionIndices, distance: bestFinalCost };
}
