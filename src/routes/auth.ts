import { Hono } from "hono";
import { createAuth } from "../lib/auth";
import type { HonoEnv } from "../types/env";

const authRoutes = new Hono<HonoEnv>();

authRoutes.on(["GET", "POST"], "/*", async (c) => {
	const auth = createAuth(c.env);
	return auth.handler(c.req.raw);
});

export default authRoutes;
