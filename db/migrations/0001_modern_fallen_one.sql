CREATE TABLE `reservation` (
	`id` text PRIMARY KEY NOT NULL,
	`organizationId` text NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`place` text,
	`reservationDate` text,
	`reservationNumber` text,
	`seller` text,
	`tourName` text,
	`destination` text,
	`totalDays` integer,
	`accommodationNights` integer,
	`departureDatetime` text,
	`departureLocation` text,
	`returnDatetime` text,
	`returnLocation` text,
	`transportCompany` text,
	`onboardService` text,
	`seats` text,
	`hotels` text,
	`substituteHotels` text,
	`transferType` text,
	`roomType` text,
	`breakfast` integer DEFAULT 0,
	`lunch` integer DEFAULT 0,
	`dinner` integer DEFAULT 0,
	`excursions` text,
	`flights` text,
	`cashAmount` real,
	`ticketValue` real,
	`deposit` real,
	`remaining` real,
	`paymentObservations` text,
	`totalTour` real,
	`totalCard` real,
	`otherOperatorService` text,
	`finalObservations` text,
	`imageKey` text,
	FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_reservation_org` ON `reservation` (`organizationId`);--> statement-breakpoint
CREATE INDEX `idx_reservation_number` ON `reservation` (`reservationNumber`);--> statement-breakpoint
CREATE TABLE `passenger` (
	`id` text PRIMARY KEY NOT NULL,
	`reservationId` text NOT NULL,
	`passengerNumber` integer,
	`fullName` text,
	`nationality` text,
	`birthDate` text,
	`dni` text,
	`phone` text,
	`address` text,
	FOREIGN KEY (`reservationId`) REFERENCES `reservation`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_passenger_reservation` ON `passenger` (`reservationId`);--> statement-breakpoint
CREATE TABLE `paymentMethod` (
	`id` text PRIMARY KEY NOT NULL,
	`reservationId` text NOT NULL,
	`methodType` text,
	`chequeNumber` text,
	`bank` text,
	`dueDate` text,
	`cardType` text,
	`cardHolder` text,
	`cardNumberLast4` text,
	`cardExpiry` text,
	`issuingBank` text,
	`paymentPlan` text,
	`installments` integer,
	`couponNumber` text,
	FOREIGN KEY (`reservationId`) REFERENCES `reservation`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_payment_method_reservation` ON `paymentMethod` (`reservationId`);