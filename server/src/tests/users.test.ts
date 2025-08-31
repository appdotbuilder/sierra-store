import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable } from '../db/schema';
import { type UpdateUserInput } from '../schema';
import { getUserProfile, updateUserProfile, getAllUsers, toggleUserStatus } from '../handlers/users';
import { eq } from 'drizzle-orm';

// Test user data
const testUser = {
  email: 'john.doe@example.com',
  password_hash: 'hashed_password_123',
  first_name: 'John',
  last_name: 'Doe',
  phone: '+1234567890',
  role: 'customer' as const
};

const testUser2 = {
  email: 'jane.smith@example.com',
  password_hash: 'hashed_password_456',
  first_name: 'Jane',
  last_name: 'Smith',
  phone: '+0987654321',
  role: 'vendor' as const
};

describe('User Handlers', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  describe('getUserProfile', () => {
    it('should return user profile by ID', async () => {
      // Create test user
      const users = await db.insert(usersTable)
        .values(testUser)
        .returning()
        .execute();
      
      const createdUser = users[0];

      // Get user profile
      const result = await getUserProfile(createdUser.id);

      // Verify profile data
      expect(result.id).toEqual(createdUser.id);
      expect(result.email).toEqual('john.doe@example.com');
      expect(result.first_name).toEqual('John');
      expect(result.last_name).toEqual('Doe');
      expect(result.phone).toEqual('+1234567890');
      expect(result.role).toEqual('customer');
      expect(result.is_active).toEqual(true);
      expect(result.email_verified).toEqual(false);
      expect(result.created_at).toBeInstanceOf(Date);
      expect(result.updated_at).toBeInstanceOf(Date);
    });

    it('should throw error for non-existent user', async () => {
      await expect(getUserProfile(999)).rejects.toThrow(/user not found/i);
    });
  });

  describe('updateUserProfile', () => {
    it('should update user profile successfully', async () => {
      // Create test user
      const users = await db.insert(usersTable)
        .values(testUser)
        .returning()
        .execute();
      
      const createdUser = users[0];

      const updateInput: UpdateUserInput = {
        first_name: 'Johnny',
        last_name: 'Updated',
        phone: '+9999999999'
      };

      // Update user profile
      const result = await updateUserProfile(createdUser.id, updateInput);

      // Verify updated data
      expect(result.id).toEqual(createdUser.id);
      expect(result.first_name).toEqual('Johnny');
      expect(result.last_name).toEqual('Updated');
      expect(result.phone).toEqual('+9999999999');
      expect(result.email).toEqual(testUser.email); // Should remain unchanged
      expect(result.updated_at).toBeInstanceOf(Date);
    });

    it('should update email if provided', async () => {
      // Create test user
      const users = await db.insert(usersTable)
        .values(testUser)
        .returning()
        .execute();
      
      const createdUser = users[0];

      const updateInput: UpdateUserInput = {
        email: 'newemail@example.com',
        first_name: 'Updated'
      };

      // Update user profile
      const result = await updateUserProfile(createdUser.id, updateInput);

      // Verify updated email
      expect(result.email).toEqual('newemail@example.com');
      expect(result.first_name).toEqual('Updated');
    });

    it('should persist changes in database', async () => {
      // Create test user
      const users = await db.insert(usersTable)
        .values(testUser)
        .returning()
        .execute();
      
      const createdUser = users[0];

      const updateInput: UpdateUserInput = {
        first_name: 'Persisted',
        phone: '+1111111111'
      };

      // Update user profile
      await updateUserProfile(createdUser.id, updateInput);

      // Verify changes in database
      const dbUsers = await db.select()
        .from(usersTable)
        .where(eq(usersTable.id, createdUser.id))
        .execute();

      expect(dbUsers).toHaveLength(1);
      expect(dbUsers[0].first_name).toEqual('Persisted');
      expect(dbUsers[0].phone).toEqual('+1111111111');
    });

    it('should throw error for non-existent user', async () => {
      const updateInput: UpdateUserInput = {
        first_name: 'Updated'
      };

      await expect(updateUserProfile(999, updateInput)).rejects.toThrow(/user not found/i);
    });

    it('should throw error for duplicate email', async () => {
      // Create two test users
      const users1 = await db.insert(usersTable)
        .values(testUser)
        .returning()
        .execute();
      
      const users2 = await db.insert(usersTable)
        .values(testUser2)
        .returning()
        .execute();

      const updateInput: UpdateUserInput = {
        email: testUser2.email // Try to use existing email
      };

      await expect(updateUserProfile(users1[0].id, updateInput)).rejects.toThrow(/email already exists/i);
    });

    it('should allow updating to same email', async () => {
      // Create test user
      const users = await db.insert(usersTable)
        .values(testUser)
        .returning()
        .execute();
      
      const createdUser = users[0];

      const updateInput: UpdateUserInput = {
        email: testUser.email, // Same email
        first_name: 'Updated'
      };

      // Should not throw error
      const result = await updateUserProfile(createdUser.id, updateInput);
      expect(result.email).toEqual(testUser.email);
      expect(result.first_name).toEqual('Updated');
    });
  });

  describe('getAllUsers', () => {
    it('should return all users', async () => {
      // Create multiple test users
      await db.insert(usersTable)
        .values([testUser, testUser2])
        .execute();

      // Get all users
      const result = await getAllUsers();

      // Verify we have all users
      expect(result).toHaveLength(2);
      expect(result.some(u => u.email === testUser.email)).toBe(true);
      expect(result.some(u => u.email === testUser2.email)).toBe(true);
    });

    it('should return empty array when no users exist', async () => {
      const result = await getAllUsers();
      expect(result).toHaveLength(0);
    });

    it('should include all user fields', async () => {
      // Create test user
      await db.insert(usersTable)
        .values(testUser)
        .execute();

      // Get all users
      const result = await getAllUsers();

      expect(result).toHaveLength(1);
      const user = result[0];
      expect(user.id).toBeDefined();
      expect(user.email).toEqual(testUser.email);
      expect(user.first_name).toEqual(testUser.first_name);
      expect(user.last_name).toEqual(testUser.last_name);
      expect(user.phone).toEqual(testUser.phone);
      expect(user.role).toEqual(testUser.role);
      expect(user.is_active).toEqual(true);
      expect(user.email_verified).toEqual(false);
      expect(user.created_at).toBeInstanceOf(Date);
      expect(user.updated_at).toBeInstanceOf(Date);
    });
  });

  describe('toggleUserStatus', () => {
    it('should activate inactive user', async () => {
      // Create inactive test user
      const users = await db.insert(usersTable)
        .values({
          ...testUser,
          is_active: false
        })
        .returning()
        .execute();
      
      const createdUser = users[0];

      // Activate user
      const result = await toggleUserStatus(createdUser.id, true);

      // Verify user is activated
      expect(result.id).toEqual(createdUser.id);
      expect(result.is_active).toEqual(true);
      expect(result.updated_at).toBeInstanceOf(Date);
    });

    it('should deactivate active user', async () => {
      // Create active test user
      const users = await db.insert(usersTable)
        .values(testUser)
        .returning()
        .execute();
      
      const createdUser = users[0];

      // Deactivate user
      const result = await toggleUserStatus(createdUser.id, false);

      // Verify user is deactivated
      expect(result.id).toEqual(createdUser.id);
      expect(result.is_active).toEqual(false);
      expect(result.updated_at).toBeInstanceOf(Date);
    });

    it('should persist status changes in database', async () => {
      // Create test user
      const users = await db.insert(usersTable)
        .values(testUser)
        .returning()
        .execute();
      
      const createdUser = users[0];

      // Deactivate user
      await toggleUserStatus(createdUser.id, false);

      // Verify change in database
      const dbUsers = await db.select()
        .from(usersTable)
        .where(eq(usersTable.id, createdUser.id))
        .execute();

      expect(dbUsers).toHaveLength(1);
      expect(dbUsers[0].is_active).toEqual(false);
    });

    it('should throw error for non-existent user', async () => {
      await expect(toggleUserStatus(999, true)).rejects.toThrow(/user not found/i);
    });

    it('should handle multiple status toggles correctly', async () => {
      // Create test user
      const users = await db.insert(usersTable)
        .values(testUser)
        .returning()
        .execute();
      
      const createdUser = users[0];

      // Toggle to inactive
      let result = await toggleUserStatus(createdUser.id, false);
      expect(result.is_active).toEqual(false);

      // Toggle back to active
      result = await toggleUserStatus(createdUser.id, true);
      expect(result.is_active).toEqual(true);

      // Toggle to inactive again
      result = await toggleUserStatus(createdUser.id, false);
      expect(result.is_active).toEqual(false);
    });
  });
});