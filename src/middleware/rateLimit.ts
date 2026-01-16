import type { Context, MiddlewareHandler } from "hono";
import type { HonoEnv } from "../types";

export interface RateLimitOptions {
	/** Maximum requests allowed in the window */
	limit: number;
	/** Time window in seconds */
	windowSeconds: number;
	/** KV namespace key prefix */
	keyPrefix?: string;
	/** Custom key generator (defaults to IP-based) */
	keyGenerator?: (c: Context<HonoEnv>) => string;
}

interface RateLimitState {
	count: number;
	resetAt: number;
}

const DEFAULT_OPTIONS: Required<Omit<RateLimitOptions, "keyGenerator">> = {
	limit: 5,
	windowSeconds: 15 * 60, // 15 minutes
	keyPrefix: "rl:",
};

/**
 * Get client IP from Cloudflare headers
 */
function getClientIP(c: Context<HonoEnv>): string {
	// CF-Connecting-IP is the most reliable header from Cloudflare
	return (
		c.req.header("cf-connecting-ip") ||
		c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ||
		"unknown"
	);
}

/**
 * Rate limiting middleware using Cloudflare KV
 *
 * @example
 * // 5 requests per 15 minutes per IP
 * app.use('/api/auth/sign-in/*', rateLimit({ limit: 5, windowSeconds: 900 }))
 */
export function rateLimit(
	options: RateLimitOptions,
): MiddlewareHandler<HonoEnv> {
	const config = { ...DEFAULT_OPTIONS, ...options };

	return async (c, next) => {
		const kv = c.env.RATE_LIMIT_KV;

		if (!kv) {
			console.warn("RATE_LIMIT_KV binding not configured, skipping rate limit");
			return next();
		}

		// Generate unique key for this client
		const identifier = config.keyGenerator
			? config.keyGenerator(c)
			: getClientIP(c);
		const key = `${config.keyPrefix}${identifier}`;

		// Get current state from KV
		const raw = await kv.get(key);
		const now = Date.now();

		let state: RateLimitState;

		if (raw) {
			state = JSON.parse(raw);

			// Check if window has expired
			if (now >= state.resetAt) {
				// Start new window
				state = {
					count: 1,
					resetAt: now + config.windowSeconds * 1000,
				};
			} else {
				// Increment count
				state.count++;
			}
		} else {
			// First request, start new window
			state = {
				count: 1,
				resetAt: now + config.windowSeconds * 1000,
			};
		}

		// Calculate remaining attempts and reset time
		const remaining = Math.max(0, config.limit - state.count);
		const resetInSeconds = Math.ceil((state.resetAt - now) / 1000);

		// Set rate limit headers
		c.header("X-RateLimit-Limit", config.limit.toString());
		c.header("X-RateLimit-Remaining", remaining.toString());
		c.header("X-RateLimit-Reset", Math.ceil(state.resetAt / 1000).toString());

		// Check if rate limited
		if (state.count > config.limit) {
			c.header("Retry-After", resetInSeconds.toString());
			return c.json(
				{
					error: {
						code: "RATE_LIMITED",
						message: `Too many requests. Please try again in ${resetInSeconds} seconds.`,
					},
				},
				429,
			);
		}

		// Save updated state to KV (expire key when window ends)
		await kv.put(key, JSON.stringify(state), {
			expirationTtl: config.windowSeconds,
		});

		await next();
	};
}
