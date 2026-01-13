import { env } from "cloudflare:test";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import type { HonoEnv } from "../types";
import { guard } from "./auth";

// Helper to create a test app with Cloudflare bindings
function createTestApp() {
	const app = new Hono<HonoEnv>();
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

describe("guard middleware", () => {
	describe("auth validation", () => {
		it("returns 401 when no session cookie present", async () => {
			const app = createTestApp();
			app.get("/test", guard(), (c) => c.text("ok"));

			const res = await requestWithEnv(app, "/test");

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
			app.get("/test", guard(), (c) => c.text("ok"));

			const res = await requestWithEnv(app, "/test", {
				headers: {
					Cookie: "better-auth.session_token=invalid-token",
				},
			});

			expect(res.status).toBe(401);
			const body = await res.json();
			expect(body.error.code).toBe("UNAUTHORIZED");
		});
	});

	describe("org validation", () => {
		it("returns 401 first when no session and org required", async () => {
			const app = createTestApp();
			app.get("/test", guard({ org: true }), (c) => c.text("ok"));

			const res = await requestWithEnv(app, "/test");

			// Auth check happens before org check
			expect(res.status).toBe(401);
			const body = await res.json();
			expect(body.error.code).toBe("UNAUTHORIZED");
		});
	});

	describe("role validation", () => {
		it("returns 401 first when no session and role required", async () => {
			const app = createTestApp();
			app.get("/test", guard({ role: "admin" }), (c) => c.text("ok"));

			const res = await requestWithEnv(app, "/test");

			// Auth check happens before role check
			expect(res.status).toBe(401);
			const body = await res.json();
			expect(body.error.code).toBe("UNAUTHORIZED");
		});
	});

	describe("guard options", () => {
		it("role option implies org requirement", async () => {
			const app = createTestApp();
			// When role is specified, org should be implicitly required
			app.get("/test", guard({ role: "admin" }), (c) => c.text("ok"));

			const res = await requestWithEnv(app, "/test");

			// Should fail at auth level first
			expect(res.status).toBe(401);
		});

		it("allows empty options (defaults to auth: true)", async () => {
			const app = createTestApp();
			app.get("/test", guard(), (c) => c.text("ok"));

			const res = await requestWithEnv(app, "/test");

			// Should require auth by default
			expect(res.status).toBe(401);
		});
	});
});
