import { db } from '../db';
import { citiesTable } from '../db/schema';
import { type City, type CreateCityInput } from '../schema';
import { eq } from 'drizzle-orm';

// Get all cities in Sierra Leone
export async function getCities(): Promise<City[]> {
  try {
    const results = await db.select()
      .from(citiesTable)
      .execute();

    return results;
  } catch (error) {
    console.error('Failed to fetch cities:', error);
    throw error;
  }
}

// Create a new city (admin only)
export async function createCity(input: CreateCityInput): Promise<City> {
  try {
    const result = await db.insert(citiesTable)
      .values({
        name: input.name
      })
      .returning()
      .execute();

    return result[0];
  } catch (error) {
    console.error('City creation failed:', error);
    throw error;
  }
}

// Get city by ID
export async function getCityById(cityId: number): Promise<City> {
  try {
    const results = await db.select()
      .from(citiesTable)
      .where(eq(citiesTable.id, cityId))
      .execute();

    if (results.length === 0) {
      throw new Error('City not found');
    }

    return results[0];
  } catch (error) {
    console.error('Failed to fetch city by ID:', error);
    throw error;
  }
}