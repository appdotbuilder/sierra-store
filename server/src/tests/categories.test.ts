import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { categoriesTable } from '../db/schema';
import { type CreateCategoryInput } from '../schema';
import {
  getCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  getSubcategories,
  toggleCategoryStatus,
  getRootCategories
} from '../handlers/categories';
import { eq } from 'drizzle-orm';

// Test inputs
const testCategoryInput: CreateCategoryInput = {
  name: 'Electronics',
  description: 'Electronic devices and accessories',
  is_active: true
};

const testSubcategoryInput: CreateCategoryInput = {
  name: 'Smartphones',
  description: 'Mobile phones and accessories',
  parent_id: 1, // Will be updated after creating parent
  is_active: true
};

describe('Categories Handler', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  describe('createCategory', () => {
    it('should create a root category', async () => {
      const result = await createCategory(testCategoryInput);

      expect(result.name).toBe('Electronics');
      expect(result.description).toBe('Electronic devices and accessories');
      expect(result.parent_id).toBeNull();
      expect(result.is_active).toBe(true);
      expect(result.id).toBeDefined();
      expect(result.created_at).toBeInstanceOf(Date);
      expect(result.updated_at).toBeInstanceOf(Date);
    });

    it('should create a subcategory with valid parent', async () => {
      // Create parent category first
      const parentCategory = await createCategory(testCategoryInput);

      // Create subcategory
      const subcategoryInput = {
        ...testSubcategoryInput,
        parent_id: parentCategory.id
      };

      const result = await createCategory(subcategoryInput);

      expect(result.name).toBe('Smartphones');
      expect(result.parent_id).toBe(parentCategory.id);
      expect(result.is_active).toBe(true);
    });

    it('should save category to database', async () => {
      const result = await createCategory(testCategoryInput);

      const categories = await db.select()
        .from(categoriesTable)
        .where(eq(categoriesTable.id, result.id))
        .execute();

      expect(categories).toHaveLength(1);
      expect(categories[0].name).toBe('Electronics');
      expect(categories[0].is_active).toBe(true);
    });

    it('should handle category with minimal data', async () => {
      const minimalInput: CreateCategoryInput = {
        name: 'Simple Category',
        is_active: true
      };

      const result = await createCategory(minimalInput);

      expect(result.name).toBe('Simple Category');
      expect(result.description).toBeNull();
      expect(result.parent_id).toBeNull();
    });

    it('should throw error for non-existent parent category', async () => {
      const invalidInput = {
        ...testSubcategoryInput,
        parent_id: 999
      };

      await expect(createCategory(invalidInput)).rejects.toThrow(/parent category not found/i);
    });
  });

  describe('getCategories', () => {
    it('should return all active categories', async () => {
      // Create test categories
      const category1 = await createCategory(testCategoryInput);
      const category2 = await createCategory({
        name: 'Clothing',
        description: 'Fashion and apparel',
        is_active: true
      });

      // Create inactive category
      await createCategory({
        name: 'Inactive Category',
        description: 'This should not appear',
        is_active: false
      });

      const results = await getCategories();

      expect(results).toHaveLength(2);
      expect(results.map(c => c.name)).toContain('Electronics');
      expect(results.map(c => c.name)).toContain('Clothing');
      expect(results.map(c => c.name)).not.toContain('Inactive Category');
    });

    it('should return empty array when no active categories exist', async () => {
      const results = await getCategories();
      expect(results).toHaveLength(0);
    });
  });

  describe('getCategoryById', () => {
    it('should return category by ID', async () => {
      const createdCategory = await createCategory(testCategoryInput);

      const result = await getCategoryById(createdCategory.id);

      expect(result).not.toBeNull();
      expect(result!.id).toBe(createdCategory.id);
      expect(result!.name).toBe('Electronics');
    });

    it('should return null for non-existent category', async () => {
      const result = await getCategoryById(999);
      expect(result).toBeNull();
    });

    it('should return inactive categories', async () => {
      const category = await createCategory({
        ...testCategoryInput,
        is_active: false
      });

      const result = await getCategoryById(category.id);
      expect(result).not.toBeNull();
      expect(result!.is_active).toBe(false);
    });
  });

  describe('updateCategory', () => {
    it('should update category name', async () => {
      const category = await createCategory(testCategoryInput);

      const result = await updateCategory(category.id, {
        name: 'Updated Electronics'
      });

      expect(result.name).toBe('Updated Electronics');
      expect(result.description).toBe('Electronic devices and accessories');
      expect(result.id).toBe(category.id);
    });

    it('should update multiple fields', async () => {
      const category = await createCategory(testCategoryInput);

      const result = await updateCategory(category.id, {
        name: 'New Name',
        description: 'New Description',
        is_active: false
      });

      expect(result.name).toBe('New Name');
      expect(result.description).toBe('New Description');
      expect(result.is_active).toBe(false);
    });

    it('should update parent category', async () => {
      const parentCategory = await createCategory(testCategoryInput);
      const childCategory = await createCategory({
        name: 'Child Category',
        description: 'Child description',
        is_active: true
      });

      const result = await updateCategory(childCategory.id, {
        parent_id: parentCategory.id
      });

      expect(result.parent_id).toBe(parentCategory.id);
    });

    it('should throw error for non-existent category', async () => {
      await expect(updateCategory(999, { name: 'New Name' }))
        .rejects.toThrow(/category not found/i);
    });

    it('should throw error for non-existent parent category', async () => {
      const category = await createCategory(testCategoryInput);

      await expect(updateCategory(category.id, { parent_id: 999 }))
        .rejects.toThrow(/parent category not found/i);
    });

    it('should prevent category from being its own parent', async () => {
      const category = await createCategory(testCategoryInput);

      await expect(updateCategory(category.id, { parent_id: category.id }))
        .rejects.toThrow(/cannot be its own parent/i);
    });
  });

  describe('getSubcategories', () => {
    it('should return active subcategories', async () => {
      const parentCategory = await createCategory(testCategoryInput);

      // Create active subcategories
      await createCategory({
        name: 'Smartphones',
        description: 'Mobile phones',
        parent_id: parentCategory.id,
        is_active: true
      });

      await createCategory({
        name: 'Laptops',
        description: 'Portable computers',
        parent_id: parentCategory.id,
        is_active: true
      });

      // Create inactive subcategory
      await createCategory({
        name: 'Inactive Sub',
        description: 'Should not appear',
        parent_id: parentCategory.id,
        is_active: false
      });

      const results = await getSubcategories(parentCategory.id);

      expect(results).toHaveLength(2);
      expect(results.map(c => c.name)).toContain('Smartphones');
      expect(results.map(c => c.name)).toContain('Laptops');
      expect(results.map(c => c.name)).not.toContain('Inactive Sub');
    });

    it('should return empty array for category with no subcategories', async () => {
      const category = await createCategory(testCategoryInput);

      const results = await getSubcategories(category.id);
      expect(results).toHaveLength(0);
    });
  });

  describe('toggleCategoryStatus', () => {
    it('should toggle category to inactive', async () => {
      const category = await createCategory(testCategoryInput);

      const result = await toggleCategoryStatus(category.id, false);

      expect(result.is_active).toBe(false);
      expect(result.id).toBe(category.id);
    });

    it('should toggle category to active', async () => {
      const category = await createCategory({
        ...testCategoryInput,
        is_active: false
      });

      const result = await toggleCategoryStatus(category.id, true);

      expect(result.is_active).toBe(true);
    });

    it('should throw error for non-existent category', async () => {
      await expect(toggleCategoryStatus(999, false))
        .rejects.toThrow(/category not found/i);
    });
  });

  describe('getRootCategories', () => {
    it('should return only root categories', async () => {
      // Create root categories
      const root1 = await createCategory({
        name: 'Electronics',
        description: 'Electronics category',
        is_active: true
      });

      const root2 = await createCategory({
        name: 'Clothing',
        description: 'Clothing category',
        is_active: true
      });

      // Create subcategory
      await createCategory({
        name: 'Smartphones',
        description: 'Mobile phones',
        parent_id: root1.id,
        is_active: true
      });

      const results = await getRootCategories();

      expect(results).toHaveLength(2);
      expect(results.map(c => c.name)).toContain('Electronics');
      expect(results.map(c => c.name)).toContain('Clothing');
      expect(results.map(c => c.name)).not.toContain('Smartphones');
    });

    it('should return empty array when no root categories exist', async () => {
      const results = await getRootCategories();
      expect(results).toHaveLength(0);
    });

    it('should not return inactive root categories', async () => {
      await createCategory({
        name: 'Active Root',
        description: 'Active category',
        is_active: true
      });

      await createCategory({
        name: 'Inactive Root',
        description: 'Inactive category',
        is_active: false
      });

      const results = await getRootCategories();

      expect(results).toHaveLength(1);
      expect(results[0].name).toBe('Active Root');
    });
  });
});