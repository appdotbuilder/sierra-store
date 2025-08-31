import { serial, text, pgTable, timestamp, numeric, integer, boolean, pgEnum } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

// Enums
export const userRoleEnum = pgEnum('user_role', ['customer', 'vendor', 'admin']);
export const orderStatusEnum = pgEnum('order_status', ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled']);
export const vendorStatusEnum = pgEnum('vendor_status', ['pending', 'verified', 'suspended']);
export const productStatusEnum = pgEnum('product_status', ['draft', 'published', 'out_of_stock', 'discontinued']);

// Users table
export const usersTable = pgTable('users', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  password_hash: text('password_hash').notNull(),
  first_name: text('first_name').notNull(),
  last_name: text('last_name').notNull(),
  phone: text('phone'),
  role: userRoleEnum('role').notNull(),
  is_active: boolean('is_active').default(true).notNull(),
  email_verified: boolean('email_verified').default(false).notNull(),
  created_at: timestamp('created_at').defaultNow().notNull(),
  updated_at: timestamp('updated_at').defaultNow().notNull()
});

// Cities table
export const citiesTable = pgTable('cities', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  created_at: timestamp('created_at').defaultNow().notNull()
});

// Addresses table
export const addressesTable = pgTable('addresses', {
  id: serial('id').primaryKey(),
  user_id: integer('user_id').notNull().references(() => usersTable.id, { onDelete: 'cascade' }),
  city_id: integer('city_id').notNull().references(() => citiesTable.id),
  street_address: text('street_address').notNull(),
  landmark: text('landmark'),
  is_default: boolean('is_default').default(false).notNull(),
  created_at: timestamp('created_at').defaultNow().notNull(),
  updated_at: timestamp('updated_at').defaultNow().notNull()
});

// Vendor profiles table
export const vendorProfilesTable = pgTable('vendor_profiles', {
  id: serial('id').primaryKey(),
  user_id: integer('user_id').notNull().references(() => usersTable.id, { onDelete: 'cascade' }).unique(),
  shop_name: text('shop_name').notNull(),
  shop_description: text('shop_description'),
  shop_banner_url: text('shop_banner_url'),
  city_id: integer('city_id').notNull().references(() => citiesTable.id),
  address: text('address').notNull(),
  status: vendorStatusEnum('status').default('pending').notNull(),
  created_at: timestamp('created_at').defaultNow().notNull(),
  updated_at: timestamp('updated_at').defaultNow().notNull()
});

// Categories table
export const categoriesTable = pgTable('categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description'),
  parent_id: integer('parent_id'),
  is_active: boolean('is_active').default(true).notNull(),
  created_at: timestamp('created_at').defaultNow().notNull(),
  updated_at: timestamp('updated_at').defaultNow().notNull()
});

// Products table
export const productsTable = pgTable('products', {
  id: serial('id').primaryKey(),
  vendor_id: integer('vendor_id').notNull().references(() => vendorProfilesTable.id, { onDelete: 'cascade' }),
  category_id: integer('category_id').notNull().references(() => categoriesTable.id),
  name: text('name').notNull(),
  description: text('description'),
  price: numeric('price', { precision: 10, scale: 2 }).notNull(),
  compare_price: numeric('compare_price', { precision: 10, scale: 2 }),
  sku: text('sku'),
  status: productStatusEnum('status').default('draft').notNull(),
  is_featured: boolean('is_featured').default(false).notNull(),
  weight: numeric('weight', { precision: 8, scale: 2 }),
  meta_title: text('meta_title'),
  meta_description: text('meta_description'),
  created_at: timestamp('created_at').defaultNow().notNull(),
  updated_at: timestamp('updated_at').defaultNow().notNull()
});

// Product images table
export const productImagesTable = pgTable('product_images', {
  id: serial('id').primaryKey(),
  product_id: integer('product_id').notNull().references(() => productsTable.id, { onDelete: 'cascade' }),
  cloudinary_url: text('cloudinary_url').notNull(),
  cloudinary_public_id: text('cloudinary_public_id').notNull(),
  alt_text: text('alt_text'),
  display_order: integer('display_order').default(0).notNull(),
  created_at: timestamp('created_at').defaultNow().notNull()
});

// Product variants table
export const productVariantsTable = pgTable('product_variants', {
  id: serial('id').primaryKey(),
  product_id: integer('product_id').notNull().references(() => productsTable.id, { onDelete: 'cascade' }),
  variant_name: text('variant_name').notNull(), // e.g., "Size", "Color"
  variant_value: text('variant_value').notNull(), // e.g., "Large", "Red"
  price_adjustment: numeric('price_adjustment', { precision: 10, scale: 2 }).default('0').notNull(),
  stock_quantity: integer('stock_quantity').default(0).notNull(),
  low_stock_threshold: integer('low_stock_threshold').default(5).notNull(),
  sku: text('sku'),
  is_active: boolean('is_active').default(true).notNull(),
  created_at: timestamp('created_at').defaultNow().notNull(),
  updated_at: timestamp('updated_at').defaultNow().notNull()
});

// Cart items table
export const cartItemsTable = pgTable('cart_items', {
  id: serial('id').primaryKey(),
  user_id: integer('user_id').notNull().references(() => usersTable.id, { onDelete: 'cascade' }),
  product_id: integer('product_id').notNull().references(() => productsTable.id, { onDelete: 'cascade' }),
  variant_id: integer('variant_id').references(() => productVariantsTable.id, { onDelete: 'cascade' }),
  quantity: integer('quantity').default(1).notNull(),
  created_at: timestamp('created_at').defaultNow().notNull(),
  updated_at: timestamp('updated_at').defaultNow().notNull()
});

// Wishlist items table
export const wishlistItemsTable = pgTable('wishlist_items', {
  id: serial('id').primaryKey(),
  user_id: integer('user_id').notNull().references(() => usersTable.id, { onDelete: 'cascade' }),
  product_id: integer('product_id').notNull().references(() => productsTable.id, { onDelete: 'cascade' }),
  created_at: timestamp('created_at').defaultNow().notNull()
});

// Orders table
export const ordersTable = pgTable('orders', {
  id: serial('id').primaryKey(),
  user_id: integer('user_id').notNull().references(() => usersTable.id),
  order_number: text('order_number').notNull().unique(),
  status: orderStatusEnum('status').default('pending').notNull(),
  subtotal: numeric('subtotal', { precision: 10, scale: 2 }).notNull(),
  tax_amount: numeric('tax_amount', { precision: 10, scale: 2 }).default('0').notNull(),
  shipping_amount: numeric('shipping_amount', { precision: 10, scale: 2 }).default('0').notNull(),
  total_amount: numeric('total_amount', { precision: 10, scale: 2 }).notNull(),
  shipping_address_id: integer('shipping_address_id').notNull().references(() => addressesTable.id),
  payment_method: text('payment_method').notNull(),
  payment_status: text('payment_status').default('pending').notNull(),
  notes: text('notes'),
  created_at: timestamp('created_at').defaultNow().notNull(),
  updated_at: timestamp('updated_at').defaultNow().notNull()
});

// Order items table
export const orderItemsTable = pgTable('order_items', {
  id: serial('id').primaryKey(),
  order_id: integer('order_id').notNull().references(() => ordersTable.id, { onDelete: 'cascade' }),
  product_id: integer('product_id').notNull().references(() => productsTable.id),
  variant_id: integer('variant_id').references(() => productVariantsTable.id),
  vendor_id: integer('vendor_id').notNull().references(() => vendorProfilesTable.id),
  quantity: integer('quantity').notNull(),
  unit_price: numeric('unit_price', { precision: 10, scale: 2 }).notNull(),
  total_price: numeric('total_price', { precision: 10, scale: 2 }).notNull(),
  created_at: timestamp('created_at').defaultNow().notNull()
});

// Reviews table
export const reviewsTable = pgTable('reviews', {
  id: serial('id').primaryKey(),
  user_id: integer('user_id').notNull().references(() => usersTable.id, { onDelete: 'cascade' }),
  product_id: integer('product_id').notNull().references(() => productsTable.id, { onDelete: 'cascade' }),
  order_id: integer('order_id').notNull().references(() => ordersTable.id),
  rating: integer('rating').notNull(), // 1-5 stars
  title: text('title'),
  comment: text('comment'),
  is_verified: boolean('is_verified').default(false).notNull(),
  created_at: timestamp('created_at').defaultNow().notNull(),
  updated_at: timestamp('updated_at').defaultNow().notNull()
});

// Relations
export const usersRelations = relations(usersTable, ({ one, many }) => ({
  vendorProfile: one(vendorProfilesTable, {
    fields: [usersTable.id],
    references: [vendorProfilesTable.user_id],
  }),
  addresses: many(addressesTable),
  cartItems: many(cartItemsTable),
  wishlistItems: many(wishlistItemsTable),
  orders: many(ordersTable),
  reviews: many(reviewsTable),
}));

export const citiesRelations = relations(citiesTable, ({ many }) => ({
  addresses: many(addressesTable),
  vendorProfiles: many(vendorProfilesTable),
}));

export const addressesRelations = relations(addressesTable, ({ one, many }) => ({
  user: one(usersTable, {
    fields: [addressesTable.user_id],
    references: [usersTable.id],
  }),
  city: one(citiesTable, {
    fields: [addressesTable.city_id],
    references: [citiesTable.id],
  }),
  orders: many(ordersTable),
}));

export const vendorProfilesRelations = relations(vendorProfilesTable, ({ one, many }) => ({
  user: one(usersTable, {
    fields: [vendorProfilesTable.user_id],
    references: [usersTable.id],
  }),
  city: one(citiesTable, {
    fields: [vendorProfilesTable.city_id],
    references: [citiesTable.id],
  }),
  products: many(productsTable),
  orderItems: many(orderItemsTable),
}));

export const categoriesRelations = relations(categoriesTable, ({ one, many }) => ({
  parent: one(categoriesTable, {
    fields: [categoriesTable.parent_id],
    references: [categoriesTable.id],
    relationName: "CategoryToParent",
  }),
  children: many(categoriesTable, {
    relationName: "CategoryToParent",
  }),
  products: many(productsTable),
}));

export const productsRelations = relations(productsTable, ({ one, many }) => ({
  vendor: one(vendorProfilesTable, {
    fields: [productsTable.vendor_id],
    references: [vendorProfilesTable.id],
  }),
  category: one(categoriesTable, {
    fields: [productsTable.category_id],
    references: [categoriesTable.id],
  }),
  images: many(productImagesTable),
  variants: many(productVariantsTable),
  cartItems: many(cartItemsTable),
  wishlistItems: many(wishlistItemsTable),
  orderItems: many(orderItemsTable),
  reviews: many(reviewsTable),
}));

export const productImagesRelations = relations(productImagesTable, ({ one }) => ({
  product: one(productsTable, {
    fields: [productImagesTable.product_id],
    references: [productsTable.id],
  }),
}));

export const productVariantsRelations = relations(productVariantsTable, ({ one, many }) => ({
  product: one(productsTable, {
    fields: [productVariantsTable.product_id],
    references: [productsTable.id],
  }),
  cartItems: many(cartItemsTable),
  orderItems: many(orderItemsTable),
}));

export const cartItemsRelations = relations(cartItemsTable, ({ one }) => ({
  user: one(usersTable, {
    fields: [cartItemsTable.user_id],
    references: [usersTable.id],
  }),
  product: one(productsTable, {
    fields: [cartItemsTable.product_id],
    references: [productsTable.id],
  }),
  variant: one(productVariantsTable, {
    fields: [cartItemsTable.variant_id],
    references: [productVariantsTable.id],
  }),
}));

export const wishlistItemsRelations = relations(wishlistItemsTable, ({ one }) => ({
  user: one(usersTable, {
    fields: [wishlistItemsTable.user_id],
    references: [usersTable.id],
  }),
  product: one(productsTable, {
    fields: [wishlistItemsTable.product_id],
    references: [productsTable.id],
  }),
}));

export const ordersRelations = relations(ordersTable, ({ one, many }) => ({
  user: one(usersTable, {
    fields: [ordersTable.user_id],
    references: [usersTable.id],
  }),
  shippingAddress: one(addressesTable, {
    fields: [ordersTable.shipping_address_id],
    references: [addressesTable.id],
  }),
  items: many(orderItemsTable),
  reviews: many(reviewsTable),
}));

export const orderItemsRelations = relations(orderItemsTable, ({ one }) => ({
  order: one(ordersTable, {
    fields: [orderItemsTable.order_id],
    references: [ordersTable.id],
  }),
  product: one(productsTable, {
    fields: [orderItemsTable.product_id],
    references: [productsTable.id],
  }),
  variant: one(productVariantsTable, {
    fields: [orderItemsTable.variant_id],
    references: [productVariantsTable.id],
  }),
  vendor: one(vendorProfilesTable, {
    fields: [orderItemsTable.vendor_id],
    references: [vendorProfilesTable.id],
  }),
}));

export const reviewsRelations = relations(reviewsTable, ({ one }) => ({
  user: one(usersTable, {
    fields: [reviewsTable.user_id],
    references: [usersTable.id],
  }),
  product: one(productsTable, {
    fields: [reviewsTable.product_id],
    references: [productsTable.id],
  }),
  order: one(ordersTable, {
    fields: [reviewsTable.order_id],
    references: [ordersTable.id],
  }),
}));

// Export all tables for proper query building
export const tables = {
  users: usersTable,
  cities: citiesTable,
  addresses: addressesTable,
  vendorProfiles: vendorProfilesTable,
  categories: categoriesTable,
  products: productsTable,
  productImages: productImagesTable,
  productVariants: productVariantsTable,
  cartItems: cartItemsTable,
  wishlistItems: wishlistItemsTable,
  orders: ordersTable,
  orderItems: orderItemsTable,
  reviews: reviewsTable,
};