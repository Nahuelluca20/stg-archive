import { index, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { organizations } from "./organizations";
import { users } from "./users";

export const invitations = sqliteTable(
	"invitations",
	{
		id: text("id").primaryKey(),
		organizationId: text("organization_id")
			.notNull()
			.references(() => organizations.id),
		email: text("email").notNull(),
		role: text("role", { enum: ["admin", "member"] }).notNull(),
		token: text("token").notNull().unique(),
		expiresAt: text("expires_at").notNull(),
		createdBy: text("created_by")
			.notNull()
			.references(() => users.id),
		acceptedAt: text("accepted_at"),
	},
	(table) => [index("idx_invitations_token").on(table.token)],
);

export type Invitation = typeof invitations.$inferSelect;
export type NewInvitation = typeof invitations.$inferInsert;
