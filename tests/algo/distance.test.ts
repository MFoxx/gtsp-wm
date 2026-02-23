import { describe, expect, it } from "vitest";
import { euclidean, totalPathDistance } from "../../src/utils/distance.js";
import { ORIGIN_ZERO } from "./fixtures/index.js";

describe("euclidean", () => {
	it("returns zero for identical points", () => {
		const point = { x: 5, y: 3, z: 7 };
		expect(euclidean(point, point)).toBe(0);
	});

	it("is symmetric: d(a, b) equals d(b, a)", () => {
		const pointA = { x: 1, y: 2, z: 3 };
		const pointB = { x: 4, y: 6, z: 8 };
		expect(euclidean(pointA, pointB)).toBe(euclidean(pointB, pointA));
	});

	it("returns 5 for a 3-4-5 right triangle", () => {
		const point = { x: 3, y: 4, z: 0 };
		expect(euclidean(ORIGIN_ZERO, point)).toBe(5);
	});

	it("returns sqrt(3) for unit diagonal in 3D", () => {
		const point = { x: 1, y: 1, z: 1 };
		expect(euclidean(ORIGIN_ZERO, point)).toBeCloseTo(Math.sqrt(3));
	});

	it("works correctly with negative coordinates", () => {
		const pointA = { x: -3, y: -4, z: 0 };
		const pointB = { x: 0, y: 0, z: 0 };
		expect(euclidean(pointA, pointB)).toBe(5);
	});

	it("works correctly with non-zero z values", () => {
		const pointA = { x: 0, y: 0, z: 0 };
		const pointB = { x: 0, y: 0, z: 10 };
		expect(euclidean(pointA, pointB)).toBe(10);
	});
});

describe("totalPathDistance", () => {
	it("returns zero for an empty path", () => {
		expect(totalPathDistance(ORIGIN_ZERO, [])).toBe(0);
	});

	it("returns correct distance for a known path", () => {
		const path = [
			{ x: 3, y: 0, z: 0 },
			{ x: 0, y: 4, z: 0 },
		];
		// origin -> (3,0,0) = 3, (3,0,0) -> (0,4,0) = 5. Total = 8
		expect(totalPathDistance(ORIGIN_ZERO, path)).toBe(8);
	});
});
