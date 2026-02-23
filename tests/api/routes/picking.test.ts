import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pickingRoutes } from "../../../src/api/routes/picking.js";
import { createServer } from "../../../src/api/server.js";
import {
	ProductNotFoundError,
	WarehouseApiError,
	WarehouseTimeoutError,
} from "../../../src/utils/errors.js";
import {
	EXPECTED_API_RESPONSE,
	MOCK_OPTIMIZATION_RESULT,
	MOCK_WAREHOUSE_POSITIONS,
	VALID_PICKING_REQUEST,
} from "../fixtures/index.js";

// Mock dependencies
vi.mock("../../../src/client/warehouseClient.js");
vi.mock("../../../src/algo/index.js");

describe("picking route integration", () => {
	let fastify: Awaited<ReturnType<typeof createServer>>;

	beforeEach(async () => {
		vi.resetAllMocks();

		fastify = createServer();
		await fastify.register(pickingRoutes);
	});

	afterEach(async () => {
		await fastify.close();
	});

	describe("POST /picking-order", () => {
		describe("happy path", () => {
			it("returns 200 with correct response shape for valid request with single product", async () => {
				const { warehouseClient } = await import(
					"../../../src/client/warehouseClient.js"
				);
				const { optimizePickingOrder } = await import(
					"../../../src/algo/index.js"
				);

				vi.mocked(warehouseClient.getPositions).mockResolvedValueOnce(
					MOCK_WAREHOUSE_POSITIONS["product-1"] ?? [],
				);

				vi.mocked(optimizePickingOrder).mockReturnValue({
					picks: [{ productId: "product-1", positionId: "position-31" }],
					totalDistance: 100,
				});

				const response = await fastify.inject({
					method: "POST",
					url: "/",
					payload: {
						products: ["product-1"],
						startingPosition: { x: 0, y: 0, z: 0 },
					},
				});

				expect(response.statusCode).toBe(200);
				const body = JSON.parse(response.body);
				expect(body).toHaveProperty("pickingOrder");
				expect(body).toHaveProperty("distance");
				expect(Array.isArray(body.pickingOrder)).toBe(true);
				expect(typeof body.distance).toBe("number");
			});

			it("returns 200 with correct response shape for valid request with multiple products", async () => {
				const { warehouseClient } = await import(
					"../../../src/client/warehouseClient.js"
				);
				const { optimizePickingOrder } = await import(
					"../../../src/algo/index.js"
				);

				vi.mocked(warehouseClient.getPositions)
					.mockResolvedValueOnce(MOCK_WAREHOUSE_POSITIONS["product-1"] ?? [])
					.mockResolvedValueOnce(MOCK_WAREHOUSE_POSITIONS["product-2"] ?? []);

				vi.mocked(optimizePickingOrder).mockReturnValue(
					MOCK_OPTIMIZATION_RESULT,
				);

				const response = await fastify.inject({
					method: "POST",
					url: "/",
					payload: VALID_PICKING_REQUEST,
				});

				expect(response.statusCode).toBe(200);
				const body = JSON.parse(response.body);
				expect(body).toEqual(EXPECTED_API_RESPONSE);
			});

			it("response contains pickingOrder array with one entry per product", async () => {
				const { warehouseClient } = await import(
					"../../../src/client/warehouseClient.js"
				);
				const { optimizePickingOrder } = await import(
					"../../../src/algo/index.js"
				);

				vi.mocked(warehouseClient.getPositions)
					.mockResolvedValueOnce(MOCK_WAREHOUSE_POSITIONS["product-1"] ?? [])
					.mockResolvedValueOnce(MOCK_WAREHOUSE_POSITIONS["product-2"] ?? []);

				vi.mocked(optimizePickingOrder).mockReturnValue(
					MOCK_OPTIMIZATION_RESULT,
				);

				const response = await fastify.inject({
					method: "POST",
					url: "/",
					payload: VALID_PICKING_REQUEST,
				});

				const body = JSON.parse(response.body);
				expect(body.pickingOrder).toHaveLength(2);
			});

			it("response contains distance as a positive number", async () => {
				const { warehouseClient } = await import(
					"../../../src/client/warehouseClient.js"
				);
				const { optimizePickingOrder } = await import(
					"../../../src/algo/index.js"
				);

				vi.mocked(warehouseClient.getPositions)
					.mockResolvedValueOnce(MOCK_WAREHOUSE_POSITIONS["product-1"] ?? [])
					.mockResolvedValueOnce(MOCK_WAREHOUSE_POSITIONS["product-2"] ?? []);

				vi.mocked(optimizePickingOrder).mockReturnValue(
					MOCK_OPTIMIZATION_RESULT,
				);

				const response = await fastify.inject({
					method: "POST",
					url: "/",
					payload: VALID_PICKING_REQUEST,
				});

				const body = JSON.parse(response.body);
				expect(body.distance).toBeGreaterThanOrEqual(0);
			});

			it("each entry in pickingOrder has productId and positionId", async () => {
				const { warehouseClient } = await import(
					"../../../src/client/warehouseClient.js"
				);
				const { optimizePickingOrder } = await import(
					"../../../src/algo/index.js"
				);

				vi.mocked(warehouseClient.getPositions)
					.mockResolvedValueOnce(MOCK_WAREHOUSE_POSITIONS["product-1"] ?? [])
					.mockResolvedValueOnce(MOCK_WAREHOUSE_POSITIONS["product-2"] ?? []);

				vi.mocked(optimizePickingOrder).mockReturnValue(
					MOCK_OPTIMIZATION_RESULT,
				);

				const response = await fastify.inject({
					method: "POST",
					url: "/",
					payload: VALID_PICKING_REQUEST,
				});

				const body = JSON.parse(response.body);
				for (const item of body.pickingOrder) {
					expect(item).toHaveProperty("productId");
					expect(item).toHaveProperty("positionId");
					expect(typeof item.productId).toBe("string");
					expect(typeof item.positionId).toBe("string");
				}
			});
		});

		describe("validation errors (400)", () => {
			it("returns 400 when products field is missing", async () => {
				const response = await fastify.inject({
					method: "POST",
					url: "/",
					payload: {
						startingPosition: { x: 0, y: 0, z: 0 },
					},
				});

				expect(response.statusCode).toBe(400);
				const body = JSON.parse(response.body);
				expect(body).toHaveProperty("error");
			});

			it("returns 400 when products array is empty", async () => {
				const response = await fastify.inject({
					method: "POST",
					url: "/",
					payload: {
						products: [],
						startingPosition: { x: 0, y: 0, z: 0 },
					},
				});

				expect(response.statusCode).toBe(400);
				const body = JSON.parse(response.body);
				expect(body).toHaveProperty("error");
			});

			it("returns 400 when startingPosition is missing", async () => {
				const response = await fastify.inject({
					method: "POST",
					url: "/",
					payload: {
						products: ["product-1"],
					},
				});

				expect(response.statusCode).toBe(400);
				const body = JSON.parse(response.body);
				expect(body).toHaveProperty("error");
			});

			it("returns 400 when startingPosition.x is missing", async () => {
				const response = await fastify.inject({
					method: "POST",
					url: "/",
					payload: {
						products: ["product-1"],
						startingPosition: { y: 0, z: 0 },
					},
				});

				expect(response.statusCode).toBe(400);
			});

			it("returns 400 when startingPosition.y is missing", async () => {
				const response = await fastify.inject({
					method: "POST",
					url: "/",
					payload: {
						products: ["product-1"],
						startingPosition: { x: 0, z: 0 },
					},
				});

				expect(response.statusCode).toBe(400);
			});

			it("returns 400 when startingPosition.z is missing", async () => {
				const response = await fastify.inject({
					method: "POST",
					url: "/",
					payload: {
						products: ["product-1"],
						startingPosition: { x: 0, y: 0 },
					},
				});

				expect(response.statusCode).toBe(400);
			});

			it("returns 400 when coordinates are non-numeric", async () => {
				const response = await fastify.inject({
					method: "POST",
					url: "/",
					payload: {
						products: ["product-1"],
						startingPosition: { x: "invalid", y: 0, z: 0 },
					},
				});

				expect(response.statusCode).toBe(400);
			});

			it("returns 400 when product IDs are not strings", async () => {
				const response = await fastify.inject({
					method: "POST",
					url: "/",
					payload: {
						products: [123],
						startingPosition: { x: 0, y: 0, z: 0 },
					},
				});

				expect(response.statusCode).toBe(400);
			});
		});

		describe("upstream errors", () => {
			it("returns 404 with meaningful message when warehouse API returns 404 for a product", async () => {
				const { warehouseClient } = await import(
					"../../../src/client/warehouseClient.js"
				);

				vi.mocked(warehouseClient.getPositions).mockRejectedValueOnce(
					new ProductNotFoundError("product-999"),
				);

				const response = await fastify.inject({
					method: "POST",
					url: "/",
					payload: {
						products: ["product-999"],
						startingPosition: { x: 0, y: 0, z: 0 },
					},
				});

				expect(response.statusCode).toBe(404);
				const body = JSON.parse(response.body);
				expect(body).toHaveProperty("error");
				expect(body.error).toContain("not found");
			});

			it("returns 502 when warehouse API returns 500", async () => {
				const { warehouseClient } = await import(
					"../../../src/client/warehouseClient.js"
				);

				vi.mocked(warehouseClient.getPositions).mockRejectedValueOnce(
					new WarehouseApiError("product-1", 500, "Internal server error"),
				);

				const response = await fastify.inject({
					method: "POST",
					url: "/",
					payload: {
						products: ["product-1"],
						startingPosition: { x: 0, y: 0, z: 0 },
					},
				});

				expect(response.statusCode).toBe(502);
				const body = JSON.parse(response.body);
				expect(body).toHaveProperty("error");
				expect(body.error).toContain("Upstream");
			});

			it("returns 504 when warehouse API times out", async () => {
				const { warehouseClient } = await import(
					"../../../src/client/warehouseClient.js"
				);

				vi.mocked(warehouseClient.getPositions).mockRejectedValueOnce(
					new WarehouseTimeoutError("product-1"),
				);

				const response = await fastify.inject({
					method: "POST",
					url: "/",
					payload: {
						products: ["product-1"],
						startingPosition: { x: 0, y: 0, z: 0 },
					},
				});

				expect(response.statusCode).toBe(504);
				const body = JSON.parse(response.body);
				expect(body).toHaveProperty("error");
			});
		});
	});
});
