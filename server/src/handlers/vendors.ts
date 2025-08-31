import { db } from '../db';
import { vendorProfilesTable, usersTable, citiesTable } from '../db/schema';
import { type VendorProfile, type CreateVendorProfileInput, type UpdateVendorProfileInput } from '../schema';
import { eq, and } from 'drizzle-orm';

// Create vendor profile
export async function createVendorProfile(userId: number, input: CreateVendorProfileInput): Promise<VendorProfile> {
  try {
    // Verify the user exists and has vendor role
    const user = await db.select()
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .execute();

    if (!user.length) {
      throw new Error('User not found');
    }

    if (user[0].role !== 'vendor') {
      throw new Error('User must have vendor role to create vendor profile');
    }

    // Verify the city exists
    const city = await db.select()
      .from(citiesTable)
      .where(eq(citiesTable.id, input.city_id))
      .execute();

    if (!city.length) {
      throw new Error('City not found');
    }

    // Check if vendor profile already exists for this user
    const existingProfile = await db.select()
      .from(vendorProfilesTable)
      .where(eq(vendorProfilesTable.user_id, userId))
      .execute();

    if (existingProfile.length > 0) {
      throw new Error('Vendor profile already exists for this user');
    }

    // Create vendor profile
    const result = await db.insert(vendorProfilesTable)
      .values({
        user_id: userId,
        shop_name: input.shop_name,
        shop_description: input.shop_description || null,
        shop_banner_url: input.shop_banner_url || null,
        city_id: input.city_id,
        address: input.address,
        status: 'pending'
      })
      .returning()
      .execute();

    return result[0];
  } catch (error) {
    console.error('Vendor profile creation failed:', error);
    throw error;
  }
}

// Get vendor profile by user ID
export async function getVendorProfile(userId: number): Promise<VendorProfile | null> {
  try {
    const result = await db.select()
      .from(vendorProfilesTable)
      .where(eq(vendorProfilesTable.user_id, userId))
      .execute();

    return result.length > 0 ? result[0] : null;
  } catch (error) {
    console.error('Get vendor profile failed:', error);
    throw error;
  }
}

// Get vendor profile by vendor ID
export async function getVendorProfileById(vendorId: number): Promise<VendorProfile | null> {
  try {
    const result = await db.select()
      .from(vendorProfilesTable)
      .where(eq(vendorProfilesTable.id, vendorId))
      .execute();

    return result.length > 0 ? result[0] : null;
  } catch (error) {
    console.error('Get vendor profile by ID failed:', error);
    throw error;
  }
}

// Update vendor profile
export async function updateVendorProfile(userId: number, input: UpdateVendorProfileInput): Promise<VendorProfile> {
  try {
    // Check if vendor profile exists for this user
    const existingProfile = await db.select()
      .from(vendorProfilesTable)
      .where(eq(vendorProfilesTable.user_id, userId))
      .execute();

    if (!existingProfile.length) {
      throw new Error('Vendor profile not found');
    }

    // If city_id is being updated, verify the city exists
    if (input.city_id !== undefined) {
      const city = await db.select()
        .from(citiesTable)
        .where(eq(citiesTable.id, input.city_id))
        .execute();

      if (!city.length) {
        throw new Error('City not found');
      }
    }

    // Build update data - only include defined fields
    const updateData: any = {
      updated_at: new Date()
    };

    if (input.shop_name !== undefined) updateData.shop_name = input.shop_name;
    if (input.shop_description !== undefined) updateData.shop_description = input.shop_description;
    if (input.shop_banner_url !== undefined) updateData.shop_banner_url = input.shop_banner_url;
    if (input.city_id !== undefined) updateData.city_id = input.city_id;
    if (input.address !== undefined) updateData.address = input.address;

    // Update vendor profile
    const result = await db.update(vendorProfilesTable)
      .set(updateData)
      .where(eq(vendorProfilesTable.user_id, userId))
      .returning()
      .execute();

    return result[0];
  } catch (error) {
    console.error('Vendor profile update failed:', error);
    throw error;
  }
}

// Get all vendors (admin only)
export async function getAllVendors(): Promise<VendorProfile[]> {
  try {
    const result = await db.select()
      .from(vendorProfilesTable)
      .execute();

    return result;
  } catch (error) {
    console.error('Get all vendors failed:', error);
    throw error;
  }
}

// Update vendor status (admin only)
export async function updateVendorStatus(vendorId: number, status: 'pending' | 'verified' | 'suspended'): Promise<VendorProfile> {
  try {
    // Check if vendor profile exists
    const existingProfile = await db.select()
      .from(vendorProfilesTable)
      .where(eq(vendorProfilesTable.id, vendorId))
      .execute();

    if (!existingProfile.length) {
      throw new Error('Vendor profile not found');
    }

    // Update vendor status
    const result = await db.update(vendorProfilesTable)
      .set({
        status: status,
        updated_at: new Date()
      })
      .where(eq(vendorProfilesTable.id, vendorId))
      .returning()
      .execute();

    return result[0];
  } catch (error) {
    console.error('Vendor status update failed:', error);
    throw error;
  }
}

// Get vendors by city
export async function getVendorsByCity(cityId: number): Promise<VendorProfile[]> {
  try {
    // Verify the city exists
    const city = await db.select()
      .from(citiesTable)
      .where(eq(citiesTable.id, cityId))
      .execute();

    if (!city.length) {
      throw new Error('City not found');
    }

    // Get verified vendors in the specified city
    const result = await db.select()
      .from(vendorProfilesTable)
      .where(and(
        eq(vendorProfilesTable.city_id, cityId),
        eq(vendorProfilesTable.status, 'verified')
      ))
      .execute();

    return result;
  } catch (error) {
    console.error('Get vendors by city failed:', error);
    throw error;
  }
}