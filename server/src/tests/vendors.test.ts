import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, citiesTable, vendorProfilesTable } from '../db/schema';
import { type CreateVendorProfileInput, type UpdateVendorProfileInput } from '../schema';
import {
  createVendorProfile,
  getVendorProfile,
  getVendorProfileById,
  updateVendorProfile,
  getAllVendors,
  updateVendorStatus,
  getVendorsByCity
} from '../handlers/vendors';
import { eq } from 'drizzle-orm';

// Test data
const testUser = {
  email: 'vendor@test.com',
  password_hash: 'hashed_password',
  first_name: 'John',
  last_name: 'Doe',
  phone: '1234567890',
  role: 'vendor' as const,
  is_active: true,
  email_verified: true
};

const testCustomerUser = {
  email: 'customer@test.com',
  password_hash: 'hashed_password',
  first_name: 'Jane',
  last_name: 'Smith',
  phone: '0987654321',
  role: 'customer' as const,
  is_active: true,
  email_verified: true
};

const testCity = {
  name: 'Test City'
};

const testVendorInput: CreateVendorProfileInput = {
  shop_name: 'Test Shop',
  shop_description: 'A great test shop',
  shop_banner_url: 'https://example.com/banner.jpg',
  city_id: 1,
  address: '123 Test Street'
};

describe('Vendor Handlers', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  describe('createVendorProfile', () => {
    it('should create a vendor profile successfully', async () => {
      // Create user and city first
      const [user] = await db.insert(usersTable).values(testUser).returning().execute();
      const [city] = await db.insert(citiesTable).values(testCity).returning().execute();

      const vendorInput = { ...testVendorInput, city_id: city.id };
      const result = await createVendorProfile(user.id, vendorInput);

      // Verify the result
      expect(result.user_id).toEqual(user.id);
      expect(result.shop_name).toEqual('Test Shop');
      expect(result.shop_description).toEqual('A great test shop');
      expect(result.shop_banner_url).toEqual('https://example.com/banner.jpg');
      expect(result.city_id).toEqual(city.id);
      expect(result.address).toEqual('123 Test Street');
      expect(result.status).toEqual('pending');
      expect(result.id).toBeDefined();
      expect(result.created_at).toBeInstanceOf(Date);
      expect(result.updated_at).toBeInstanceOf(Date);
    });

    it('should create vendor profile with minimal required fields', async () => {
      const [user] = await db.insert(usersTable).values(testUser).returning().execute();
      const [city] = await db.insert(citiesTable).values(testCity).returning().execute();

      const minimalInput: CreateVendorProfileInput = {
        shop_name: 'Minimal Shop',
        city_id: city.id,
        address: '456 Minimal Street'
      };

      const result = await createVendorProfile(user.id, minimalInput);

      expect(result.shop_name).toEqual('Minimal Shop');
      expect(result.shop_description).toBeNull();
      expect(result.shop_banner_url).toBeNull();
      expect(result.city_id).toEqual(city.id);
      expect(result.address).toEqual('456 Minimal Street');
      expect(result.status).toEqual('pending');
    });

    it('should save vendor profile to database', async () => {
      const [user] = await db.insert(usersTable).values(testUser).returning().execute();
      const [city] = await db.insert(citiesTable).values(testCity).returning().execute();

      const vendorInput = { ...testVendorInput, city_id: city.id };
      const result = await createVendorProfile(user.id, vendorInput);

      // Verify it's saved to database
      const profiles = await db.select()
        .from(vendorProfilesTable)
        .where(eq(vendorProfilesTable.id, result.id))
        .execute();

      expect(profiles).toHaveLength(1);
      expect(profiles[0].shop_name).toEqual('Test Shop');
      expect(profiles[0].user_id).toEqual(user.id);
      expect(profiles[0].status).toEqual('pending');
    });

    it('should throw error if user not found', async () => {
      await expect(createVendorProfile(999, testVendorInput))
        .rejects.toThrow(/user not found/i);
    });

    it('should throw error if user is not a vendor', async () => {
      const [user] = await db.insert(usersTable).values(testCustomerUser).returning().execute();
      const [city] = await db.insert(citiesTable).values(testCity).returning().execute();

      const vendorInput = { ...testVendorInput, city_id: city.id };

      await expect(createVendorProfile(user.id, vendorInput))
        .rejects.toThrow(/vendor role/i);
    });

    it('should throw error if city not found', async () => {
      const [user] = await db.insert(usersTable).values(testUser).returning().execute();

      await expect(createVendorProfile(user.id, testVendorInput))
        .rejects.toThrow(/city not found/i);
    });

    it('should throw error if vendor profile already exists', async () => {
      const [user] = await db.insert(usersTable).values(testUser).returning().execute();
      const [city] = await db.insert(citiesTable).values(testCity).returning().execute();

      const vendorInput = { ...testVendorInput, city_id: city.id };

      // Create first profile
      await createVendorProfile(user.id, vendorInput);

      // Try to create second profile for same user
      await expect(createVendorProfile(user.id, vendorInput))
        .rejects.toThrow(/already exists/i);
    });
  });

  describe('getVendorProfile', () => {
    it('should get vendor profile by user ID', async () => {
      // Setup data
      const [user] = await db.insert(usersTable).values(testUser).returning().execute();
      const [city] = await db.insert(citiesTable).values(testCity).returning().execute();
      const vendorInput = { ...testVendorInput, city_id: city.id };
      const createdProfile = await createVendorProfile(user.id, vendorInput);

      // Test retrieval
      const result = await getVendorProfile(user.id);

      expect(result).not.toBeNull();
      expect(result!.id).toEqual(createdProfile.id);
      expect(result!.user_id).toEqual(user.id);
      expect(result!.shop_name).toEqual('Test Shop');
    });

    it('should return null if vendor profile not found', async () => {
      const result = await getVendorProfile(999);
      expect(result).toBeNull();
    });
  });

  describe('getVendorProfileById', () => {
    it('should get vendor profile by vendor ID', async () => {
      // Setup data
      const [user] = await db.insert(usersTable).values(testUser).returning().execute();
      const [city] = await db.insert(citiesTable).values(testCity).returning().execute();
      const vendorInput = { ...testVendorInput, city_id: city.id };
      const createdProfile = await createVendorProfile(user.id, vendorInput);

      // Test retrieval
      const result = await getVendorProfileById(createdProfile.id);

      expect(result).not.toBeNull();
      expect(result!.id).toEqual(createdProfile.id);
      expect(result!.user_id).toEqual(user.id);
      expect(result!.shop_name).toEqual('Test Shop');
    });

    it('should return null if vendor profile not found', async () => {
      const result = await getVendorProfileById(999);
      expect(result).toBeNull();
    });
  });

  describe('updateVendorProfile', () => {
    it('should update vendor profile successfully', async () => {
      // Setup data
      const [user] = await db.insert(usersTable).values(testUser).returning().execute();
      const [city] = await db.insert(citiesTable).values(testCity).returning().execute();
      const [newCity] = await db.insert(citiesTable).values({ name: 'New City' }).returning().execute();
      const vendorInput = { ...testVendorInput, city_id: city.id };
      await createVendorProfile(user.id, vendorInput);

      // Update profile
      const updateInput: UpdateVendorProfileInput = {
        shop_name: 'Updated Shop',
        shop_description: 'Updated description',
        city_id: newCity.id,
        address: 'Updated address'
      };

      const result = await updateVendorProfile(user.id, updateInput);

      expect(result.shop_name).toEqual('Updated Shop');
      expect(result.shop_description).toEqual('Updated description');
      expect(result.city_id).toEqual(newCity.id);
      expect(result.address).toEqual('Updated address');
      expect(result.user_id).toEqual(user.id);
    });

    it('should update only provided fields', async () => {
      // Setup data
      const [user] = await db.insert(usersTable).values(testUser).returning().execute();
      const [city] = await db.insert(citiesTable).values(testCity).returning().execute();
      const vendorInput = { ...testVendorInput, city_id: city.id };
      const originalProfile = await createVendorProfile(user.id, vendorInput);

      // Update only shop name
      const updateInput: UpdateVendorProfileInput = {
        shop_name: 'Partially Updated Shop'
      };

      const result = await updateVendorProfile(user.id, updateInput);

      expect(result.shop_name).toEqual('Partially Updated Shop');
      expect(result.shop_description).toEqual(originalProfile.shop_description);
      expect(result.city_id).toEqual(originalProfile.city_id);
      expect(result.address).toEqual(originalProfile.address);
    });

    it('should throw error if vendor profile not found', async () => {
      const updateInput: UpdateVendorProfileInput = {
        shop_name: 'Non-existent Shop'
      };

      await expect(updateVendorProfile(999, updateInput))
        .rejects.toThrow(/not found/i);
    });

    it('should throw error if city not found when updating city', async () => {
      // Setup data
      const [user] = await db.insert(usersTable).values(testUser).returning().execute();
      const [city] = await db.insert(citiesTable).values(testCity).returning().execute();
      const vendorInput = { ...testVendorInput, city_id: city.id };
      await createVendorProfile(user.id, vendorInput);

      const updateInput: UpdateVendorProfileInput = {
        city_id: 999
      };

      await expect(updateVendorProfile(user.id, updateInput))
        .rejects.toThrow(/city not found/i);
    });
  });

  describe('getAllVendors', () => {
    it('should return all vendor profiles', async () => {
      // Create multiple vendors
      const [user1] = await db.insert(usersTable).values({
        ...testUser,
        email: 'vendor1@test.com'
      }).returning().execute();

      const [user2] = await db.insert(usersTable).values({
        ...testUser,
        email: 'vendor2@test.com'
      }).returning().execute();

      const [city] = await db.insert(citiesTable).values(testCity).returning().execute();

      const vendorInput = { ...testVendorInput, city_id: city.id };
      await createVendorProfile(user1.id, vendorInput);
      await createVendorProfile(user2.id, { ...vendorInput, shop_name: 'Second Shop' });

      const result = await getAllVendors();

      expect(result).toHaveLength(2);
      expect(result.find(v => v.user_id === user1.id)).toBeDefined();
      expect(result.find(v => v.user_id === user2.id)).toBeDefined();
    });

    it('should return empty array if no vendors exist', async () => {
      const result = await getAllVendors();
      expect(result).toHaveLength(0);
    });
  });

  describe('updateVendorStatus', () => {
    it('should update vendor status successfully', async () => {
      // Setup data
      const [user] = await db.insert(usersTable).values(testUser).returning().execute();
      const [city] = await db.insert(citiesTable).values(testCity).returning().execute();
      const vendorInput = { ...testVendorInput, city_id: city.id };
      const createdProfile = await createVendorProfile(user.id, vendorInput);

      // Update status
      const result = await updateVendorStatus(createdProfile.id, 'verified');

      expect(result.status).toEqual('verified');
      expect(result.id).toEqual(createdProfile.id);
      expect(result.user_id).toEqual(user.id);
    });

    it('should update status to suspended', async () => {
      // Setup data
      const [user] = await db.insert(usersTable).values(testUser).returning().execute();
      const [city] = await db.insert(citiesTable).values(testCity).returning().execute();
      const vendorInput = { ...testVendorInput, city_id: city.id };
      const createdProfile = await createVendorProfile(user.id, vendorInput);

      const result = await updateVendorStatus(createdProfile.id, 'suspended');

      expect(result.status).toEqual('suspended');
    });

    it('should throw error if vendor profile not found', async () => {
      await expect(updateVendorStatus(999, 'verified'))
        .rejects.toThrow(/not found/i);
    });
  });

  describe('getVendorsByCity', () => {
    it('should return verified vendors in specified city', async () => {
      // Setup data
      const [user1] = await db.insert(usersTable).values({
        ...testUser,
        email: 'vendor1@test.com'
      }).returning().execute();

      const [user2] = await db.insert(usersTable).values({
        ...testUser,
        email: 'vendor2@test.com'
      }).returning().execute();

      const [city1] = await db.insert(citiesTable).values(testCity).returning().execute();
      const [city2] = await db.insert(citiesTable).values({ name: 'Other City' }).returning().execute();

      // Create vendors in different cities with different statuses
      const profile1 = await createVendorProfile(user1.id, { ...testVendorInput, city_id: city1.id });
      await createVendorProfile(user2.id, { ...testVendorInput, city_id: city2.id, shop_name: 'Shop 2' });

      // Verify one vendor
      await updateVendorStatus(profile1.id, 'verified');

      const result = await getVendorsByCity(city1.id);

      expect(result).toHaveLength(1);
      expect(result[0].user_id).toEqual(user1.id);
      expect(result[0].status).toEqual('verified');
    });

    it('should return empty array if no verified vendors in city', async () => {
      // Setup data
      const [user] = await db.insert(usersTable).values(testUser).returning().execute();
      const [city] = await db.insert(citiesTable).values(testCity).returning().execute();

      // Create vendor but don't verify
      await createVendorProfile(user.id, { ...testVendorInput, city_id: city.id });

      const result = await getVendorsByCity(city.id);

      expect(result).toHaveLength(0);
    });

    it('should throw error if city not found', async () => {
      await expect(getVendorsByCity(999))
        .rejects.toThrow(/city not found/i);
    });

    it('should only return verified vendors, not pending or suspended', async () => {
      // Setup data
      const [user1] = await db.insert(usersTable).values({
        ...testUser,
        email: 'vendor1@test.com'
      }).returning().execute();

      const [user2] = await db.insert(usersTable).values({
        ...testUser,
        email: 'vendor2@test.com'
      }).returning().execute();

      const [user3] = await db.insert(usersTable).values({
        ...testUser,
        email: 'vendor3@test.com'
      }).returning().execute();

      const [city] = await db.insert(citiesTable).values(testCity).returning().execute();

      // Create vendors with different statuses
      const profile1 = await createVendorProfile(user1.id, { ...testVendorInput, city_id: city.id, shop_name: 'Verified Shop' });
      const profile2 = await createVendorProfile(user2.id, { ...testVendorInput, city_id: city.id, shop_name: 'Pending Shop' });
      const profile3 = await createVendorProfile(user3.id, { ...testVendorInput, city_id: city.id, shop_name: 'Suspended Shop' });

      // Set different statuses
      await updateVendorStatus(profile1.id, 'verified');
      // profile2 stays 'pending'
      await updateVendorStatus(profile3.id, 'suspended');

      const result = await getVendorsByCity(city.id);

      expect(result).toHaveLength(1);
      expect(result[0].shop_name).toEqual('Verified Shop');
      expect(result[0].status).toEqual('verified');
    });
  });
});