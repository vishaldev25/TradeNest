import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import Category from "../models/Category.js";

const categories = [
  "Mobiles & Tablets",
  "Computers & Laptops",
  "Electronics",
  "Home Appliances",
  "Fashion",
  "Furniture",
  "Cars",
  "Bikes & Scooters",
  "Vehicle Accessories",
  "Books & Stationery",
  "Sports & Fitness",
  "Gaming",
  "Beauty & Personal Care",
  "Toys & Baby Products",
  "Home & Kitchen",
  "Musical Instruments",
  "Watches & Accessories",
  "Bags & Luggage",
  "Tools & Hardware",
  "Others",
];

const generateSlug = (name) => {
  return name
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
};

const seedCategories = async () => {
  try {
    await connectDB();

    for (const name of categories) {
      const slug = generateSlug(name);

      await Category.updateOne(
        { slug },
        {
          $setOnInsert: {
            name,
            slug,
          },
        },
        {
          upsert: true,
          runValidators: true,
          setDefaultsOnInsert: true,
        }
      );

      console.log(`Category ready: ${name}`);
    }

    console.log(
      "All 20 categories initialized successfully!"
    );

  } catch (error) {
    console.error("Category seeding failed:", error.message);
    process.exitCode = 1;

  } finally {
    await mongoose.disconnect();
  }
};

seedCategories();