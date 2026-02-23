import type { WarehousePosition } from "../../../src/client/warehouseSchemas.js";

/**
 * Valid picking order request for testing
 */
export const VALID_PICKING_REQUEST = {
	products: ["product-1", "product-2"],
	startingPosition: { x: 0, y: 0, z: 0 },
};

/**
 * Mock warehouse positions for testing
 */
export const MOCK_WAREHOUSE_POSITIONS: Record<string, WarehousePosition[]> = {
	"product-1": [
		{
			positionId: "position-31",
			x: 3,
			y: 1,
			z: 0,
			productId: "product-1",
			quantity: 13,
		},
		{
			positionId: "position-449",
			x: 87,
			y: 7,
			z: 100,
			productId: "product-1",
			quantity: 4,
		},
	],
	"product-2": [
		{
			positionId: "position-55",
			x: 5,
			y: 5,
			z: 0,
			productId: "product-2",
			quantity: 2,
		},
	],
};

/**
 * Mock optimization result for testing
 */
export const MOCK_OPTIMIZATION_RESULT = {
	picks: [
		{ productId: "product-2", positionId: "position-55" },
		{ productId: "product-1", positionId: "position-31" },
	],
	totalDistance: 512,
};

/**
 * Expected API response corresponding to mock optimization result
 */
export const EXPECTED_API_RESPONSE = {
	pickingOrder: [
		{ productId: "product-2", positionId: "position-55" },
		{ productId: "product-1", positionId: "position-31" },
	],
	distance: 512,
};
