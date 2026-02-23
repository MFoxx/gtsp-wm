import "dotenv/config";
import { pickingRoutes } from "./api/routes/picking.js";
import { createServer } from "./api/server.js";

// Port configuration - defaults to 3000
const PORT = process.env.PORT ? Number.parseInt(process.env.PORT, 10) : 3000;
const HOST = process.env.HOST || "0.0.0.0";

/**
 * Main entry point for the warehouse picking optimization server.
 * Creates the Fastify instance, registers routes, and starts listening.
 */
async function main() {
	const fastify = createServer();

	// Register routes
	await fastify.register(pickingRoutes);

	// Graceful shutdown on SIGTERM and SIGINT
	const signals: NodeJS.Signals[] = ["SIGTERM", "SIGINT"];
	for (const signal of signals) {
		process.on(signal, async () => {
			fastify.log.info(`Received ${signal}, shutting down gracefully...`);
			await fastify.close();
			process.exit(0);
		});
	}

	// Start the server
	try {
		await fastify.listen({ port: PORT, host: HOST });
		fastify.log.info(`Server listening on ${HOST}:${PORT}`);
	} catch (error) {
		fastify.log.error(error);
		process.exit(1);
	}
}

main();
