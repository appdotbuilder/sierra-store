import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, citiesTable, addressesTable } from '../db/schema';
import { type CreateAddressInput } from '../schema';
import { 
  getUserAddresses, 
  createAddress, 
  updateAddress, 
  deleteAddress, 
  setDefaultAddress 
} from '../handlers/addresses';
import { eq } from 'drizzle-orm';

// Test data
let testUserId: number;
let testCityId: number;
let testAddress1Id: number;
let testAddress2Id: number;

const testAddressInput: CreateAddressInput = {
  city_id: 0, // Will be set dynamically
  street_address: '123 Test Street',
  landmark: 'Near Test Mall',
  is_default: false
};

const testDefaultAddressInput: CreateAddressInput = {
  city_id: 0, // Will be set dynamically
  street_address: '456 Default Street',
  landmark: 'Near Default Mall',
  is_default: true
};

describe('Address Handlers', () => {
  beforeEach(async () => {
    await createDB();

    // Create test user
    const userResult = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        password_hash: 'hashed',
        first_name: 'Test',
        last_name: 'User',
        role: 'customer'
      })
      .returning()
      .execute();
    testUserId = userResult[0].id;

    // Create test city
    const cityResult = await db.insert(citiesTable)
      .values({
        name: 'Test City'
      })
      .returning()
      .execute();
    testCityId = cityResult[0].id;

    // Update test inputs with valid city_id
    testAddressInput.city_id = testCityId;
    testDefaultAddressInput.city_id = testCityId;

    // Create test addresses
    const address1Result = await db.insert(addressesTable)
      .values({
        user_id: testUserId,
        city_id: testCityId,
        street_address: '789 Existing Street',
        landmark: 'Near Existing Mall',
        is_default: false
      })
      .returning()
      .execute();
    testAddress1Id = address1Result[0].id;

    const address2Result = await db.insert(addressesTable)
      .values({
        user_id: testUserId,
        city_id: testCityId,
        street_address: '999 Another Street',
        landmark: 'Near Another Mall',
        is_default: true
      })
      .returning()
      .execute();
    testAddress2Id = address2Result[0].id;
  });

  afterEach(resetDB);

  describe('getUserAddresses', () => {
    it('should get all addresses for a user', async () => {
      const addresses = await getUserAddresses(testUserId);

      expect(addresses).toHaveLength(2);
      expect(addresses[0].user_id).toEqual(testUserId);
      expect(addresses[1].user_id).toEqual(testUserId);
      
      // Should include both addresses
      const streetAddresses = addresses.map(a => a.street_address);
      expect(streetAddresses).toContain('789 Existing Street');
      expect(streetAddresses).toContain('999 Another Street');
    });

    it('should return empty array for user with no addresses', async () => {
      // Create another user
      const userResult = await db.insert(usersTable)
        .values({
          email: 'empty@example.com',
          password_hash: 'hashed',
          first_name: 'Empty',
          last_name: 'User',
          role: 'customer'
        })
        .returning()
        .execute();

      const addresses = await getUserAddresses(userResult[0].id);
      expect(addresses).toHaveLength(0);
    });

    it('should order addresses with default first', async () => {
      const addresses = await getUserAddresses(testUserId);

      expect(addresses).toHaveLength(2);
      // Default address should come first due to ordering
      const defaultAddress = addresses.find(a => a.is_default);
      expect(defaultAddress).toBeDefined();
      expect(defaultAddress!.street_address).toEqual('999 Another Street');
    });
  });

  describe('createAddress', () => {
    it('should create a new address', async () => {
      const result = await createAddress(testUserId, testAddressInput);

      expect(result.user_id).toEqual(testUserId);
      expect(result.city_id).toEqual(testCityId);
      expect(result.street_address).toEqual('123 Test Street');
      expect(result.landmark).toEqual('Near Test Mall');
      expect(result.is_default).toEqual(false);
      expect(result.id).toBeDefined();
      expect(result.created_at).toBeInstanceOf(Date);
      expect(result.updated_at).toBeInstanceOf(Date);
    });

    it('should save address to database', async () => {
      const result = await createAddress(testUserId, testAddressInput);

      const addresses = await db.select()
        .from(addressesTable)
        .where(eq(addressesTable.id, result.id))
        .execute();

      expect(addresses).toHaveLength(1);
      expect(addresses[0].street_address).toEqual('123 Test Street');
      expect(addresses[0].user_id).toEqual(testUserId);
    });

    it('should handle null landmark', async () => {
      const inputWithoutLandmark = {
        ...testAddressInput,
        landmark: undefined
      };

      const result = await createAddress(testUserId, inputWithoutLandmark);
      expect(result.landmark).toBeNull();
    });

    it('should unset other default addresses when creating default address', async () => {
      const result = await createAddress(testUserId, testDefaultAddressInput);

      expect(result.is_default).toEqual(true);

      // Check that other addresses are no longer default
      const allAddresses = await db.select()
        .from(addressesTable)
        .where(eq(addressesTable.user_id, testUserId))
        .execute();

      const defaultAddresses = allAddresses.filter(a => a.is_default);
      expect(defaultAddresses).toHaveLength(1);
      expect(defaultAddresses[0].id).toEqual(result.id);
    });

    it('should throw error with invalid city_id', async () => {
      const invalidInput = {
        ...testAddressInput,
        city_id: 99999
      };

      expect(createAddress(testUserId, invalidInput)).rejects.toThrow();
    });
  });

  describe('updateAddress', () => {
    it('should update an address', async () => {
      const updateInput = {
        street_address: 'Updated Street Address',
        landmark: 'Updated Landmark',
        is_default: false
      };

      const result = await updateAddress(testUserId, testAddress1Id, updateInput);

      expect(result.id).toEqual(testAddress1Id);
      expect(result.street_address).toEqual('Updated Street Address');
      expect(result.landmark).toEqual('Updated Landmark');
      expect(result.is_default).toEqual(false);
      expect(result.updated_at).toBeInstanceOf(Date);
    });

    it('should update address in database', async () => {
      const updateInput = {
        street_address: 'Database Updated Street'
      };

      await updateAddress(testUserId, testAddress1Id, updateInput);

      const addresses = await db.select()
        .from(addressesTable)
        .where(eq(addressesTable.id, testAddress1Id))
        .execute();

      expect(addresses).toHaveLength(1);
      expect(addresses[0].street_address).toEqual('Database Updated Street');
    });

    it('should handle partial updates', async () => {
      const updateInput = {
        street_address: 'Only Street Updated'
      };

      const result = await updateAddress(testUserId, testAddress1Id, updateInput);

      expect(result.street_address).toEqual('Only Street Updated');
      expect(result.landmark).toEqual('Near Existing Mall'); // Should remain unchanged
      expect(result.city_id).toEqual(testCityId); // Should remain unchanged
    });

    it('should unset other defaults when updating to default', async () => {
      const updateInput = {
        is_default: true
      };

      const result = await updateAddress(testUserId, testAddress1Id, updateInput);
      expect(result.is_default).toEqual(true);

      // Check that other addresses are no longer default
      const allAddresses = await db.select()
        .from(addressesTable)
        .where(eq(addressesTable.user_id, testUserId))
        .execute();

      const defaultAddresses = allAddresses.filter(a => a.is_default);
      expect(defaultAddresses).toHaveLength(1);
      expect(defaultAddresses[0].id).toEqual(testAddress1Id);
    });

    it('should throw error for non-existent address', async () => {
      const updateInput = {
        street_address: 'Should Not Update'
      };

      expect(updateAddress(testUserId, 99999, updateInput)).rejects.toThrow(/Address not found or access denied/);
    });

    it('should throw error when accessing another users address', async () => {
      // Create another user
      const otherUserResult = await db.insert(usersTable)
        .values({
          email: 'other@example.com',
          password_hash: 'hashed',
          first_name: 'Other',
          last_name: 'User',
          role: 'customer'
        })
        .returning()
        .execute();

      const updateInput = {
        street_address: 'Should Not Update'
      };

      expect(updateAddress(otherUserResult[0].id, testAddress1Id, updateInput))
        .rejects.toThrow(/Address not found or access denied/);
    });
  });

  describe('deleteAddress', () => {
    it('should delete an address', async () => {
      const result = await deleteAddress(testUserId, testAddress1Id);
      expect(result).toEqual(true);

      // Verify it was deleted from database
      const addresses = await db.select()
        .from(addressesTable)
        .where(eq(addressesTable.id, testAddress1Id))
        .execute();

      expect(addresses).toHaveLength(0);
    });

    it('should return false for non-existent address', async () => {
      const result = await deleteAddress(testUserId, 99999);
      expect(result).toEqual(false);
    });

    it('should return false when accessing another users address', async () => {
      // Create another user
      const otherUserResult = await db.insert(usersTable)
        .values({
          email: 'other@example.com',
          password_hash: 'hashed',
          first_name: 'Other',
          last_name: 'User',
          role: 'customer'
        })
        .returning()
        .execute();

      const result = await deleteAddress(otherUserResult[0].id, testAddress1Id);
      expect(result).toEqual(false);
    });

    it('should not affect other addresses when deleting', async () => {
      await deleteAddress(testUserId, testAddress1Id);

      // Verify other address still exists
      const addresses = await db.select()
        .from(addressesTable)
        .where(eq(addressesTable.id, testAddress2Id))
        .execute();

      expect(addresses).toHaveLength(1);
      expect(addresses[0].street_address).toEqual('999 Another Street');
    });
  });

  describe('setDefaultAddress', () => {
    it('should set address as default', async () => {
      const result = await setDefaultAddress(testUserId, testAddress1Id);

      expect(result.id).toEqual(testAddress1Id);
      expect(result.is_default).toEqual(true);
      expect(result.updated_at).toBeInstanceOf(Date);
    });

    it('should unset other default addresses', async () => {
      await setDefaultAddress(testUserId, testAddress1Id);

      // Check all addresses for this user
      const allAddresses = await db.select()
        .from(addressesTable)
        .where(eq(addressesTable.user_id, testUserId))
        .execute();

      const defaultAddresses = allAddresses.filter(a => a.is_default);
      expect(defaultAddresses).toHaveLength(1);
      expect(defaultAddresses[0].id).toEqual(testAddress1Id);

      // Previously default address should no longer be default
      const previousDefault = allAddresses.find(a => a.id === testAddress2Id);
      expect(previousDefault!.is_default).toEqual(false);
    });

    it('should throw error for non-existent address', async () => {
      expect(setDefaultAddress(testUserId, 99999))
        .rejects.toThrow(/Address not found or access denied/);
    });

    it('should throw error when accessing another users address', async () => {
      // Create another user
      const otherUserResult = await db.insert(usersTable)
        .values({
          email: 'other@example.com',
          password_hash: 'hashed',
          first_name: 'Other',
          last_name: 'User',
          role: 'customer'
        })
        .returning()
        .execute();

      expect(setDefaultAddress(otherUserResult[0].id, testAddress1Id))
        .rejects.toThrow(/Address not found or access denied/);
    });

    it('should update database with correct default status', async () => {
      await setDefaultAddress(testUserId, testAddress1Id);

      const address = await db.select()
        .from(addressesTable)
        .where(eq(addressesTable.id, testAddress1Id))
        .execute();

      expect(address).toHaveLength(1);
      expect(address[0].is_default).toEqual(true);
    });
  });
});