import { z } from "zod";

const objectId = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid ID")
  .transform((value) => value.toLowerCase());

const orderItemSchema = z.strictObject({
  productId: objectId,
  quantity: z.number().int().min(1).max(100),
  expectedPricePaise: z.number().int().min(1).max(100000000),
  offerId: objectId.optional(),
});

// Checkout request validation
export const createOrderSchema = z
  .strictObject({
    addressId: objectId,
    paymentMethod: z.literal("cod"),
    idempotencyKey: z
      .string()
      .regex(/^[a-zA-Z0-9_-]{16,100}$/, "Invalid idempotency key"),
    items: z.array(orderItemSchema).min(1).max(50),
  })
  .refine(
    (data) =>
      new Set(data.items.map((item) => item.productId)).size ===
      data.items.length,
    "Duplicate products are not allowed"
  );

// Seller status update validation
export const updateOrderStatusSchema = z.strictObject({
  status: z.enum(["confirmed", "shipped", "delivered"]),
});

// Order history pagination
export const orderQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z
    .enum(["placed", "confirmed", "shipped", "delivered", "cancelled"])
    .optional(),
});