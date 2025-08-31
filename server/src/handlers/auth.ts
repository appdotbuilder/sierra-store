import { createHash, randomBytes, pbkdf2Sync } from 'crypto';
import { db } from '../db';
import { usersTable } from '../db/schema';
import { type RegisterUserInput, type LoginInput, type User } from '../schema';
import { eq } from 'drizzle-orm';

const JWT_SECRET = process.env['JWT_SECRET'] || 'your-secret-key-here';
const SALT_LENGTH = 32;
const ITERATIONS = 100000;
const KEY_LENGTH = 64;

// Simple JWT implementation using crypto
const createJWT = (payload: any, secret: string, expiresIn: string = '24h'): string => {
  const header = {
    alg: 'HS256',
    typ: 'JWT'
  };

  const now = Math.floor(Date.now() / 1000);
  const exp = now + (expiresIn === '24h' ? 24 * 60 * 60 : parseInt(expiresIn));

  const jwtPayload = {
    ...payload,
    iat: now,
    exp
  };

  const encodedHeader = Buffer.from(JSON.stringify(header)).toString('base64url');
  const encodedPayload = Buffer.from(JSON.stringify(jwtPayload)).toString('base64url');
  
  const signature = createHash('sha256')
    .update(`${encodedHeader}.${encodedPayload}`)
    .update(secret)
    .digest('base64url');

  return `${encodedHeader}.${encodedPayload}.${signature}`;
};

const verifyJWT = (token: string, secret: string): any => {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid token format');
  }

  const [encodedHeader, encodedPayload, signature] = parts;
  
  // Verify signature
  const expectedSignature = createHash('sha256')
    .update(`${encodedHeader}.${encodedPayload}`)
    .update(secret)
    .digest('base64url');

  if (signature !== expectedSignature) {
    throw new Error('Invalid signature');
  }

  // Decode payload
  const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString());
  
  // Check expiration
  const now = Math.floor(Date.now() / 1000);
  if (payload.exp && payload.exp < now) {
    throw new Error('Token expired');
  }

  return payload;
};

const hashPassword = (password: string): { hash: string; salt: string } => {
  const salt = randomBytes(SALT_LENGTH).toString('hex');
  const hash = pbkdf2Sync(password, salt, ITERATIONS, KEY_LENGTH, 'sha256').toString('hex');
  return { hash, salt };
};

const verifyPassword = (password: string, hash: string, salt: string): boolean => {
  const derivedHash = pbkdf2Sync(password, salt, ITERATIONS, KEY_LENGTH, 'sha256').toString('hex');
  return hash === derivedHash;
};

// Register a new user (customer, vendor, or admin)
export const registerUser = async (input: RegisterUserInput): Promise<User> => {
  try {
    // Check if user already exists
    const existingUsers = await db.select()
      .from(usersTable)
      .where(eq(usersTable.email, input.email))
      .execute();

    if (existingUsers.length > 0) {
      throw new Error('User with this email already exists');
    }

    // Hash the password
    const { hash, salt } = hashPassword(input.password);
    const password_hash = `${hash}:${salt}`;

    // Insert new user
    const result = await db.insert(usersTable)
      .values({
        email: input.email,
        password_hash,
        first_name: input.first_name,
        last_name: input.last_name,
        phone: input.phone || null,
        role: input.role
      })
      .returning()
      .execute();

    const user = result[0];
    return {
      ...user
    };
  } catch (error) {
    console.error('User registration failed:', error);
    throw error;
  }
};

// Login user with email and password
export const loginUser = async (input: LoginInput): Promise<{ user: User; token: string }> => {
  try {
    // Find user by email
    const users = await db.select()
      .from(usersTable)
      .where(eq(usersTable.email, input.email))
      .execute();

    if (users.length === 0) {
      throw new Error('Invalid email or password');
    }

    const user = users[0];

    // Check if user is active
    if (!user.is_active) {
      throw new Error('Account is deactivated');
    }

    // Verify password
    const [hash, salt] = user.password_hash.split(':');
    const isPasswordValid = verifyPassword(input.password, hash, salt);
    if (!isPasswordValid) {
      throw new Error('Invalid email or password');
    }

    // Generate JWT token
    const token = createJWT(
      { 
        userId: user.id, 
        email: user.email, 
        role: user.role 
      },
      JWT_SECRET,
      '24h'
    );

    return {
      user: {
        ...user
      },
      token
    };
  } catch (error) {
    console.error('User login failed:', error);
    throw error;
  }
};

// Verify JWT token and return user data
export const verifyToken = async (token: string): Promise<User> => {
  try {
    // Verify JWT token
    const decoded = verifyJWT(token, JWT_SECRET) as { userId: number; email: string; role: string };

    // Find user by ID
    const users = await db.select()
      .from(usersTable)
      .where(eq(usersTable.id, decoded.userId))
      .execute();

    if (users.length === 0) {
      throw new Error('User not found');
    }

    const user = users[0];

    // Check if user is still active
    if (!user.is_active) {
      throw new Error('Account is deactivated');
    }

    return {
      ...user
    };
  } catch (error) {
    console.error('Token verification failed:', error);
    throw error;
  }
};