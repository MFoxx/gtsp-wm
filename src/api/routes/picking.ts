import type { FastifyInstance } from "fastify";
import { handlePickingOrder } from "../handlers/pickingHandler.js";

/**
 * Registers the picking order route.
 * No business logic here - only route registration.
 * NOTE: The assignment only specified "single endpoint" but didn't specify furher, so to be safe it's running on just /, obviously that's not best practice.
 */
export async function pickingRoutes(fastify: FastifyInstance) {
	fastify.post("/", handlePickingOrder);
}
