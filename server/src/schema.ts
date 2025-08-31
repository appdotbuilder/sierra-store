import { z } from 'zod';

// Enum schemas
export const userRoleSchema = z.enum(['customer', 'vendor', 'admin']);
export const orderStatusSchema = z.enum(['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled']);
export const vendorStatusSchema = z.enum(['pending', 'verified', 'suspended']);
export const productStatusSchema = z.enum(['draft', 'published', 'out_of_stock', 'discontinued']);

// User schemas
export const userSchema = z.object({
  id: z.number(),
  email: z.string().email(),
  password_hash: z.string(),
  first_name: z.string(),
  last_name: z.string(),
  phone: z.string().nullable(),
  role: userRoleSchema,
  is_active: z.boolean(),
  email_verified: z.boolean(),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date()
});

export type User = z.infer<typeof userSchema>;

// Auth schemas
export const registerUserInputSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  first_name: z.string().min(1),
  last_name: z.string().min(1),
  phone: z.string().optional(),
  role: userRoleSchema
});

export type RegisterUserInput = z.infer<typeof registerUserInputSchema>;

export const loginInputSchema = z.object({
  email: z.string().email(),
  password: z.string()
});

export type LoginInput = z.infer<typeof loginInputSchema>;

// City schemas
export const citySchema = z.object({
  id: z.number(),
  name: z.string(),
  created_at: z.coerce.date()
});

export type City = z.infer<typeof citySchema>;

export const createCityInputSchema = z.object({
  name: z.string().min(1)
});

export type CreateCityInput = z.infer<typeof createCityInputSchema>;

// Address schemas
export const addressSchema = z.object({
  id: z.number(),
  user_id: z.number(),
  city_id: z.number(),
  street_address: z.string(),
  landmark: z.string().nullable(),
  is_default: z.boolean(),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date()
});

export type Address = z.infer<typeof addressSchema>;

export const createAddressInputSchema = z.object({
  city_id: z.number(),
  street_address: z.string().min(1),
  landmark: z.string().optional(),
  is_default: z.boolean().default(false)
});

export type CreateAddressInput = z.infer<typeof createAddressInputSchema>;

// Vendor schemas
export const vendorProfileSchema = z.object({
  id: z.number(),
  user_id: z.number(),
  shop_name: z.string(),
  shop_description: z.string().nullable(),
  shop_banner_url: z.string().nullable(),
  city_id: z.number(),
  address: z.string(),
  status: vendorStatusSchema,
  created_at: z.coerce.date(),
  updated_at: z.coerce.date()
});

export type VendorProfile = z.infer<typeof vendorProfileSchema>;

export const createVendorProfileInputSchema = z.object({
  shop_name: z.string().min(1),
  shop_description: z.string().optional(),
  shop_banner_url: z.string().optional(),
  city_id: z.number(),
  address: z.string().min(1)
});

export type CreateVendorProfileInput = z.infer<typeof createVendorProfileInputSchema>;

// Category schemas
export const categorySchema = z.object({
  id: z.number(),
  name: z.string(),
  description: z.string().nullable(),
  parent_id: z.number().nullable(),
  is_active: z.boolean(),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date()
});

export type Category = z.infer<typeof categorySchema>;

export const createCategoryInputSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  parent_id: z.number().optional(),
  is_active: z.boolean().default(true)
});

export type CreateCategoryInput = z.infer<typeof createCategoryInputSchema>;

// Product schemas
export const productSchema = z.object({
  id: z.number(),
  vendor_id: z.number(),
  category_id: z.number(),
  name: z.string(),
  description: z.string().nullable(),
  price: z.number(),
  compare_price: z.number().nullable(),
  sku: z.string().nullable(),
  status: productStatusSchema,
  is_featured: z.boolean(),
  weight: z.number().nullable(),
  meta_title: z.string().nullable(),
  meta_description: z.string().nullable(),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date()
});

export type Product = z.infer<typeof productSchema>;

export const createProductInputSchema = z.object({
  category_id: z.number(),
  name: z.string().min(1),
  description: z.string().optional(),
  price: z.number().positive(),
  compare_price: z.number().positive().optional(),
  sku: z.string().optional(),
  status: productStatusSchema.default('draft'),
  is_featured: z.boolean().default(false),
  weight: z.number().positive().optional(),
  meta_title: z.string().optional(),
  meta_description: z.string().optional()
});

export type CreateProductInput = z.infer<typeof createProductInputSchema>;

// Product image schemas
export const productImageSchema = z.object({
  id: z.number(),
  product_id: z.number(),
  cloudinary_url: z.string(),
  cloudinary_public_id: z.string(),
  alt_text: z.string().nullable(),
  display_order: z.number(),
  created_at: z.coerce.date()
});

export type ProductImage = z.infer<typeof productImageSchema>;

export const createProductImageInputSchema = z.object({
  product_id: z.number(),
  cloudinary_url: z.string().url(),
  cloudinary_public_id: z.string().min(1),
  alt_text: z.string().optional(),
  display_order: z.number().int().min(0)
});

export type CreateProductImageInput = z.infer<typeof createProductImageInputSchema>;

// Product variant schemas
export const productVariantSchema = z.object({
  id: z.number(),
  product_id: z.number(),
  variant_name: z.string(),
  variant_value: z.string(),
  price_adjustment: z.number(),
  stock_quantity: z.number().int(),
  low_stock_threshold: z.number().int(),
  sku: z.string().nullable(),
  is_active: z.boolean(),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date()
});

export type ProductVariant = z.infer<typeof productVariantSchema>;

export const createProductVariantInputSchema = z.object({
  product_id: z.number(),
  variant_name: z.string().min(1),
  variant_value: z.string().min(1),
  price_adjustment: z.number().default(0),
  stock_quantity: z.number().int().min(0),
  low_stock_threshold: z.number().int().min(0).default(5),
  sku: z.string().optional(),
  is_active: z.boolean().default(true)
});

export type CreateProductVariantInput = z.infer<typeof createProductVariantInputSchema>;

// Cart schemas
export const cartItemSchema = z.object({
  id: z.number(),
  user_id: z.number(),
  product_id: z.number(),
  variant_id: z.number().nullable(),
  quantity: z.number().int(),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date()
});

export type CartItem = z.infer<typeof cartItemSchema>;

export const addToCartInputSchema = z.object({
  product_id: z.number(),
  variant_id: z.number().optional(),
  quantity: z.number().int().positive()
});

export type AddToCartInput = z.infer<typeof addToCartInputSchema>;

export const updateCartItemInputSchema = z.object({
  cart_item_id: z.number(),
  quantity: z.number().int().positive()
});

export type UpdateCartItemInput = z.infer<typeof updateCartItemInputSchema>;

// Wishlist schemas
export const wishlistItemSchema = z.object({
  id: z.number(),
  user_id: z.number(),
  product_id: z.number(),
  created_at: z.coerce.date()
});

export type WishlistItem = z.infer<typeof wishlistItemSchema>;

export const addToWishlistInputSchema = z.object({
  product_id: z.number()
});

export type AddToWishlistInput = z.infer<typeof addToWishlistInputSchema>;

// Order schemas
export const orderSchema = z.object({
  id: z.number(),
  user_id: z.number(),
  order_number: z.string(),
  status: orderStatusSchema,
  subtotal: z.number(),
  tax_amount: z.number(),
  shipping_amount: z.number(),
  total_amount: z.number(),
  shipping_address_id: z.number(),
  payment_method: z.string(),
  payment_status: z.string(),
  notes: z.string().nullable(),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date()
});

export type Order = z.infer<typeof orderSchema>;

export const createOrderInputSchema = z.object({
  shipping_address_id: z.number(),
  payment_method: z.string().min(1),
  notes: z.string().optional()
});

export type CreateOrderInput = z.infer<typeof createOrderInputSchema>;

// Order item schemas
export const orderItemSchema = z.object({
  id: z.number(),
  order_id: z.number(),
  product_id: z.number(),
  variant_id: z.number().nullable(),
  vendor_id: z.number(),
  quantity: z.number().int(),
  unit_price: z.number(),
  total_price: z.number(),
  created_at: z.coerce.date()
});

export type OrderItem = z.infer<typeof orderItemSchema>;

// Review schemas
export const reviewSchema = z.object({
  id: z.number(),
  user_id: z.number(),
  product_id: z.number(),
  order_id: z.number(),
  rating: z.number().int(),
  title: z.string().nullable(),
  comment: z.string().nullable(),
  is_verified: z.boolean(),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date()
});

export type Review = z.infer<typeof reviewSchema>;

export const createReviewInputSchema = z.object({
  product_id: z.number(),
  order_id: z.number(),
  rating: z.number().int().min(1).max(5),
  title: z.string().optional(),
  comment: z.string().optional()
});

export type CreateReviewInput = z.infer<typeof createReviewInputSchema>;

// Filter and search schemas
export const productFilterInputSchema = z.object({
  category_id: z.number().optional(),
  city_id: z.number().optional(),
  vendor_id: z.number().optional(),
  min_price: z.number().optional(),
  max_price: z.number().optional(),
  search: z.string().optional(),
  status: productStatusSchema.optional(),
  is_featured: z.boolean().optional(),
  page: z.number().int().positive().default(1),
  limit: z.number().int().positive().max(100).default(20)
});

export type ProductFilterInput = z.infer<typeof productFilterInputSchema>;

// Analytics schemas
export const salesAnalyticsSchema = z.object({
  total_orders: z.number().int(),
  total_revenue: z.number(),
  total_products: z.number().int(),
  total_customers: z.number().int(),
  period_start: z.coerce.date(),
  period_end: z.coerce.date()
});

export type SalesAnalytics = z.infer<typeof salesAnalyticsSchema>;

export const analyticsFilterInputSchema = z.object({
  start_date: z.string().optional(),
  end_date: z.string().optional(),
  vendor_id: z.number().optional()
});

export type AnalyticsFilterInput = z.infer<typeof analyticsFilterInputSchema>;

// Update schemas
export const updateUserInputSchema = z.object({
  first_name: z.string().min(1).optional(),
  last_name: z.string().min(1).optional(),
  phone: z.string().optional(),
  email: z.string().email().optional()
});

export type UpdateUserInput = z.infer<typeof updateUserInputSchema>;

export const updateVendorProfileInputSchema = z.object({
  shop_name: z.string().min(1).optional(),
  shop_description: z.string().optional(),
  shop_banner_url: z.string().optional(),
  city_id: z.number().optional(),
  address: z.string().min(1).optional()
});

export type UpdateVendorProfileInput = z.infer<typeof updateVendorProfileInputSchema>;

export const updateProductInputSchema = z.object({
  id: z.number(),
  category_id: z.number().optional(),
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  price: z.number().positive().optional(),
  compare_price: z.number().positive().optional(),
  sku: z.string().optional(),
  status: productStatusSchema.optional(),
  is_featured: z.boolean().optional(),
  weight: z.number().positive().optional(),
  meta_title: z.string().optional(),
  meta_description: z.string().optional()
});

export type UpdateProductInput = z.infer<typeof updateProductInputSchema>;

export const updateOrderStatusInputSchema = z.object({
  order_id: z.number(),
  status: orderStatusSchema
});

export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusInputSchema>;