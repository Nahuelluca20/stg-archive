import { sql } from "drizzle-orm";
import { index, sqliteTable, text, unique } from "drizzle-orm/sqlite-core";
import { organizations } from "./organizations";
import { users } from "./users";

export const organizationMembers = sqliteTable(
	"organization_members",
	{
		id: text("id").primaryKey(),
		organizationId: text("organization_id")
			.notNull()
			.references(() => organizations.id),
		userId: text("user_id")
			.notNull()
			.references(() => users.id),
		role: text("role", { enum: ["admin", "member"] }).notNull(),
		createdAt: text("created_at").default(sql`(datetime('now'))`),
	},
	(table) => [
		unique("org_user_unique").on(table.organizationId, table.userId),
		index("idx_org_members_org").on(table.organizationId),
		index("idx_org_members_user").on(table.userId),
	],
);

export type OrganizationMember = typeof organizationMembers.$inferSelect;
export type NewOrganizationMember = typeof organizationMembers.$inferInsert;
