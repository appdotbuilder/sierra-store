import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, productsTable, categoriesTable, vendorProfilesTable, citiesTable, wishlistItemsTable } from '../db/schema';
import { type AddToWishlistInput } from '../schema';
import { 
  addToWishlist, 
  getWishlist, 
  removeFromWishlist, 
  isInWishlist, 
  clearWishlist, 
  getWishlistItemCount 
} from '../handlers/wishlist';
import { eq } from 'drizzle-orm';

describe('Wishlist Handlers', () => {
  let testUserId: number;
  let testProductId: number;
  let testVendorId: number;
  let testCategoryId: number;
  let testCityId: number;

  beforeEach(async () => {
    await createDB();

    // Create a test city
    const cityResult = await db.insert(citiesTable)
      .values({ name: 'Test City' })
      .returning()
      .execute();
    testCityId = cityResult[0].id;

    // Create a test user
    const userResult = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        password_hash: 'hashed_password',
        first_name: 'Test',
        last_name: 'User',
        role: 'vendor'
      })
      .returning()
      .execute();
    testUserId = userResult[0].id;

    // Create a vendor profile
    const vendorResult = await db.insert(vendorProfilesTable)
      .values({
        user_id: testUserId,
        shop_name: 'Test Shop',
        city_id: testCityId,
        address: 'Test Address'
      })
      .returning()
      .execute();
    testVendorId = vendorResult[0].id;

    // Create a test category
    const categoryResult = await db.insert(categoriesTable)
      .values({ name: 'Test Category' })
      .returning()
      .execute();
    testCategoryId = categoryResult[0].id;

    // Create a test product
    const productResult = await db.insert(productsTable)
      .values({
        vendor_id: testVendorId,
        category_id: testCategoryId,
        name: 'Test Product',
        price: '19.99'
      })
      .returning()
      .execute();
    testProductId = productResult[0].id;
  });

  afterEach(resetDB);

  describe('addToWishlist', () => {
    it('should add a product to wishlist', async () => {
      const input: AddToWishlistInput = {
        product_id: testProductId
      };

      const result = await addToWishlist(testUserId, input);

      expect(result.user_id).toEqual(testUserId);
      expect(result.product_id).toEqual(testProductId);
      expect(result.id).toBeDefined();
      expect(result.created_at).toBeInstanceOf(Date);

      // Verify in database
      const wishlistItems = await db.select()
        .from(wishlistItemsTable)
        .where(eq(wishlistItemsTable.id, result.id))
        .execute();

      expect(wishlistItems).toHaveLength(1);
      expect(wishlistItems[0].user_id).toEqual(testUserId);
      expect(wishlistItems[0].product_id).toEqual(testProductId);
    });

    it('should throw error for non-existent user', async () => {
      const input: AddToWishlistInput = {
        product_id: testProductId
      };

      expect(addToWishlist(999, input)).rejects.toThrow(/user not found/i);
    });

    it('should throw error for non-existent product', async () => {
      const input: AddToWishlistInput = {
        product_id: 999
      };

      expect(addToWishlist(testUserId, input)).rejects.toThrow(/product not found/i);
    });

    it('should throw error when adding duplicate product', async () => {
      const input: AddToWishlistInput = {
        product_id: testProductId
      };

      // Add product first time
      await addToWishlist(testUserId, input);

      // Try to add same product again
      expect(addToWishlist(testUserId, input)).rejects.toThrow(/already in wishlist/i);
    });
  });

  describe('getWishlist', () => {
    it('should return empty array for user with no wishlist items', async () => {
      const result = await getWishlist(testUserId);

      expect(result).toEqual([]);
    });

    it('should return wishlist items for user', async () => {
      // Add item to wishlist first
      const input: AddToWishlistInput = {
        product_id: testProductId
      };
      await addToWishlist(testUserId, input);

      const result = await getWishlist(testUserId);

      expect(result).toHaveLength(1);
      expect(result[0].user_id).toEqual(testUserId);
      expect(result[0].product_id).toEqual(testProductId);
      expect(result[0].created_at).toBeInstanceOf(Date);
    });

    it('should throw error for non-existent user', async () => {
      expect(getWishlist(999)).rejects.toThrow(/user not found/i);
    });

    it('should return multiple wishlist items in correct order', async () => {
      // Create second product
      const secondProductResult = await db.insert(productsTable)
        .values({
          vendor_id: testVendorId,
          category_id: testCategoryId,
          name: 'Second Product',
          price: '29.99'
        })
        .returning()
        .execute();

      // Add both products to wishlist
      await addToWishlist(testUserId, { product_id: testProductId });
      await addToWishlist(testUserId, { product_id: secondProductResult[0].id });

      const result = await getWishlist(testUserId);

      expect(result).toHaveLength(2);
      expect(result[0].product_id).toEqual(testProductId);
      expect(result[1].product_id).toEqual(secondProductResult[0].id);
    });
  });

  describe('removeFromWishlist', () => {
    it('should remove item from wishlist', async () => {
      // Add item first
      const input: AddToWishlistInput = {
        product_id: testProductId
      };
      await addToWishlist(testUserId, input);

      const result = await removeFromWishlist(testUserId, testProductId);

      expect(result).toBe(true);

      // Verify removal
      const wishlistItems = await db.select()
        .from(wishlistItemsTable)
        .where(
          eq(wishlistItemsTable.user_id, testUserId)
        )
        .execute();

      expect(wishlistItems).toHaveLength(0);
    });

    it('should return false when removing non-existent item', async () => {
      const result = await removeFromWishlist(testUserId, testProductId);

      expect(result).toBe(false);
    });

    it('should throw error for non-existent user', async () => {
      expect(removeFromWishlist(999, testProductId)).rejects.toThrow(/user not found/i);
    });
  });

  describe('isInWishlist', () => {
    it('should return true when product is in wishlist', async () => {
      // Add item first
      const input: AddToWishlistInput = {
        product_id: testProductId
      };
      await addToWishlist(testUserId, input);

      const result = await isInWishlist(testUserId, testProductId);

      expect(result).toBe(true);
    });

    it('should return false when product is not in wishlist', async () => {
      const result = await isInWishlist(testUserId, testProductId);

      expect(result).toBe(false);
    });

    it('should throw error for non-existent user', async () => {
      expect(isInWishlist(999, testProductId)).rejects.toThrow(/user not found/i);
    });
  });

  describe('clearWishlist', () => {
    it('should clear all items from wishlist', async () => {
      // Add items first
      await addToWishlist(testUserId, { product_id: testProductId });

      // Create second product and add it
      const secondProductResult = await db.insert(productsTable)
        .values({
          vendor_id: testVendorId,
          category_id: testCategoryId,
          name: 'Second Product',
          price: '29.99'
        })
        .returning()
        .execute();
      await addToWishlist(testUserId, { product_id: secondProductResult[0].id });

      const result = await clearWishlist(testUserId);

      expect(result).toBe(true);

      // Verify all items are cleared
      const wishlistItems = await db.select()
        .from(wishlistItemsTable)
        .where(eq(wishlistItemsTable.user_id, testUserId))
        .execute();

      expect(wishlistItems).toHaveLength(0);
    });

    it('should return true when clearing empty wishlist', async () => {
      const result = await clearWishlist(testUserId);

      expect(result).toBe(true);
    });

    it('should throw error for non-existent user', async () => {
      expect(clearWishlist(999)).rejects.toThrow(/user not found/i);
    });
  });

  describe('getWishlistItemCount', () => {
    it('should return 0 for empty wishlist', async () => {
      const result = await getWishlistItemCount(testUserId);

      expect(result).toEqual(0);
    });

    it('should return correct count of wishlist items', async () => {
      // Add first item
      await addToWishlist(testUserId, { product_id: testProductId });

      let result = await getWishlistItemCount(testUserId);
      expect(result).toEqual(1);

      // Add second item
      const secondProductResult = await db.insert(productsTable)
        .values({
          vendor_id: testVendorId,
          category_id: testCategoryId,
          name: 'Second Product',
          price: '29.99'
        })
        .returning()
        .execute();
      await addToWishlist(testUserId, { product_id: secondProductResult[0].id });

      result = await getWishlistItemCount(testUserId);
      expect(result).toEqual(2);

      // Remove one item
      await removeFromWishlist(testUserId, testProductId);

      result = await getWishlistItemCount(testUserId);
      expect(result).toEqual(1);
    });

    it('should throw error for non-existent user', async () => {
      expect(getWishlistItemCount(999)).rejects.toThrow(/user not found/i);
    });
  });
});