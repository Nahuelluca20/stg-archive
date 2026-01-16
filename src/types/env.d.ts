import type { AuthOrganization, AuthUser, Role } from "./auth";

// Extend CloudflareBindings with secrets and KV bindings (not included in wrangler generated types)
declare global {
	interface CloudflareBindings {
		AUTH_SECRET: string;
		RESEND_API_KEY: string;
		FRONTEND_URL: string;
		FROM_EMAIL?: string;
		RATE_LIMIT_KV: KVNamespace;
	}
}

// Shared Hono environment type for routes
export type HonoEnv = {
	Bindings: CloudflareBindings;
	Variables: {
		user: AuthUser;
		organization: AuthOrganization | null;
		role: Role | null;
	};
};
