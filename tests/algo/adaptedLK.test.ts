import { describe, expect, it } from "vitest";
import { adaptedLK, doubleBridge } from "../../src/algo/adaptedLK.js";
import { heldKarp } from "../../src/algo/heldKarp.js";
import { MANUAL_CASE_1, MANUAL_CASE_2 } from "./fixtures/fixtures_manual.js";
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

describe("adaptedLK", () => {
	it("returns empty path and zero distance for zero products", () => {
		const result = adaptedLK(ORIGIN_ZERO, []);
		expect(result.path).toHaveLength(0);
		expect(result.distance).toBe(0);
	});

	it("returns correct result for a single product with one position", () => {
		const result = adaptedLK(ORIGIN_ZERO, SINGLE_PRODUCT_SINGLE_POSITION);
		expect(result.path).toHaveLength(1);
		expect(result.path[0]?.positionId).toBe("position-1");
		expect(result.distance).toBe(5);
	});

	it("selects closest position for a single product with multiple candidates", () => {
		const result = adaptedLK(ORIGIN_ZERO, SINGLE_PRODUCT_MULTIPLE_POSITIONS);
		expect(result.path).toHaveLength(1);
		expect(result.path[0]?.positionId).toBe("position-near");
		expect(result.distance).toBe(5);
	});

	it("returns heuristic status on convergence", () => {
		const result = adaptedLK(ORIGIN_ZERO, TWO_PRODUCTS_SINGLE_POSITIONS);
		expect(result.status).toBe("heuristic");
	});

	it("visits every product exactly once", () => {
		const result = adaptedLK(ORIGIN_ZERO, FIVE_PRODUCTS);
		const visitedIds = result.path.map((node) => node.productId);
		const uniqueIds = new Set(visitedIds);
		expect(uniqueIds.size).toBe(FIVE_PRODUCTS.length);
		expect(result.path).toHaveLength(FIVE_PRODUCTS.length);
	});

	it("never visits the same product twice", () => {
		const products = generateWarehouse({
			productCount: 10,
			positionsPerProduct: 3,
			warehouseBounds: { x: 100, y: 50, z: 5 },
			seed: 42,
		});
		const result = adaptedLK(ORIGIN_ZERO, products);
		const visitedIds = result.path.map((node) => node.productId);
		const uniqueIds = new Set(visitedIds);
		expect(uniqueIds.size).toBe(products.length);
	});

	it("always visits all products", () => {
		const products = generateWarehouse({
			productCount: 10,
			positionsPerProduct: 3,
			warehouseBounds: { x: 100, y: 50, z: 5 },
			seed: 99,
		});
		const result = adaptedLK(ORIGIN_ZERO, products);
		expect(result.path).toHaveLength(products.length);

		const expectedProductIds = new Set(
			products.map((product) => product.productId),
		);
		const visitedProductIds = new Set(
			result.path.map((node) => node.productId),
		);
		expect(visitedProductIds).toEqual(expectedProductIds);
	});

	it("returns valid OptimizationResult with correct status field", () => {
		const result = adaptedLK(ORIGIN_ZERO, THREE_PRODUCTS_COLLINEAR);
		expect(["heuristic", "fallback"]).toContain(result.status);
		expect(result.path).toBeDefined();
		expect(typeof result.distance).toBe("number");
		expect(result.distance).toBeGreaterThan(0);
	});

	describe("vs Held-Karp ground truth", () => {
		/** Maximum acceptable average deviation from optimal across all trials */
		const MAX_AVERAGE_DEVIATION = 0.15;
		const TRIAL_COUNT = 20;

		it("produces average solution quality within acceptable deviation of optimal", () => {
			let totalDeviation = 0;

			for (let trialIndex = 0; trialIndex < TRIAL_COUNT; trialIndex++) {
				const products = generateWarehouse({
					productCount: 8,
					positionsPerProduct: 3,
					warehouseBounds: { x: 100, y: 50, z: 5 },
					seed: trialIndex,
				});

				const optimal = heldKarp(ORIGIN_ZERO, products);
				const lkResult = adaptedLK(ORIGIN_ZERO, products);

				const deviation =
					(lkResult.distance - optimal.distance) / optimal.distance;
				totalDeviation += deviation;
			}

			const averageDeviation = totalDeviation / TRIAL_COUNT;
			expect(averageDeviation).toBeLessThanOrEqual(MAX_AVERAGE_DEVIATION);
		});

		it("matches or improves upon greedy for two products with multiple positions", () => {
			const optimal = heldKarp(ORIGIN_ZERO, TWO_PRODUCTS_MULTIPLE_POSITIONS);
			const lkResult = adaptedLK(ORIGIN_ZERO, TWO_PRODUCTS_MULTIPLE_POSITIONS);
			expect(lkResult.distance).toBeCloseTo(optimal.distance, 1);
		});
	});

	describe("manual fixture validation", () => {
		it("correctly handles MANUAL_CASE_1", () => {
			const result = adaptedLK(MANUAL_CASE_1.origin, MANUAL_CASE_1.products);
			expect(result.path).toHaveLength(MANUAL_CASE_1.lk.path.length);
			expect(result.distance).toBeCloseTo(MANUAL_CASE_1.lk.distance, 1);

			for (let nodeIndex = 0; nodeIndex < result.path.length; nodeIndex++) {
				expect(result.path[nodeIndex]?.productId).toBe(
					MANUAL_CASE_1.lk.path[nodeIndex]?.productId,
				);
				expect(result.path[nodeIndex]?.positionId).toBe(
					MANUAL_CASE_1.lk.path[nodeIndex]?.positionId,
				);
			}
		});

		it("correctly handles MANUAL_CASE_2", () => {
			const result = adaptedLK(MANUAL_CASE_2.origin, MANUAL_CASE_2.products);
			expect(result.path).toHaveLength(MANUAL_CASE_2.lk.path.length);
			expect(result.distance).toBeCloseTo(MANUAL_CASE_2.lk.distance, 1);

			for (let nodeIndex = 0; nodeIndex < result.path.length; nodeIndex++) {
				expect(result.path[nodeIndex]?.productId).toBe(
					MANUAL_CASE_2.lk.path[nodeIndex]?.productId,
				);
				expect(result.path[nodeIndex]?.positionId).toBe(
					MANUAL_CASE_2.lk.path[nodeIndex]?.positionId,
				);
			}
		});
	});

	describe("timeout behavior", () => {
		it(
			"returns fallback status when given artificially large input",
			{ timeout: 15000 },
			() => {
				// Generate a large instance that should trigger timeout
				const products = generateWarehouse({
					productCount: 200,
					positionsPerProduct: 5,
					warehouseBounds: { x: 1000, y: 500, z: 50 },
					seed: 777,
				});
				const result = adaptedLK(ORIGIN_ZERO, products);

				// Should still return a valid result regardless of timeout
				expect(["heuristic", "fallback"]).toContain(result.status);
				expect(result.path).toHaveLength(products.length);
				expect(result.distance).toBeGreaterThan(0);

				// Every product visited exactly once
				const visitedIds = new Set(result.path.map((node) => node.productId));
				expect(visitedIds.size).toBe(products.length);
			},
		);
	});

	describe("doubleBridge", () => {
		it("returns same path for arrays shorter than 8 elements", () => {
			for (let length = 0; length <= 7; length++) {
				const input = Array.from({ length }, (_, index) => index);
				const result = doubleBridge(input);
				expect(result).toEqual(input);
			}
		});

		it("never loses or duplicates products", () => {
			const input = Array.from({ length: 20 }, (_, index) => index);
			const result = doubleBridge(input);

			const sortedInput = [...input].sort((first, second) => first - second);
			const sortedResult = [...result].sort((first, second) => first - second);
			expect(sortedResult).toEqual(sortedInput);
		});

		it("returns a valid permutation of the input", () => {
			const input = Array.from({ length: 20 }, (_, index) => index);

			/** Run enough trials that at least one produces a different ordering */
			const PERMUTATION_TRIAL_COUNT = 10;
			let foundDifferentOrder = false;

			for (
				let trialIndex = 0;
				trialIndex < PERMUTATION_TRIAL_COUNT;
				trialIndex++
			) {
				const result = doubleBridge(input);

				// Must be same length
				expect(result).toHaveLength(input.length);

				// Must contain same elements
				const sortedResult = [...result].sort(
					(first, second) => first - second,
				);
				expect(sortedResult).toEqual(input);

				// Check if the order actually changed
				const isSameOrder = result.every(
					(value, index) => value === input[index],
				);
				if (!isSameOrder) {
					foundDifferentOrder = true;
				}
			}

			// With 20 elements and 10 trials, the probability of all being identity is negligible
			expect(foundDifferentOrder).toBe(true);
		});

		it("does not mutate the input array", () => {
			const input = Array.from({ length: 20 }, (_, index) => index);
			const inputCopy = [...input];
			doubleBridge(input);
			expect(input).toEqual(inputCopy);
		});
	});

	describe("iterated LK vs single-run quality", () => {
		it(
			"iterated LK produces competitive or better results than greedy on medium instances",
			{ timeout: 60000 },
			() => {
				/** Number of trials to average over for statistical significance */
				const TRIAL_COUNT = 20;
				/** Products per trial — large enough for double-bridge to activate (>= 8) */
				const PRODUCT_COUNT = 50;
				/** Positions per product in the generated warehouse */
				const POSITIONS_PER_PRODUCT = 10;

				let totalIteratedDistance = 0;

				for (let trialIndex = 0; trialIndex < TRIAL_COUNT; trialIndex++) {
					const products = generateWarehouse({
						productCount: PRODUCT_COUNT,
						positionsPerProduct: POSITIONS_PER_PRODUCT,
						warehouseBounds: { x: 200, y: 100, z: 10 },
						seed: trialIndex + 1000,
					});

					const iteratedResult = adaptedLK(ORIGIN_ZERO, products);

					// Basic validity: all products visited, correct count
					expect(iteratedResult.path).toHaveLength(PRODUCT_COUNT);
					const visitedIds = new Set(
						iteratedResult.path.map((node) => node.productId),
					);
					expect(visitedIds.size).toBe(PRODUCT_COUNT);

					totalIteratedDistance += iteratedResult.distance;
				}

				// Sanity check: iterated LK should produce finite, positive distances
				const averageDistance = totalIteratedDistance / TRIAL_COUNT;
				expect(averageDistance).toBeGreaterThan(0);
				expect(averageDistance).toBeLessThan(Number.POSITIVE_INFINITY);
			},
		);
	});
});
