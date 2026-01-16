import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { organization } from "better-auth/plugins";
import { createDb } from "../db/client";
import {
	getEmailConfig,
	sendInvitation,
	sendPasswordReset,
} from "../services/email";

export function createAuth(env: CloudflareBindings) {
	const db = createDb(env.DB);
	const emailConfig = getEmailConfig(env);

	return betterAuth({
		database: drizzleAdapter(db, {
			provider: "sqlite",
		}),
		secret: env.AUTH_SECRET,
		baseURL: env.AUTH_URL,
		trustedOrigins: [env.FRONTEND_URL || "http://localhost:5173"],
		emailAndPassword: {
			enabled: true,
			sendResetPassword: async ({ user, url }) => {
				if (emailConfig) {
					await sendPasswordReset(emailConfig, user.email, url);
				}
			},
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
				invitationExpiresIn: 60 * 60 * 24 * 7, // 7 days
				async sendInvitationEmail(data) {
					if (emailConfig) {
						const inviteUrl = `${env.FRONTEND_URL}/accept-invitation/${data.id}`;
						await sendInvitation(
							emailConfig,
							data.email,
							data.organization.name,
							inviteUrl,
						);
					}
				},
			}),
		],
	});
}

export type Auth = ReturnType<typeof createAuth>;
