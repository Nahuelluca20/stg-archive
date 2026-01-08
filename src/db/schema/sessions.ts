import { sql } from "drizzle-orm";
import { index, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { organizations } from "./organizations";
import { users } from "./users";

export const sessions = sqliteTable(
	"sessions",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => users.id),
		organizationId: text("organization_id").references(() => organizations.id),
		expiresAt: text("expires_at").notNull(),
		createdAt: text("created_at").default(sql`(datetime('now'))`),
	},
	(table) => [index("idx_sessions_user").on(table.userId)],
);

export type Session = typeof sessions.$inferSelect;
export type NewSession = typeof sessions.$inferInsert;
