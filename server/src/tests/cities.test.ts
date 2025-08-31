import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { citiesTable } from '../db/schema';
import { type CreateCityInput } from '../schema';
import { getCities, createCity, getCityById } from '../handlers/cities';
import { eq } from 'drizzle-orm';

// Test input data
const testCityInput: CreateCityInput = {
  name: 'Freetown'
};

const testCityInput2: CreateCityInput = {
  name: 'Bo'
};

describe('cities handler', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  describe('createCity', () => {
    it('should create a city', async () => {
      const result = await createCity(testCityInput);

      expect(result.name).toEqual('Freetown');
      expect(result.id).toBeDefined();
      expect(result.created_at).toBeInstanceOf(Date);
    });

    it('should save city to database', async () => {
      const result = await createCity(testCityInput);

      const cities = await db.select()
        .from(citiesTable)
        .where(eq(citiesTable.id, result.id))
        .execute();

      expect(cities).toHaveLength(1);
      expect(cities[0].name).toEqual('Freetown');
      expect(cities[0].created_at).toBeInstanceOf(Date);
    });

    it('should reject duplicate city names', async () => {
      await createCity(testCityInput);

      await expect(createCity(testCityInput)).rejects.toThrow();
    });

    it('should handle empty city name', async () => {
      const emptyInput: CreateCityInput = { name: '' };

      // This should be caught by Zod validation before reaching the handler
      // but the handler should still work if it receives this input
      const result = await createCity(emptyInput);
      expect(result.name).toEqual('');
    });
  });

  describe('getCities', () => {
    it('should return empty array when no cities exist', async () => {
      const result = await getCities();

      expect(result).toEqual([]);
    });

    it('should return all cities', async () => {
      await createCity(testCityInput);
      await createCity(testCityInput2);

      const result = await getCities();

      expect(result).toHaveLength(2);
      expect(result[0].name).toEqual('Freetown');
      expect(result[1].name).toEqual('Bo');
      expect(result[0].created_at).toBeInstanceOf(Date);
      expect(result[1].created_at).toBeInstanceOf(Date);
    });

    it('should return cities ordered by creation', async () => {
      const firstCity = await createCity(testCityInput);
      const secondCity = await createCity(testCityInput2);

      const result = await getCities();

      expect(result).toHaveLength(2);
      expect(result[0].id).toEqual(firstCity.id);
      expect(result[1].id).toEqual(secondCity.id);
    });
  });

  describe('getCityById', () => {
    it('should get city by ID', async () => {
      const createdCity = await createCity(testCityInput);

      const result = await getCityById(createdCity.id);

      expect(result.id).toEqual(createdCity.id);
      expect(result.name).toEqual('Freetown');
      expect(result.created_at).toBeInstanceOf(Date);
    });

    it('should throw error when city not found', async () => {
      const nonExistentId = 999;

      await expect(getCityById(nonExistentId)).rejects.toThrow(/City not found/i);
    });

    it('should handle multiple cities and return correct one', async () => {
      const city1 = await createCity(testCityInput);
      const city2 = await createCity(testCityInput2);

      const result1 = await getCityById(city1.id);
      const result2 = await getCityById(city2.id);

      expect(result1.id).toEqual(city1.id);
      expect(result1.name).toEqual('Freetown');
      expect(result2.id).toEqual(city2.id);
      expect(result2.name).toEqual('Bo');
    });
  });
});