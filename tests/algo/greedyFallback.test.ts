import { describe, expect, it } from "vitest";
import { greedyFallback } from "../../src/algo/greedyFallback.js";
import { heldKarp } from "../../src/algo/heldKarp.js";
import {
	FIVE_PRODUCTS,
	generateWarehouse,
	ORIGIN_ZERO,
	SINGLE_PRODUCT_MULTIPLE_POSITIONS,
	SINGLE_PRODUCT_SINGLE_POSITION,
	THREE_PRODUCTS_COLLINEAR,
	TWO_PRODUCTS_MULTIPLE_POSITIONS,
	TWO_PRODUCTS_SINGLE_POSITIONS,
} from "./fixtures/index.js";
import { MANUAL_CASE_1, MANUAL_CASE_2 } from "./fixtures/fixtures_manual.js";

describe("greedyFallback", () => {
	it("returns empty path and zero distance for empty product list", () => {
		const result = greedyFallback(ORIGIN_ZERO, []);
		expect(result.path).toHaveLength(0);
		expect(result.distance).toBe(0);
	});

	it("returns the single available position when product has only one candidate", () => {
		const result = greedyFallback(ORIGIN_ZERO, SINGLE_PRODUCT_SINGLE_POSITION);
		expect(result.path).toHaveLength(1);
		expect(result.path[0]?.positionId).toBe("position-1");
		// 3-4-5 triangle: distance from origin to (3,4,0) = 5
		expect(result.distance).toBe(5);
	});

	it("selects position closest to origin when single product has multiple candidates", () => {
		const result = greedyFallback(
			ORIGIN_ZERO,
			SINGLE_PRODUCT_MULTIPLE_POSITIONS,
		);
		expect(result.path).toHaveLength(1);
		// position-near at (3,4,0) = distance 5 is closer than position-far at (10,0,0) = distance 10
		expect(result.path[0]?.positionId).toBe("position-near");
	});

	it("visits all products exactly once", () => {
		const result = greedyFallback(ORIGIN_ZERO, TWO_PRODUCTS_SINGLE_POSITIONS);
		expect(result.path).toHaveLength(2);
		const visitedIds = result.path.map((node) => node.productId);
		expect(visitedIds).toContain("product-1");
		expect(visitedIds).toContain("product-2");
	});

	it("never visits the same product twice", () => {
		const result = greedyFallback(ORIGIN_ZERO, FIVE_PRODUCTS);
		const visitedIds = result.path.map((node) => node.productId);
		const uniqueIds = new Set(visitedIds);
		expect(uniqueIds.size).toBe(FIVE_PRODUCTS.length);
	});

	it("selects correct positions from multiple candidates", () => {
		const result = greedyFallback(ORIGIN_ZERO, TWO_PRODUCTS_MULTIPLE_POSITIONS);
		// product-1: position-1a at (1,0,0) is closer to origin than position-1b at (10,10,0)
		// product-2: position-2a at (2,0,0) is closer to current pos (1,0,0) than position-2b at (0,20,0)
		expect(result.path).toHaveLength(2);
		expect(result.path[0]?.positionId).toBe("position-1a");
		expect(result.path[1]?.positionId).toBe("position-2a");
	});

	it("produces correct total distance for collinear products", () => {
		const result = greedyFallback(ORIGIN_ZERO, THREE_PRODUCTS_COLLINEAR);
		// Greedy from origin picks left-to-right: (2,0,0) → (5,0,0) → (9,0,0)
		// Distances: 2 + 3 + 4 = 9
		expect(result.distance).toBeCloseTo(9);
		expect(result.path[0]?.positionId).toBe("position-1");
	});

	it("path distance matches sum of consecutive segment distances", () => {
		const result = greedyFallback(ORIGIN_ZERO, TWO_PRODUCTS_SINGLE_POSITIONS);
		// Manually sum: origin to first pick + first pick to second pick
		const firstNode = result.path[0];
		const secondNode = result.path[1];
		expect(firstNode).toBeDefined();
		expect(secondNode).toBeDefined();
		if (!firstNode || !secondNode) return;

		const segmentOne = Math.sqrt(
			firstNode.x ** 2 + firstNode.y ** 2 + firstNode.z ** 2,
		);
		const segmentTwo = Math.sqrt(
			(secondNode.x - firstNode.x) ** 2 +
				(secondNode.y - firstNode.y) ** 2 +
				(secondNode.z - firstNode.z) ** 2,
		);
		expect(result.distance).toBeCloseTo(segmentOne + segmentTwo);
	});

	it ("correctly handles manual case 1", () => {
		const result = greedyFallback(MANUAL_CASE_1.origin, MANUAL_CASE_1.products)
		expect(result.path).toHaveLength(MANUAL_CASE_1.greedy.path.length);
		expect(result.path[0]?.productId).toBe(MANUAL_CASE_1.greedy.path[0]?.productId);
		expect(result.path[1]?.productId).toBe(MANUAL_CASE_1.greedy.path[1]?.productId);
		expect(result.path[2]?.productId).toBe(MANUAL_CASE_1.greedy.path[2]?.productId);
		expect(result.distance).toBeCloseTo(MANUAL_CASE_1.greedy.distance, 1);
	})

	it ("correctly handles manual case 2", () => {
		const result = greedyFallback(MANUAL_CASE_2.origin, MANUAL_CASE_2.products)
		expect(result.path).toHaveLength(MANUAL_CASE_2.greedy.path.length);
		expect(result.path[0]?.productId).toBe(MANUAL_CASE_2.greedy.path[0]?.productId);
		expect(result.path[1]?.productId).toBe(MANUAL_CASE_2.greedy.path[1]?.productId);
		expect(result.path[2]?.productId).toBe(MANUAL_CASE_2.greedy.path[2]?.productId);
		expect(result.distance).toBeCloseTo(MANUAL_CASE_2.greedy.distance, 1);
	})
	

	it("returns status fallback", () => {
		const result = greedyFallback(ORIGIN_ZERO, TWO_PRODUCTS_SINGLE_POSITIONS);
		expect(result.status).toBe("fallback");
	});
});

describe("greedyFallback vs Held-Karp ground truth", () => {
	it("produces solution within 60% of optimal on random small instances", () => {
		/**
		 * Acceptable deviation above Held-Karp optimal for a greedy heuristic.
		 * Usual quota is 20-25%, we use 30% to account for synthetically adverserial 
		 * generation where NN gets stuck in local minumums.
		 */
		const MAX_DEVIATION = 0.3;
		const TRIAL_COUNT = 100;

		let accumulatedDeviation = 0;

		for (let trialIndex = 0; trialIndex < TRIAL_COUNT; trialIndex++) {
			const products = generateWarehouse({
				productCount: 8,
				positionsPerProduct: 3,
				warehouseBounds: { x: 100, y: 100, z: 5 },
				seed: trialIndex,
			});

			const optimal = heldKarp(ORIGIN_ZERO, products);
			const greedy = greedyFallback(ORIGIN_ZERO, products);

			// Avoid division by zero for degenerate cases where all nodes are at origin
			if (optimal.distance === 0) continue;

			const deviation = (greedy.distance - optimal.distance) / optimal.distance;
			accumulatedDeviation += deviation
		}

		// Average the deviation
		expect(accumulatedDeviation / TRIAL_COUNT).toBeLessThanOrEqual(MAX_DEVIATION);
	});
});
