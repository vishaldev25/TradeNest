import { z } from "zod";

const objectId = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid ID")
  .transform((value) => value.toLowerCase());

// Create product validation
export const createProductSchema = z.strictObject({
  name: z.string().trim().min(3, "Title must be at least 3 characters").max(120),
  description: z
    .string()
    .trim()
    .min(10, "Description must be at least 10 characters")
    .max(2000),
  categoryId: objectId,
  type: z.enum(["new", "used"]),
  condition: z.enum(["new", "like-new", "good", "fair"]),
  pricePaise: z.number().int().min(100, "Price must be at least ₹1").max(100000000),
  stock: z.number().int().min(1).max(10000).default(1),
  location: z.string().trim().min(2).max(120),
  brand: z.string().trim().min(1).max(80).optional(),
  negotiable: z.boolean().default(false),
});

// Update product validation (allowed editable fields)
export const updateProductSchema = z
  .strictObject({
    name: z.string().trim().min(3).max(120).optional(),
    description: z.string().trim().min(10).max(2000).optional(),
    categoryId: objectId.optional(),
    pricePaise: z.number().int().min(100).max(100000000).optional(),
    brand: z.string().trim().min(1).max(80).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

// Restock validation for new products
export const restockProductSchema = z.strictObject({
  quantity: z.number().int().min(1).max(10000),
});

// Public / seller product query filters
export const productQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  type: z.enum(["new", "used"]).optional(),
  categoryId: objectId.optional(),
  condition: z.enum(["new", "like-new", "good", "fair"]).optional(),
  location: z.string().trim().max(120).optional(),
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
  sort: z.enum(["latest", "price-low", "price-high"]).default("latest"),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(12),
});