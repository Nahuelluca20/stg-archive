import {
	index,
	integer,
	real,
	sqliteTable,
	text,
} from "drizzle-orm/sqlite-core";
import { organization } from "./organization";

export const reservation = sqliteTable(
	"reservation",
	{
		id: text("id").primaryKey(),
		organizationId: text("organizationId")
			.notNull()
			.references(() => organization.id, { onDelete: "cascade" }),
		createdAt: integer("createdAt", { mode: "timestamp" }).notNull(),
		updatedAt: integer("updatedAt", { mode: "timestamp" }).notNull(),

		// Header
		place: text("place"),
		reservationDate: text("reservationDate"),
		reservationNumber: text("reservationNumber"),
		seller: text("seller"),

		// Tour Data
		tourName: text("tourName"),
		destination: text("destination"),
		totalDays: integer("totalDays"),
		accommodationNights: integer("accommodationNights"),
		departureDatetime: text("departureDatetime"),
		departureLocation: text("departureLocation"),
		returnDatetime: text("returnDatetime"),
		returnLocation: text("returnLocation"),
		transportCompany: text("transportCompany"),
		onboardService: text("onboardService"),
		seats: text("seats"),

		// Accommodation
		hotels: text("hotels", { mode: "json" }).$type<
			Array<{ name: string; category: string; checkInDate: string }>
		>(),
		substituteHotels: text("substituteHotels"),
		transferType: text("transferType"), // 'aereo' | 'bus' | 'traffic'

		// Room Type
		roomType: text("roomType"), // 'single' | 'dbl_in' | 'dbl_ma' | 'tpl_mat' | 'tpl' | 'cpl'

		// Meals
		breakfast: integer("breakfast").default(0),
		lunch: integer("lunch").default(0),
		dinner: integer("dinner").default(0),

		// Excursions & Flights (JSON arrays)
		excursions: text("excursions", { mode: "json" }).$type<string[]>(),
		flights: text("flights", { mode: "json" }).$type<string[]>(),

		// Payment
		cashAmount: real("cashAmount"),
		ticketValue: real("ticketValue"),
		deposit: real("deposit"),
		remaining: real("remaining"),
		paymentObservations: text("paymentObservations"),

		// Totals
		totalTour: real("totalTour"),
		totalCard: real("totalCard"),
		otherOperatorService: text("otherOperatorService"),
		finalObservations: text("finalObservations"),

		// Image reference
		imageKey: text("imageKey"),
	},
	(table) => [
		index("idx_reservation_org").on(table.organizationId),
		index("idx_reservation_number").on(table.reservationNumber),
	],
);

export type Reservation = typeof reservation.$inferSelect;
export type NewReservation = typeof reservation.$inferInsert;
