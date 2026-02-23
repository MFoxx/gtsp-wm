import type { Point, Product } from "../../../src/types/index.js";

export const ORIGIN_ZERO: Point = { x: 0, y: 0, z: 0 };

export const ORIGIN_OFFSET: Point = { x: 1, y: 1, z: 0 };

/** Single product with one position at (3, 4, 0). Distance from origin = 5 (3-4-5 triangle). */
export const SINGLE_PRODUCT_SINGLE_POSITION: Product[] = [
	{
		productId: "product-1",
		positions: [
			{
				positionId: "position-1",
				x: 3,
				y: 4,
				z: 0,
				productId: "product-1",
				quantity: 5,
			},
		],
	},
];

/** Single product with two positions. (3, 4, 0) is closer to origin than (10, 0, 0). */
export const SINGLE_PRODUCT_MULTIPLE_POSITIONS: Product[] = [
	{
		productId: "product-1",
		positions: [
			{
				positionId: "position-far",
				x: 10,
				y: 0,
				z: 0,
				productId: "product-1",
				quantity: 1,
			},
			{
				positionId: "position-near",
				x: 3,
				y: 4,
				z: 0,
				productId: "product-1",
				quantity: 1,
			},
		],
	},
];

/**
 * Two products with single positions each.
 * product-1 at (3, 0, 0): distance from origin = 3
 * product-2 at (0, 4, 0): distance from origin = 4
 *
 * Optimal order from origin: product-1 first (distance 3), then product-2 (distance 5).
 * Total = 3 + 5 = 8.
 * Reverse order: 4 + 5 = 9.
 */
export const TWO_PRODUCTS_SINGLE_POSITIONS: Product[] = [
	{
		productId: "product-1",
		positions: [
			{
				positionId: "position-1",
				x: 3,
				y: 0,
				z: 0,
				productId: "product-1",
				quantity: 1,
			},
		],
	},
	{
		productId: "product-2",
		positions: [
			{
				positionId: "position-2",
				x: 0,
				y: 4,
				z: 0,
				productId: "product-2",
				quantity: 1,
			},
		],
	},
];

/**
 * Two products with multiple positions each.
 * product-1: position-1a at (1, 0, 0), position-1b at (10, 10, 0)
 * product-2: position-2a at (2, 0, 0), position-2b at (0, 20, 0)
 *
 * Greedy from origin: pick (1,0,0) for product-1 (dist 1), then (2,0,0) for product-2 (dist 1). Total = 2.
 */
export const TWO_PRODUCTS_MULTIPLE_POSITIONS: Product[] = [
	{
		productId: "product-1",
		positions: [
			{
				positionId: "position-1a",
				x: 1,
				y: 0,
				z: 0,
				productId: "product-1",
				quantity: 1,
			},
			{
				positionId: "position-1b",
				x: 10,
				y: 10,
				z: 0,
				productId: "product-1",
				quantity: 1,
			},
		],
	},
	{
		productId: "product-2",
		positions: [
			{
				positionId: "position-2a",
				x: 2,
				y: 0,
				z: 0,
				productId: "product-2",
				quantity: 1,
			},
			{
				positionId: "position-2b",
				x: 0,
				y: 20,
				z: 0,
				productId: "product-2",
				quantity: 1,
			},
		],
	},
];

/**
 * Three products along the x-axis. Optimal greedy order is left-to-right.
 * product-1 at (2, 0, 0), product-2 at (5, 0, 0), product-3 at (9, 0, 0)
 * Greedy from origin: 2 + 3 + 4 = 9
 */
export const THREE_PRODUCTS_COLLINEAR: Product[] = [
	{
		productId: "product-1",
		positions: [
			{
				positionId: "position-1",
				x: 2,
				y: 0,
				z: 0,
				productId: "product-1",
				quantity: 1,
			},
		],
	},
	{
		productId: "product-2",
		positions: [
			{
				positionId: "position-2",
				x: 5,
				y: 0,
				z: 0,
				productId: "product-2",
				quantity: 1,
			},
		],
	},
	{
		productId: "product-3",
		positions: [
			{
				positionId: "position-3",
				x: 9,
				y: 0,
				z: 0,
				productId: "product-3",
				quantity: 1,
			},
		],
	},
];

/**
 * Five products for testing uniqueness and completeness invariants.
 */
export const FIVE_PRODUCTS: Product[] = Array.from(
	{ length: 5 },
	(_, index) => ({
		productId: `product-${index + 1}`,
		positions: [
			{
				positionId: `position-${index + 1}`,
				x: (index + 1) * 3,
				y: (index + 1) * 2,
				z: 0,
				productId: `product-${index + 1}`,
				quantity: 1,
			},
		],
	}),
);

/**
 * Simple linear congruential generator for deterministic pseudorandom numbers.
 * Not cryptographic — purely for reproducible test data.
 */
function createSeededRandom(seed: number): () => number {
	let state = seed;
	return () => {
		/** LCG multiplier from Numerical Recipes */
		const LCG_MULTIPLIER = 1664525;
		/** LCG increment from Numerical Recipes */
		const LCG_INCREMENT = 1013904223;
		/** 2^32 — LCG modulus for 32-bit overflow */
		const LCG_MODULUS = 2 ** 32;
		state = (state * LCG_MULTIPLIER + LCG_INCREMENT) % LCG_MODULUS;
		return state / LCG_MODULUS;
	};
}

/**
 * Generates a synthetic warehouse dataset with realistic constraints.
 * Used for correctness validation and benchmarking.
 *
 * @param options.productCount - Number of products to generate
 * @param options.positionsPerProduct - Number of shelf positions per product
 * @param options.warehouseBounds - Maximum x, y, z dimensions
 * @param options.seed - RNG seed for reproducibility (defaults to 42)
 * @returns Array of products with random positions within bounds
 */
export function generateWarehouse(options: {
	productCount: number;
	positionsPerProduct: number;
	warehouseBounds: { x: number; y: number; z: number };
	seed?: number;
}): Product[] {
	const DEFAULT_SEED = 42;
	const random = createSeededRandom(options.seed ?? DEFAULT_SEED);

	return Array.from({ length: options.productCount }, (_, productIndex) => {
		const productId = `gen-product-${productIndex}`;
		const positions = Array.from(
			{ length: options.positionsPerProduct },
			(_, positionIndex) => ({
				positionId: `gen-pos-${productIndex}-${positionIndex}`,
				productId,
				quantity: Math.floor(random() * 100) + 1,
				x: random() * options.warehouseBounds.x,
				y: random() * options.warehouseBounds.y,
				z: random() * options.warehouseBounds.z,
			}),
		);
		return { productId, positions };
	});
}
