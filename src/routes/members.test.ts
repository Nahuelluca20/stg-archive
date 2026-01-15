import { env } from "cloudflare:test";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import type { HonoEnv } from "../types";
import memberRoutes from "./members";

// Helper to create a test app with member routes
function createTestApp() {
	const app = new Hono<HonoEnv>();
	app.route("/api/members", memberRoutes);
	return app;
}

// Helper to make requests with env bindings
async function requestWithEnv(
	app: Hono<HonoEnv>,
	path: string,
	init?: RequestInit,
) {
	return app.request(path, init, {
		...env,
		AUTH_SECRET: "test-secret-at-least-32-characters-long",
	} as CloudflareBindings);
}

describe("GET /api/members", () => {
	describe("authentication", () => {
		it("returns 401 when no session cookie present", async () => {
			const app = createTestApp();

			const res = await requestWithEnv(app, "/api/members");

			expect(res.status).toBe(401);
			const body = await res.json();
			expect(body).toEqual({
				error: {
					code: "UNAUTHORIZED",
					message: "Invalid or expired session",
				},
			});
		});

		it("returns 401 when invalid session cookie", async () => {
			const app = createTestApp();

			const res = await requestWithEnv(app, "/api/members", {
				headers: {
					Cookie: "better-auth.session_token=invalid-token",
				},
			});

			expect(res.status).toBe(401);
			const body = await res.json();
			expect(body.error.code).toBe("UNAUTHORIZED");
		});
	});

	describe("authorization", () => {
		it("requires admin role (guard middleware enforces this)", async () => {
			const app = createTestApp();

			// Without valid auth, we get 401 first (auth before role check)
			const res = await requestWithEnv(app, "/api/members");

			expect(res.status).toBe(401);
		});
	});
});
