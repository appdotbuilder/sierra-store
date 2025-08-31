import { db } from '../db';
import { addressesTable } from '../db/schema';
import { type Address, type CreateAddressInput } from '../schema';
import { eq, and, SQL } from 'drizzle-orm';

// Get user addresses
export async function getUserAddresses(userId: number): Promise<Address[]> {
  try {
    const results = await db.select()
      .from(addressesTable)
      .where(eq(addressesTable.user_id, userId))
      .orderBy(addressesTable.is_default)
      .execute();

    return results;
  } catch (error) {
    console.error('Failed to get user addresses:', error);
    throw error;
  }
}

// Create a new address for user
export async function createAddress(userId: number, input: CreateAddressInput): Promise<Address> {
  try {
    // If this is being set as default, unset all other default addresses for this user
    if (input.is_default) {
      await db.update(addressesTable)
        .set({ is_default: false })
        .where(eq(addressesTable.user_id, userId))
        .execute();
    }

    const result = await db.insert(addressesTable)
      .values({
        user_id: userId,
        city_id: input.city_id,
        street_address: input.street_address,
        landmark: input.landmark || null,
        is_default: input.is_default
      })
      .returning()
      .execute();

    return result[0];
  } catch (error) {
    console.error('Address creation failed:', error);
    throw error;
  }
}

// Update an address
export async function updateAddress(userId: number, addressId: number, input: Partial<CreateAddressInput>): Promise<Address> {
  try {
    // Build update conditions
    const conditions: SQL<unknown>[] = [
      eq(addressesTable.id, addressId),
      eq(addressesTable.user_id, userId)
    ];

    // If setting as default, unset all other default addresses for this user
    if (input.is_default === true) {
      await db.update(addressesTable)
        .set({ is_default: false })
        .where(eq(addressesTable.user_id, userId))
        .execute();
    }

    // Build update values object
    const updateValues: Partial<typeof addressesTable.$inferInsert> = {
      updated_at: new Date()
    };

    if (input.city_id !== undefined) {
      updateValues.city_id = input.city_id;
    }
    if (input.street_address !== undefined) {
      updateValues.street_address = input.street_address;
    }
    if (input.landmark !== undefined) {
      updateValues.landmark = input.landmark || null;
    }
    if (input.is_default !== undefined) {
      updateValues.is_default = input.is_default;
    }

    const result = await db.update(addressesTable)
      .set(updateValues)
      .where(and(...conditions))
      .returning()
      .execute();

    if (result.length === 0) {
      throw new Error('Address not found or access denied');
    }

    return result[0];
  } catch (error) {
    console.error('Address update failed:', error);
    throw error;
  }
}

// Delete an address
export async function deleteAddress(userId: number, addressId: number): Promise<boolean> {
  try {
    const conditions: SQL<unknown>[] = [
      eq(addressesTable.id, addressId),
      eq(addressesTable.user_id, userId)
    ];

    const result = await db.delete(addressesTable)
      .where(and(...conditions))
      .returning()
      .execute();

    return result.length > 0;
  } catch (error) {
    console.error('Address deletion failed:', error);
    throw error;
  }
}

// Set default address
export async function setDefaultAddress(userId: number, addressId: number): Promise<Address> {
  try {
    // First, unset all default addresses for this user
    await db.update(addressesTable)
      .set({ is_default: false })
      .where(eq(addressesTable.user_id, userId))
      .execute();

    // Then set the specified address as default
    const conditions: SQL<unknown>[] = [
      eq(addressesTable.id, addressId),
      eq(addressesTable.user_id, userId)
    ];

    const result = await db.update(addressesTable)
      .set({ 
        is_default: true,
        updated_at: new Date()
      })
      .where(and(...conditions))
      .returning()
      .execute();

    if (result.length === 0) {
      throw new Error('Address not found or access denied');
    }

    return result[0];
  } catch (error) {
    console.error('Set default address failed:', error);
    throw error;
  }
}