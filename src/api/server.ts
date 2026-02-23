import Fastify, {
	type FastifyError,
	type FastifyReply,
	type FastifyRequest,
} from "fastify";
import { ZodError } from "zod";
import {
	DuplicateProductError,
	NoAvailablePositionsError,
	ProductNotFoundError,
	WarehouseApiError,
	WarehouseTimeoutError,
} from "../utils/errors.js";

/**
 * Creates and configures a Fastify server instance.
 * Sets up logging, error handling, and registers routes.
 */
export function createServer() {
	const fastify = Fastify({
		logger: true,
	});

	// Centralized error handler
	fastify.setErrorHandler(
		(error: FastifyError, _request: FastifyRequest, reply: FastifyReply) => {
			// Product not found in warehouse
			if (error instanceof ProductNotFoundError) {
				return reply.status(404).send({
					error: error.message,
					details: { productId: error.productId },
				});
			}

			// Product has no available positions
			if (error instanceof NoAvailablePositionsError) {
				return reply.status(404).send({
					error: error.message,
					details: { productId: error.productId },
				});
			}

			// Warehouse API timeout
			if (error instanceof WarehouseTimeoutError) {
				return reply.status(504).send({
					error: "Gateway timeout",
					details: error.message,
				});
			}

			// Warehouse API error (5xx or other errors)
			if (error instanceof WarehouseApiError) {
				return reply.status(502).send({
					error: "Upstream warehouse API error",
					details: `Failed to fetch data for product ${error.productId}`,
				});
			}

			// Duplicate product IDs in request
			if (error instanceof DuplicateProductError) {
				return reply.status(400).send({
					error: error.message,
					details: { duplicateIds: error.duplicateIds },
				});
			}

			// Zod validation error (invalid request)
			if (error instanceof ZodError) {
				return reply.status(400).send({
					error: "Invalid request",
					details: error.issues,
				});
			}

			// Fastify validation error
			if (error.validation) {
				return reply.status(400).send({
					error: "Invalid request",
					details: error.validation,
				});
			}

			// Fastify content-type / JSON parse errors (malformed body, empty body, etc.)
			if (error.statusCode === 400) {
				return reply.status(400).send({
					error: "Invalid request",
					details: error.message,
				});
			}

			// Unexpected internal errors
			fastify.log.error(error);
			return reply.status(500).send({
				error: "Internal server error",
			});
		},
	);

	return fastify;
}
