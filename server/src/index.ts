import { initTRPC } from '@trpc/server';
import { createHTTPServer } from '@trpc/server/adapters/standalone';
import 'dotenv/config';
import cors from 'cors';
import superjson from 'superjson';
import { z } from 'zod';

// Import schema types
import {
  registerUserInputSchema,
  loginInputSchema,
  updateUserInputSchema,
  createCityInputSchema,
  createAddressInputSchema,
  createVendorProfileInputSchema,
  updateVendorProfileInputSchema,
  createCategoryInputSchema,
  createProductInputSchema,
  updateProductInputSchema,
  productFilterInputSchema,
  createProductImageInputSchema,
  createProductVariantInputSchema,
  addToCartInputSchema,
  updateCartItemInputSchema,
  addToWishlistInputSchema,
  createOrderInputSchema,
  updateOrderStatusInputSchema,
  createReviewInputSchema,
  analyticsFilterInputSchema
} from './schema';

// Import handlers
import { registerUser, loginUser, verifyToken } from './handlers/auth';
import { getUserProfile, updateUserProfile, getAllUsers, toggleUserStatus } from './handlers/users';
import { getCities, createCity, getCityById } from './handlers/cities';
import { getUserAddresses, createAddress, updateAddress, deleteAddress, setDefaultAddress } from './handlers/addresses';
import { createVendorProfile, getVendorProfile, getVendorProfileById, updateVendorProfile, getAllVendors, updateVendorStatus, getVendorsByCity } from './handlers/vendors';
import { getCategories, getCategoryById, createCategory, updateCategory, getSubcategories, toggleCategoryStatus } from './handlers/categories';
import { createProduct, getProductById, getProducts, getVendorProducts, updateProduct, deleteProduct, getFeaturedProducts, searchProducts, getProductsByCategory, updateProductStatus } from './handlers/products';
import { addProductImage, getProductImages, updateProductImage, deleteProductImage, reorderProductImages } from './handlers/product_images';
import { createProductVariant, getProductVariants, getProductVariantById, updateProductVariant, deleteProductVariant, updateVariantStock, getLowStockVariants } from './handlers/product_variants';
import { addToCart, getCartItems, updateCartItem, removeFromCart, clearCart, getCartItemCount, getCartTotal } from './handlers/cart';
import { addToWishlist, getWishlist, removeFromWishlist, isInWishlist, clearWishlist, getWishlistItemCount } from './handlers/wishlist';
import { createOrder, getOrderById, getUserOrders, getVendorOrders, updateOrderStatus, getOrderItems, cancelOrder, getAllOrders } from './handlers/orders';
import { createReview, getProductReviews, getUserReviews, updateReview, deleteReview, getReviewById, moderateReview } from './handlers/reviews';
import { getSalesAnalytics, getVendorAnalytics, getMonthlySales, getTopSellingProducts, getCustomerAnalytics, getProductAnalytics, getOrderStatusAnalytics } from './handlers/analytics';

const t = initTRPC.create({
  transformer: superjson,
});

const publicProcedure = t.procedure;
const router = t.router;

const appRouter = router({
  // Health check
  healthcheck: publicProcedure.query(() => {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }),

  // Authentication routes
  auth: router({
    register: publicProcedure
      .input(registerUserInputSchema)
      .mutation(({ input }) => registerUser(input)),
    login: publicProcedure
      .input(loginInputSchema)
      .mutation(({ input }) => loginUser(input)),
    verify: publicProcedure
      .input(z.object({ token: z.string() }))
      .query(({ input }) => verifyToken(input.token))
  }),

  // User management routes
  users: router({
    profile: publicProcedure
      .input(z.object({ userId: z.number() }))
      .query(({ input }) => getUserProfile(input.userId)),
    updateProfile: publicProcedure
      .input(updateUserInputSchema.extend({ userId: z.number() }))
      .mutation(({ input }) => updateUserProfile(input.userId, input)),
    getAll: publicProcedure
      .query(() => getAllUsers()),
    toggleStatus: publicProcedure
      .input(z.object({ userId: z.number(), isActive: z.boolean() }))
      .mutation(({ input }) => toggleUserStatus(input.userId, input.isActive))
  }),

  // Cities routes
  cities: router({
    getAll: publicProcedure
      .query(() => getCities()),
    getById: publicProcedure
      .input(z.object({ cityId: z.number() }))
      .query(({ input }) => getCityById(input.cityId)),
    create: publicProcedure
      .input(createCityInputSchema)
      .mutation(({ input }) => createCity(input))
  }),

  // Addresses routes
  addresses: router({
    getUserAddresses: publicProcedure
      .input(z.object({ userId: z.number() }))
      .query(({ input }) => getUserAddresses(input.userId)),
    create: publicProcedure
      .input(createAddressInputSchema.extend({ userId: z.number() }))
      .mutation(({ input }) => createAddress(input.userId, input)),
    update: publicProcedure
      .input(createAddressInputSchema.partial().extend({ userId: z.number(), addressId: z.number() }))
      .mutation(({ input }) => updateAddress(input.userId, input.addressId, input)),
    delete: publicProcedure
      .input(z.object({ userId: z.number(), addressId: z.number() }))
      .mutation(({ input }) => deleteAddress(input.userId, input.addressId)),
    setDefault: publicProcedure
      .input(z.object({ userId: z.number(), addressId: z.number() }))
      .mutation(({ input }) => setDefaultAddress(input.userId, input.addressId))
  }),

  // Vendor routes
  vendors: router({
    createProfile: publicProcedure
      .input(createVendorProfileInputSchema.extend({ userId: z.number() }))
      .mutation(({ input }) => createVendorProfile(input.userId, input)),
    getProfile: publicProcedure
      .input(z.object({ userId: z.number() }))
      .query(({ input }) => getVendorProfile(input.userId)),
    getById: publicProcedure
      .input(z.object({ vendorId: z.number() }))
      .query(({ input }) => getVendorProfileById(input.vendorId)),
    updateProfile: publicProcedure
      .input(updateVendorProfileInputSchema.extend({ userId: z.number() }))
      .mutation(({ input }) => updateVendorProfile(input.userId, input)),
    getAll: publicProcedure
      .query(() => getAllVendors()),
    updateStatus: publicProcedure
      .input(z.object({ vendorId: z.number(), status: z.enum(['pending', 'verified', 'suspended']) }))
      .mutation(({ input }) => updateVendorStatus(input.vendorId, input.status)),
    getByCity: publicProcedure
      .input(z.object({ cityId: z.number() }))
      .query(({ input }) => getVendorsByCity(input.cityId))
  }),

  // Categories routes
  categories: router({
    getAll: publicProcedure
      .query(() => getCategories()),
    getById: publicProcedure
      .input(z.object({ categoryId: z.number() }))
      .query(({ input }) => getCategoryById(input.categoryId)),
    create: publicProcedure
      .input(createCategoryInputSchema)
      .mutation(({ input }) => createCategory(input)),
    update: publicProcedure
      .input(createCategoryInputSchema.partial().extend({ categoryId: z.number() }))
      .mutation(({ input }) => updateCategory(input.categoryId, input)),
    getSubcategories: publicProcedure
      .input(z.object({ parentId: z.number() }))
      .query(({ input }) => getSubcategories(input.parentId)),
    toggleStatus: publicProcedure
      .input(z.object({ categoryId: z.number(), isActive: z.boolean() }))
      .mutation(({ input }) => toggleCategoryStatus(input.categoryId, input.isActive))
  }),

  // Products routes
  products: router({
    create: publicProcedure
      .input(createProductInputSchema.extend({ vendorId: z.number() }))
      .mutation(({ input }) => createProduct(input.vendorId, input)),
    getById: publicProcedure
      .input(z.object({ productId: z.number() }))
      .query(({ input }) => getProductById(input.productId)),
    getAll: publicProcedure
      .input(productFilterInputSchema)
      .query(({ input }) => getProducts(input)),
    getVendorProducts: publicProcedure
      .input(z.object({ vendorId: z.number() }))
      .query(({ input }) => getVendorProducts(input.vendorId)),
    update: publicProcedure
      .input(updateProductInputSchema.extend({ vendorId: z.number() }))
      .mutation(({ input }) => updateProduct(input.vendorId, input)),
    delete: publicProcedure
      .input(z.object({ vendorId: z.number(), productId: z.number() }))
      .mutation(({ input }) => deleteProduct(input.vendorId, input.productId)),
    getFeatured: publicProcedure
      .input(z.object({ limit: z.number().optional() }))
      .query(({ input }) => getFeaturedProducts(input.limit)),
    search: publicProcedure
      .input(z.object({ query: z.string(), filters: productFilterInputSchema.partial().optional() }))
      .query(({ input }) => searchProducts(input.query, input.filters)),
    getByCategory: publicProcedure
      .input(z.object({ categoryId: z.number(), filters: productFilterInputSchema.partial().optional() }))
      .query(({ input }) => getProductsByCategory(input.categoryId, input.filters)),
    updateStatus: publicProcedure
      .input(z.object({ productId: z.number(), status: z.enum(['draft', 'published', 'out_of_stock', 'discontinued']), isAdmin: z.boolean().optional() }))
      .mutation(({ input }) => updateProductStatus(input.productId, input.status, input.isAdmin))
  }),

  // Product images routes
  productImages: router({
    add: publicProcedure
      .input(createProductImageInputSchema.extend({ vendorId: z.number() }))
      .mutation(({ input }) => addProductImage(input.vendorId, input)),
    getByProduct: publicProcedure
      .input(z.object({ productId: z.number() }))
      .query(({ input }) => getProductImages(input.productId)),
    update: publicProcedure
      .input(z.object({ vendorId: z.number(), imageId: z.number(), alt_text: z.string().optional(), display_order: z.number().optional() }))
      .mutation(({ input }) => updateProductImage(input.vendorId, input.imageId, { alt_text: input.alt_text, display_order: input.display_order })),
    delete: publicProcedure
      .input(z.object({ vendorId: z.number(), imageId: z.number() }))
      .mutation(({ input }) => deleteProductImage(input.vendorId, input.imageId)),
    reorder: publicProcedure
      .input(z.object({ vendorId: z.number(), productId: z.number(), imageOrders: z.array(z.object({ id: z.number(), display_order: z.number() })) }))
      .mutation(({ input }) => reorderProductImages(input.vendorId, input.productId, input.imageOrders))
  }),

  // Product variants routes
  productVariants: router({
    create: publicProcedure
      .input(createProductVariantInputSchema.extend({ vendorId: z.number() }))
      .mutation(({ input }) => createProductVariant(input.vendorId, input)),
    getByProduct: publicProcedure
      .input(z.object({ productId: z.number() }))
      .query(({ input }) => getProductVariants(input.productId)),
    getById: publicProcedure
      .input(z.object({ variantId: z.number() }))
      .query(({ input }) => getProductVariantById(input.variantId)),
    update: publicProcedure
      .input(createProductVariantInputSchema.partial().extend({ vendorId: z.number(), variantId: z.number() }))
      .mutation(({ input }) => updateProductVariant(input.vendorId, input.variantId, input)),
    delete: publicProcedure
      .input(z.object({ vendorId: z.number(), variantId: z.number() }))
      .mutation(({ input }) => deleteProductVariant(input.vendorId, input.variantId)),
    updateStock: publicProcedure
      .input(z.object({ vendorId: z.number(), variantId: z.number(), stockQuantity: z.number() }))
      .mutation(({ input }) => updateVariantStock(input.vendorId, input.variantId, input.stockQuantity)),
    getLowStock: publicProcedure
      .input(z.object({ vendorId: z.number() }))
      .query(({ input }) => getLowStockVariants(input.vendorId))
  }),

  // Cart routes
  cart: router({
    add: publicProcedure
      .input(addToCartInputSchema.extend({ userId: z.number() }))
      .mutation(({ input }) => addToCart(input.userId, input)),
    getItems: publicProcedure
      .input(z.object({ userId: z.number() }))
      .query(({ input }) => getCartItems(input.userId)),
    updateItem: publicProcedure
      .input(updateCartItemInputSchema.extend({ userId: z.number() }))
      .mutation(({ input }) => updateCartItem(input.userId, input)),
    removeItem: publicProcedure
      .input(z.object({ userId: z.number(), cartItemId: z.number() }))
      .mutation(({ input }) => removeFromCart(input.userId, input.cartItemId)),
    clear: publicProcedure
      .input(z.object({ userId: z.number() }))
      .mutation(({ input }) => clearCart(input.userId)),
    getCount: publicProcedure
      .input(z.object({ userId: z.number() }))
      .query(({ input }) => getCartItemCount(input.userId)),
    getTotal: publicProcedure
      .input(z.object({ userId: z.number() }))
      .query(({ input }) => getCartTotal(input.userId))
  }),

  // Wishlist routes
  wishlist: router({
    add: publicProcedure
      .input(addToWishlistInputSchema.extend({ userId: z.number() }))
      .mutation(({ input }) => addToWishlist(input.userId, input)),
    getItems: publicProcedure
      .input(z.object({ userId: z.number() }))
      .query(({ input }) => getWishlist(input.userId)),
    remove: publicProcedure
      .input(z.object({ userId: z.number(), productId: z.number() }))
      .mutation(({ input }) => removeFromWishlist(input.userId, input.productId)),
    check: publicProcedure
      .input(z.object({ userId: z.number(), productId: z.number() }))
      .query(({ input }) => isInWishlist(input.userId, input.productId)),
    clear: publicProcedure
      .input(z.object({ userId: z.number() }))
      .mutation(({ input }) => clearWishlist(input.userId)),
    getCount: publicProcedure
      .input(z.object({ userId: z.number() }))
      .query(({ input }) => getWishlistItemCount(input.userId))
  }),

  // Orders routes
  orders: router({
    create: publicProcedure
      .input(createOrderInputSchema.extend({ userId: z.number() }))
      .mutation(({ input }) => createOrder(input.userId, input)),
    getById: publicProcedure
      .input(z.object({ orderId: z.number(), userId: z.number().optional() }))
      .query(({ input }) => getOrderById(input.orderId, input.userId)),
    getUserOrders: publicProcedure
      .input(z.object({ userId: z.number(), page: z.number().default(1), limit: z.number().default(20) }))
      .query(({ input }) => getUserOrders(input.userId, input.page, input.limit)),
    getVendorOrders: publicProcedure
      .input(z.object({ vendorId: z.number(), page: z.number().default(1), limit: z.number().default(20) }))
      .query(({ input }) => getVendorOrders(input.vendorId, input.page, input.limit)),
    updateStatus: publicProcedure
      .input(updateOrderStatusInputSchema.extend({ userId: z.number().optional(), isAdmin: z.boolean().default(false) }))
      .mutation(({ input }) => updateOrderStatus(input, input.userId, input.isAdmin)),
    getItems: publicProcedure
      .input(z.object({ orderId: z.number(), userId: z.number().optional() }))
      .query(({ input }) => getOrderItems(input.orderId, input.userId)),
    cancel: publicProcedure
      .input(z.object({ orderId: z.number(), userId: z.number() }))
      .mutation(({ input }) => cancelOrder(input.orderId, input.userId)),
    getAll: publicProcedure
      .input(z.object({ page: z.number().default(1), limit: z.number().default(20) }))
      .query(({ input }) => getAllOrders(input.page, input.limit))
  }),

  // Reviews routes
  reviews: router({
    create: publicProcedure
      .input(createReviewInputSchema.extend({ userId: z.number() }))
      .mutation(({ input }) => createReview(input.userId, input)),
    getByProduct: publicProcedure
      .input(z.object({ productId: z.number(), page: z.number().default(1), limit: z.number().default(10) }))
      .query(({ input }) => getProductReviews(input.productId, input.page, input.limit)),
    getUserReviews: publicProcedure
      .input(z.object({ userId: z.number() }))
      .query(({ input }) => getUserReviews(input.userId)),
    update: publicProcedure
      .input(createReviewInputSchema.partial().extend({ userId: z.number(), reviewId: z.number() }))
      .mutation(({ input }) => updateReview(input.userId, input.reviewId, input)),
    delete: publicProcedure
      .input(z.object({ userId: z.number(), reviewId: z.number() }))
      .mutation(({ input }) => deleteReview(input.userId, input.reviewId)),
    getById: publicProcedure
      .input(z.object({ reviewId: z.number() }))
      .query(({ input }) => getReviewById(input.reviewId)),
    moderate: publicProcedure
      .input(z.object({ reviewId: z.number(), isVerified: z.boolean() }))
      .mutation(({ input }) => moderateReview(input.reviewId, input.isVerified))
  }),

  // Analytics routes
  analytics: router({
    getSales: publicProcedure
      .input(analyticsFilterInputSchema)
      .query(({ input }) => getSalesAnalytics(input)),
    getVendorSales: publicProcedure
      .input(analyticsFilterInputSchema.extend({ vendorId: z.number() }))
      .query(({ input }) => getVendorAnalytics(input.vendorId, input)),
    getMonthlySales: publicProcedure
      .input(z.object({ vendorId: z.number().optional() }))
      .query(({ input }) => getMonthlySales(input.vendorId)),
    getTopProducts: publicProcedure
      .input(z.object({ vendorId: z.number().optional(), limit: z.number().default(10) }))
      .query(({ input }) => getTopSellingProducts(input.vendorId, input.limit)),
    getCustomers: publicProcedure
      .query(() => getCustomerAnalytics()),
    getProducts: publicProcedure
      .input(z.object({ vendorId: z.number().optional() }))
      .query(({ input }) => getProductAnalytics(input.vendorId)),
    getOrderStatus: publicProcedure
      .input(z.object({ vendorId: z.number().optional() }))
      .query(({ input }) => getOrderStatusAnalytics(input.vendorId))
  })
});

export type AppRouter = typeof appRouter;

async function start() {
  const port = process.env['SERVER_PORT'] || 2022;
  const server = createHTTPServer({
    middleware: (req, res, next) => {
      cors()(req, res, next);
    },
    router: appRouter,
    createContext() {
      return {};
    },
  });
  server.listen(port);
  console.log(`Sierra Store tRPC server listening at port: ${port}`);
}

start();