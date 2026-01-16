import { and, eq } from "drizzle-orm";
import type { Context, MiddlewareHandler } from "hono";
import { createDb } from "../db/client";
import { member, organization } from "../db/schema";
import { createAuth } from "../lib/auth";
import type { GuardOptions, HonoEnv, Role } from "../types";

function authError(
	c: Context<HonoEnv>,
	status: 401 | 403,
	code: string,
	message: string,
) {
	return c.json({ error: { code, message } }, status);
}

export function guard(options: GuardOptions = {}): MiddlewareHandler<HonoEnv> {
	const { auth = true, org = false, role } = options;

	// role implies org requirement
	const requireOrg = org || !!role;

	return async (c, next) => {
		// Step 1: Validate session with Better Auth API
		if (auth) {
			const authInstance = createAuth(c.env);
			const session = await authInstance.api.getSession({
				headers: c.req.raw.headers,
			});

			if (!session) {
				return authError(c, 401, "UNAUTHORIZED", "Invalid or expired session");
			}

			// Set user in context
			c.set("user", {
				id: session.user.id,
				email: session.user.email,
				name: session.user.name,
			});

			// Step 2: Fetch org context if required
			if (requireOrg) {
				const activeOrgId = session.session.activeOrganizationId;

				if (!activeOrgId) {
					return authError(
						c,
						403,
						"NO_ORGANIZATION",
						"No active organization selected",
					);
				}

				// Query member + org in one go
				const db = createDb(c.env.DB);
				const result = await db
					.select({
						orgId: organization.id,
						orgName: organization.name,
						orgSlug: organization.slug,
						memberRole: member.role,
					})
					.from(member)
					.innerJoin(organization, eq(organization.id, member.organizationId))
					.where(
						and(
							eq(member.userId, session.user.id),
							eq(member.organizationId, activeOrgId),
						),
					)
					.get();

				if (!result) {
					return authError(
						c,
						403,
						"NO_ORGANIZATION",
						"Not a member of this organization",
					);
				}

				c.set("organization", {
					id: result.orgId,
					name: result.orgName,
					slug: result.orgSlug,
				});
				c.set("role", result.memberRole as Role);

				// Step 3: Check role if required
				if (role && result.memberRole !== role) {
					return authError(c, 403, "FORBIDDEN", `Requires ${role} role`);
				}
			}
		}

		await next();
	};
}
