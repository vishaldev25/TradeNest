import { z } from "zod";

export const objectIdSchema = z
  .string()
  .regex(
    /^[a-fA-F0-9]{24}$/,
    "Invalid MongoDB ObjectId"
  );

const ratingSchema = z
  .number()
  .int()
  .min(1)
  .max(5);

const titleSchema = z
  .string()
  .trim()
  .max(100);

const commentSchema = z
  .string()
  .trim()
  .min(3)
  .max(2000);

// Create review

const objectId = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid ID")
  .transform((value) => value.toLowerCase());


// Update review

export const updateReviewSchema = z
  .object({
    rating: ratingSchema.optional(),

    title: titleSchema.optional(),

    comment: commentSchema.optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    {
      message:
        "At least one field must be provided",
    }
  );

// Review pagination

export const reviewPaginationSchema =
  z.object({
    page: z.coerce
      .number()
      .int()
      .min(1)
      .max(1000)
      .default(1),

    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(50)
      .default(10),

    sort: z
      .enum([
        "latest",
        "highest",
        "lowest",
      ])
      .default("latest"),
  });


  export const createReviewSchema = z.strictObject({
  orderId: objectId.optional(),
  reviewType: z.enum(["product", "seller"]).default("product"),
  productId: objectId,
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().min(2).max(120).optional(),
  comment: z.string().trim().min(5).max(1000),
});