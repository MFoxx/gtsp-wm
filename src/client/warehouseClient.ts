import {
	ProductNotFoundError,
	WarehouseApiError,
	WarehouseTimeoutError,
} from "../utils/errors.js";
import {
	type WarehousePosition,
	WarehousePositionsResponseSchema,
} from "./warehouseSchemas.js";

// Configuration constants
const REQUEST_TIMEOUT_MS = 5000; // 5 seconds timeout for each request
const MAX_RETRY_ATTEMPTS = 3; // Maximum number of retry attempts
const INITIAL_RETRY_DELAY_MS = 100; // Initial delay before first retry
const RETRY_DELAY_MULTIPLIER = 2; // Exponential backoff multiplier

/**
 * Fetches warehouse positions for a given product ID from the external API.
 * Implements retry with exponential backoff on 5xx responses and request timeout.
 *
 * @param productId - The ID of the product to fetch positions for
 * @returns Array of warehouse positions with available quantities
 * @throws {ProductNotFoundError} When the product is not found (404)
 * @throws {WarehouseApiError} When the API returns an error (4xx/5xx after retries)
 * @throws {WarehouseTimeoutError} When the request times out
 */
export async function getWarehousePositions(
	productId: string,
): Promise<WarehousePosition[]> {
	const baseUrl = process.env.WAREHOUSE_API_BASE_URL;
	const apiKey = process.env.WAREHOUSE_API_KEY;

	if (!baseUrl) {
		throw new Error("WAREHOUSE_API_BASE_URL environment variable is not set");
	}

	if (!apiKey) {
		throw new Error("WAREHOUSE_API_KEY environment variable is not set");
	}

	const url = `${baseUrl}/case-study/products/${productId}/positions`;

	let lastError: Error | undefined;

	// Retry loop with exponential backoff
	for (let attempt = 0; attempt < MAX_RETRY_ATTEMPTS; attempt++) {
		try {
			const controller = new AbortController();
			const timeoutId = setTimeout(
				() => controller.abort(),
				REQUEST_TIMEOUT_MS,
			);

			let response: Response;
			try {
				response = await fetch(url, {
					method: "GET",
					headers: {
						"x-api-key": apiKey,
					},
					signal: controller.signal,
				});
			} finally {
				clearTimeout(timeoutId);
			}

			// Handle different HTTP status codes
			if (response.status === 404) {
				throw new ProductNotFoundError(productId);
			}

			// Retry on 5xx errors (server errors)
			if (response.status >= 500) {
				const errorMessage = `Warehouse API returned ${response.status} for product ${productId}`;
				lastError = new WarehouseApiError(
					productId,
					response.status,
					errorMessage,
				);

				// Calculate delay with exponential backoff
				const delayMs =
					INITIAL_RETRY_DELAY_MS * RETRY_DELAY_MULTIPLIER ** attempt;
				await new Promise((resolve) => setTimeout(resolve, delayMs));
				continue; // Retry
			}

			// Don't retry on 4xx errors (client errors other than 404)
			if (response.status >= 400) {
				throw new WarehouseApiError(
					productId,
					response.status,
					`Warehouse API returned ${response.status} for product ${productId}`,
				);
			}

			// Parse and validate response
			const rawData: unknown = await response.json();
			const validatedData = WarehousePositionsResponseSchema.parse(rawData);

			return validatedData;
		} catch (error) {
			// Re-throw known errors immediately (don't retry)
			if (error instanceof ProductNotFoundError) {
				throw error;
			}

			// Re-throw WarehouseApiError for 4xx errors (shouldn't retry)
			if (error instanceof WarehouseApiError) {
				throw error;
			}

			// Handle timeout
			if (error instanceof Error && error.name === "AbortError") {
				throw new WarehouseTimeoutError(productId);
			}

			// Handle Zod validation errors
			if (error instanceof Error && error.name === "ZodError") {
				throw new WarehouseApiError(
					productId,
					500,
					`Invalid response format from warehouse API for product ${productId}`,
				);
			}

			// For other errors (like network errors), store and continue retrying
			if (error instanceof Error) {
				lastError = error;
			}
		}
	}

	// If we exhausted all retries, throw the last error
	if (lastError instanceof WarehouseApiError) {
		throw lastError;
	}

	throw new WarehouseApiError(
		productId,
		500,
		`Failed to fetch positions for product ${productId} after ${MAX_RETRY_ATTEMPTS} attempts`,
	);
}

/**
 * Warehouse client object for easier mocking in tests.
 */
export const warehouseClient = {
	getPositions: getWarehousePositions,
};
