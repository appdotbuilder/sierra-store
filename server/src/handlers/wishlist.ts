import { db } from '../db';
import { wishlistItemsTable, productsTable, usersTable } from '../db/schema';
import { type WishlistItem, type AddToWishlistInput } from '../schema';
import { eq, and, count } from 'drizzle-orm';

// Add item to wishlist
export async function addToWishlist(userId: number, input: AddToWishlistInput): Promise<WishlistItem> {
  try {
    // Check if user exists
    const userExists = await db.select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .execute();

    if (userExists.length === 0) {
      throw new Error('User not found');
    }

    // Check if product exists
    const productExists = await db.select({ id: productsTable.id })
      .from(productsTable)
      .where(eq(productsTable.id, input.product_id))
      .execute();

    if (productExists.length === 0) {
      throw new Error('Product not found');
    }

    // Check if item is already in wishlist
    const existingItem = await db.select()
      .from(wishlistItemsTable)
      .where(
        and(
          eq(wishlistItemsTable.user_id, userId),
          eq(wishlistItemsTable.product_id, input.product_id)
        )
      )
      .execute();

    if (existingItem.length > 0) {
      throw new Error('Product is already in wishlist');
    }

    // Add item to wishlist
    const result = await db.insert(wishlistItemsTable)
      .values({
        user_id: userId,
        product_id: input.product_id
      })
      .returning()
      .execute();

    return result[0];
  } catch (error) {
    console.error('Add to wishlist failed:', error);
    throw error;
  }
}

// Get user's wishlist
export async function getWishlist(userId: number): Promise<WishlistItem[]> {
  try {
    // Check if user exists
    const userExists = await db.select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .execute();

    if (userExists.length === 0) {
      throw new Error('User not found');
    }

    const result = await db.select()
      .from(wishlistItemsTable)
      .where(eq(wishlistItemsTable.user_id, userId))
      .execute();

    return result;
  } catch (error) {
    console.error('Get wishlist failed:', error);
    throw error;
  }
}

// Remove item from wishlist
export async function removeFromWishlist(userId: number, productId: number): Promise<boolean> {
  try {
    // Check if user exists
    const userExists = await db.select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .execute();

    if (userExists.length === 0) {
      throw new Error('User not found');
    }

    const result = await db.delete(wishlistItemsTable)
      .where(
        and(
          eq(wishlistItemsTable.user_id, userId),
          eq(wishlistItemsTable.product_id, productId)
        )
      )
      .execute();

    return (result.rowCount ?? 0) > 0;
  } catch (error) {
    console.error('Remove from wishlist failed:', error);
    throw error;
  }
}

// Check if product is in wishlist
export async function isInWishlist(userId: number, productId: number): Promise<boolean> {
  try {
    // Check if user exists
    const userExists = await db.select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .execute();

    if (userExists.length === 0) {
      throw new Error('User not found');
    }

    const result = await db.select()
      .from(wishlistItemsTable)
      .where(
        and(
          eq(wishlistItemsTable.user_id, userId),
          eq(wishlistItemsTable.product_id, productId)
        )
      )
      .execute();

    return result.length > 0;
  } catch (error) {
    console.error('Check wishlist failed:', error);
    throw error;
  }
}

// Clear user's wishlist
export async function clearWishlist(userId: number): Promise<boolean> {
  try {
    // Check if user exists
    const userExists = await db.select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .execute();

    if (userExists.length === 0) {
      throw new Error('User not found');
    }

    const result = await db.delete(wishlistItemsTable)
      .where(eq(wishlistItemsTable.user_id, userId))
      .execute();

    return (result.rowCount ?? 0) >= 0; // Even 0 deletions is a successful clear
  } catch (error) {
    console.error('Clear wishlist failed:', error);
    throw error;
  }
}

// Get wishlist item count
export async function getWishlistItemCount(userId: number): Promise<number> {
  try {
    // Check if user exists
    const userExists = await db.select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .execute();

    if (userExists.length === 0) {
      throw new Error('User not found');
    }

    const result = await db.select({ count: count() })
      .from(wishlistItemsTable)
      .where(eq(wishlistItemsTable.user_id, userId))
      .execute();

    return result[0].count;
  } catch (error) {
    console.error('Get wishlist count failed:', error);
    throw error;
  }
}