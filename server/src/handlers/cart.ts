import { db } from '../db';
import { cartItemsTable, productsTable, productVariantsTable } from '../db/schema';
import { type CartItem, type AddToCartInput, type UpdateCartItemInput } from '../schema';
import { eq, and, sum, isNull } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';

// Add item to cart
export async function addToCart(userId: number, input: AddToCartInput): Promise<CartItem> {
  try {
    // Check if product exists
    const product = await db.select()
      .from(productsTable)
      .where(eq(productsTable.id, input.product_id))
      .execute();

    if (product.length === 0) {
      throw new Error('Product not found');
    }

    // If variant_id is provided, verify it exists and belongs to the product
    if (input.variant_id) {
      const variant = await db.select()
        .from(productVariantsTable)
        .where(
          and(
            eq(productVariantsTable.id, input.variant_id),
            eq(productVariantsTable.product_id, input.product_id)
          )
        )
        .execute();

      if (variant.length === 0) {
        throw new Error('Product variant not found');
      }
    }

    // Check if item already exists in cart
    const conditions: SQL<unknown>[] = [
      eq(cartItemsTable.user_id, userId),
      eq(cartItemsTable.product_id, input.product_id)
    ];

    if (input.variant_id) {
      conditions.push(eq(cartItemsTable.variant_id, input.variant_id));
    } else {
      conditions.push(isNull(cartItemsTable.variant_id));
    }

    const existingCartItem = await db.select()
      .from(cartItemsTable)
      .where(and(...conditions))
      .execute();

    if (existingCartItem.length > 0) {
      // Update quantity if item already exists
      const newQuantity = existingCartItem[0].quantity + input.quantity;
      const result = await db.update(cartItemsTable)
        .set({ 
          quantity: newQuantity,
          updated_at: new Date()
        })
        .where(eq(cartItemsTable.id, existingCartItem[0].id))
        .returning()
        .execute();

      return result[0];
    } else {
      // Add new item to cart
      const result = await db.insert(cartItemsTable)
        .values({
          user_id: userId,
          product_id: input.product_id,
          variant_id: input.variant_id || null,
          quantity: input.quantity
        })
        .returning()
        .execute();

      return result[0];
    }
  } catch (error) {
    console.error('Add to cart failed:', error);
    throw error;
  }
}

// Get user's cart items
export async function getCartItems(userId: number): Promise<CartItem[]> {
  try {
    const result = await db.select()
      .from(cartItemsTable)
      .where(eq(cartItemsTable.user_id, userId))
      .execute();

    return result;
  } catch (error) {
    console.error('Get cart items failed:', error);
    throw error;
  }
}

// Update cart item quantity
export async function updateCartItem(userId: number, input: UpdateCartItemInput): Promise<CartItem> {
  try {
    // Verify the cart item belongs to the user
    const existingItem = await db.select()
      .from(cartItemsTable)
      .where(
        and(
          eq(cartItemsTable.id, input.cart_item_id),
          eq(cartItemsTable.user_id, userId)
        )
      )
      .execute();

    if (existingItem.length === 0) {
      throw new Error('Cart item not found');
    }

    const result = await db.update(cartItemsTable)
      .set({
        quantity: input.quantity,
        updated_at: new Date()
      })
      .where(eq(cartItemsTable.id, input.cart_item_id))
      .returning()
      .execute();

    return result[0];
  } catch (error) {
    console.error('Update cart item failed:', error);
    throw error;
  }
}

// Remove item from cart
export async function removeFromCart(userId: number, cartItemId: number): Promise<boolean> {
  try {
    // Verify the cart item belongs to the user
    const existingItem = await db.select()
      .from(cartItemsTable)
      .where(
        and(
          eq(cartItemsTable.id, cartItemId),
          eq(cartItemsTable.user_id, userId)
        )
      )
      .execute();

    if (existingItem.length === 0) {
      throw new Error('Cart item not found');
    }

    await db.delete(cartItemsTable)
      .where(eq(cartItemsTable.id, cartItemId))
      .execute();

    return true;
  } catch (error) {
    console.error('Remove from cart failed:', error);
    throw error;
  }
}

// Clear user's cart
export async function clearCart(userId: number): Promise<boolean> {
  try {
    await db.delete(cartItemsTable)
      .where(eq(cartItemsTable.user_id, userId))
      .execute();

    return true;
  } catch (error) {
    console.error('Clear cart failed:', error);
    throw error;
  }
}

// Get cart item count
export async function getCartItemCount(userId: number): Promise<number> {
  try {
    const result = await db.select({
      total: sum(cartItemsTable.quantity)
    })
    .from(cartItemsTable)
    .where(eq(cartItemsTable.user_id, userId))
    .execute();

    return parseInt(result[0]?.total || '0');
  } catch (error) {
    console.error('Get cart item count failed:', error);
    throw error;
  }
}

// Get cart total
export async function getCartTotal(userId: number): Promise<{ subtotal: number; itemCount: number }> {
  try {
    // Get cart items with product prices
    const cartItems = await db.select({
      quantity: cartItemsTable.quantity,
      price: productsTable.price,
      priceAdjustment: productVariantsTable.price_adjustment
    })
    .from(cartItemsTable)
    .innerJoin(productsTable, eq(cartItemsTable.product_id, productsTable.id))
    .leftJoin(productVariantsTable, eq(cartItemsTable.variant_id, productVariantsTable.id))
    .where(eq(cartItemsTable.user_id, userId))
    .execute();

    let subtotal = 0;
    let itemCount = 0;

    for (const item of cartItems) {
      const basePrice = parseFloat(item.price);
      const adjustment = parseFloat(item.priceAdjustment || '0');
      const finalPrice = basePrice + adjustment;
      
      subtotal += finalPrice * item.quantity;
      itemCount += item.quantity;
    }

    return {
      subtotal,
      itemCount
    };
  } catch (error) {
    console.error('Get cart total failed:', error);
    throw error;
  }
}