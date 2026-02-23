/**
 * Thrown when a product is not found in the warehouse API.
 * Maps to HTTP 404.
 */
export class ProductNotFoundError extends Error {
	constructor(public readonly productId: string) {
		super(`Product ${productId} not found in warehouse`);
		this.name = "ProductNotFoundError";
	}
}

/**
 * Thrown when the warehouse API returns an error response.
 * Maps to HTTP 502 (Bad Gateway).
 */
export class WarehouseApiError extends Error {
	constructor(
		public readonly productId: string,
		public readonly statusCode: number,
		message: string,
	) {
		super(message);
		this.name = "WarehouseApiError";
	}
}

/**
 * Thrown when a request to the warehouse API times out.
 * Maps to HTTP 504 (Gateway Timeout).
 */
export class WarehouseTimeoutError extends Error {
	constructor(public readonly productId: string) {
		super(`Request to warehouse API timed out for product ${productId}`);
		this.name = "WarehouseTimeoutError";
	}
}

/**
 * Thrown when a product has no available positions with sufficient quantity.
 * Maps to HTTP 404.
 */
export class NoAvailablePositionsError extends Error {
	constructor(public readonly productId: string) {
		super(`Product ${productId} has no available positions with quantity > 0`);
		this.name = "NoAvailablePositionsError";
	}
}

/**
 * Thrown when the request contains duplicate product IDs.
 * Each product should appear exactly once in a picking order.
 * Maps to HTTP 400.
 */
export class DuplicateProductError extends Error {
	constructor(public readonly duplicateIds: string[]) {
		super(`Duplicate product IDs in request: ${duplicateIds.join(", ")}`);
		this.name = "DuplicateProductError";
	}
}
