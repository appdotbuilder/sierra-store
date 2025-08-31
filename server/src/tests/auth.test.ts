import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { createHash, pbkdf2Sync } from 'crypto';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable } from '../db/schema';
import { type RegisterUserInput, type LoginInput } from '../schema';
import { registerUser, loginUser, verifyToken } from '../handlers/auth';
import { eq } from 'drizzle-orm';

const JWT_SECRET = process.env['JWT_SECRET'] || 'your-secret-key-here';

// Helper function to verify password hash format
const verifyPasswordHash = (password: string, passwordHash: string): boolean => {
  const [hash, salt] = passwordHash.split(':');
  const derivedHash = pbkdf2Sync(password, salt, 100000, 64, 'sha256').toString('hex');
  return hash === derivedHash;
};

// Helper to decode JWT payload
const decodeJWT = (token: string): any => {
  const parts = token.split('.');
  const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
  return payload;
};

// Test data
const testRegisterInput: RegisterUserInput = {
  email: 'test@example.com',
  password: 'securePassword123',
  first_name: 'John',
  last_name: 'Doe',
  phone: '+1234567890',
  role: 'customer'
};

const testLoginInput: LoginInput = {
  email: 'test@example.com',
  password: 'securePassword123'
};

describe('Authentication Handlers', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  describe('registerUser', () => {
    it('should register a new user successfully', async () => {
      const result = await registerUser(testRegisterInput);

      // Validate basic fields
      expect(result.email).toEqual('test@example.com');
      expect(result.first_name).toEqual('John');
      expect(result.last_name).toEqual('Doe');
      expect(result.phone).toEqual('+1234567890');
      expect(result.role).toEqual('customer');
      expect(result.is_active).toBe(true);
      expect(result.email_verified).toBe(false);
      expect(result.id).toBeDefined();
      expect(result.created_at).toBeInstanceOf(Date);
      expect(result.updated_at).toBeInstanceOf(Date);

      // Validate password is hashed
      expect(result.password_hash).toBeDefined();
      expect(result.password_hash).not.toEqual('securePassword123');
      expect(result.password_hash).toContain(':'); // Should contain salt separator
      
      // Verify password hash is valid
      const isPasswordValid = verifyPasswordHash('securePassword123', result.password_hash);
      expect(isPasswordValid).toBe(true);
    });

    it('should save user to database', async () => {
      const result = await registerUser(testRegisterInput);

      const users = await db.select()
        .from(usersTable)
        .where(eq(usersTable.id, result.id))
        .execute();

      expect(users).toHaveLength(1);
      expect(users[0].email).toEqual('test@example.com');
      expect(users[0].first_name).toEqual('John');
      expect(users[0].role).toEqual('customer');
    });

    it('should register user without phone number', async () => {
      const inputWithoutPhone: RegisterUserInput = {
        email: 'nophone@example.com',
        password: 'password123',
        first_name: 'Jane',
        last_name: 'Smith',
        role: 'vendor'
      };

      const result = await registerUser(inputWithoutPhone);

      expect(result.phone).toBeNull();
      expect(result.role).toEqual('vendor');
    });

    it('should throw error for duplicate email', async () => {
      await registerUser(testRegisterInput);

      await expect(registerUser(testRegisterInput))
        .rejects
        .toThrow(/email already exists/i);
    });

    it('should register users with different roles', async () => {
      const adminInput: RegisterUserInput = {
        email: 'admin@example.com',
        password: 'adminPassword123',
        first_name: 'Admin',
        last_name: 'User',
        role: 'admin'
      };

      const result = await registerUser(adminInput);

      expect(result.role).toEqual('admin');
      expect(result.email).toEqual('admin@example.com');
    });

    it('should generate different hashes for same password', async () => {
      const user1 = await registerUser({
        ...testRegisterInput,
        email: 'user1@example.com'
      });

      const user2 = await registerUser({
        ...testRegisterInput,
        email: 'user2@example.com'
      });

      // Same password should produce different hashes due to random salt
      expect(user1.password_hash).not.toEqual(user2.password_hash);
    });
  });

  describe('loginUser', () => {
    beforeEach(async () => {
      // Create a user for login tests
      await registerUser(testRegisterInput);
    });

    it('should login user with valid credentials', async () => {
      const result = await loginUser(testLoginInput);

      // Validate user data
      expect(result.user.email).toEqual('test@example.com');
      expect(result.user.first_name).toEqual('John');
      expect(result.user.role).toEqual('customer');
      expect(result.user.is_active).toBe(true);

      // Validate token
      expect(result.token).toBeDefined();
      expect(typeof result.token).toBe('string');
      expect(result.token.split('.')).toHaveLength(3); // JWT format

      // Verify token payload
      const decoded = decodeJWT(result.token);
      expect(decoded.userId).toEqual(result.user.id);
      expect(decoded.email).toEqual('test@example.com');
      expect(decoded.role).toEqual('customer');
      expect(decoded.exp).toBeGreaterThan(Math.floor(Date.now() / 1000)); // Should not be expired
    });

    it('should throw error for invalid email', async () => {
      const invalidInput: LoginInput = {
        email: 'nonexistent@example.com',
        password: 'securePassword123'
      };

      await expect(loginUser(invalidInput))
        .rejects
        .toThrow(/invalid email or password/i);
    });

    it('should throw error for invalid password', async () => {
      const invalidInput: LoginInput = {
        email: 'test@example.com',
        password: 'wrongPassword'
      };

      await expect(loginUser(invalidInput))
        .rejects
        .toThrow(/invalid email or password/i);
    });

    it('should throw error for inactive user', async () => {
      // Deactivate the user
      await db.update(usersTable)
        .set({ is_active: false })
        .where(eq(usersTable.email, 'test@example.com'))
        .execute();

      await expect(loginUser(testLoginInput))
        .rejects
        .toThrow(/account is deactivated/i);
    });
  });

  describe('verifyToken', () => {
    let validToken: string;
    let userId: number;

    beforeEach(async () => {
      // Create user and get valid token
      const user = await registerUser(testRegisterInput);
      const loginResult = await loginUser(testLoginInput);
      validToken = loginResult.token;
      userId = user.id;
    });

    it('should verify valid token and return user', async () => {
      const result = await verifyToken(validToken);

      expect(result.id).toEqual(userId);
      expect(result.email).toEqual('test@example.com');
      expect(result.first_name).toEqual('John');
      expect(result.role).toEqual('customer');
      expect(result.is_active).toBe(true);
    });

    it('should throw error for invalid token format', async () => {
      const invalidToken = 'invalid.token';

      await expect(verifyToken(invalidToken))
        .rejects
        .toThrow(/invalid token format/i);
    });

    it('should throw error for invalid signature', async () => {
      // Create token with wrong signature
      const parts = validToken.split('.');
      const invalidToken = `${parts[0]}.${parts[1]}.invalidSignature`;

      await expect(verifyToken(invalidToken))
        .rejects
        .toThrow(/invalid signature/i);
    });

    it('should throw error for expired token', async () => {
      // Create an expired token manually
      const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
      const payload = Buffer.from(JSON.stringify({
        userId,
        email: 'test@example.com',
        role: 'customer',
        exp: Math.floor(Date.now() / 1000) - 3600 // Expired 1 hour ago
      })).toString('base64url');

      const signature = createHash('sha256')
        .update(`${header}.${payload}`)
        .update(JWT_SECRET)
        .digest('base64url');

      const expiredToken = `${header}.${payload}.${signature}`;

      await expect(verifyToken(expiredToken))
        .rejects
        .toThrow(/token expired/i);
    });

    it('should throw error for token with non-existent user', async () => {
      // Create token with non-existent user ID
      const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
      const payload = Buffer.from(JSON.stringify({
        userId: 99999,
        email: 'fake@example.com',
        role: 'customer',
        exp: Math.floor(Date.now() / 1000) + 3600
      })).toString('base64url');

      const signature = createHash('sha256')
        .update(`${header}.${payload}`)
        .update(JWT_SECRET)
        .digest('base64url');

      const tokenWithFakeUser = `${header}.${payload}.${signature}`;

      await expect(verifyToken(tokenWithFakeUser))
        .rejects
        .toThrow(/user not found/i);
    });

    it('should throw error for token with inactive user', async () => {
      // Deactivate the user
      await db.update(usersTable)
        .set({ is_active: false })
        .where(eq(usersTable.id, userId))
        .execute();

      await expect(verifyToken(validToken))
        .rejects
        .toThrow(/account is deactivated/i);
    });
  });
});