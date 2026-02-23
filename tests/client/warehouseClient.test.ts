import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getWarehousePositions } from "../../src/client/warehouseClient.js";
import {
	ProductNotFoundError,
	WarehouseApiError,
	WarehouseTimeoutError,
} from "../../src/utils/errors.js";

// Mock the global fetch function
const originalFetch = globalThis.fetch;

describe("warehouseClient", () => {
	const mockApiKey = "test-api-key";
	const mockBaseUrl = "https://api.warehouse.example.com";
	const testProductId = "product-1";

	beforeEach(() => {
		// Set up environment variables
		process.env.WAREHOUSE_API_KEY = mockApiKey;
		process.env.WAREHOUSE_API_BASE_URL = mockBaseUrl;

		// Reset mocks
		vi.restoreAllMocks();
	});

	describe("getWarehousePositions", () => {
		it("successfully fetches and parses positions for a product", async () => {
			const mockPositions = [
				{
					positionId: "position-31",
					x: 3,
					y: 1,
					z: 0,
					productId: testProductId,
					quantity: 13,
				},
				{
					positionId: "position-449",
					x: 87,
					y: 7,
					z: 100,
					productId: testProductId,
					quantity: 4,
				},
			];

			globalThis.fetch = vi.fn().mockResolvedValue({
				status: 200,
				json: async () => mockPositions,
			});

			const result = await getWarehousePositions(testProductId);

			expect(result).toEqual(mockPositions);
			expect(globalThis.fetch).toHaveBeenCalledTimes(1);
			expect(globalThis.fetch).toHaveBeenCalledWith(
				`${mockBaseUrl}/case-study/products/${testProductId}/positions`,
				expect.objectContaining({
					method: "GET",
					headers: {
						"x-api-key": mockApiKey,
					},
				}),
			);
		});

		it("sends correct x-api-key header on every request", async () => {
			const mockPositions = [
				{
					positionId: "position-1",
					x: 1,
					y: 2,
					z: 3,
					productId: testProductId,
					quantity: 5,
				},
			];

			globalThis.fetch = vi.fn().mockResolvedValue({
				status: 200,
				json: async () => mockPositions,
			});

			await getWarehousePositions(testProductId);

			expect(globalThis.fetch).toHaveBeenCalledWith(
				expect.any(String),
				expect.objectContaining({
					headers: {
						"x-api-key": mockApiKey,
					},
				}),
			);
		});

		it("throws ProductNotFoundError on 404 response", async () => {
			globalThis.fetch = vi.fn().mockResolvedValue({
				status: 404,
			});

			await expect(getWarehousePositions(testProductId)).rejects.toThrow(
				ProductNotFoundError,
			);
			await expect(getWarehousePositions(testProductId)).rejects.toThrow(
				`Product ${testProductId} not found in warehouse`,
			);
		});

		it("does not retry on 404 response", async () => {
			globalThis.fetch = vi.fn().mockResolvedValue({
				status: 404,
			});

			await expect(getWarehousePositions(testProductId)).rejects.toThrow(
				ProductNotFoundError,
			);
			expect(globalThis.fetch).toHaveBeenCalledTimes(1);
		});

		it("does not retry on 4xx responses other than 404", async () => {
			globalThis.fetch = vi.fn().mockResolvedValue({
				status: 400,
			});

			await expect(getWarehousePositions(testProductId)).rejects.toThrow(
				WarehouseApiError,
			);
			expect(globalThis.fetch).toHaveBeenCalledTimes(1);
		});

		it("retries exactly 3 times on persistent 500 responses", async () => {
			globalThis.fetch = vi.fn().mockResolvedValue({
				status: 500,
			});

			await expect(getWarehousePositions(testProductId)).rejects.toThrow(
				WarehouseApiError,
			);
			expect(globalThis.fetch).toHaveBeenCalledTimes(3);
		});

		it("retries on 503 service unavailable", async () => {
			globalThis.fetch = vi.fn().mockResolvedValue({
				status: 503,
			});

			await expect(getWarehousePositions(testProductId)).rejects.toThrow(
				WarehouseApiError,
			);
			expect(globalThis.fetch).toHaveBeenCalledTimes(3);
		});

		it("succeeds after retrying on transient 500 error", async () => {
			const mockPositions = [
				{
					positionId: "position-1",
					x: 1,
					y: 2,
					z: 3,
					productId: testProductId,
					quantity: 5,
				},
			];

			globalThis.fetch = vi
				.fn()
				.mockResolvedValueOnce({
					status: 500,
				})
				.mockResolvedValueOnce({
					status: 500,
				})
				.mockResolvedValueOnce({
					status: 200,
					json: async () => mockPositions,
				});

			const result = await getWarehousePositions(testProductId);

			expect(result).toEqual(mockPositions);
			expect(globalThis.fetch).toHaveBeenCalledTimes(3);
		});

		it("throws WarehouseApiError with correct status code on 5xx failure after all retries", async () => {
			globalThis.fetch = vi.fn().mockResolvedValue({
				status: 502,
			});

			await expect(getWarehousePositions(testProductId)).rejects.toThrow(
				WarehouseApiError,
			);

			try {
				await getWarehousePositions(testProductId);
			} catch (error) {
				expect(error).toBeInstanceOf(WarehouseApiError);
				if (error instanceof WarehouseApiError) {
					expect(error.statusCode).toBe(502);
					expect(error.productId).toBe(testProductId);
				}
			}
		});

		it("validates response shape with Zod and rejects malformed responses", async () => {
			const malformedResponse = [
				{
					positionId: "position-1",
					// Missing x, y, z coordinates
					productId: testProductId,
					quantity: 5,
				},
			];

			globalThis.fetch = vi.fn().mockResolvedValue({
				status: 200,
				json: async () => malformedResponse,
			});

			await expect(getWarehousePositions(testProductId)).rejects.toThrow(
				WarehouseApiError,
			);
			await expect(getWarehousePositions(testProductId)).rejects.toThrow(
				/Invalid response format/,
			);
		});

		it("rejects response with non-array format", async () => {
			const malformedResponse = {
				positions: [],
			};

			globalThis.fetch = vi.fn().mockResolvedValue({
				status: 200,
				json: async () => malformedResponse,
			});

			await expect(getWarehousePositions(testProductId)).rejects.toThrow(
				WarehouseApiError,
			);
		});

		it("throws WarehouseTimeoutError when request times out", async () => {
			// Mock a fetch that never resolves to simulate timeout
			globalThis.fetch = vi.fn().mockImplementation(() => {
				return new Promise((_, reject) => {
					setTimeout(() => {
						const error = new Error("Aborted");
						error.name = "AbortError";
						reject(error);
					}, 100);
				});
			});

			await expect(getWarehousePositions(testProductId)).rejects.toThrow(
				WarehouseTimeoutError,
			);
		});

		it("resolves correctly when response is fast", async () => {
			const mockPositions = [
				{
					positionId: "position-1",
					x: 1,
					y: 2,
					z: 3,
					productId: testProductId,
					quantity: 5,
				},
			];

			// Fast response
			globalThis.fetch = vi.fn().mockResolvedValue({
				status: 200,
				json: async () => mockPositions,
			});

			const result = await getWarehousePositions(testProductId);
			expect(result).toEqual(mockPositions);
		});

		it("throws error when WAREHOUSE_API_BASE_URL is not set", async () => {
			delete process.env.WAREHOUSE_API_BASE_URL;

			await expect(getWarehousePositions(testProductId)).rejects.toThrow(
				"WAREHOUSE_API_BASE_URL environment variable is not set",
			);
		});

		it("throws error when WAREHOUSE_API_KEY is not set", async () => {
			delete process.env.WAREHOUSE_API_KEY;

			await expect(getWarehousePositions(testProductId)).rejects.toThrow(
				"WAREHOUSE_API_KEY environment variable is not set",
			);
		});
	});

	// Restore original fetch after all tests
	afterEach(() => {
		globalThis.fetch = originalFetch;
	});
});
