import type { FastifyReply, FastifyRequest } from "fastify";
import { optimizePickingOrder } from "../../algo/index.js";
import { warehouseClient } from "../../client/warehouseClient.js";
import type { PickingOrderResponse } from "../../types/api.js";
import { PickingOrderRequestSchema } from "../../types/api.js";
import type { ProductPosition } from "../../types/warehouse.js";
import {
	DuplicateProductError,
	NoAvailablePositionsError,
} from "../../utils/errors.js";

/**
 * Handles POST requests to the picking order endpoint.
 * Validates request, fetches warehouse data, runs optimization,
 * and returns the optimized picking sequence.
 */
export async function handlePickingOrder(
	request: FastifyRequest,
	reply: FastifyReply,
): Promise<void> {
	// Validate request body with Zod
	const validatedBody = PickingOrderRequestSchema.parse(request.body);

	// Reject duplicate product IDs — each product should appear exactly once
	const uniqueProducts = new Set(validatedBody.products);
	if (uniqueProducts.size !== validatedBody.products.length) {
		const seen = new Set<string>();
		const duplicates = new Set<string>();
		for (const productId of validatedBody.products) {
			if (seen.has(productId)) {
				duplicates.add(productId);
			}
			seen.add(productId);
		}
		throw new DuplicateProductError([...duplicates]);
	}

	// Fetch all product positions concurrently. The warehouse client handles
	// retries and timeouts internally - I assume; any single failure rejects the batch.
	const positionsArrays = await Promise.all(
		validatedBody.products.map((productId) =>
			warehouseClient.getPositions(productId),
		),
	);

	// Build product positions map for the optimization algorithm
	const productPositions = new Map<string, ProductPosition[]>();

	for (
		let productIndex = 0;
		productIndex < validatedBody.products.length;
		productIndex++
	) {
		const productId = validatedBody.products[productIndex];
		const positions = positionsArrays[productIndex];

		if (!positions || !productId) {
			// This should never happen due to Promise.all guarantees and array bounds,
			// but TypeScript strict mode requires the check
			continue;
		}

		// Convert warehouse positions to domain model, keeping only positions with stock
		const productPositionsList: ProductPosition[] = positions
			.filter((warehousePos) => warehousePos.quantity > 0)
			.map((warehousePos) => ({
				positionId: warehousePos.positionId,
				productId: warehousePos.productId,
				x: warehousePos.x,
				y: warehousePos.y,
				z: warehousePos.z,
				quantity: warehousePos.quantity,
			}));

		if (productPositionsList.length === 0) {
			throw new NoAvailablePositionsError(productId);
		}

		productPositions.set(productId, productPositionsList);
	}

	// Call the optimization algorithm
	const optimizationResult = optimizePickingOrder({
		productPositions,
		startingPosition: validatedBody.startingPosition,
	});

	// Transform to API response format
	const response: PickingOrderResponse = {
		pickingOrder: optimizationResult.picks.map((pick) => ({
			productId: pick.productId,
			positionId: pick.positionId,
		})),
		// I'm keeping totalDistance as a float,
		// as it didn't have specified type, so I'm not sure
		distance: optimizationResult.totalDistance,
	};

	reply.status(200).send(response);
}
