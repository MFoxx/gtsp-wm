import { beforeEach, describe, expect, it, vi } from "vitest";
import { handlePickingOrder } from "../../../src/api/handlers/pickingHandler.js";
import {
	DuplicateProductError,
	NoAvailablePositionsError,
	ProductNotFoundError,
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

describe("pickingHandler", () => {
	let mockReply: {
		status: ReturnType<typeof vi.fn>;
		send: ReturnType<typeof vi.fn>;
	};

	beforeEach(() => {
		vi.resetAllMocks();

		// Create mock reply object
		mockReply = {
			status: vi.fn().mockReturnThis(),
			send: vi.fn(),
		};
	});

	describe("handlePickingOrder", () => {
		it("returns 200 with correct shape when all products are found", async () => {
			const { warehouseClient } = await import(
				"../../../src/client/warehouseClient.js"
			);
			const { optimizePickingOrder } = await import(
				"../../../src/algo/index.js"
			);

			// Mock warehouse client responses
			vi.mocked(warehouseClient.getPositions)
				.mockResolvedValueOnce(MOCK_WAREHOUSE_POSITIONS["product-1"] ?? [])
				.mockResolvedValueOnce(MOCK_WAREHOUSE_POSITIONS["product-2"] ?? []);

			// Mock algo response
			vi.mocked(optimizePickingOrder).mockReturnValue(MOCK_OPTIMIZATION_RESULT);

			const mockRequest = {
				body: VALID_PICKING_REQUEST,
			};

			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			await handlePickingOrder(mockRequest as any, mockReply as any);

			expect(mockReply.status).toHaveBeenCalledWith(200);
			expect(mockReply.send).toHaveBeenCalledWith(EXPECTED_API_RESPONSE);
		});

		it("calls warehouse client for each product in parallel", async () => {
			const { warehouseClient } = await import(
				"../../../src/client/warehouseClient.js"
			);
			const { optimizePickingOrder } = await import(
				"../../../src/algo/index.js"
			);

			vi.mocked(warehouseClient.getPositions)
				.mockResolvedValueOnce(MOCK_WAREHOUSE_POSITIONS["product-1"] ?? [])
				.mockResolvedValueOnce(MOCK_WAREHOUSE_POSITIONS["product-2"] ?? []);

			vi.mocked(optimizePickingOrder).mockReturnValue(MOCK_OPTIMIZATION_RESULT);

			const mockRequest = {
				body: VALID_PICKING_REQUEST,
			};

			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			await handlePickingOrder(mockRequest as any, mockReply as any);

			expect(warehouseClient.getPositions).toHaveBeenCalledTimes(2);
			expect(warehouseClient.getPositions).toHaveBeenCalledWith("product-1");
			expect(warehouseClient.getPositions).toHaveBeenCalledWith("product-2");
		});

		it("calls optimization algorithm with correct input", async () => {
			const { warehouseClient } = await import(
				"../../../src/client/warehouseClient.js"
			);
			const { optimizePickingOrder } = await import(
				"../../../src/algo/index.js"
			);

			vi.mocked(warehouseClient.getPositions)
				.mockResolvedValueOnce(MOCK_WAREHOUSE_POSITIONS["product-1"] ?? [])
				.mockResolvedValueOnce(MOCK_WAREHOUSE_POSITIONS["product-2"] ?? []);

			vi.mocked(optimizePickingOrder).mockReturnValue(MOCK_OPTIMIZATION_RESULT);

			const mockRequest = {
				body: VALID_PICKING_REQUEST,
			};

			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			await handlePickingOrder(mockRequest as any, mockReply as any);

			expect(optimizePickingOrder).toHaveBeenCalledTimes(1);
			expect(optimizePickingOrder).toHaveBeenCalledWith({
				productPositions: expect.any(Map),
				startingPosition: { x: 0, y: 0, z: 0 },
			});

			// Verify the Map contains correct data
			const callArgs = vi.mocked(optimizePickingOrder).mock.calls[0];
			if (!callArgs || !callArgs[0]) {
				throw new Error("Expected optimizePickingOrder to be called");
			}
			const inputMap = callArgs[0].productPositions;

			expect(inputMap.size).toBe(2);
			expect(inputMap.get("product-1")).toHaveLength(2);
			expect(inputMap.get("product-2")).toHaveLength(1);
		});

		it("throws error when request body is invalid - missing products", async () => {
			const mockRequest = {
				body: {
					startingPosition: { x: 0, y: 0, z: 0 },
				},
			};

			await expect(
				// eslint-disable-next-line @typescript-eslint/no-explicit-any
				handlePickingOrder(mockRequest as any, mockReply as any),
			).rejects.toThrow();
		});

		it("throws error when request body is invalid - empty products array", async () => {
			const mockRequest = {
				body: {
					products: [],
					startingPosition: { x: 0, y: 0, z: 0 },
				},
			};

			await expect(
				// eslint-disable-next-line @typescript-eslint/no-explicit-any
				handlePickingOrder(mockRequest as any, mockReply as any),
			).rejects.toThrow();
		});

		it("throws error when request body is invalid - missing startingPosition", async () => {
			const mockRequest = {
				body: {
					products: ["product-1"],
				},
			};

			await expect(
				// eslint-disable-next-line @typescript-eslint/no-explicit-any
				handlePickingOrder(mockRequest as any, mockReply as any),
			).rejects.toThrow();
		});

		it("throws error when request body is invalid - non-numeric coordinates", async () => {
			const mockRequest = {
				body: {
					products: ["product-1"],
					startingPosition: { x: "invalid", y: 0, z: 0 },
				},
			};

			await expect(
				// eslint-disable-next-line @typescript-eslint/no-explicit-any
				handlePickingOrder(mockRequest as any, mockReply as any),
			).rejects.toThrow();
		});

		it("throws ProductNotFoundError when product does not exist in warehouse", async () => {
			const { warehouseClient } = await import(
				"../../../src/client/warehouseClient.js"
			);

			vi.mocked(warehouseClient.getPositions).mockRejectedValueOnce(
				new ProductNotFoundError("product-999"),
			);

			const mockRequest = {
				body: {
					products: ["product-999"],
					startingPosition: { x: 0, y: 0, z: 0 },
				},
			};

			await expect(
				// eslint-disable-next-line @typescript-eslint/no-explicit-any
				handlePickingOrder(mockRequest as any, mockReply as any),
			).rejects.toThrow(ProductNotFoundError);
		});

		it("throws DuplicateProductError when products array contains duplicates", async () => {
			const mockRequest = {
				body: {
					products: ["product-1", "product-2", "product-1"],
					startingPosition: { x: 0, y: 0, z: 0 },
				},
			};

			await expect(
				// biome-ignore lint/suspicious/noExplicitAny: test mock
				handlePickingOrder(mockRequest as any, mockReply as any),
			).rejects.toThrow(DuplicateProductError);
		});

		it("throws DuplicateProductError with correct duplicate IDs", async () => {
			const mockRequest = {
				body: {
					products: [
						"product-1",
						"product-2",
						"product-1",
						"product-3",
						"product-2",
					],
					startingPosition: { x: 0, y: 0, z: 0 },
				},
			};

			await expect(
				// biome-ignore lint/suspicious/noExplicitAny: test mock
				handlePickingOrder(mockRequest as any, mockReply as any),
			).rejects.toThrow("product-1, product-2");
		});

		it("throws NoAvailablePositionsError when all positions have zero quantity", async () => {
			const { warehouseClient } = await import(
				"../../../src/client/warehouseClient.js"
			);

			vi.mocked(warehouseClient.getPositions).mockResolvedValueOnce([
				{
					positionId: "position-31",
					x: 3,
					y: 1,
					z: 0,
					productId: "product-1",
					quantity: 0,
				},
				{
					positionId: "position-449",
					x: 87,
					y: 7,
					z: 100,
					productId: "product-1",
					quantity: 0,
				},
			]);

			const mockRequest = {
				body: {
					products: ["product-1"],
					startingPosition: { x: 0, y: 0, z: 0 },
				},
			};

			await expect(
				// biome-ignore lint/suspicious/noExplicitAny: test mock
				handlePickingOrder(mockRequest as any, mockReply as any),
			).rejects.toThrow(NoAvailablePositionsError);
		});

		it("filters out zero-quantity positions and keeps valid ones", async () => {
			const { warehouseClient } = await import(
				"../../../src/client/warehouseClient.js"
			);
			const { optimizePickingOrder } = await import(
				"../../../src/algo/index.js"
			);

			vi.mocked(warehouseClient.getPositions).mockResolvedValueOnce([
				{
					positionId: "position-31",
					x: 3,
					y: 1,
					z: 0,
					productId: "product-1",
					quantity: 0,
				},
				{
					positionId: "position-449",
					x: 87,
					y: 7,
					z: 100,
					productId: "product-1",
					quantity: 4,
				},
			]);

			vi.mocked(optimizePickingOrder).mockReturnValue({
				picks: [{ productId: "product-1", positionId: "position-449" }],
				totalDistance: 100,
			});

			const mockRequest = {
				body: {
					products: ["product-1"],
					startingPosition: { x: 0, y: 0, z: 0 },
				},
			};

			// biome-ignore lint/suspicious/noExplicitAny: test mock
			await handlePickingOrder(mockRequest as any, mockReply as any);

			// Verify only the non-zero position was passed to the optimizer
			const callArgs = vi.mocked(optimizePickingOrder).mock.calls[0];
			if (!callArgs || !callArgs[0]) {
				throw new Error("Expected optimizePickingOrder to be called");
			}
			const inputMap = callArgs[0].productPositions;
			const positions = inputMap.get("product-1");
			expect(positions).toHaveLength(1);
			expect(positions?.[0]?.positionId).toBe("position-449");
		});

		it("handles single product request", async () => {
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

			const mockRequest = {
				body: {
					products: ["product-1"],
					startingPosition: { x: 0, y: 0, z: 0 },
				},
			};

			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			await handlePickingOrder(mockRequest as any, mockReply as any);

			expect(mockReply.status).toHaveBeenCalledWith(200);
			expect(mockReply.send).toHaveBeenCalledWith({
				pickingOrder: [{ productId: "product-1", positionId: "position-31" }],
				distance: 100,
			});
		});
	});
});
