import {
  boolean,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

/**
 * FlightPool schema.
 *
 * Money is stored as integer rupees (INR). All timestamps are UTC; the UI
 * renders them explicitly in Asia/Kolkata so server and client output agree.
 */

export const userRoleEnum = pgEnum("user_role", ["passenger", "driver", "admin"]);
export const accountStatusEnum = pgEnum("account_status", ["active", "suspended"]);
export const tripDirectionEnum = pgEnum("trip_direction", ["to_airport", "from_airport"]);
export const flightDirectionEnum = pgEnum("flight_direction", ["arrival", "departure"]);
export const flightStatusEnum = pgEnum("flight_status", ["scheduled", "on_time", "delayed", "boarding"]);
export const poolStatusEnum = pgEnum("pool_status", [
  "forming",
  "assigned",
  "active",
  "completed",
  "cancelled",
]);
export const bookingStatusEnum = pgEnum("booking_status", [
  "pooling",
  "assigned",
  "in_ride",
  "completed",
  "cancelled",
]);
export const paymentStatusEnum = pgEnum("payment_status", ["created", "captured", "failed", "refunded"]);
export const reportTypeEnum = pgEnum("report_type", ["sos", "fare_dispute", "delay", "safety", "other"]);
export const reportStatusEnum = pgEnum("report_status", ["open", "investigating", "resolved"]);

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 120 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    passwordHash: text("password_hash").notNull(),
    role: userRoleEnum("role").notNull().default("passenger"),
    status: accountStatusEnum("status").notNull().default("active"),
    phone: varchar("phone", { length: 24 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("users_email_unique").on(t.email)],
);

/**
 * Server-side session registry. Every issued JWT carries a `jti` referencing
 * a row here; logout/revocation deletes the row, so tokens die server-side
 * even if a browser fails to clear the (partitioned) cookie.
 */
export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey(), // jti
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("sessions_user_idx").on(t.userId), index("sessions_expiry_idx").on(t.expiresAt)],
);

export const driverProfiles = pgTable(
  "driver_profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    vehicleModel: varchar("vehicle_model", { length: 120 }).notNull(),
    vehiclePlate: varchar("vehicle_plate", { length: 20 }).notNull(),
    licenseNumber: varchar("license_number", { length: 40 }).notNull(),
    seatCapacity: integer("seat_capacity").notNull().default(4),
    isOnline: boolean("is_online").notNull().default(false),
    rating: numeric("rating", { precision: 3, scale: 2 }).notNull().default("4.90"),
    verified: boolean("verified").notNull().default(true),
  },
  (t) => [uniqueIndex("driver_profiles_user_unique").on(t.userId)],
);

export const flights = pgTable(
  "flights",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    flightNumber: varchar("flight_number", { length: 10 }).notNull(),
    airline: varchar("airline", { length: 80 }).notNull(),
    direction: flightDirectionEnum("direction").notNull(),
    remoteCity: varchar("remote_city", { length: 80 }).notNull(),
    remoteCode: varchar("remote_code", { length: 4 }).notNull(),
    departsAt: timestamp("departs_at", { withTimezone: true }).notNull(),
    arrivesAt: timestamp("arrives_at", { withTimezone: true }).notNull(),
    status: flightStatusEnum("status").notNull().default("scheduled"),
    terminal: varchar("terminal", { length: 4 }).default("T1"),
    gate: varchar("gate", { length: 8 }),
  },
  (t) => [uniqueIndex("flights_number_day_unique").on(t.flightNumber, t.departsAt)],
);

export const zones = pgTable(
  "zones",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 80 }).notNull(),
    code: varchar("code", { length: 12 }).notNull(),
    city: varchar("city", { length: 80 }).notNull().default("Bengaluru"),
    distanceKm: numeric("distance_km", { precision: 5, scale: 1 }).notNull(),
    baseFareInr: integer("base_fare_inr").notNull(),
    perKmInr: integer("per_km_inr").notNull(),
    active: boolean("active").notNull().default(true),
  },
  (t) => [uniqueIndex("zones_code_unique").on(t.code)],
);

export const pools = pgTable(
  "pools",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: varchar("code", { length: 40 }).notNull(),
    direction: tripDirectionEnum("direction").notNull(),
    flightId: uuid("flight_id")
      .notNull()
      .references(() => flights.id),
    zoneId: uuid("zone_id")
      .notNull()
      .references(() => zones.id),
    status: poolStatusEnum("status").notNull().default("forming"),
    capacity: integer("capacity").notNull().default(4),
    pickupWindowStart: timestamp("pickup_window_start", { withTimezone: true }).notNull(),
    pickupWindowEnd: timestamp("pickup_window_end", { withTimezone: true }).notNull(),
    driverId: uuid("driver_id").references(() => users.id),
    otp: varchar("otp", { length: 6 }),
    otpIssuedAt: timestamp("otp_issued_at", { withTimezone: true }),
    assignedAt: timestamp("assigned_at", { withTimezone: true }),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("pools_match_idx").on(t.flightId, t.zoneId, t.status),
    uniqueIndex("pools_code_unique").on(t.code),
  ],
);

export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    reference: varchar("reference", { length: 24 }).notNull(),
    passengerId: uuid("passenger_id")
      .notNull()
      .references(() => users.id),
    flightId: uuid("flight_id")
      .notNull()
      .references(() => flights.id),
    zoneId: uuid("zone_id")
      .notNull()
      .references(() => zones.id),
    poolId: uuid("pool_id").references(() => pools.id),
    direction: tripDirectionEnum("direction").notNull(),
    seats: integer("seats").notNull().default(1),
    luggage: integer("luggage").notNull().default(1),
    status: bookingStatusEnum("status").notNull().default("pooling"),
    baseAmountInr: integer("base_amount_inr").notNull(),
    discountBps: integer("discount_bps").notNull().default(0),
    discountInr: integer("discount_inr").notNull().default(0),
    finalAmountInr: integer("final_amount_inr").notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("INR"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("bookings_reference_unique").on(t.reference), index("bookings_passenger_idx").on(t.passengerId), index("bookings_pool_idx").on(t.poolId)],
);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    bookingId: uuid("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "cascade" }),
    orderRef: varchar("order_ref", { length: 48 }).notNull(),
    amountInr: integer("amount_inr").notNull(),
    status: paymentStatusEnum("status").notNull().default("created"),
    method: varchar("method", { length: 32 }).notNull().default("card_test"),
    capturedAt: timestamp("captured_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("payments_booking_unique").on(t.bookingId), uniqueIndex("payments_order_ref_unique").on(t.orderRef)],
);

export const reports = pgTable(
  "reports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    bookingId: uuid("booking_id").references(() => bookings.id, { onDelete: "set null" }),
    reporterId: uuid("reporter_id")
      .notNull()
      .references(() => users.id),
    type: reportTypeEnum("type").notNull(),
    message: text("message").notNull(),
    status: reportStatusEnum("status").notNull().default("open"),
    resolutionNote: text("resolution_note"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (t) => [index("reports_status_idx").on(t.status), index("reports_reporter_idx").on(t.reporterId)],
);

export type User = typeof users.$inferSelect;
export type SafeUser = Pick<User, "id" | "name" | "email" | "role" | "status" | "phone" | "createdAt">;
export type Flight = typeof flights.$inferSelect;
export type Zone = typeof zones.$inferSelect;
export type Booking = typeof bookings.$inferSelect;
export type PoolRow = typeof pools.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type Report = typeof reports.$inferSelect;
export type DriverProfile = typeof driverProfiles.$inferSelect;
