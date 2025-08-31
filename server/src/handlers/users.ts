import { db } from '../db';
import { usersTable } from '../db/schema';
import { type User, type UpdateUserInput } from '../schema';
import { eq } from 'drizzle-orm';

// Get user profile by ID
export async function getUserProfile(userId: number): Promise<User> {
  try {
    const users = await db.select()
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .execute();

    if (users.length === 0) {
      throw new Error('User not found');
    }

    return users[0];
  } catch (error) {
    console.error('Failed to get user profile:', error);
    throw error;
  }
}

// Update user profile
export async function updateUserProfile(userId: number, input: UpdateUserInput): Promise<User> {
  try {
    // First check if user exists
    const existingUsers = await db.select()
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .execute();

    if (existingUsers.length === 0) {
      throw new Error('User not found');
    }

    // If email is being updated, check for conflicts
    if (input.email) {
      const emailConflict = await db.select()
        .from(usersTable)
        .where(eq(usersTable.email, input.email))
        .execute();

      if (emailConflict.length > 0 && emailConflict[0].id !== userId) {
        throw new Error('Email already exists');
      }
    }

    // Update the user
    const result = await db.update(usersTable)
      .set({
        ...input,
        updated_at: new Date()
      })
      .where(eq(usersTable.id, userId))
      .returning()
      .execute();

    return result[0];
  } catch (error) {
    console.error('Failed to update user profile:', error);
    throw error;
  }
}

// Get all users (admin only)
export async function getAllUsers(): Promise<User[]> {
  try {
    const users = await db.select()
      .from(usersTable)
      .execute();

    return users;
  } catch (error) {
    console.error('Failed to get all users:', error);
    throw error;
  }
}

// Activate/deactivate user account (admin only)
export async function toggleUserStatus(userId: number, isActive: boolean): Promise<User> {
  try {
    // First check if user exists
    const existingUsers = await db.select()
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .execute();

    if (existingUsers.length === 0) {
      throw new Error('User not found');
    }

    // Update user status
    const result = await db.update(usersTable)
      .set({
        is_active: isActive,
        updated_at: new Date()
      })
      .where(eq(usersTable.id, userId))
      .returning()
      .execute();

    return result[0];
  } catch (error) {
    console.error('Failed to toggle user status:', error);
    throw error;
  }
}