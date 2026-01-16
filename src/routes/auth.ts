import { Hono } from "hono";
import { createAuth } from "../lib/auth";
import { rateLimit } from "../middleware/rateLimit";
import type { HonoEnv } from "../types/env";

const authRoutes = new Hono<HonoEnv>();

// Rate limit login: 5 attempts per 15 minutes per IP
authRoutes.use(
	"/sign-in/*",
	rateLimit({
		limit: 5,
		windowSeconds: 15 * 60,
		keyPrefix: "login:",
	}),
);

// Rate limit forgot-password: 3 attempts per 15 minutes per IP
authRoutes.use(
	"/forget-password",
	rateLimit({
		limit: 3,
		windowSeconds: 15 * 60,
		keyPrefix: "forgot-pwd:",
	}),
);

authRoutes.on(["GET", "POST"], "/*", async (c) => {
	const auth = createAuth(c.env);
	return auth.handler(c.req.raw);
});

export default authRoutes;
