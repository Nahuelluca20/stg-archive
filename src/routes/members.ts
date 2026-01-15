import { and, eq, gt } from "drizzle-orm";
import { Hono } from "hono";
import { createDb } from "../db/client";
import { invitation, member, user } from "../db/schema";
import { guard } from "../middleware/auth";
import type { HonoEnv } from "../types/env";

const memberRoutes = new Hono<HonoEnv>();

memberRoutes.get("/", guard({ role: "admin" }), async (c) => {
	const db = createDb(c.env.DB);
	const org = c.get("organization");

	// Guard middleware guarantees org exists, but TypeScript needs this check
	if (!org) {
		return c.json(
			{ error: { code: "NO_ORGANIZATION", message: "No active organization" } },
			403,
		);
	}

	// Query members with user info
	const membersResult = await db
		.select({
			id: member.id,
			userId: member.userId,
			email: user.email,
			name: user.name,
			role: member.role,
			joinedAt: member.createdAt,
		})
		.from(member)
		.innerJoin(user, eq(user.id, member.userId))
		.where(eq(member.organizationId, org.id));

	// Query pending (non-expired) invitations with inviter info
	const pendingResult = await db
		.select({
			id: invitation.id,
			email: invitation.email,
			role: invitation.role,
			status: invitation.status,
			expiresAt: invitation.expiresAt,
			inviterId: invitation.inviterId,
			inviterName: user.name,
			inviterEmail: user.email,
			createdAt: invitation.createdAt,
		})
		.from(invitation)
		.innerJoin(user, eq(user.id, invitation.inviterId))
		.where(
			and(
				eq(invitation.organizationId, org.id),
				eq(invitation.status, "pending"),
				gt(invitation.expiresAt, new Date()),
			),
		);

	// Transform to response format
	const members = membersResult.map((m) => ({
		id: m.id,
		userId: m.userId,
		email: m.email,
		name: m.name,
		role: m.role,
		joinedAt: m.joinedAt.toISOString(),
	}));

	const pendingInvitations = pendingResult.map((inv) => ({
		id: inv.id,
		email: inv.email,
		role: inv.role,
		status: inv.status,
		expiresAt: inv.expiresAt.toISOString(),
		invitedBy: {
			id: inv.inviterId,
			name: inv.inviterName,
			email: inv.inviterEmail,
		},
		createdAt: inv.createdAt.toISOString(),
	}));

	return c.json({ members, pendingInvitations });
});

export default memberRoutes;
