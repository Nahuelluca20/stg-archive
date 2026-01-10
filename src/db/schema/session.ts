import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { user } from "./user";

export const session = sqliteTable("session", {
	id: text("id").primaryKey(),
	expiresAt: integer("expiresAt", { mode: "timestamp" }).notNull(),
	token: text("token").notNull().unique(),
	ipAddress: text("ipAddress"),
	userAgent: text("userAgent"),
	userId: text("userId")
		.notNull()
		.references(() => user.id, { onDelete: "cascade" }),
	createdAt: integer("createdAt", { mode: "timestamp" }).notNull(),
	updatedAt: integer("updatedAt", { mode: "timestamp" }).notNull(),
	activeOrganizationId: text("activeOrganizationId"),
});

export type Session = typeof session.$inferSelect;
export type NewSession = typeof session.$inferInsert;
