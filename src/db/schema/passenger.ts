import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { reservation } from "./reservation";

export const passenger = sqliteTable(
	"passenger",
	{
		id: text("id").primaryKey(),
		reservationId: text("reservationId")
			.notNull()
			.references(() => reservation.id, { onDelete: "cascade" }),
		passengerNumber: integer("passengerNumber"),
		fullName: text("fullName"),
		nationality: text("nationality"),
		birthDate: text("birthDate"),
		dni: text("dni"),
		phone: text("phone"),
		address: text("address"),
	},
	(table) => [index("idx_passenger_reservation").on(table.reservationId)],
);

export type Passenger = typeof passenger.$inferSelect;
export type NewPassenger = typeof passenger.$inferInsert;
