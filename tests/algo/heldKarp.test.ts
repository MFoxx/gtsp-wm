import { describe, expect, it } from "vitest";
import { heldKarp } from "../../src/algo/heldKarp.js";
import {
	generateWarehouse,
	ORIGIN_ZERO,
	SINGLE_PRODUCT_MULTIPLE_POSITIONS,
	SINGLE_PRODUCT_SINGLE_POSITION,
	TWO_PRODUCTS_MULTIPLE_POSITIONS,
	TWO_PRODUCTS_SINGLE_POSITIONS,
} from "./fixtures/index.js";
import { MANUAL_CASE_1, MANUAL_CASE_2 } from "./fixtures/fixtures_manual.js";

describe("heldKarp", () => {
	it("returns the single available position when product has only one candidate", () => {
		const result = heldKarp(ORIGIN_ZERO, SINGLE_PRODUCT_SINGLE_POSITION);
		expect(result.path).toHaveLength(1);
		expect(result.path[0]?.positionId).toBe("position-1");
		// 3-4-5 triangle: distance from origin (0,0,0) to (3,4,0) = 5
		expect(result.distance).toBe(5);
	});

	it("selects position closest to origin when product has multiple candidates", () => {
		const result = heldKarp(ORIGIN_ZERO, SINGLE_PRODUCT_MULTIPLE_POSITIONS);
		expect(result.path).toHaveLength(1);
		// position-near at (3,4,0) = distance 5 is closer than position-far at (10,0,0) = distance 10
		expect(result.path[0]?.positionId).toBe("position-near");
		expect(result.distance).toBe(5);
	});

	it("returns optimal order for two products with single positions each", () => {
		const result = heldKarp(ORIGIN_ZERO, TWO_PRODUCTS_SINGLE_POSITIONS);
		// product-1 at (3,0,0), product-2 at (0,4,0), origin at (0,0,0)
		// Order A: origin→(3,0,0)→(0,4,0) = 3 + 5 = 8   ← optimal
		// Order B: origin→(0,4,0)→(3,0,0) = 4 + 5 = 9
		expect(result.distance).toBe(8);
		expect(result.path[0]?.productId).toBe("product-1");
		expect(result.path[1]?.productId).toBe("product-2");
	});

	it("selects correct positions when two products have multiple candidates", () => {
		const result = heldKarp(ORIGIN_ZERO, TWO_PRODUCTS_MULTIPLE_POSITIONS);
		// product-1: position-1a at (1,0,0) or position-1b at (10,10,0)
		// product-2: position-2a at (2,0,0) or position-2b at (0,20,0)
		// Optimal: origin→(1,0,0)→(2,0,0), total = 1 + 1 = 2
		expect(result.path).toHaveLength(2);
		expect(result.path[0]?.positionId).toBe("position-1a");
		expect(result.path[1]?.positionId).toBe("position-2a");
		expect(result.distance).toBeCloseTo(2);
	});

	it("visits every product exactly once", () => {
		const result = heldKarp(ORIGIN_ZERO, TWO_PRODUCTS_SINGLE_POSITIONS);
		const visitedIds = result.path.map((node) => node.productId);
		const uniqueIds = new Set(visitedIds);
		expect(uniqueIds.size).toBe(TWO_PRODUCTS_SINGLE_POSITIONS.length);
	});

	it("path distance matches manually calculated distance for known fixture", () => {
		const result = heldKarp(ORIGIN_ZERO, TWO_PRODUCTS_SINGLE_POSITIONS);
		// Manually: origin(0,0,0) → product-1(3,0,0): dist=3
		//           product-1(3,0,0) → product-2(0,4,0): dist=sqrt(9+16)=5
		// Total = 8
		expect(result.distance).toBeCloseTo(8);
	});

	it("returns status optimal", () => {
		const result = heldKarp(ORIGIN_ZERO, TWO_PRODUCTS_SINGLE_POSITIONS);
		expect(result.status).toBe("optimal");
	});

	it("path starts from the pick closest to origin", () => {
		const result = heldKarp(ORIGIN_ZERO, TWO_PRODUCTS_SINGLE_POSITIONS);
		// product-1 at (3,0,0) = dist 3 is closer to origin than product-2 at (0,4,0) = dist 4
		expect(result.path[0]?.productId).toBe("product-1");
	});

	it("correctly handles manual case 1", () => {
		
		const result = heldKarp(MANUAL_CASE_1.origin, MANUAL_CASE_1.products);
		expect(result.path).toHaveLength(MANUAL_CASE_1.heldKarp.path.length);
		expect(result.path[0]?.productId).toBe(MANUAL_CASE_1.heldKarp.path[0]?.productId);
		expect(result.path[1]?.productId).toBe(MANUAL_CASE_1.heldKarp.path[1]?.productId);
		expect(result.path[2]?.productId).toBe(MANUAL_CASE_1.heldKarp.path[2]?.productId);
		expect(result.distance).toBeCloseTo(MANUAL_CASE_1.heldKarp.distance, 1);
	});

	it("correctly handles manual case 2", () => {
		const result = heldKarp(MANUAL_CASE_2.origin, MANUAL_CASE_2.products);
		expect(result.path).toHaveLength(MANUAL_CASE_2.heldKarp.path.length);
		expect(result.path[0]?.productId).toBe(MANUAL_CASE_2.heldKarp.path[0]?.productId);
		expect(result.path[1]?.productId).toBe(MANUAL_CASE_2.heldKarp.path[1]?.productId);
		expect(result.path[2]?.productId).toBe(MANUAL_CASE_2.heldKarp.path[2]?.productId);
		expect(result.distance).toBeCloseTo(MANUAL_CASE_2.heldKarp.distance, 1);
	});

	it("completes and returns a valid path for n=12 products", () => {
		const products = generateWarehouse({
			productCount: 12,
			positionsPerProduct: 3,
			warehouseBounds: { x: 100, y: 50, z: 5 },
			seed: 42,
		});
		const result = heldKarp(ORIGIN_ZERO, products);

		// Smoke test: correct shape
		expect(result.path).toHaveLength(12);
		expect(result.status).toBe("optimal");
		expect(result.distance).toBeGreaterThan(0);

		// Each product appears exactly once
		const visitedIds = result.path.map((node) => node.productId);
		const uniqueIds = new Set(visitedIds);
		expect(uniqueIds.size).toBe(12);
	});
});
