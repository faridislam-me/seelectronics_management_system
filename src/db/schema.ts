import { BankInfo, Feedback, StaffServiveReport } from "@/types";
import { relations } from "drizzle-orm";
import {
  boolean,
  doublePrecision,
  index,
  integer,
  json,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const productTypeEnum = pgEnum("productType", [
  "ips",
  "battery",
  "stabilizer",
  "others",
  "fridge",
  "ac",
  "tv",
  "oven",
  "washing_machine",
  "mobile",
  "ips_package",
  "blender",
]);

export const serviceTypeEnum = pgEnum("serviceType", ["install", "repair"]);

export const serviceStatusEnum = pgEnum("serviceStatus", [
  "pending",
  "in_progress",
  "appointment_retry",
  "staff_departed",
  "staff_arrived",
  "service_center",
  "service_center_received",
  "completed",
  "canceled",
]);

export const subscriberStatusEnum = pgEnum("subscriberStatus", [
  "active",
  "inactive",
  "expired",
]);

export const applicationStatusEnum = pgEnum("applicationStatus", [
  "pending",
  "processing",
  "approved",
  "rejected",
  "expired",
  "cancelled",
  "reapply",
]);

export const applicationTypesEnum = pgEnum("applicationTypes", [
  "service_application",
  "staff_application",
  "subscription_application",
  "vip_card_application",
  "seller_application",
]);

export const sellerBusinessTypeEnum = pgEnum("sellerBusinessType", [
  "retail",
  "wholesale",
  "showroom",
  "other",
]);

export const staffRoleEnum = pgEnum("staffRole", ["technician", "electrician"]);

export const paymentTypesEnum = pgEnum("paymentTypes", [
  "cash",
  "bkash",
  "nagad",
  "rocket",
  "bank",
]);

export const smsFrequencyEnum = pgEnum("smsFrequency", [
  "immediate",
  "daily_digest",
]);

export const smsLogStatusEnum = pgEnum("smsLogStatus", ["sent", "failed"]);

export const agreementTypesEnum = pgEnum("agreementTypes", [
  "application_declaration",
]);

export const paymentStatusEnum = pgEnum("paymentStatus", [
  "requested",
  "pending",
  "processing",
  "approved",
  "rejected",
  "completed",
  "credited",
]);

export const reportStatusEnum = pgEnum("reportStatus", [
  "pending",
  "processing",
  "resolved",
  "dismissed",
  "under_trial",
  "hearing",
  "completed",
  "customer_absent",
]);

export const statusTypesEnum = pgEnum("statusTypes", ["system", "custom"]);

export const createdFromTypesEnum = pgEnum("serviceSourceTypes", [
  "public_form",
  "dashboard",
]);

export const resolvedByTypesEnum = pgEnum("resolvedByTypes", [
  "staff_member",
  "service_center",
]);

export const noticePriorityEnum = pgEnum("noticePriority", [
  "low",
  "normal",
  "high",
  "urgent",
]);

export const noticeTargetEnum = pgEnum("noticeTarget", [
  "single",
  "multiple",
  "all",
]);

export const subscriptionTypesEnum = pgEnum("subscriptionTypes", [
  "battery_maintenance",
  "ips_and_battery_maintenance",
  "full_maintenance",
]);

export const admins = pgTable("admins", {
  id: uuid().defaultRandom().primaryKey(),
  username: varchar({ length: 255 }).unique().notNull(),
  password: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp({ withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const customers = pgTable(
  "customers",
  {
    id: uuid().defaultRandom().primaryKey(),
    customerId: varchar({ length: 255 }).unique().notNull(),
    name: varchar({ length: 255 }).notNull(),
    phone: varchar({ length: 255 }).notNull(),
    address: varchar({ length: 255 }).notNull(),
    invoiceNumber: varchar({ length: 255 }).unique().notNull(),
    isActiveCustomer: boolean().default(true).notNull(),
    profileCompleted: boolean().default(false).notNull(),
    vipCardNumber: varchar({ length: 16 }).unique(),
    vipStatus: applicationStatusEnum().default("pending"),
    vipExpiryDate: timestamp({ withTimezone: true }),
    referredByVipCard: varchar({ length: 16 }),
    referralBalance: numeric({
      precision: 12,
      scale: 2,
      mode: "number",
    }).default(0),
    /**
     * Separate prepaid wallet used ONLY for drive/bundle packs — distinct from
     * referralBalance and hidden from the normal balance UI. Loaded manually by
     * an admin after the customer's drive KYC is approved (SE pays SuccessTopup
     * commission on drive-pack sales, so SE must hold this balance up front).
     */
    driveBalance: numeric({
      precision: 12,
      scale: 2,
      mode: "number",
    }).default(0).notNull(),
    /** Gate for drive packs: approved only after admin reviews the drive KYC. */
    driveKycStatus: applicationStatusEnum().default("pending"),
    isWarrantyStopped: boolean().default(false).notNull(),
    warrantyStoppedAt: timestamp({ withTimezone: true }),
    /** Why the customer is blocked: 'due' (unpaid due) | 'misuse' (warranty void). null = legacy, treated as 'due'. */
    warrantyStopReason: varchar({ length: 20 }),
    /**
     * Withdrawal PIN (bcrypt hash of a 4–6 digit PIN). null = not set yet; the
     * customer is asked to set one the first time they cash out. Only the
     * hash is ever stored; an admin can only CLEAR it (see withdrawPinActions).
     */
    withdrawPinHash: text(),
    /** Consecutive wrong-PIN attempts; reset to 0 on success / admin reset. */
    withdrawPinFailedAttempts: integer().default(0).notNull(),
    /** While set and in the future, every PIN check is refused (brute-force lockout). */
    withdrawPinLockedUntil: timestamp({ withTimezone: true }),
    sellerId: varchar({ length: 255 }).references(() => sellers.sellerId, {
      onDelete: "set null",
    }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("customer_id_idx").on(table.customerId),
    index("customer_phone_idx").on(table.phone),
    index("invoice_number_fk_idx").on(table.invoiceNumber),
    index("customer_seller_id_idx").on(table.sellerId),
  ],
);

export const referralBonuses = pgTable(
  "referralBonuses",
  {
    id: uuid().defaultRandom().primaryKey(),
    referrerCustomerId: varchar({ length: 255 })
      .references(() => customers.customerId, { onDelete: "cascade" })
      .notNull(),
    referrerVipCard: varchar({ length: 16 }).notNull(),
    referredCustomerId: varchar({ length: 255 }).references(
      () => customers.customerId,
      { onDelete: "set null" },
    ),
    referredCustomerName: varchar({ length: 255 }).notNull(),
    purchaseAmount: numeric({
      precision: 12,
      scale: 2,
      mode: "number",
    }).notNull(),
    discountGiven: numeric({
      precision: 12,
      scale: 2,
      mode: "number",
    }).notNull(),
    bonusEarned: numeric({ precision: 12, scale: 2, mode: "number" }).notNull(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("referral_bonus_referrer_idx").on(table.referrerCustomerId),
    index("referral_bonus_vip_card_idx").on(table.referrerVipCard),
  ],
);

export const referralPaymentRequests = pgTable(
  "referralPaymentRequests",
  {
    id: uuid().defaultRandom().primaryKey(),
    requestId: varchar({ length: 255 }).unique().notNull(),
    customerId: varchar({ length: 255 })
      .references(() => customers.customerId, { onDelete: "cascade" })
      .notNull(),
    vipCardNumber: varchar({ length: 16 }).notNull(),
    amount: numeric({ precision: 12, scale: 2, mode: "number" }).notNull(),
    paymentMethod: paymentTypesEnum().notNull(),
    walletNumber: varchar({ length: 255 }).notNull(),
    status: paymentStatusEnum().default("requested").notNull(),
    /** true = balance already deducted (reserved) at request time; false = legacy, deduct on completion */
    balanceReserved: boolean().default(false).notNull(),
    transactionId: varchar({ length: 255 }),
    senderNumber: varchar({ length: 255 }),
    adminNote: text(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    processedAt: timestamp({ withTimezone: true }),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("referral_payment_customer_idx").on(table.customerId),
    index("referral_payment_status_idx").on(table.status),
  ],
);

export const referralPaymentRequestsRelations = relations(
  referralPaymentRequests,
  ({ one }) => ({
    customer: one(customers, {
      fields: [referralPaymentRequests.customerId],
      references: [customers.customerId],
    }),
  }),
);

export const referralBonusesRelations = relations(
  referralBonuses,
  ({ one }) => ({
    referrer: one(customers, {
      fields: [referralBonuses.referrerCustomerId],
      references: [customers.customerId],
      relationName: "referralEarnings",
    }),
    referred: one(customers, {
      fields: [referralBonuses.referredCustomerId],
      references: [customers.customerId],
      relationName: "referredBy",
    }),
  }),
);

export const customersRelations = relations(customers, ({ many, one }) => ({
  invoice: one(invoices, {
    fields: [customers.invoiceNumber],
    references: [invoices.invoiceNumber],
  }),
  seller: one(sellers, {
    fields: [customers.sellerId],
    references: [sellers.sellerId],
  }),
  services: many(services),
  feedbacks: many(feedbacks),
  notifications: many(customerNotifications),
  referralEarnings: many(referralBonuses, { relationName: "referralEarnings" }),
  referralPaymentRequests: many(referralPaymentRequests),
  referredByRecord: one(referralBonuses, {
    fields: [customers.customerId],
    references: [referralBonuses.referredCustomerId],
    relationName: "referredBy",
  }),
}));

export const invoices = pgTable(
  "invoices",
  {
    id: uuid().defaultRandom().primaryKey(),
    invoiceNumber: varchar({ length: 255 }).unique().notNull(),
    customerId: varchar({ length: 255 })
      .references(() => customers.customerId, { onDelete: "cascade" })
      .notNull(),
    /**
     * The customer ID this invoice was issued under. Normally equals customerId,
     * but when duplicate accounts are merged every invoice moves to the surviving
     * account while this keeps the old ID, so a purchase can still be found and a
     * customer can still log in with the ID printed on their original invoice.
     */
    originalCustomerId: varchar({ length: 255 }),
    /**
     * The seller (shop) this purchase was sold through, if any. Attribution is
     * per invoice so one customer account can hold purchases from different
     * sellers and from SE Electronics directly without mixing them up.
     */
    sellerId: varchar({ length: 255 }).references(() => sellers.sellerId, {
      onDelete: "set null",
    }),
    customerName: varchar({ length: 255 }).notNull(),
    customerPhone: varchar({ length: 255 }).notNull(),
    customerAddress: text().notNull(),
    date: timestamp({ withTimezone: true }).defaultNow().notNull(),
    paymentType: paymentTypesEnum().notNull(),
    subtotal: numeric({ precision: 12, scale: 2, mode: "number" }).notNull(),
    total: numeric({ precision: 12, scale: 2, mode: "number" }).notNull(),
    dueAmount: numeric({ precision: 12, scale: 2, mode: "number" }).notNull(),
    dueType: varchar({ length: 50 }).default("due").notNull(),
    notes: text(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("invoice_number_idx").on(table.invoiceNumber),
    index("invoice_customer_id_idx").on(table.customerId),
    index("invoice_original_customer_id_idx").on(table.originalCustomerId),
    index("invoice_seller_id_idx").on(table.sellerId),
  ],
);

export const invoiceRelations = relations(invoices, ({ one, many }) => ({
  customer: one(customers, {
    fields: [invoices.customerId],
    references: [customers.customerId],
  }),
  seller: one(sellers, {
    fields: [invoices.sellerId],
    references: [sellers.sellerId],
  }),
  products: many(products),
}));

export const products = pgTable(
  "products",
  {
    id: uuid().defaultRandom().primaryKey(),
    invoiceId: uuid()
      .references(() => invoices.id, { onDelete: "cascade" })
      .notNull(),
    type: productTypeEnum().notNull(),
    model: varchar({ length: 255 }).notNull(),
    serialNumber: varchar({ length: 255 }),
    quantity: integer().default(1).notNull(),
    unitPrice: numeric({ precision: 12, scale: 2, mode: "number" }).notNull(),
    warrantyStartDate: timestamp({ withTimezone: true }).notNull(),
    warrantyDurationMonths: integer().notNull(),
    warrantyEndDate: timestamp({ withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  // products are always loaded by their parent invoice (invoice detail, and the
  // referral page's "what the referred customer bought" lookup). Without this
  // index that join is a full sequential scan of the whole products table.
  (table) => [index("products_invoice_id_idx").on(table.invoiceId)],
);

export const productsRelations = relations(products, ({ one }) => ({
  invoice: one(invoices, {
    fields: [products.invoiceId],
    references: [invoices.id],
  }),
}));

export const services = pgTable(
  "services",
  {
    id: uuid().defaultRandom().primaryKey(),
    serviceId: varchar({ length: 255 }).unique().notNull(),
    customerId: varchar({ length: 255 }).references(
      () => customers.customerId,
      { onDelete: "set null" },
    ),
    customerName: varchar({ length: 255 }).notNull(),
    customerPhone: varchar({ length: 255 }).notNull(),
    customerAddress: varchar({ length: 255 }).notNull(),
    customerAddressDistrict: varchar({ length: 255 }),
    customerAddressPoliceStation: varchar({ length: 255 }),
    customerAddressPostOffice: varchar({ length: 255 }),
    staffId: varchar({ length: 255 }).references(() => staffs.staffId, {
      onDelete: "set null",
    }),
    staffRole: staffRoleEnum(),
    staffName: varchar({ length: 255 }),
    staffPhone: varchar({ length: 255 }),
    staffReport: json().$type<StaffServiveReport>(),
    type: serviceTypeEnum().default("repair"),
    productType: productTypeEnum().notNull(),
    productModel: varchar({ length: 255 }).notNull(),
    ipsBrand: varchar({ length: 255 }),
    productFrontPhotoKey: varchar({ length: 255 }),
    productBackPhotoKey: varchar({ length: 255 }),
    warrantyCardPhotoKey: varchar({ length: 255 }),
    powerRating: varchar({ length: 255 }),
    memoNumber: varchar({ length: 255 }),
    reportedIssue: text(),
    status: serviceStatusEnum().default("pending").notNull(), // current status of the service
    createdFrom: createdFromTypesEnum().notNull(),
    resolvedBy: resolvedByTypesEnum(),
    isActive: boolean().default(false).notNull(),
    ipAddress: varchar({ length: 255 }),
    userAgent: text(),
    /** Customer's pinned location (optional, from the request form) */
    customerLat: doublePrecision(),
    customerLng: doublePrecision(),
    /** Live position of the technician while status = staff_departed */
    staffLat: doublePrecision(),
    staffLng: doublePrecision(),
    staffLocationAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("service_id_idx").on(table.serviceId),
    index("service_customer_id_idx").on(table.customerId),
    index("service_staff_id_idx").on(table.staffId),
    index("service_is_active_idx").on(table.isActive),
    index("service_type_idx").on(table.type),
    index("service_customer_phone_idx").on(table.customerPhone),
    index("service_active_type_idx").on(table.isActive, table.type),
  ],
);

export const servicesRelations = relations(services, ({ many, one }) => ({
  statusHistory: many(serviceStatusHistory),
  charge: one(serviceCharges, {
    fields: [services.serviceId],
    references: [serviceCharges.serviceId],
  }),
  customer: one(customers, {
    fields: [services.customerId],
    references: [customers.customerId],
  }),
  appointedStaff: one(staffs, {
    fields: [services.staffId],
    references: [staffs.staffId],
  }),
  application: one(applications, {
    fields: [services.serviceId],
    references: [applications.applicantId],
  }),
  feedback: one(feedbacks, {
    fields: [services.serviceId],
    references: [feedbacks.serviceId],
  }),
  task: one(tasks, {
    fields: [services.serviceId],
    references: [tasks.serviceId],
  }),
}));

/**
 * A chargeable service job (out of warranty, outside the city, parts, …).
 * One row per service. The customer owes it; when the unit was sold through a
 * seller the charge is also attributed to that seller so it shows as a service
 * due in the seller's account until it is collected or waived.
 */
export const serviceCharges = pgTable(
  "serviceCharges",
  {
    id: uuid().defaultRandom().primaryKey(),
    serviceId: varchar({ length: 255 })
      .references(() => services.serviceId, { onDelete: "cascade" })
      .unique()
      .notNull(),
    customerId: varchar({ length: 255 }).references(() => customers.customerId, { onDelete: "set null" }),
    sellerId: varchar({ length: 255 }).references(() => sellers.sellerId, { onDelete: "set null" }),
    amount: numeric({ precision: 12, scale: 2, mode: "number" }).notNull(),
    paidAmount: numeric({ precision: 12, scale: 2, mode: "number" }).default(0).notNull(),
    /** out_of_warranty | out_of_city | parts | other */
    reason: varchar({ length: 30 }).notNull(),
    note: text(),
    /** due | paid | waived */
    status: varchar({ length: 20 }).default("due").notNull(),
    paymentMethod: varchar({ length: 50 }),
    paidAt: timestamp({ withTimezone: true }),
    createdBy: varchar({ length: 255 }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("service_charge_customer_id_idx").on(table.customerId),
    index("service_charge_seller_id_idx").on(table.sellerId),
    index("service_charge_status_idx").on(table.status),
  ],
);

export const serviceChargesRelations = relations(serviceCharges, ({ one }) => ({
  service: one(services, {
    fields: [serviceCharges.serviceId],
    references: [services.serviceId],
  }),
  customer: one(customers, {
    fields: [serviceCharges.customerId],
    references: [customers.customerId],
  }),
  seller: one(sellers, {
    fields: [serviceCharges.sellerId],
    references: [sellers.sellerId],
  }),
}));

export const serviceStatusHistory = pgTable(
  "serviceStatusHistory",
  {
    id: uuid().defaultRandom().primaryKey(),
    serviceId: varchar({ length: 255 })
      .references(() => services.serviceId, { onDelete: "cascade" })
      .notNull(),
    status: serviceStatusEnum(),
    statusType: statusTypesEnum().default("system").notNull(),
    customLabel: varchar({ length: 255 }),
    customNote: text(),
    cancelReason: text(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("status_history_service_id_idx").on(table.serviceId),
    index("status_history_status_idx").on(table.status),
  ],
);

export const serviceStatusHistoryRelations = relations(
  serviceStatusHistory,
  ({ one }) => ({
    service: one(services, {
      fields: [serviceStatusHistory.serviceId],
      references: [services.serviceId],
    }),
  }),
);

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: uuid().defaultRandom().primaryKey(),
    subscriptionId: varchar({ length: 255 }).unique().notNull(),
    customerId: varchar({ length: 255 }),
    name: varchar({ length: 255 }).notNull(),
    phone: varchar({ length: 255 }).notNull(),
    streetAddress: text().notNull(),
    district: varchar({ length: 100 }).notNull(),
    policeStation: varchar({ length: 100 }),
    postOffice: varchar({ length: 100 }),
    subscriptionDuration: integer().notNull(),
    subscriptionType: subscriptionTypesEnum().notNull(),
    batteryType: varchar({ length: 255 }).notNull(),
    ipsBrand: varchar({ length: 255 }),
    ipsPowerRating: varchar({ length: 255 }),
    paymentType: paymentTypesEnum().notNull(),
    basePrice: numeric({ precision: 12, scale: 2, mode: "number" }).notNull(),
    discountAmount: numeric({
      precision: 10,
      scale: 2,
      mode: "number",
    }).default(0),
    surchargeAmount: numeric({
      precision: 10,
      scale: 2,
      mode: "number",
    }).default(0),
    totalFee: numeric({ precision: 12, scale: 2, mode: "number" }).notNull(),
    walletNumber: varchar({ length: 255 }),
    transactionId: varchar({ length: 255 }),
    bankInfo: json().$type<BankInfo>(),
    isActive: boolean().default(false).notNull(),
    ipAddress: varchar({ length: 255 }).notNull(),
    userAgent: text().notNull(),
    status: subscriberStatusEnum().default("active").notNull(),
    servicesCompleted: integer().default(0).notNull(),
    expiryNotified: boolean().default(false).notNull(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("subscription_id_idx").on(table.subscriptionId),
    index("subscriber_name_idx").on(table.name),
    index("subscriber_phone_idx").on(table.phone),
    index("subscriber_address_idx").on(table.district),
  ],
);

export const staffs = pgTable(
  "staffs",
  {
    id: uuid().defaultRandom().primaryKey(),
    staffId: varchar({ length: 255 }).unique().notNull(),
    username: varchar({ length: 255 }).unique(), // nullable initially for existing data
    password: text(), // nullable initially for existing data
    name: varchar({ length: 255 }).notNull(),
    fatherName: varchar({ length: 255 }).notNull(),
    phone: varchar({ length: 255 }).notNull(),
    currentStreetAddress: text().notNull(),
    currentDistrict: varchar({ length: 100 }).notNull(),
    currentPoliceStation: varchar({ length: 100 }),
    currentPostOffice: varchar({ length: 100 }),
    permanentStreetAddress: text().notNull(),
    permanentDistrict: varchar({ length: 100 }).notNull(),
    permanentPoliceStation: varchar({ length: 100 }),
    permanentPostOffice: varchar({ length: 100 }),
    photoKey: varchar({ length: 255 }).notNull(),
    nidFrontPhotoKey: varchar({ length: 255 }).notNull(),
    nidBackPhotoKey: varchar({ length: 255 }).notNull(),
    /** Hand-drawn signature (PNG with transparent background) taken on the online form */
    signatureKey: varchar({ length: 255 }),
    skills: text(), // JSON array of skills as text
    bio: text(), // Short biography/summary
    hasRepairExperience: boolean().default(false).notNull(),
    repairExperienceYears: integer().default(0),
    hasInstallationExperience: boolean().default(false).notNull(),
    installationExperienceYears: integer().default(0),
    role: staffRoleEnum().notNull(),
    isVerified: boolean().default(false).notNull(),
    isActiveStaff: boolean().default(true).notNull(), // can login if active
    profileCompleted: boolean().default(false).notNull(), // profile setup complete
    rating: numeric({ precision: 3, scale: 2, mode: "number" }).default(0), // calculated average
    totalServices: integer().default(0), // total services handled
    successfulServices: integer().default(0), // completed successfully
    canceledServices: integer().default(0), // services canceled
    pendingServices: integer().default(0), // services pending
    serviceCenterServices: integer().default(0), // services sent to service center
    paymentPreference: paymentTypesEnum().notNull(),
    walletNumber: varchar({ length: 255 }),
    bankInfo: json().$type<BankInfo>(),
    /** Withdrawal PIN (bcrypt hash). null = not set; see customers.withdrawPinHash. */
    withdrawPinHash: text(),
    withdrawPinFailedAttempts: integer().default(0).notNull(),
    withdrawPinLockedUntil: timestamp({ withTimezone: true }),
    docs: text(), // JSON array of document URLs/keys
    createdFrom: createdFromTypesEnum().notNull(),
    smsNotificationEnabled: boolean().default(true).notNull(),
    smsWorkingHoursOnly: boolean().default(true).notNull(),
    smsFrequency: smsFrequencyEnum().default("immediate").notNull(),
    smsOptOut: boolean().default(false).notNull(),
    ipAddress: varchar({ length: 255 }),
    userAgent: text(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("staff_id_idx").on(table.staffId),
    index("staff_username_idx").on(table.username),
    index("staff_phone_idx").on(table.phone),
    index("staff_is_verified_idx").on(table.isVerified),
    index("staff_role_idx").on(table.role),
    index("staff_verified_role_idx").on(table.isVerified, table.role),
    index("staff_active_idx").on(table.isActiveStaff),
  ],
);

export const tasks = pgTable(
  "tasks",
  {
    id: uuid().defaultRandom().primaryKey(),
    taskId: varchar({ length: 255 }).unique().notNull(),
    staffId: varchar({ length: 255 })
      .references(() => staffs.staffId, { onDelete: "cascade" })
      .notNull(),
    title: varchar({ length: 255 }).notNull(),
    description: text().notNull(),
    priority: noticePriorityEnum().default("normal").notNull(),
    dueDate: timestamp({ withTimezone: true }),
    serviceId: varchar({ length: 255 }).references(() => services.serviceId, {
      onDelete: "cascade",
    }),
    status: varchar({ length: 50 }).default("pending").notNull(),
    files: json().$type<string[]>(),
    comments: json().$type<any[]>(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("task_id_idx").on(table.taskId),
    index("task_staff_id_idx").on(table.staffId),
    index("task_service_id_idx").on(table.serviceId),
  ],
);

export const staffsRelations = relations(staffs, ({ many, one }) => ({
  services: many(services),
  payments: many(payments),
  agreements: many(userAgreements),
  notifications: many(staffNotifications),
  tasks: many(tasks),
  smsLogs: many(smsLogs),
  application: one(applications, {
    fields: [staffs.id],
    references: [applications.applicantId],
  }),
}));

export const tasksRelations = relations(tasks, ({ one }) => ({
  staff: one(staffs, {
    fields: [tasks.staffId],
    references: [staffs.staffId],
  }),
  service: one(services, {
    fields: [tasks.serviceId],
    references: [services.serviceId],
  }),
}));

export const smsLogs = pgTable(
  "smsLogs",
  {
    id: uuid().defaultRandom().primaryKey(),
    staffId: varchar({ length: 255 }).references(() => staffs.staffId, {
      onDelete: "set null",
    }),
    phoneNumber: varchar({ length: 255 }).notNull(),
    message: text().notNull(),
    status: smsLogStatusEnum().notNull(),
    error: text(),
    carrier: varchar({ length: 255 }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("sms_log_staff_id_idx").on(table.staffId),
    index("sms_log_status_idx").on(table.status),
  ],
);

export const smsLogsRelations = relations(smsLogs, ({ one }) => ({
  staff: one(staffs, {
    fields: [smsLogs.staffId],
    references: [staffs.staffId],
  }),
}));

export const applications = pgTable(
  "applications",
  {
    id: uuid().defaultRandom().primaryKey(),
    applicationId: varchar({ length: 255 }).unique().notNull(),
    applicantId: varchar({ length: 255 }).unique().notNull(),
    status: applicationStatusEnum().default("pending").notNull(),
    type: applicationTypesEnum().notNull(),
    rejectReason: text(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("application_id_idx").on(table.applicationId),
    index("applicant_id_idx").on(table.applicantId),
    index("application_status_idx").on(table.status),
    index("application_type_idx").on(table.type),
  ],
);

export const applicationsRelations = relations(applications, ({ one }) => ({
  staff: one(staffs, {
    fields: [applications.applicantId],
    references: [staffs.staffId],
  }),
  service: one(services, {
    fields: [applications.applicantId],
    references: [services.serviceId],
  }),
  subscriber: one(subscriptions, {
    fields: [applications.applicantId],
    references: [subscriptions.subscriptionId],
  }),
  customer: one(customers, {
    fields: [applications.applicantId],
    references: [customers.customerId],
  }),
  seller: one(sellers, {
    fields: [applications.applicantId],
    references: [sellers.sellerId],
  }),
}));

export const agreements = pgTable("agreements", {
  id: uuid().defaultRandom().primaryKey(),
  type: agreementTypesEnum().notNull(),
  title: varchar({ length: 255 }),
  content: text().notNull(),
  version: varchar({ length: 10 }).default("1.0"),
  isActive: boolean().default(true),
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp({ withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const agreementsRelations = relations(agreements, ({ many }) => ({
  users: many(userAgreements),
}));

export const userAgreements = pgTable("userAgreements", {
  id: uuid().defaultRandom().primaryKey(),
  userId: varchar({ length: 255 }).notNull(),
  agreementId: uuid()
    .references(() => agreements.id, { onDelete: "cascade" })
    .notNull(),
  agreedAt: timestamp({ withTimezone: true }).defaultNow(),
  ipAddress: varchar({ length: 255 }).notNull(),
  userAgent: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
});

export const userAgreementsRelations = relations(userAgreements, ({ one }) => ({
  user: one(staffs, {
    fields: [userAgreements.userId],
    references: [staffs.staffId],
  }),
  agreement: one(agreements, {
    fields: [userAgreements.agreementId],
    references: [agreements.id],
  }),
}));

export const payments = pgTable(
  "payments",
  {
    id: uuid().defaultRandom().primaryKey(),
    paymentId: varchar({ length: 255 }).unique().notNull(),
    staffId: varchar({ length: 255 })
      .references(() => staffs.staffId, { onDelete: "cascade" })
      .notNull(),
    invoiceNumber: varchar({ length: 255 }).unique().notNull(),
    paymentMethod: paymentTypesEnum().notNull(),
    senderWalletNumber: varchar({ length: 255 }),
    senderBankInfo: json().$type<BankInfo>(),
    receiverWalletNumber: varchar({ length: 255 }),
    receiverBankInfo: json().$type<BankInfo>(),
    amount: numeric({ precision: 12, scale: 2, mode: "number" }).notNull(),
    serviceId: varchar({ length: 255 }).references(() => services.serviceId, {
      onDelete: "set null",
    }),
    // Snapshot of the job's customer, kept even if the service is deleted later
    // (serviceId is then set to null and the details page had nothing to show).
    customerName: varchar({ length: 255 }),
    customerPhone: varchar({ length: 50 }),
    customerAddress: text(),
    status: paymentStatusEnum().default("pending").notNull(),
    transactionId: varchar({ length: 255 }).unique(),
    description: text(),
    date: timestamp({ withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("payment_staff_id_idx").on(table.staffId),
    index("payment_service_id_idx").on(table.serviceId),
    index("payment_status_idx").on(table.status),
    index("payment_date_idx").on(table.date),
  ],
);

export const paymentsRelations = relations(payments, ({ one }) => ({
  staff: one(staffs, {
    fields: [payments.staffId],
    references: [staffs.staffId],
  }),
  service: one(services, {
    fields: [payments.serviceId],
    references: [services.serviceId],
  }),
}));

export const staffComplaints = pgTable("staffComplaints", {
  id: uuid().defaultRandom().primaryKey(),
  complaintId: varchar({ length: 255 }).unique().notNull(),
  customerId: varchar({ length: 255 })
    .references(() => customers.customerId, { onDelete: "cascade" })
    .notNull(),
  staffId: varchar({ length: 255 })
    .references(() => staffs.staffId, { onDelete: "cascade" })
    .notNull(),
  serviceId: varchar({ length: 255 }).references(() => services.serviceId, {
    onDelete: "set null",
  }),
  subject: varchar({ length: 255 }).notNull(),
  description: text().notNull(),
  evidencePhotoKey: varchar({ length: 255 }),
  status: reportStatusEnum().default("under_trial").notNull(),
  adminNote: text(),
  customerNote: text(),
  hearingOfficerName: varchar({ length: 255 }),
  hearingOfficerPhone: varchar({ length: 255 }),
  hearingOfficerDesignation: varchar({ length: 255 }),
  punishmentType: varchar({ length: 50 }), // warning, suspension, demotion, termination
  punishmentStartDate: varchar({ length: 50 }),
  punishmentEndDate: varchar({ length: 50 }),
  punishmentFineAmount: varchar({ length: 50 }),
  punishmentNewPosition: varchar({ length: 255 }),
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp({ withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const staffComplaintsRelations = relations(
  staffComplaints,
  ({ one }) => ({
    customer: one(customers, {
      fields: [staffComplaints.customerId],
      references: [customers.customerId],
    }),
    staff: one(staffs, {
      fields: [staffComplaints.staffId],
      references: [staffs.staffId],
    }),
    service: one(services, {
      fields: [staffComplaints.serviceId],
      references: [services.serviceId],
    }),
  }),
);

export const feedbacks = pgTable("feedbacks", {
  id: uuid().defaultRandom().primaryKey(),
  serviceId: varchar({ length: 255 })
    .references(() => services.serviceId, { onDelete: "cascade" })
    .unique()
    .notNull(),
  customerId: varchar({ length: 255 }).references(() => customers.customerId, {
    onDelete: "cascade",
  }),
  feedbacks: json().$type<Feedback[]>(),
  rating: doublePrecision(),
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp({ withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const contactMessages = pgTable("contactMessages", {
  id: uuid().defaultRandom().primaryKey(),
  messageId: varchar({ length: 255 }).unique().notNull(),
  customerId: varchar({ length: 255 })
    .references(() => customers.customerId, { onDelete: "cascade" })
    .notNull(),
  subject: varchar({ length: 255 }).notNull(),
  message: text().notNull(),
  isRead: boolean().default(false).notNull(),
  adminReply: text(),
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp({ withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const adminNotifications = pgTable(
  "adminNotifications",
  {
    id: uuid().defaultRandom().primaryKey(),
    type: varchar({ length: 50 }).notNull(), // 'complaint', 'service', etc.
    message: text().notNull(),
    link: varchar({ length: 255 }),
    isRead: boolean().default(false).notNull(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("admin_notifications_created_at_idx").on(table.createdAt)],
);

export const staffNotifications = pgTable(
  "staffNotifications",
  {
    id: uuid().defaultRandom().primaryKey(),
    staffId: varchar({ length: 255 })
      .references(() => staffs.staffId, { onDelete: "cascade" })
      .notNull(),
    type: varchar({ length: 50 }).notNull(),
    message: text().notNull(),
    link: varchar({ length: 255 }),
    isRead: boolean().default(false).notNull(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  // The staff notifications feed queries WHERE staffId = ? ORDER BY createdAt
  // DESC LIMIT 10. This composite index serves both the filter and the sort;
  // without it every load was a full seq scan + sort of the whole table (the
  // sibling customer/seller notification tables already have this index).
  (table) => [
    index("staff_notifications_staff_created_idx").on(
      table.staffId,
      table.createdAt,
    ),
  ],
);

export const customerNotifications = pgTable(
  "customerNotifications",
  {
    id: uuid().defaultRandom().primaryKey(),
    customerId: varchar({ length: 255 })
      .references(() => customers.customerId, { onDelete: "cascade" })
      .notNull(),
    type: varchar({ length: 50 }).notNull(),
    message: text().notNull(),
    link: varchar({ length: 255 }),
    isRead: boolean().default(false).notNull(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  // The customer notifications page queries WHERE customerId = ? ORDER BY
  // createdAt DESC. This composite index serves both the filter and the sort;
  // without it every load was a full seq scan + sort of the whole table.
  (table) => [
    index("customer_notifications_customer_created_idx").on(
      table.customerId,
      table.createdAt,
    ),
  ],
);

export const sellerNotifications = pgTable(
  "sellerNotifications",
  {
    id: uuid().defaultRandom().primaryKey(),
    sellerId: varchar({ length: 255 })
      .references(() => sellers.sellerId, { onDelete: "cascade" })
      .notNull(),
    type: varchar({ length: 50 }).notNull(),
    message: text().notNull(),
    link: varchar({ length: 255 }),
    isRead: boolean().default(false).notNull(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("seller_notifications_seller_id_idx").on(table.sellerId)],
);

export const sellerNotificationsRelations = relations(
  sellerNotifications,
  ({ one }) => ({
    seller: one(sellers, {
      fields: [sellerNotifications.sellerId],
      references: [sellers.sellerId],
    }),
  }),
);

export const staffNotificationsRelations = relations(
  staffNotifications,
  ({ one }) => ({
    staff: one(staffs, {
      fields: [staffNotifications.staffId],
      references: [staffs.staffId],
    }),
  }),
);

export const customerNotificationsRelations = relations(
  customerNotifications,
  ({ one }) => ({
    customer: one(customers, {
      fields: [customerNotifications.customerId],
      references: [customers.customerId],
    }),
  }),
);
export const contactMessagesRelations = relations(
  contactMessages,
  ({ one }) => ({
    customer: one(customers, {
      fields: [contactMessages.customerId],
      references: [customers.customerId],
    }),
  }),
);

export const feedbacksRelations = relations(feedbacks, ({ one }) => ({
  service: one(services, {
    fields: [feedbacks.serviceId],
    references: [services.serviceId],
  }),
  customer: one(customers, {
    fields: [feedbacks.customerId],
    references: [customers.customerId],
  }),
}));

export const notices = pgTable("notices", {
  id: uuid().defaultRandom().primaryKey(),
  noticeId: varchar({ length: 255 }).unique().notNull(),
  title: varchar({ length: 255 }).notNull(),
  content: text().notNull(), // Rich-text
  priority: noticePriorityEnum().default("normal").notNull(),
  targetType: noticeTargetEnum().default("all").notNull(),
  /** Who the notice is for: staff (all staff) | technician | electrician | customer */
  audience: varchar({ length: 20 }).default("staff").notNull(),
  isDraft: boolean().default(false).notNull(),
  scheduledAt: timestamp({ withTimezone: true }),
  expiresAt: timestamp({ withTimezone: true }),
  createdBy: uuid().references(() => admins.id, { onDelete: "set null" }),
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp({ withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const noticeRecipients = pgTable(
  "noticeRecipients",
  {
    id: uuid().defaultRandom().primaryKey(),
    noticeId: uuid()
      .references(() => notices.id, { onDelete: "cascade" })
      .notNull(),
    staffId: varchar({ length: 255 }).references(() => staffs.staffId, {
      onDelete: "cascade",
    }),
    customerId: varchar({ length: 255 }).references(() => customers.customerId, {
      onDelete: "cascade",
    }),
    isRead: boolean().default(false).notNull(),
    readAt: timestamp({ withTimezone: true }),
    isAcknowledged: boolean().default(false).notNull(),
    acknowledgedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  // Notices are listed per recipient: customers query WHERE customerId = ?
  // ORDER BY createdAt DESC, staff WHERE staffId = ? ORDER BY createdAt DESC.
  // Without these the notifications feed did a full seq scan + sort every load.
  (table) => [
    index("notice_recipients_customer_created_idx").on(
      table.customerId,
      table.createdAt,
    ),
    index("notice_recipients_staff_created_idx").on(
      table.staffId,
      table.createdAt,
    ),
  ],
);

export const noticesRelations = relations(notices, ({ many, one }) => ({
  recipients: many(noticeRecipients),
  creator: one(admins, {
    fields: [notices.createdBy],
    references: [admins.id],
  }),
}));

export const noticeRecipientsRelations = relations(
  noticeRecipients,
  ({ one }) => ({
    notice: one(notices, {
      fields: [noticeRecipients.noticeId],
      references: [notices.id],
    }),
    staff: one(staffs, {
      fields: [noticeRecipients.staffId],
      references: [staffs.staffId],
    }),
    customer: one(customers, {
      fields: [noticeRecipients.customerId],
      references: [customers.customerId],
    }),
  }),
);

export const authTokens = pgTable("authTokens", {
  id: uuid().defaultRandom().primaryKey(),
  token: text().unique().notNull(),
  payload: json().$type<any>(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp({ withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const banners = pgTable("banners", {
  id: uuid().defaultRandom().primaryKey(),
  imageKey: varchar({ length: 255 }).notNull(),
  isActiveCustomer: boolean().default(false).notNull(),
  isActiveStaff: boolean().default(false).notNull(),
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp({ withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

// ============================================
// SELLERS / DEALERS
// ============================================

export const sellers = pgTable(
  "sellers",
  {
    id: uuid().defaultRandom().primaryKey(),
    sellerId: varchar({ length: 255 }).unique().notNull(),
    username: varchar({ length: 255 }).unique(),
    password: text(),
    shopName: varchar({ length: 255 }).notNull(),
    businessType: sellerBusinessTypeEnum().default("retail").notNull(),
    tradeLicenseNumber: varchar({ length: 255 }).notNull(),
    businessYears: integer().default(0),
    shopStreetAddress: text().notNull(),
    shopDistrict: varchar({ length: 100 }).notNull(),
    shopPoliceStation: varchar({ length: 100 }),
    shopPostOffice: varchar({ length: 100 }),
    ownerName: varchar({ length: 255 }).notNull(),
    phone: varchar({ length: 255 }).notNull(),
    nidNumber: varchar({ length: 50 }).notNull(),
    ownerPhotoKey: varchar({ length: 255 }).notNull(),
    tradeLicensePhotoKey: varchar({ length: 255 }).notNull(),
    shopFrontPhotoKey: varchar({ length: 255 }).notNull(),
    shopInsidePhotoKey: varchar({ length: 255 }),
    nidFrontPhotoKey: varchar({ length: 255 }).notNull(),
    nidBackPhotoKey: varchar({ length: 255 }).notNull(),
    isVerified: boolean().default(false).notNull(),
    isActiveSeller: boolean().default(true).notNull(),
    profileCompleted: boolean().default(false).notNull(),
    createdFrom: createdFromTypesEnum().notNull(),
    ipAddress: varchar({ length: 255 }),
    userAgent: text(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("seller_id_idx").on(table.sellerId),
    index("seller_username_idx").on(table.username),
    index("seller_phone_idx").on(table.phone),
    index("seller_is_verified_idx").on(table.isVerified),
    index("seller_active_idx").on(table.isActiveSeller),
  ],
);

export const sellerPurchases = pgTable(
  "sellerPurchases",
  {
    id: uuid().defaultRandom().primaryKey(),
    purchaseId: varchar({ length: 255 }).unique().notNull(),
    invoiceNumber: varchar({ length: 255 }).unique().notNull(),
    sellerId: varchar({ length: 255 })
      .references(() => sellers.sellerId, { onDelete: "cascade" })
      .notNull(),
    productType: productTypeEnum().notNull(),
    productModel: varchar({ length: 255 }).notNull(),
    quantity: integer().default(1).notNull(),
    unitPrice: numeric({ precision: 12, scale: 2, mode: "number" }).notNull(),
    totalAmount: numeric({ precision: 12, scale: 2, mode: "number" }).notNull(),
    paidAmount: numeric({ precision: 12, scale: 2, mode: "number" })
      .default(0)
      .notNull(),
    note: text(),
    date: timestamp({ withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("seller_purchase_seller_id_idx").on(table.sellerId),
    index("seller_purchase_date_idx").on(table.date),
  ],
);

export const sellersRelations = relations(sellers, ({ many, one }) => ({
  customers: many(customers),
  soldInvoices: many(invoices),
  purchases: many(sellerPurchases),
  application: one(applications, {
    fields: [sellers.sellerId],
    references: [applications.applicantId],
  }),
}));

export const sellerPurchasesRelations = relations(
  sellerPurchases,
  ({ one }) => ({
    seller: one(sellers, {
      fields: [sellerPurchases.sellerId],
      references: [sellers.sellerId],
    }),
  }),
);

/**
 * A payment a seller submits from their portal to clear one of their own dues —
 * either a stock-purchase due (sellerPurchases) or a service-charge due
 * (serviceCharges). It starts as "requested"; the admin reviews the sender /
 * transaction details and either approves it (the amount is then applied to the
 * matching due and the request becomes "approved") or rejects it ("rejected").
 * Admins can also record a payment on a due directly, without a request.
 */
export const sellerPaymentRequests = pgTable(
  "sellerPaymentRequests",
  {
    id: uuid().defaultRandom().primaryKey(),
    requestId: varchar({ length: 255 }).unique().notNull(),
    sellerId: varchar({ length: 255 })
      .references(() => sellers.sellerId, { onDelete: "cascade" })
      .notNull(),
    /** "purchase" (stock due) | "service_charge" (service due) */
    targetType: varchar({ length: 20 }).notNull(),
    /** purchaseId for a purchase due, serviceId for a service-charge due */
    targetRef: varchar({ length: 255 }).notNull(),
    amount: numeric({ precision: 12, scale: 2, mode: "number" }).notNull(),
    paymentMethod: paymentTypesEnum().notNull(),
    senderNumber: varchar({ length: 255 }),
    transactionId: varchar({ length: 255 }),
    note: text(),
    /** requested | approved | rejected */
    status: paymentStatusEnum().default("requested").notNull(),
    adminNote: text(),
    processedBy: varchar({ length: 255 }),
    processedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("seller_payment_req_seller_idx").on(table.sellerId),
    index("seller_payment_req_status_idx").on(table.status),
  ],
);

export const sellerPaymentRequestsRelations = relations(
  sellerPaymentRequests,
  ({ one }) => ({
    seller: one(sellers, {
      fields: [sellerPaymentRequests.sellerId],
      references: [sellers.sellerId],
    }),
  }),
);

// ============================================
// SUPPLIERS (goods bought from suppliers, payments made, dues)
// ============================================

export const suppliers = pgTable(
  "suppliers",
  {
    id: uuid().defaultRandom().primaryKey(),
    supplierId: varchar({ length: 255 }).unique().notNull(),
    name: varchar({ length: 255 }).notNull(),
    shopName: varchar({ length: 255 }).notNull(),
    phone: varchar({ length: 255 }).unique().notNull(),
    address: text(),
    origin: varchar({ length: 100 }),
    username: varchar({ length: 255 }).unique().notNull(),
    password: text().notNull(),
    isActive: boolean().default(true).notNull(),
    note: text(),
    email: varchar({ length: 255 }),
    altPhone: varchar({ length: 50 }),
    nidNumber: varchar({ length: 50 }),
    tradeLicenseNumber: varchar({ length: 100 }),
    contactPersonName: varchar({ length: 255 }),
    contactPersonPhone: varchar({ length: 50 }),
    /** Where SE Electronics sends the money */
    bkashNumber: varchar({ length: 50 }),
    nagadNumber: varchar({ length: 50 }),
    bankName: varchar({ length: 255 }),
    bankAccountName: varchar({ length: 255 }),
    bankAccountNumber: varchar({ length: 100 }),
    /** comma separated: ips,battery,stabilizer,others */
    productCategories: text(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("supplier_id_idx").on(table.supplierId),
    index("supplier_phone_idx").on(table.phone),
  ],
);

export const supplierTransactions = pgTable(
  "supplierTransactions",
  {
    id: uuid().defaultRandom().primaryKey(),
    transactionId: varchar({ length: 255 }).unique().notNull(),
    supplierId: varchar({ length: 255 })
      .references(() => suppliers.supplierId, { onDelete: "cascade" })
      .notNull(),
    /** 'purchase' = goods received from the supplier, 'payment' = money paid to them */
    type: varchar({ length: 20 }).$type<"purchase" | "payment">().notNull(),
    amount: numeric({ precision: 12, scale: 2, mode: "number" }).notNull(),
    description: text(),
    /** For purchases: ips | battery | stabilizer | others */
    productType: varchar({ length: 30 }),
    /** For purchases: optional photo of the received goods (R2 object key) */
    photoKey: text(),
    date: timestamp({ withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("supplier_tx_supplier_id_idx").on(table.supplierId),
    index("supplier_tx_date_idx").on(table.date),
  ],
);

export const suppliersRelations = relations(suppliers, ({ many }) => ({
  transactions: many(supplierTransactions),
}));

export const supplierTransactionsRelations = relations(
  supplierTransactions,
  ({ one }) => ({
    supplier: one(suppliers, {
      fields: [supplierTransactions.supplierId],
      references: [suppliers.supplierId],
    }),
  }),
);

// ============================================
// PUSH NOTIFICATION DEVICE TOKENS (Firebase Cloud Messaging)
// ============================================

export const devicePushTokens = pgTable(
  "devicePushTokens",
  {
    id: uuid().defaultRandom().primaryKey(),
    token: text().unique().notNull(),
    /** customer | staff | seller */
    role: varchar({ length: 20 }).notNull(),
    userId: varchar({ length: 255 }).notNull(),
    platform: varchar({ length: 20 }).default("android").notNull(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    lastSeenAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("device_push_user_idx").on(table.role, table.userId)],
);

// ============================================================
// Installment (কিস্তি) module — Phase 1: admin-managed plans + schedule
// ============================================================

export const installmentPlanStatusEnum = pgEnum("installmentPlanStatus", [
  "active",
  "completed",
  "defaulted",
  "banned",
  "cancelled",
]);

export const installmentDueStatusEnum = pgEnum("installmentDueStatus", [
  "pending",
  "paid",
  "overdue",
  "claimed",
]);

export const installmentPlans = pgTable(
  "installment_plans",
  {
    id: uuid().defaultRandom().primaryKey(),
    /** Human-friendly code printed on paperwork, e.g. KST-AB12CD */
    planCode: varchar({ length: 255 }).unique().notNull(),
    customerId: varchar({ length: 255 })
      .references(() => customers.customerId, { onDelete: "cascade" })
      .notNull(),
    /** Contact snapshot at creation (customers can be merged/renamed later) */
    customerName: varchar({ length: 255 }).notNull(),
    customerPhone: varchar({ length: 255 }).notNull(),
    customerAddress: text(),
    // Item sold on installment
    productType: productTypeEnum(),
    productModel: varchar({ length: 255 }).notNull(),
    serialNumber: varchar({ length: 255 }),
    productImageKey: varchar({ length: 255 }),
    // Optional product spec fields — printed on the installment product sticker
    // (blank when not captured). brand carries over from the application.
    productBrand: varchar({ length: 255 }),
    vaWatt: varchar({ length: 50 }),
    volt: varchar({ length: 50 }),
    displayType: varchar({ length: 50 }),
    // Free-text size/capacity spec, e.g. "32 inch" (TV) or "1.5 ton" (AC).
    productSpec: varchar({ length: 100 }),
    // Money — all admin-entered; financedAmount & monthlyAmount are derived
    cashPrice: numeric({ precision: 12, scale: 2, mode: "number" }).notNull(),
    extraCharge: numeric({ precision: 12, scale: 2, mode: "number" })
      .default(0)
      .notNull(),
    totalPayable: numeric({ precision: 12, scale: 2, mode: "number" }).notNull(),
    downPayment: numeric({ precision: 12, scale: 2, mode: "number" })
      .default(0)
      .notNull(),
    financedAmount: numeric({ precision: 12, scale: 2, mode: "number" }).notNull(),
    months: integer().notNull(),
    monthlyAmount: numeric({ precision: 12, scale: 2, mode: "number" }).notNull(),
    // Schedule window
    startDate: timestamp({ withTimezone: true }).notNull(),
    endDate: timestamp({ withTimezone: true }).notNull(),
    status: installmentPlanStatusEnum().default("active").notNull(),
    // Guarantor (জামিনদার) — basic fields; full KYC/doc uploads come with the apply form
    guarantorName: varchar({ length: 255 }),
    guarantorPhone: varchar({ length: 255 }),
    guarantorAddress: text(),
    notes: text(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("installment_plan_code_idx").on(table.planCode),
    index("installment_plan_customer_idx").on(table.customerId),
    index("installment_plan_status_idx").on(table.status),
  ],
);

export const installmentSchedule = pgTable(
  "installment_schedule",
  {
    id: uuid().defaultRandom().primaryKey(),
    planId: uuid()
      .references(() => installmentPlans.id, { onDelete: "cascade" })
      .notNull(),
    /** 1-based position within the plan */
    installmentNo: integer().notNull(),
    dueDate: timestamp({ withTimezone: true }).notNull(),
    amount: numeric({ precision: 12, scale: 2, mode: "number" }).notNull(),
    status: installmentDueStatusEnum().default("pending").notNull(),
    paidAmount: numeric({ precision: 12, scale: 2, mode: "number" })
      .default(0)
      .notNull(),
    paidAt: timestamp({ withTimezone: true }),
    paymentMethod: paymentTypesEnum(),
    transactionId: varchar({ length: 255 }),
    paymentNumber: varchar({ length: 255 }),
    /** Set when a due reminder (SMS/voice) was sent, so a cron never double-sends */
    remindedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("installment_schedule_plan_idx").on(table.planId),
    index("installment_schedule_due_idx").on(table.dueDate),
    index("installment_schedule_status_idx").on(table.status),
  ],
);

export const installmentPlansRelations = relations(
  installmentPlans,
  ({ one, many }) => ({
    customer: one(customers, {
      fields: [installmentPlans.customerId],
      references: [customers.customerId],
    }),
    schedule: many(installmentSchedule),
  }),
);

export const installmentScheduleRelations = relations(
  installmentSchedule,
  ({ one }) => ({
    plan: one(installmentPlans, {
      fields: [installmentSchedule.planId],
      references: [installmentPlans.id],
    }),
  }),
);

// ─── Installment applications (customer self-apply → admin review) ────────

export const installmentAppStatusEnum = pgEnum("installmentAppStatus", [
  "pending",
  "under_review",
  "approved",
  "rejected",
  "cancelled",
  "reapply",
]);

export const installmentApplications = pgTable(
  "installment_applications",
  {
    id: uuid().defaultRandom().primaryKey(),
    /** Human-friendly code, e.g. KSTA-AB12CD */
    applicationCode: varchar({ length: 255 }).unique().notNull(),
    customerId: varchar({ length: 255 })
      .references(() => customers.customerId, { onDelete: "cascade" })
      .notNull(),
    /** Snapshot at submission */
    customerName: varchar({ length: 255 }).notNull(),
    customerPhone: varchar({ length: 255 }).notNull(),
    customerAddress: text(),
    // Personal details (PDF spec)
    fatherName: varchar({ length: 255 }),
    motherName: varchar({ length: 255 }),
    currentAddress: text(),
    permanentAddress: text(),
    isRenting: boolean().default(false),
    landlordName: varchar({ length: 255 }),
    landlordPhone: varchar({ length: 255 }),
    // Desired product
    productType: productTypeEnum(),
    productModel: varchar({ length: 255 }).notNull(),
    /** Free-text when productType is "others" */
    productTypeOther: varchar({ length: 255 }),
    /** Brand name (Samsung, Walton, etc.) */
    productBrand: varchar({ length: 255 }),
    /** Product spec: TV inch, AC ton, Fridge liter, IPS/package VA */
    productSpec: varchar({ length: 100 }),
    /** IPS-package battery part: brand + capacity (Ah). productSpec holds the IPS/package VA. */
    batteryBrand: varchar({ length: 255 }),
    batteryAmpere: varchar({ length: 100 }),
    // Desired installment terms (customer preference, admin may override)
    desiredMonths: integer(),
    desiredDownPayment: numeric({ precision: 12, scale: 2, mode: "number" }),
    // KYC documents (R2 keys)
    photoKey: varchar({ length: 512 }),
    nidFrontPhotoKey: varchar({ length: 512 }),
    nidBackPhotoKey: varchar({ length: 512 }),
    signatureKey: varchar({ length: 512 }),
    bankCheckPhotoKey: varchar({ length: 512 }),
    // Guarantor
    guarantorName: varchar({ length: 255 }),
    guarantorPhone: varchar({ length: 255 }),
    guarantorAddress: text(),
    // Guarantor address detail — both current & permanent; landlord info if renting
    guarantorCurrentAddress: text(),
    guarantorPermanentAddress: text(),
    guarantorIsRenting: boolean().default(false),
    guarantorLandlordName: varchar({ length: 255 }),
    guarantorLandlordPhone: varchar({ length: 255 }),
    guarantorPhotoKey: varchar({ length: 512 }),
    guarantorSignatureKey: varchar({ length: 512 }),
    guarantorNidFrontPhotoKey: varchar({ length: 512 }),
    guarantorNidBackPhotoKey: varchar({ length: 512 }),
    // Terms & conditions
    termsAccepted: boolean().default(false).notNull(),
    // Status + review
    trackingStep: varchar({ length: 50 }).default("pending").notNull(),
    status: installmentAppStatusEnum().default("pending").notNull(),
    rejectReason: text(),
    notes: text(),
    adminNotes: text(),
    /** If approved, link to the created plan */
    planId: uuid().references(() => installmentPlans.id),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("installment_app_code_idx").on(table.applicationCode),
    index("installment_app_customer_idx").on(table.customerId),
    index("installment_app_status_idx").on(table.status),
  ],
);

export const installmentApplicationsRelations = relations(
  installmentApplications,
  ({ one, many }) => ({
    customer: one(customers, {
      fields: [installmentApplications.customerId],
      references: [customers.customerId],
    }),
    plan: one(installmentPlans, {
      fields: [installmentApplications.planId],
      references: [installmentPlans.id],
    }),
    tracking: many(installmentApplicationTracking),
  }),
);

// Append-only history of an application's tracking-step changes, so the
// customer sees every stage WITH its date — not just the latest step. (The
// single installmentApplications.trackingStep field only keeps the latest.)
export const installmentApplicationTracking = pgTable(
  "installment_application_tracking",
  {
    id: uuid().defaultRandom().primaryKey(),
    applicationId: uuid()
      .references(() => installmentApplications.id, { onDelete: "cascade" })
      .notNull(),
    step: varchar({ length: 50 }).notNull(),
    note: text(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("installment_app_tracking_app_idx").on(table.applicationId),
  ],
);

export const installmentApplicationTrackingRelations = relations(
  installmentApplicationTracking,
  ({ one }) => ({
    application: one(installmentApplications, {
      fields: [installmentApplicationTracking.applicationId],
      references: [installmentApplications.id],
    }),
  }),
);

// ─── Guarantor notices (জামিনদারকে নোটিশ) ──────────────────────────────────
// One row per notice the admin sends to an installment plan's guarantor. The
// escalation stage is `level`: reminder → legal → final. Names / phone / dues
// are snapshotted so the printed notice never changes after it was issued.
// `token` is the random, unguessable key of the public notice document.
// SQL: scripts/manual-sql/2026-11-25_guarantor_notices.sql
export const guarantorNotices = pgTable(
  "guarantor_notices",
  {
    id: uuid().defaultRandom().primaryKey(),
    token: varchar({ length: 64 }).unique().notNull(),
    noticeNo: varchar({ length: 50 }).unique().notNull(),
    planId: uuid()
      .references(() => installmentPlans.id, { onDelete: "cascade" })
      .notNull(),
    planCode: varchar({ length: 255 }).notNull(),
    /** "reminder" | "legal" | "final" */
    level: varchar({ length: 20 }).notNull(),
    guarantorName: varchar({ length: 255 }),
    guarantorPhone: varchar({ length: 255 }).notNull(),
    guarantorAddress: text(),
    customerName: varchar({ length: 255 }).notNull(),
    customerPhone: varchar({ length: 255 }).notNull(),
    productModel: varchar({ length: 255 }).notNull(),
    /** Notice text exactly as the admin sent it. */
    body: text().notNull(),
    /** Overdue amount / number of overdue installments when the notice was sent. */
    dueAmount: numeric({ precision: 12, scale: 2, mode: "number" })
      .default(0)
      .notNull(),
    dueCount: integer().default(0).notNull(),
    /** Whole unpaid balance of the plan when the notice was sent. */
    remainingAmount: numeric({ precision: 12, scale: 2, mode: "number" })
      .default(0)
      .notNull(),
    deadlineDate: timestamp({ withTimezone: true }),
    smsSent: boolean().default(false).notNull(),
    smsError: text(),
    /** Set when the guarantor's phone matched a customer account (in-app notification sent). */
    guarantorCustomerId: varchar({ length: 255 }),
    createdBy: varchar({ length: 255 }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("guarantor_notices_plan_idx").on(table.planId),
    index("guarantor_notices_plan_code_idx").on(table.planCode),
  ],
);

// ─── Mobile Recharge Requests (from referral balance) ─────────────────────

export const mobileOperatorEnum = pgEnum("mobileOperator", [
  "grameenphone",
  "banglalink",
  "robi",
  "airtel",
  "teletalk",
  "skitto",
]);

export const rechargeStatusEnum = pgEnum("rechargeStatus", [
  "pending",
  "processing",
  "completed",
  "rejected",
]);

export const mobileRechargeRequests = pgTable(
  "mobile_recharge_requests",
  {
    id: uuid().defaultRandom().primaryKey(),
    requestCode: varchar({ length: 255 }).unique().notNull(),
    customerId: varchar({ length: 255 })
      .references(() => customers.customerId, { onDelete: "cascade" })
      .notNull(),
    customerName: varchar({ length: 255 }).notNull(),
    customerPhone: varchar({ length: 255 }).notNull(),
    /** The phone number to recharge (may differ from customer's own phone) */
    rechargePhone: varchar({ length: 255 }).notNull(),
    operator: mobileOperatorEnum().notNull(),
    /** recharge | drive_pack | drive_offer | regular_pack */
    rechargeType: varchar({ length: 50 }).default("recharge").notNull(),
    packageId: varchar({ length: 100 }),
    /** Drive pack/offer only: driver ID or reference number for the drive account */
    driverRef: varchar({ length: 100 }),
    amount: numeric({ precision: 12, scale: 2, mode: "number" }).notNull(),
    status: rechargeStatusEnum().default("pending").notNull(),
    apiTrxId: varchar({ length: 100 }),
    apiStatus: varchar({ length: 50 }),
    rejectReason: text(),
    adminNotes: text(),
    processedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("recharge_code_idx").on(table.requestCode),
    index("recharge_customer_idx").on(table.customerId),
    index("recharge_status_idx").on(table.status),
  ],
);

export const mobileRechargeRequestsRelations = relations(
  mobileRechargeRequests,
  ({ one }) => ({
    customer: one(customers, {
      fields: [mobileRechargeRequests.customerId],
      references: [customers.customerId],
    }),
  }),
);

// ─── Drive Balance KYC ────────────────────────────────────────────────────
// Customers must pass a KYC review before they can hold a drive balance and
// buy drive/bundle packs. The customer submits identity details; an admin
// reviews and, on approval, manually loads an amount into customers.driveBalance.

export const driveKycStatusEnum = pgEnum("driveKycStatus", [
  "pending",
  "approved",
  "rejected",
]);

export const driveBalanceKycRequests = pgTable(
  "drive_balance_kyc_requests",
  {
    id: uuid().defaultRandom().primaryKey(),
    requestCode: varchar({ length: 255 }).unique().notNull(),
    customerId: varchar({ length: 255 })
      .references(() => customers.customerId, { onDelete: "cascade" })
      .notNull(),
    customerName: varchar({ length: 255 }).notNull(),
    customerPhone: varchar({ length: 255 }).notNull(),
    /** Applicant identity captured on the KYC form. */
    fullName: varchar({ length: 255 }).notNull(),
    nid: varchar({ length: 50 }).notNull(),
    address: text().notNull(),
    note: text(),
    /** Uploaded document keys (R2), e.g. NID front/back. */
    documents: json().$type<string[]>().default([]),
    status: driveKycStatusEnum().default("pending").notNull(),
    /** Amount the admin loaded into driveBalance on approval. */
    approvedAmount: numeric({ precision: 12, scale: 2, mode: "number" }).default(0).notNull(),
    adminNotes: text(),
    rejectReason: text(),
    processedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("drive_kyc_code_idx").on(table.requestCode),
    index("drive_kyc_customer_idx").on(table.customerId),
    index("drive_kyc_status_idx").on(table.status),
  ],
);

export const driveBalanceKycRequestsRelations = relations(
  driveBalanceKycRequests,
  ({ one }) => ({
    customer: one(customers, {
      fields: [driveBalanceKycRequests.customerId],
      references: [customers.customerId],
    }),
  }),
);

// Customers top up their drive balance by sending money to one of the company's
// bKash/Nagad/Rocket numbers and submitting the amount + transaction details.
// An admin verifies the payment and, on approval, credits customers.driveBalance.
export const addMoneyMethodEnum = pgEnum("addMoneyMethod", [
  "bkash",
  "nagad",
  "rocket",
]);
export const addMoneyStatusEnum = pgEnum("addMoneyStatus", [
  "pending",
  "approved",
  "rejected",
]);

export const driveAddMoneyRequests = pgTable(
  "drive_add_money_requests",
  {
    id: uuid().defaultRandom().primaryKey(),
    requestCode: varchar({ length: 255 }).unique().notNull(),
    customerId: varchar({ length: 255 })
      .references(() => customers.customerId, { onDelete: "cascade" })
      .notNull(),
    customerName: varchar({ length: 255 }).notNull(),
    customerPhone: varchar({ length: 255 }).notNull(),
    /** Amount the customer says they sent (credited to driveBalance on approval). */
    amount: numeric({ precision: 12, scale: 2, mode: "number" }).notNull(),
    method: addMoneyMethodEnum().notNull(),
    /** The mobile-wallet number the customer sent from. */
    senderNumber: varchar({ length: 50 }).notNull(),
    transactionId: varchar({ length: 255 }).notNull(),
    note: text(),
    status: addMoneyStatusEnum().default("pending").notNull(),
    adminNotes: text(),
    rejectReason: text(),
    processedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("drive_addmoney_code_idx").on(table.requestCode),
    index("drive_addmoney_customer_idx").on(table.customerId),
    index("drive_addmoney_status_idx").on(table.status),
  ],
);

export const driveAddMoneyRequestsRelations = relations(
  driveAddMoneyRequests,
  ({ one }) => ({
    customer: one(customers, {
      fields: [driveAddMoneyRequests.customerId],
      references: [customers.customerId],
    }),
  }),
);

// ---- Scratch-card lottery ----
// Admin generates a batch of unique card codes (printed on physical scratch
// cards alongside one shared QR link). A customer scratches a card, opens the
// QR link (/lottery), and submits name/phone/address + the card code. The code
// must be a generated, unused one. The admin then runs a random draw that picks
// N distinct entries as winners (rank 1..N), SMSes them, and keeps the winners.
export const lotteryCards = pgTable(
  "lottery_cards",
  {
    id: uuid().defaultRandom().primaryKey(),
    code: varchar({ length: 32 }).unique().notNull(),
    batchLabel: varchar({ length: 120 }).default("").notNull(),
    used: boolean().default(false).notNull(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("lottery_cards_used_idx").on(t.used)],
);

// A campaign is one lottery round/draw. Cards & the QR link are printed once and
// reused across campaigns: unused cards carry over automatically, and each new
// campaign collects its own entries and runs its own independent draw. Exactly
// one campaign is "active" (accepting entries) at a time; older ones are "ended"
// and kept as history.
export const lotteryCampaigns = pgTable(
  "lottery_campaigns",
  {
    id: uuid().defaultRandom().primaryKey(),
    name: varchar({ length: 120 }).default("").notNull(),
    status: varchar({ length: 20 }).default("active").notNull(), // 'active' | 'ended'
    /** Branded public-page meta (all admin-configurable per campaign). */
    drawDate: timestamp({ withTimezone: true }),
    shopAddress: varchar({ length: 500 }),
    shopMobile: varchar({ length: 20 }),
    prizeFirst: text(),
    prizeSecond: text(),
    prizeThird: text(),
    /** Optional per-prize product images (R2 object keys, resolved on read). */
    prizeFirstImageKey: varchar({ length: 255 }),
    prizeSecondImageKey: varchar({ length: 255 }),
    prizeThirdImageKey: varchar({ length: 255 }),
    /** Single top banner (R2 object key, resolved with getObjectUrl on read). */
    topBannerKey: varchar({ length: 255 }),
    /** Slider banner images (array of R2 object keys). */
    bannerKeys: json().$type<string[]>().default([]).notNull(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    endedAt: timestamp({ withTimezone: true }),
  },
  (t) => [index("lottery_campaigns_status_idx").on(t.status)],
);

export const lotteryEntries = pgTable(
  "lottery_entries",
  {
    id: uuid().defaultRandom().primaryKey(),
    cardCode: varchar({ length: 32 }).notNull(),
    name: varchar({ length: 255 }).notNull(),
    phone: varchar({ length: 20 }).notNull(),
    address: varchar({ length: 500 }).default("").notNull(),
    /** Optional customer ID the entrant typed on the public form. */
    customerId: varchar({ length: 255 }),
    /** Entrant photo (R2 object key, resolved with getObjectUrl on read). */
    photoKey: varchar({ length: 255 }),
    /** The campaign (round) this entry belongs to. */
    campaignId: uuid(),
    /** Winner rank (1 = first prize …); null = not drawn as a winner. */
    rank: integer(),
    drawnAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("lottery_entries_rank_idx").on(t.rank),
    index("lottery_entries_card_idx").on(t.cardCode),
    index("lottery_entries_campaign_idx").on(t.campaignId),
  ],
);

// Last-known recharge "regular packs" per operator. The SuccessTopup
// /api/drives endpoint goes EMPTY after midnight, which otherwise shows
// customers/staff "কোনো প্যাকেজ নেই" at night. When the live API returns packs we
// upsert them here (keyed by the normalized operator code, e.g. "GP"); when it
// returns empty or errors we serve these cached packs so they always show. One
// row per operator. See src/lib/rechargePackCache.ts.
export const cachedRechargePacks = pgTable(
  "cached_recharge_packs",
  {
    id: uuid().defaultRandom().primaryKey(),
    operator: varchar({ length: 40 }).notNull(),
    /** The full array of pack objects exactly as the recharge UI expects them. */
    packs: jsonb().notNull(),
    updatedAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("cached_recharge_packs_operator_idx").on(t.operator)],
);
