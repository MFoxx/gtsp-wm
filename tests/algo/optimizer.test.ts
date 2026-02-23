import { describe, expect, it } from "vitest";
import { optimize } from "../../src/algo/optimizer.js";
import {
	generateWarehouse,
	ORIGIN_ZERO,
	SINGLE_PRODUCT_MULTIPLE_POSITIONS,
	SINGLE_PRODUCT_SINGLE_POSITION,
	TWO_PRODUCTS_SINGLE_POSITIONS,
} from "./fixtures/index.js";

describe("optimize", () => {
	it("returns empty path and zero distance for zero products", () => {
		const result = optimize(ORIGIN_ZERO, []);
		expect(result.path).toHaveLength(0);
		expect(result.distance).toBe(0);
	});

	it("returns optimal status for zero products", () => {
		const result = optimize(ORIGIN_ZERO, []);
		expect(result.status).toBe("optimal");
	});

	it("returns optimal status for a single product", () => {
		const result = optimize(ORIGIN_ZERO, SINGLE_PRODUCT_SINGLE_POSITION);
		expect(result.status).toBe("optimal");
	});

	it("returns the correct position for a single product with one candidate", () => {
		const result = optimize(ORIGIN_ZERO, SINGLE_PRODUCT_SINGLE_POSITION);
		expect(result.path).toHaveLength(1);
		expect(result.path[0]?.positionId).toBe("position-1");
		expect(result.distance).toBe(5);
	});

	it("returns closest position for a single product with multiple candidates", () => {
		const result = optimize(ORIGIN_ZERO, SINGLE_PRODUCT_MULTIPLE_POSITIONS);
		expect(result.path).toHaveLength(1);
		expect(result.path[0]?.positionId).toBe("position-near");
	});

	it("visits all products for multi-product input", () => {
		const result = optimize(ORIGIN_ZERO, TWO_PRODUCTS_SINGLE_POSITIONS);
		expect(result.path).toHaveLength(2);
		const visitedIds = result.path.map((node) => node.productId);
		expect(visitedIds).toContain("product-1");
		expect(visitedIds).toContain("product-2");
	});

	it("returns optimal status for multi-product input with n <= 12 (Held-Karp tier)", () => {
		const result = optimize(ORIGIN_ZERO, TWO_PRODUCTS_SINGLE_POSITIONS);
		expect(result.status).toBe("optimal");
	});

	it("delegates to adaptedLK for product count greater than 12", () => {
		const products = generateWarehouse({
			productCount: 13,
			positionsPerProduct: 2,
			warehouseBounds: { x: 100, y: 50, z: 5 },
			seed: 10,
		});
		const result = optimize(ORIGIN_ZERO, products);
		// LK returns "heuristic" on convergence, "fallback" on timeout — either is valid
		expect(["heuristic", "fallback"]).toContain(result.status);
	});

	it("result contains exactly n picks for large input", () => {
		const products = generateWarehouse({
			productCount: 13,
			positionsPerProduct: 2,
			warehouseBounds: { x: 100, y: 50, z: 5 },
			seed: 11,
		});
		const result = optimize(ORIGIN_ZERO, products);
		expect(result.path).toHaveLength(products.length);
	});

	it("result distance matches sum of consecutive segment distances", () => {
		const result = optimize(ORIGIN_ZERO, TWO_PRODUCTS_SINGLE_POSITIONS);
		const firstNode = result.path[0];
		const secondNode = result.path[1];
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
});
