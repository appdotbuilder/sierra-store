import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, citiesTable, categoriesTable, vendorProfilesTable, productsTable, productVariantsTable, cartItemsTable } from '../db/schema';
import { type AddToCartInput, type UpdateCartItemInput } from '../schema';
import { 
  addToCart, 
  getCartItems, 
  updateCartItem, 
  removeFromCart, 
  clearCart, 
  getCartItemCount, 
  getCartTotal 
} from '../handlers/cart';
import { eq } from 'drizzle-orm';

// Test data
const testUser = {
  email: 'testuser@example.com',
  password_hash: 'hashed_password',
  first_name: 'Test',
  last_name: 'User',
  phone: '1234567890',
  role: 'customer' as const
};

const testCity = {
  name: 'Test City'
};

const testVendor = {
  email: 'vendor@example.com',
  password_hash: 'hashed_password',
  first_name: 'Vendor',
  last_name: 'User',
  role: 'vendor' as const
};

const testVendorProfile = {
  shop_name: 'Test Shop',
  shop_description: 'A test shop',
  address: '123 Test St'
};

const testCategory = {
  name: 'Test Category',
  description: 'Test category description',
  is_active: true
};

const testProduct = {
  name: 'Test Product',
  description: 'A test product',
  price: '29.99',
  status: 'published' as const
};

const testVariant = {
  variant_name: 'Size',
  variant_value: 'Large',
  price_adjustment: '5.00',
  stock_quantity: 50
};

describe('Cart Handlers', () => {
  let userId: number;
  let vendorId: number;
  let cityId: number;
  let categoryId: number;
  let productId: number;
  let variantId: number;

  beforeEach(async () => {
    await createDB();

    // Create city
    const cityResult = await db.insert(citiesTable)
      .values(testCity)
      .returning()
      .execute();
    cityId = cityResult[0].id;

    // Create user
    const userResult = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();
    userId = userResult[0].id;

    // Create vendor user
    const vendorUserResult = await db.insert(usersTable)
      .values(testVendor)
      .returning()
      .execute();
    const vendorUserId = vendorUserResult[0].id;

    // Create vendor profile
    const vendorProfileResult = await db.insert(vendorProfilesTable)
      .values({
        user_id: vendorUserId,
        city_id: cityId,
        ...testVendorProfile
      })
      .returning()
      .execute();
    vendorId = vendorProfileResult[0].id;

    // Create category
    const categoryResult = await db.insert(categoriesTable)
      .values(testCategory)
      .returning()
      .execute();
    categoryId = categoryResult[0].id;

    // Create product
    const productResult = await db.insert(productsTable)
      .values({
        vendor_id: vendorId,
        category_id: categoryId,
        ...testProduct
      })
      .returning()
      .execute();
    productId = productResult[0].id;

    // Create product variant
    const variantResult = await db.insert(productVariantsTable)
      .values({
        product_id: productId,
        ...testVariant
      })
      .returning()
      .execute();
    variantId = variantResult[0].id;
  });

  afterEach(resetDB);

  describe('addToCart', () => {
    it('should add a new item to cart', async () => {
      const input: AddToCartInput = {
        product_id: productId,
        quantity: 2
      };

      const result = await addToCart(userId, input);

      expect(result.user_id).toEqual(userId);
      expect(result.product_id).toEqual(productId);
      expect(result.variant_id).toBeNull();
      expect(result.quantity).toEqual(2);
      expect(result.id).toBeDefined();
      expect(result.created_at).toBeInstanceOf(Date);
    });

    it('should add item with variant to cart', async () => {
      const input: AddToCartInput = {
        product_id: productId,
        variant_id: variantId,
        quantity: 1
      };

      const result = await addToCart(userId, input);

      expect(result.user_id).toEqual(userId);
      expect(result.product_id).toEqual(productId);
      expect(result.variant_id).toEqual(variantId);
      expect(result.quantity).toEqual(1);
    });

    it('should update quantity if item already exists in cart', async () => {
      const input: AddToCartInput = {
        product_id: productId,
        quantity: 2
      };

      // Add first item
      await addToCart(userId, input);

      // Add same item again
      const result = await addToCart(userId, input);

      expect(result.quantity).toEqual(4); // 2 + 2
      expect(result.updated_at).toBeInstanceOf(Date);
    });

    it('should throw error if product does not exist', async () => {
      const input: AddToCartInput = {
        product_id: 9999,
        quantity: 1
      };

      await expect(addToCart(userId, input)).rejects.toThrow(/product not found/i);
    });

    it('should throw error if variant does not exist', async () => {
      const input: AddToCartInput = {
        product_id: productId,
        variant_id: 9999,
        quantity: 1
      };

      await expect(addToCart(userId, input)).rejects.toThrow(/variant not found/i);
    });

    it('should save item to database', async () => {
      const input: AddToCartInput = {
        product_id: productId,
        quantity: 3
      };

      const result = await addToCart(userId, input);

      const cartItems = await db.select()
        .from(cartItemsTable)
        .where(eq(cartItemsTable.id, result.id))
        .execute();

      expect(cartItems).toHaveLength(1);
      expect(cartItems[0].quantity).toEqual(3);
    });
  });

  describe('getCartItems', () => {
    it('should return empty array for user with no cart items', async () => {
      const result = await getCartItems(userId);
      expect(result).toEqual([]);
    });

    it('should return user cart items', async () => {
      // Add items to cart
      await addToCart(userId, { product_id: productId, quantity: 2 });
      await addToCart(userId, { product_id: productId, variant_id: variantId, quantity: 1 });

      const result = await getCartItems(userId);

      expect(result).toHaveLength(2);
      expect(result[0].user_id).toEqual(userId);
      expect(result[1].user_id).toEqual(userId);
    });

    it('should only return items for specified user', async () => {
      // Create another user
      const anotherUser = await db.insert(usersTable)
        .values({
          ...testUser,
          email: 'another@example.com'
        })
        .returning()
        .execute();

      // Add items to both users' carts
      await addToCart(userId, { product_id: productId, quantity: 1 });
      await addToCart(anotherUser[0].id, { product_id: productId, quantity: 2 });

      const result = await getCartItems(userId);

      expect(result).toHaveLength(1);
      expect(result[0].user_id).toEqual(userId);
      expect(result[0].quantity).toEqual(1);
    });
  });

  describe('updateCartItem', () => {
    it('should update cart item quantity', async () => {
      const cartItem = await addToCart(userId, { product_id: productId, quantity: 2 });

      const input: UpdateCartItemInput = {
        cart_item_id: cartItem.id,
        quantity: 5
      };

      const result = await updateCartItem(userId, input);

      expect(result.id).toEqual(cartItem.id);
      expect(result.quantity).toEqual(5);
      expect(result.updated_at).toBeInstanceOf(Date);
    });

    it('should throw error if cart item does not exist', async () => {
      const input: UpdateCartItemInput = {
        cart_item_id: 9999,
        quantity: 1
      };

      await expect(updateCartItem(userId, input)).rejects.toThrow(/cart item not found/i);
    });

    it('should throw error if cart item does not belong to user', async () => {
      // Create another user
      const anotherUser = await db.insert(usersTable)
        .values({
          ...testUser,
          email: 'another@example.com'
        })
        .returning()
        .execute();

      const cartItem = await addToCart(anotherUser[0].id, { product_id: productId, quantity: 1 });

      const input: UpdateCartItemInput = {
        cart_item_id: cartItem.id,
        quantity: 3
      };

      await expect(updateCartItem(userId, input)).rejects.toThrow(/cart item not found/i);
    });
  });

  describe('removeFromCart', () => {
    it('should remove cart item', async () => {
      const cartItem = await addToCart(userId, { product_id: productId, quantity: 2 });

      const result = await removeFromCart(userId, cartItem.id);

      expect(result).toBe(true);

      // Verify item is removed
      const cartItems = await getCartItems(userId);
      expect(cartItems).toHaveLength(0);
    });

    it('should throw error if cart item does not exist', async () => {
      await expect(removeFromCart(userId, 9999)).rejects.toThrow(/cart item not found/i);
    });

    it('should throw error if cart item does not belong to user', async () => {
      // Create another user
      const anotherUser = await db.insert(usersTable)
        .values({
          ...testUser,
          email: 'another@example.com'
        })
        .returning()
        .execute();

      const cartItem = await addToCart(anotherUser[0].id, { product_id: productId, quantity: 1 });

      await expect(removeFromCart(userId, cartItem.id)).rejects.toThrow(/cart item not found/i);
    });
  });

  describe('clearCart', () => {
    it('should clear all cart items for user', async () => {
      // Add multiple items
      await addToCart(userId, { product_id: productId, quantity: 2 });
      await addToCart(userId, { product_id: productId, variant_id: variantId, quantity: 1 });

      const result = await clearCart(userId);

      expect(result).toBe(true);

      // Verify cart is empty
      const cartItems = await getCartItems(userId);
      expect(cartItems).toHaveLength(0);
    });

    it('should only clear items for specified user', async () => {
      // Create another user
      const anotherUser = await db.insert(usersTable)
        .values({
          ...testUser,
          email: 'another@example.com'
        })
        .returning()
        .execute();

      // Add items to both users' carts
      await addToCart(userId, { product_id: productId, quantity: 1 });
      await addToCart(anotherUser[0].id, { product_id: productId, quantity: 2 });

      await clearCart(userId);

      // Verify only first user's cart is cleared
      const userCartItems = await getCartItems(userId);
      const anotherUserCartItems = await getCartItems(anotherUser[0].id);

      expect(userCartItems).toHaveLength(0);
      expect(anotherUserCartItems).toHaveLength(1);
    });
  });

  describe('getCartItemCount', () => {
    it('should return 0 for empty cart', async () => {
      const result = await getCartItemCount(userId);
      expect(result).toEqual(0);
    });

    it('should return total quantity of all items', async () => {
      await addToCart(userId, { product_id: productId, quantity: 2 });
      await addToCart(userId, { product_id: productId, variant_id: variantId, quantity: 3 });

      const result = await getCartItemCount(userId);
      expect(result).toEqual(5); // 2 + 3
    });
  });

  describe('getCartTotal', () => {
    it('should return zero totals for empty cart', async () => {
      const result = await getCartTotal(userId);

      expect(result.subtotal).toEqual(0);
      expect(result.itemCount).toEqual(0);
    });

    it('should calculate cart totals correctly', async () => {
      // Add product without variant (price: 29.99, quantity: 2)
      await addToCart(userId, { product_id: productId, quantity: 2 });

      // Add product with variant (price: 29.99 + 5.00 adjustment, quantity: 1)
      await addToCart(userId, { product_id: productId, variant_id: variantId, quantity: 1 });

      const result = await getCartTotal(userId);

      expect(result.subtotal).toEqual(94.97); // (29.99 * 2) + (34.99 * 1)
      expect(result.itemCount).toEqual(3); // 2 + 1
    });

    it('should handle products with no price adjustment', async () => {
      await addToCart(userId, { product_id: productId, quantity: 1 });

      const result = await getCartTotal(userId);

      expect(result.subtotal).toEqual(29.99);
      expect(result.itemCount).toEqual(1);
    });
  });
});