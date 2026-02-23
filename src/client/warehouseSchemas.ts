import { z } from "zod";

/**
 * Schema for a single warehouse position from the external API.
 * Each position represents a shelf location where a product is stored.
 */
export const WarehousePositionSchema = z.object({
	positionId: z.string(),
	x: z.number(),
	y: z.number(),
	z: z.number(),
	productId: z.string(),
	quantity: z.number(),
});

export type WarehousePosition = z.infer<typeof WarehousePositionSchema>;

/**
 * Schema for the warehouse API response - an array of positions.
 */
export const WarehousePositionsResponseSchema = z.array(
	WarehousePositionSchema,
);

export type WarehousePositionsResponse = z.infer<
	typeof WarehousePositionsResponseSchema
>;
