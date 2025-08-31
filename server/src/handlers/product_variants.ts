import { db } from '../db';
import { productVariantsTable, productsTable, vendorProfilesTable } from '../db/schema';
import { type ProductVariant, type CreateProductVariantInput } from '../schema';
import { eq, and, lte, SQL } from 'drizzle-orm';

// Create product variant
export async function createProductVariant(vendorId: number, input: CreateProductVariantInput): Promise<ProductVariant> {
  try {
    // First verify that the vendor owns the product
    const productOwnership = await db.select()
      .from(productsTable)
      .where(and(
        eq(productsTable.id, input.product_id),
        eq(productsTable.vendor_id, vendorId)
      ))
      .execute();

    if (productOwnership.length === 0) {
      throw new Error('Product not found or not owned by vendor');
    }

    // Insert the new product variant
    const result = await db.insert(productVariantsTable)
      .values({
        product_id: input.product_id,
        variant_name: input.variant_name,
        variant_value: input.variant_value,
        price_adjustment: input.price_adjustment.toString(),
        stock_quantity: input.stock_quantity,
        low_stock_threshold: input.low_stock_threshold,
        sku: input.sku || null,
        is_active: input.is_active
      })
      .returning()
      .execute();

    const variant = result[0];
    return {
      ...variant,
      price_adjustment: parseFloat(variant.price_adjustment)
    };
  } catch (error) {
    console.error('Product variant creation failed:', error);
    throw error;
  }
}

// Get product variants
export async function getProductVariants(productId: number): Promise<ProductVariant[]> {
  try {
    const results = await db.select()
      .from(productVariantsTable)
      .where(eq(productVariantsTable.product_id, productId))
      .execute();

    return results.map(variant => ({
      ...variant,
      price_adjustment: parseFloat(variant.price_adjustment)
    }));
  } catch (error) {
    console.error('Failed to fetch product variants:', error);
    throw error;
  }
}

// Get variant by ID
export async function getProductVariantById(variantId: number): Promise<ProductVariant | null> {
  try {
    const results = await db.select()
      .from(productVariantsTable)
      .where(eq(productVariantsTable.id, variantId))
      .execute();

    if (results.length === 0) {
      return null;
    }

    const variant = results[0];
    return {
      ...variant,
      price_adjustment: parseFloat(variant.price_adjustment)
    };
  } catch (error) {
    console.error('Failed to fetch product variant:', error);
    throw error;
  }
}

// Update product variant
export async function updateProductVariant(vendorId: number, variantId: number, input: Partial<CreateProductVariantInput>): Promise<ProductVariant> {
  try {
    // First verify that the vendor owns the product associated with this variant
    const variantOwnership = await db.select()
      .from(productVariantsTable)
      .innerJoin(productsTable, eq(productVariantsTable.product_id, productsTable.id))
      .where(and(
        eq(productVariantsTable.id, variantId),
        eq(productsTable.vendor_id, vendorId)
      ))
      .execute();

    if (variantOwnership.length === 0) {
      throw new Error('Product variant not found or not owned by vendor');
    }

    // Build update values, converting numeric fields to strings
    const updateValues: any = {};
    
    if (input.variant_name !== undefined) updateValues.variant_name = input.variant_name;
    if (input.variant_value !== undefined) updateValues.variant_value = input.variant_value;
    if (input.price_adjustment !== undefined) updateValues.price_adjustment = input.price_adjustment.toString();
    if (input.stock_quantity !== undefined) updateValues.stock_quantity = input.stock_quantity;
    if (input.low_stock_threshold !== undefined) updateValues.low_stock_threshold = input.low_stock_threshold;
    if (input.sku !== undefined) updateValues.sku = input.sku || null;
    if (input.is_active !== undefined) updateValues.is_active = input.is_active;

    // Add updated_at timestamp
    updateValues.updated_at = new Date();

    // Update the variant
    const result = await db.update(productVariantsTable)
      .set(updateValues)
      .where(eq(productVariantsTable.id, variantId))
      .returning()
      .execute();

    const variant = result[0];
    return {
      ...variant,
      price_adjustment: parseFloat(variant.price_adjustment)
    };
  } catch (error) {
    console.error('Product variant update failed:', error);
    throw error;
  }
}

// Delete product variant
export async function deleteProductVariant(vendorId: number, variantId: number): Promise<boolean> {
  try {
    // First verify that the vendor owns the product associated with this variant
    const variantOwnership = await db.select()
      .from(productVariantsTable)
      .innerJoin(productsTable, eq(productVariantsTable.product_id, productsTable.id))
      .where(and(
        eq(productVariantsTable.id, variantId),
        eq(productsTable.vendor_id, vendorId)
      ))
      .execute();

    if (variantOwnership.length === 0) {
      return false;
    }

    // Delete the variant
    const result = await db.delete(productVariantsTable)
      .where(eq(productVariantsTable.id, variantId))
      .returning()
      .execute();

    return result.length > 0;
  } catch (error) {
    console.error('Product variant deletion failed:', error);
    throw error;
  }
}

// Update variant stock
export async function updateVariantStock(vendorId: number, variantId: number, stockQuantity: number): Promise<ProductVariant> {
  try {
    // First verify that the vendor owns the product associated with this variant
    const variantOwnership = await db.select()
      .from(productVariantsTable)
      .innerJoin(productsTable, eq(productVariantsTable.product_id, productsTable.id))
      .where(and(
        eq(productVariantsTable.id, variantId),
        eq(productsTable.vendor_id, vendorId)
      ))
      .execute();

    if (variantOwnership.length === 0) {
      throw new Error('Product variant not found or not owned by vendor');
    }

    // Update only the stock quantity
    const result = await db.update(productVariantsTable)
      .set({
        stock_quantity: stockQuantity,
        updated_at: new Date()
      })
      .where(eq(productVariantsTable.id, variantId))
      .returning()
      .execute();

    const variant = result[0];
    return {
      ...variant,
      price_adjustment: parseFloat(variant.price_adjustment)
    };
  } catch (error) {
    console.error('Variant stock update failed:', error);
    throw error;
  }
}

// Get low stock variants for vendor
export async function getLowStockVariants(vendorId: number): Promise<ProductVariant[]> {
  try {
    const conditions: SQL<unknown>[] = [];
    conditions.push(eq(productsTable.vendor_id, vendorId));
    conditions.push(lte(productVariantsTable.stock_quantity, productVariantsTable.low_stock_threshold));
    conditions.push(eq(productVariantsTable.is_active, true));

    const results = await db.select({
      id: productVariantsTable.id,
      product_id: productVariantsTable.product_id,
      variant_name: productVariantsTable.variant_name,
      variant_value: productVariantsTable.variant_value,
      price_adjustment: productVariantsTable.price_adjustment,
      stock_quantity: productVariantsTable.stock_quantity,
      low_stock_threshold: productVariantsTable.low_stock_threshold,
      sku: productVariantsTable.sku,
      is_active: productVariantsTable.is_active,
      created_at: productVariantsTable.created_at,
      updated_at: productVariantsTable.updated_at
    })
      .from(productVariantsTable)
      .innerJoin(productsTable, eq(productVariantsTable.product_id, productsTable.id))
      .where(and(...conditions))
      .execute();

    return results.map(variant => ({
      ...variant,
      price_adjustment: parseFloat(variant.price_adjustment)
    }));
  } catch (error) {
    console.error('Failed to fetch low stock variants:', error);
    throw error;
  }
}