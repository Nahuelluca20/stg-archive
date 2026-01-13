export type Role = "admin" | "member";

export interface AuthUser {
	id: string;
	email: string;
	name: string;
}

export interface AuthOrganization {
	id: string;
	name: string;
	slug: string;
}

export interface GuardOptions {
	auth?: boolean; // Require authenticated user (default: true)
	org?: boolean; // Require active organization context
	role?: Role; // Require specific role (implies org: true)
}

export interface AuthError {
	code: "UNAUTHORIZED" | "NO_ORGANIZATION" | "FORBIDDEN";
	message: string;
}
