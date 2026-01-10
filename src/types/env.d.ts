// Extend CloudflareBindings with secrets (not included in wrangler generated types)
declare global {
	interface CloudflareBindings {
		AUTH_SECRET: string;
	}
}

// Shared Hono environment type for routes
export type HonoEnv = { Bindings: CloudflareBindings };
