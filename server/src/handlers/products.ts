import { db } from '../db';
import { productsTable, vendorProfilesTable, categoriesTable, citiesTable } from '../db/schema';
import { type Product, type CreateProductInput, type UpdateProductInput, type ProductFilterInput } from '../schema';
import { eq, and, desc, asc, gte, lte, ilike, or, count, SQL } from 'drizzle-orm';

// Create a new product (vendor only)
export async function createProduct(vendorId: number, input: CreateProductInput): Promise<Product> {
  try {
    // Verify vendor exists
    const vendor = await db.select().from(vendorProfilesTable).where(eq(vendorProfilesTable.id, vendorId)).execute();
    if (vendor.length === 0) {
      throw new Error('Vendor not found');
    }

    // Verify category exists
    const category = await db.select().from(categoriesTable).where(eq(categoriesTable.id, input.category_id)).execute();
    if (category.length === 0) {
      throw new Error('Category not found');
    }

    const result = await db.insert(productsTable)
      .values({
        vendor_id: vendorId,
        category_id: input.category_id,
        name: input.name,
        description: input.description,
        price: input.price.toString(),
        compare_price: input.compare_price?.toString(),
        sku: input.sku,
        status: input.status,
        is_featured: input.is_featured,
        weight: input.weight?.toString(),
        meta_title: input.meta_title,
        meta_description: input.meta_description
      })
      .returning()
      .execute();

    const product = result[0];
    return {
      ...product,
      price: parseFloat(product.price),
      compare_price: product.compare_price ? parseFloat(product.compare_price) : null,
      weight: product.weight ? parseFloat(product.weight) : null
    };
  } catch (error) {
    console.error('Product creation failed:', error);
    throw error;
  }
}

// Get product by ID
export async function getProductById(productId: number): Promise<Product | null> {
  try {
    const result = await db.select()
      .from(productsTable)
      .where(eq(productsTable.id, productId))
      .execute();

    if (result.length === 0) {
      return null;
    }

    const product = result[0];
    return {
      ...product,
      price: parseFloat(product.price),
      compare_price: product.compare_price ? parseFloat(product.compare_price) : null,
      weight: product.weight ? parseFloat(product.weight) : null
    };
  } catch (error) {
    console.error('Get product by ID failed:', error);
    throw error;
  }
}

// Get products with filtering
export async function getProducts(filters: ProductFilterInput): Promise<{ products: Product[]; total: number }> {
  try {
    const conditions: SQL<unknown>[] = [];

    if (filters.category_id !== undefined) {
      conditions.push(eq(productsTable.category_id, filters.category_id));
    }

    if (filters.vendor_id !== undefined) {
      conditions.push(eq(productsTable.vendor_id, filters.vendor_id));
    }

    if (filters.min_price !== undefined) {
      conditions.push(gte(productsTable.price, filters.min_price.toString()));
    }

    if (filters.max_price !== undefined) {
      conditions.push(lte(productsTable.price, filters.max_price.toString()));
    }

    if (filters.status !== undefined) {
      conditions.push(eq(productsTable.status, filters.status));
    }

    if (filters.is_featured !== undefined) {
      conditions.push(eq(productsTable.is_featured, filters.is_featured));
    }

    if (filters.search) {
      conditions.push(
        or(
          ilike(productsTable.name, `%${filters.search}%`),
          ilike(productsTable.description, `%${filters.search}%`)
        )!
      );
    }

    // Get total count
    const totalResult = conditions.length === 0
      ? await db.select({ count: count() }).from(productsTable).execute()
      : await db.select({ count: count() })
          .from(productsTable)
          .where(conditions.length === 1 ? conditions[0] : and(...conditions))
          .execute();
    const total = totalResult[0].count;

    // Get paginated results
    const offset = (filters.page - 1) * filters.limit;
    const results = conditions.length === 0
      ? await db.select()
          .from(productsTable)
          .orderBy(desc(productsTable.created_at))
          .limit(filters.limit)
          .offset(offset)
          .execute()
      : await db.select()
          .from(productsTable)
          .where(conditions.length === 1 ? conditions[0] : and(...conditions))
          .orderBy(desc(productsTable.created_at))
          .limit(filters.limit)
          .offset(offset)
          .execute();

    const products = results.map(product => ({
      ...product,
      price: parseFloat(product.price),
      compare_price: product.compare_price ? parseFloat(product.compare_price) : null,
      weight: product.weight ? parseFloat(product.weight) : null
    }));

    return { products, total };
  } catch (error) {
    console.error('Get products failed:', error);
    throw error;
  }
}

// Get vendor's products
export async function getVendorProducts(vendorId: number, filters?: Partial<ProductFilterInput>): Promise<Product[]> {
  try {
    const conditions: SQL<unknown>[] = [eq(productsTable.vendor_id, vendorId)];

    if (filters?.status) {
      conditions.push(eq(productsTable.status, filters.status));
    }

    if (filters?.is_featured !== undefined) {
      conditions.push(eq(productsTable.is_featured, filters.is_featured));
    }

    if (filters?.search) {
      conditions.push(
        or(
          ilike(productsTable.name, `%${filters.search}%`),
          ilike(productsTable.description, `%${filters.search}%`)
        )!
      );
    }

    const results = await db.select()
      .from(productsTable)
      .where(and(...conditions))
      .orderBy(desc(productsTable.created_at))
      .execute();

    return results.map(product => ({
      ...product,
      price: parseFloat(product.price),
      compare_price: product.compare_price ? parseFloat(product.compare_price) : null,
      weight: product.weight ? parseFloat(product.weight) : null
    }));
  } catch (error) {
    console.error('Get vendor products failed:', error);
    throw error;
  }
}

// Update product (vendor only - own products)
export async function updateProduct(vendorId: number, input: UpdateProductInput): Promise<Product> {
  try {
    // Verify product exists and belongs to vendor
    const existingProduct = await db.select()
      .from(productsTable)
      .where(
        and(
          eq(productsTable.id, input.id),
          eq(productsTable.vendor_id, vendorId)
        )
      )
      .execute();

    if (existingProduct.length === 0) {
      throw new Error('Product not found or access denied');
    }

    // Verify category exists if provided
    if (input.category_id) {
      const category = await db.select().from(categoriesTable).where(eq(categoriesTable.id, input.category_id)).execute();
      if (category.length === 0) {
        throw new Error('Category not found');
      }
    }

    const updateData: any = {};
    if (input.category_id !== undefined) updateData.category_id = input.category_id;
    if (input.name !== undefined) updateData.name = input.name;
    if (input.description !== undefined) updateData.description = input.description;
    if (input.price !== undefined) updateData.price = input.price.toString();
    if (input.compare_price !== undefined) updateData.compare_price = input.compare_price?.toString();
    if (input.sku !== undefined) updateData.sku = input.sku;
    if (input.status !== undefined) updateData.status = input.status;
    if (input.is_featured !== undefined) updateData.is_featured = input.is_featured;
    if (input.weight !== undefined) updateData.weight = input.weight?.toString();
    if (input.meta_title !== undefined) updateData.meta_title = input.meta_title;
    if (input.meta_description !== undefined) updateData.meta_description = input.meta_description;
    updateData.updated_at = new Date();

    const result = await db.update(productsTable)
      .set(updateData)
      .where(eq(productsTable.id, input.id))
      .returning()
      .execute();

    const product = result[0];
    return {
      ...product,
      price: parseFloat(product.price),
      compare_price: product.compare_price ? parseFloat(product.compare_price) : null,
      weight: product.weight ? parseFloat(product.weight) : null
    };
  } catch (error) {
    console.error('Product update failed:', error);
    throw error;
  }
}

// Delete product (vendor only - own products)
export async function deleteProduct(vendorId: number, productId: number): Promise<boolean> {
  try {
    // Verify product exists and belongs to vendor
    const existingProduct = await db.select()
      .from(productsTable)
      .where(
        and(
          eq(productsTable.id, productId),
          eq(productsTable.vendor_id, vendorId)
        )
      )
      .execute();

    if (existingProduct.length === 0) {
      throw new Error('Product not found or access denied');
    }

    const result = await db.delete(productsTable)
      .where(eq(productsTable.id, productId))
      .execute();

    return true;
  } catch (error) {
    console.error('Product deletion failed:', error);
    throw error;
  }
}

// Get featured products
export async function getFeaturedProducts(limit?: number): Promise<Product[]> {
  try {
    let query = db.select()
      .from(productsTable)
      .where(
        and(
          eq(productsTable.is_featured, true),
          eq(productsTable.status, 'published')
        )
      )
      .orderBy(desc(productsTable.created_at));

    if (limit) {
      const results = await query.limit(limit).execute();
      return results.map(product => ({
        ...product,
        price: parseFloat(product.price),
        compare_price: product.compare_price ? parseFloat(product.compare_price) : null,
        weight: product.weight ? parseFloat(product.weight) : null
      }));
    }

    const results = await query.execute();

    return results.map(product => ({
      ...product,
      price: parseFloat(product.price),
      compare_price: product.compare_price ? parseFloat(product.compare_price) : null,
      weight: product.weight ? parseFloat(product.weight) : null
    }));
  } catch (error) {
    console.error('Get featured products failed:', error);
    throw error;
  }
}

// Search products by text
export async function searchProducts(query: string, filters?: Partial<ProductFilterInput>): Promise<{ products: Product[]; total: number }> {
  try {
    const searchFilters: ProductFilterInput = {
      search: query,
      page: filters?.page || 1,
      limit: filters?.limit || 20,
      ...filters
    };

    return await getProducts(searchFilters);
  } catch (error) {
    console.error('Search products failed:', error);
    throw error;
  }
}

// Get products by category
export async function getProductsByCategory(categoryId: number, filters?: Partial<ProductFilterInput>): Promise<{ products: Product[]; total: number }> {
  try {
    const categoryFilters: ProductFilterInput = {
      category_id: categoryId,
      page: filters?.page || 1,
      limit: filters?.limit || 20,
      ...filters
    };

    return await getProducts(categoryFilters);
  } catch (error) {
    console.error('Get products by category failed:', error);
    throw error;
  }
}

// Update product status (admin can moderate any product)
export async function updateProductStatus(productId: number, status: 'draft' | 'published' | 'out_of_stock' | 'discontinued', isAdmin: boolean = false): Promise<Product> {
  try {
    // Verify product exists
    const existingProduct = await db.select()
      .from(productsTable)
      .where(eq(productsTable.id, productId))
      .execute();

    if (existingProduct.length === 0) {
      throw new Error('Product not found');
    }

    const result = await db.update(productsTable)
      .set({ 
        status,
        updated_at: new Date()
      })
      .where(eq(productsTable.id, productId))
      .returning()
      .execute();

    const product = result[0];
    return {
      ...product,
      price: parseFloat(product.price),
      compare_price: product.compare_price ? parseFloat(product.compare_price) : null,
      weight: product.weight ? parseFloat(product.weight) : null
    };
  } catch (error) {
    console.error('Update product status failed:', error);
    throw error;
  }
}