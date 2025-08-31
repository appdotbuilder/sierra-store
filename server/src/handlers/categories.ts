import { db } from '../db';
import { categoriesTable } from '../db/schema';
import { type Category, type CreateCategoryInput } from '../schema';
import { eq, and, isNull } from 'drizzle-orm';

// Get all categories
export async function getCategories(): Promise<Category[]> {
  try {
    const results = await db.select()
      .from(categoriesTable)
      .where(eq(categoriesTable.is_active, true))
      .execute();

    return results;
  } catch (error) {
    console.error('Failed to fetch categories:', error);
    throw error;
  }
}

// Get category by ID
export async function getCategoryById(categoryId: number): Promise<Category | null> {
  try {
    const results = await db.select()
      .from(categoriesTable)
      .where(eq(categoriesTable.id, categoryId))
      .limit(1)
      .execute();

    return results[0] || null;
  } catch (error) {
    console.error('Failed to fetch category by ID:', error);
    throw error;
  }
}

// Create a new category (admin only)
export async function createCategory(input: CreateCategoryInput): Promise<Category> {
  try {
    // If parent_id is provided, verify the parent category exists
    if (input.parent_id) {
      const parentCategory = await getCategoryById(input.parent_id);
      if (!parentCategory) {
        throw new Error('Parent category not found');
      }
    }

    const result = await db.insert(categoriesTable)
      .values({
        name: input.name,
        description: input.description ?? null,
        parent_id: input.parent_id ?? null,
        is_active: input.is_active
      })
      .returning()
      .execute();

    return result[0];
  } catch (error) {
    console.error('Category creation failed:', error);
    throw error;
  }
}

// Update category (admin only)
export async function updateCategory(categoryId: number, input: {
  name?: string;
  description?: string | null;
  parent_id?: number | null;
  is_active?: boolean;
}): Promise<Category> {
  try {
    // Verify category exists
    const existingCategory = await getCategoryById(categoryId);
    if (!existingCategory) {
      throw new Error('Category not found');
    }

    // If parent_id is being updated, verify the parent category exists
    if (input.parent_id !== undefined && input.parent_id !== null) {
      const parentCategory = await getCategoryById(input.parent_id);
      if (!parentCategory) {
        throw new Error('Parent category not found');
      }

      // Prevent setting self as parent
      if (input.parent_id === categoryId) {
        throw new Error('Category cannot be its own parent');
      }
    }

    const updateData: Partial<typeof categoriesTable.$inferInsert> = {};
    
    if (input.name !== undefined) updateData.name = input.name;
    if (input.description !== undefined) updateData.description = input.description;
    if (input.parent_id !== undefined) updateData.parent_id = input.parent_id;
    if (input.is_active !== undefined) updateData.is_active = input.is_active;

    const result = await db.update(categoriesTable)
      .set(updateData)
      .where(eq(categoriesTable.id, categoryId))
      .returning()
      .execute();

    return result[0];
  } catch (error) {
    console.error('Category update failed:', error);
    throw error;
  }
}

// Get subcategories of a parent category
export async function getSubcategories(parentId: number): Promise<Category[]> {
  try {
    const results = await db.select()
      .from(categoriesTable)
      .where(and(
        eq(categoriesTable.parent_id, parentId),
        eq(categoriesTable.is_active, true)
      ))
      .execute();

    return results;
  } catch (error) {
    console.error('Failed to fetch subcategories:', error);
    throw error;
  }
}

// Toggle category active status (admin only)
export async function toggleCategoryStatus(categoryId: number, isActive: boolean): Promise<Category> {
  try {
    // Verify category exists
    const existingCategory = await getCategoryById(categoryId);
    if (!existingCategory) {
      throw new Error('Category not found');
    }

    const result = await db.update(categoriesTable)
      .set({ is_active: isActive })
      .where(eq(categoriesTable.id, categoryId))
      .returning()
      .execute();

    return result[0];
  } catch (error) {
    console.error('Category status toggle failed:', error);
    throw error;
  }
}

// Get root categories (categories with no parent)
export async function getRootCategories(): Promise<Category[]> {
  try {
    const results = await db.select()
      .from(categoriesTable)
      .where(and(
        isNull(categoriesTable.parent_id),
        eq(categoriesTable.is_active, true)
      ))
      .execute();

    return results;
  } catch (error) {
    console.error('Failed to fetch root categories:', error);
    throw error;
  }
}