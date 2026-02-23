import type { Point } from "../types/index.js";

/**
 * Euclidean distance between two points in 3D space.
 * Obstacles are ignored per the problem specification.
 *
 * Time complexity: O(1)
 *
 * @param pointA - First point
 * @param pointB - Second point
 * @returns Distance as a non-negative number
 */
export function euclidean(pointA: Point, pointB: Point): number {
	return Math.sqrt(
		(pointB.x - pointA.x) ** 2 +
			(pointB.y - pointA.y) ** 2 +
			(pointB.z - pointA.z) ** 2,
	);
}

/**
 * Computes total distance of a path starting from an origin point.
 * Sums euclidean distances between consecutive nodes.
 *
 * Time complexity: O(n) where n is the number of nodes in the path.
 *
 * @param origin - Starting point
 * @param path - Ordered sequence of points to visit
 * @returns Total path distance, or 0 for an empty path
 */
export function totalPathDistance(origin: Point, path: Point[]): number {
	if (path.length === 0) return 0;

	const firstNode = path[0];
	if (!firstNode) return 0;

	let total = euclidean(origin, firstNode);

	for (let segmentIndex = 1; segmentIndex < path.length; segmentIndex++) {
		const previousNode = path[segmentIndex - 1];
		const currentNode = path[segmentIndex];
		if (!previousNode || !currentNode) continue;
		total += euclidean(previousNode, currentNode);
	}

	return total;
}
