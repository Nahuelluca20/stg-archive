import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { reservation } from "./reservation";

export const paymentMethod = sqliteTable(
	"paymentMethod",
	{
		id: text("id").primaryKey(),
		reservationId: text("reservationId")
			.notNull()
			.references(() => reservation.id, { onDelete: "cascade" }),
		methodType: text("methodType"), // 'cheque' | 'credit_card'

		// Cheque fields
		chequeNumber: text("chequeNumber"),
		bank: text("bank"),
		dueDate: text("dueDate"),

		// Credit Card fields (PCI-compliant: only last 4 digits)
		cardType: text("cardType"), // 'naranja' | 'provencred' | 'visa' | 'mastercard'
		cardHolder: text("cardHolder"),
		cardNumberLast4: text("cardNumberLast4"),
		cardExpiry: text("cardExpiry"),
		issuingBank: text("issuingBank"),
		paymentPlan: text("paymentPlan"),
		installments: integer("installments"),
		couponNumber: text("couponNumber"),
	},
	(table) => [index("idx_payment_method_reservation").on(table.reservationId)],
);

export type PaymentMethod = typeof paymentMethod.$inferSelect;
export type NewPaymentMethod = typeof paymentMethod.$inferInsert;
