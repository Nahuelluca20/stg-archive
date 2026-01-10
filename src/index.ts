import { Hono } from "hono";
import { cors } from "hono/cors";
import authRoutes from "./routes/auth";
import type { HonoEnv } from "./types/env";

const app = new Hono<HonoEnv>();

// CORS for React frontend
app.use(
	"/api/*",
	cors({
		origin: ["http://localhost:5173"],
		credentials: true,
	}),
);

// Mount auth routes
app.route("/api/auth", authRoutes);

app.get("/", (c) => {
	return c.text("Hello Hono!");
});

export default app;
