import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { createDb } from "../db/client";
import { invitation, organization, user } from "../db/schema";
import { createAuth } from "../lib/auth";
import { getEmailConfig, sendWelcome } from "../services/email";
import type { HonoEnv } from "../types/env";

const MIN_PASSWORD_LENGTH = 8;

function createCookieHeaders(responseHeaders: Headers): Headers {
	const headers = new Headers();
	const setCookie = responseHeaders.get("set-cookie");
	if (setCookie) {
		headers.set("cookie", setCookie);
	}
	return headers;
}

interface ErrorResponse {
	code: string;
	message: string;
}

function errorResponse(
	code: string,
	message: string,
): { error: ErrorResponse } {
	return { error: { code, message } };
}

const invitationRoutes = new Hono<HonoEnv>();

invitationRoutes.get("/:token", async (c) => {
	const token = c.req.param("token");
	const db = createDb(c.env.DB);

	const result = await db
		.select({
			id: invitation.id,
			email: invitation.email,
			role: invitation.role,
			status: invitation.status,
			expiresAt: invitation.expiresAt,
			organizationName: organization.name,
			organizationSlug: organization.slug,
		})
		.from(invitation)
		.innerJoin(organization, eq(organization.id, invitation.organizationId))
		.where(eq(invitation.id, token))
		.get();

	if (!result) {
		return c.json(errorResponse("NOT_FOUND", "Invitation not found"), 404);
	}

	if (result.expiresAt < new Date()) {
		return c.json(errorResponse("EXPIRED", "Invitation has expired"), 410);
	}

	if (result.status !== "pending") {
		return c.json(
			errorResponse("ALREADY_USED", "Invitation has already been used"),
			410,
		);
	}

	const existingUser = await db
		.select({ id: user.id })
		.from(user)
		.where(eq(user.email, result.email))
		.get();

	return c.json({
		invitation: {
			id: result.id,
			email: result.email,
			role: result.role,
			organizationName: result.organizationName,
			organizationSlug: result.organizationSlug,
		},
		userExists: !!existingUser,
	});
});

invitationRoutes.post("/:token/accept", async (c) => {
	const token = c.req.param("token");
	const db = createDb(c.env.DB);
	const auth = createAuth(c.env);

	const body = await c.req.json<{ name: string; password: string }>();

	if (!body.name || !body.password) {
		return c.json(
			errorResponse("INVALID_INPUT", "Name and password are required"),
			400,
		);
	}

	if (body.password.length < MIN_PASSWORD_LENGTH) {
		return c.json(
			errorResponse(
				"WEAK_PASSWORD",
				`Password must be at least ${MIN_PASSWORD_LENGTH} characters`,
			),
			400,
		);
	}

	const invitationData = await db
		.select({
			id: invitation.id,
			email: invitation.email,
			role: invitation.role,
			status: invitation.status,
			expiresAt: invitation.expiresAt,
			organizationId: invitation.organizationId,
			organizationName: organization.name,
		})
		.from(invitation)
		.innerJoin(organization, eq(organization.id, invitation.organizationId))
		.where(eq(invitation.id, token))
		.get();

	if (!invitationData) {
		return c.json(errorResponse("NOT_FOUND", "Invitation not found"), 404);
	}

	if (invitationData.expiresAt < new Date()) {
		return c.json(errorResponse("EXPIRED", "Invitation has expired"), 410);
	}

	if (invitationData.status !== "pending") {
		return c.json(
			errorResponse("ALREADY_USED", "Invitation has already been used"),
			410,
		);
	}

	const existingUser = await db
		.select({ id: user.id })
		.from(user)
		.where(eq(user.email, invitationData.email))
		.get();

	if (existingUser) {
		return c.json(
			errorResponse(
				"USER_EXISTS",
				"User already exists. Please login first and then accept the invitation.",
			),
			409,
		);
	}

	try {
		// Step 1: Create user account
		const signUpResponse = await auth.api.signUpEmail({
			body: {
				email: invitationData.email,
				password: body.password,
				name: body.name,
			},
			asResponse: true,
		});

		if (!signUpResponse.ok) {
			return c.json(
				errorResponse("SIGNUP_FAILED", "Failed to create account"),
				500,
			);
		}

		// Step 2: Accept invitation with session cookie from signUp
		const signUpCookies = createCookieHeaders(signUpResponse.headers);
		await auth.api.acceptInvitation({
			body: { invitationId: invitationData.id },
			headers: signUpCookies,
		});

		// Step 3: Sign in (creates fresh session for response)
		const signInResponse = await auth.api.signInEmail({
			body: {
				email: invitationData.email,
				password: body.password,
			},
			asResponse: true,
		});

		// Step 4: Set active organization with session cookie from signIn
		const signInCookies = createCookieHeaders(signInResponse.headers);
		await auth.api.setActiveOrganization({
			body: { organizationId: invitationData.organizationId },
			headers: signInCookies,
		});

		// Step 5: Send welcome email
		const emailConfig = getEmailConfig(c.env);
		if (emailConfig) {
			await sendWelcome(emailConfig, invitationData.email, body.name);
		}

		// Step 6: Parse signIn response and return with session cookie
		const signInData = (await signInResponse.clone().json()) as {
			user?: { id: string; email: string; name: string };
		};

		const responseHeaders = new Headers();
		const sessionCookie = signInResponse.headers.get("set-cookie");
		if (sessionCookie) {
			responseHeaders.set("set-cookie", sessionCookie);
		}
		responseHeaders.set("content-type", "application/json");

		return new Response(
			JSON.stringify({
				success: true,
				user: signInData.user,
				organization: {
					id: invitationData.organizationId,
					name: invitationData.organizationName,
				},
			}),
			{ status: 200, headers: responseHeaders },
		);
	} catch (error) {
		console.error("Invitation acceptance error:", error);
		return c.json(
			errorResponse("ACCEPTANCE_FAILED", "Failed to accept invitation"),
			500,
		);
	}
});

export default invitationRoutes;
