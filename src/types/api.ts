import { z } from "zod";

/**
 * Request schema for the picking order endpoint.
 * Validates that products is a non-empty array of strings
 * and startingPosition has valid x, y, z coordinates.
 */
export const PickingOrderRequestSchema = z.object({
	products: z
		.array(z.string())
		.min(1, "Products array must contain at least one product"),
	startingPosition: z.object({
		x: z.number().finite(),
		y: z.number().finite(),
		z: z.number().finite(),
	}),
});

export type PickingOrderRequest = z.infer<typeof PickingOrderRequestSchema>;

/**
 * Individual item in the picking order sequence.
 * Specifies which position to pick a product from.
 */
export interface PickingOrderItem {
	productId: string;
	positionId: string;
}

/**
 * Response schema for the picking order endpoint.
 * Returns the optimized sequence and total distance.
 */
export interface PickingOrderResponse {
	pickingOrder: PickingOrderItem[];
	distance: number;
}

/**
 * Standard error response structure for all endpoints.
 */
export interface ErrorResponse {
	error: string;
	details?: string | unknown;
}
