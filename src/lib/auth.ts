import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { organization } from "better-auth/plugins";
import { createDb } from "../db/client";

export function createAuth(env: CloudflareBindings) {
	const db = createDb(env.DB);

	return betterAuth({
		database: drizzleAdapter(db, {
			provider: "sqlite",
		}),
		secret: env.AUTH_SECRET,
		baseURL: env.AUTH_URL,
		emailAndPassword: {
			enabled: true,
		},
		session: {
			expiresIn: 60 * 60 * 24 * 7, // 7 days
			updateAge: 60 * 60 * 24, // Update session every 24 hours
			cookieCache: {
				enabled: true,
				maxAge: 60 * 5, // 5 minutes
			},
		},
		plugins: [
			organization({
				allowUserToCreateOrganization: false,
			}),
		],
	});
}

export type Auth = ReturnType<typeof createAuth>;
