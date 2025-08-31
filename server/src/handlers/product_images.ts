import { db } from '../db';
import { productImagesTable, productsTable } from '../db/schema';
import { type ProductImage, type CreateProductImageInput } from '../schema';
import { eq, and, asc } from 'drizzle-orm';

// Add image to product
export async function addProductImage(vendorId: number, input: CreateProductImageInput): Promise<ProductImage> {
  try {
    // First verify that the vendor owns the product
    const productOwnership = await db.select({ id: productsTable.id })
      .from(productsTable)
      .where(and(
        eq(productsTable.id, input.product_id),
        eq(productsTable.vendor_id, vendorId)
      ))
      .execute();

    if (productOwnership.length === 0) {
      throw new Error('Product not found or access denied');
    }

    // Insert the product image
    const result = await db.insert(productImagesTable)
      .values({
        product_id: input.product_id,
        cloudinary_url: input.cloudinary_url,
        cloudinary_public_id: input.cloudinary_public_id,
        alt_text: input.alt_text || null,
        display_order: input.display_order
      })
      .returning()
      .execute();

    return result[0];
  } catch (error) {
    console.error('Add product image failed:', error);
    throw error;
  }
}

// Get product images
export async function getProductImages(productId: number): Promise<ProductImage[]> {
  try {
    const results = await db.select()
      .from(productImagesTable)
      .where(eq(productImagesTable.product_id, productId))
      .orderBy(asc(productImagesTable.display_order), asc(productImagesTable.id))
      .execute();

    return results;
  } catch (error) {
    console.error('Get product images failed:', error);
    throw error;
  }
}

// Update image order and alt text
export async function updateProductImage(vendorId: number, imageId: number, input: { alt_text?: string; display_order?: number }): Promise<ProductImage> {
  try {
    // First verify that the vendor owns the product that this image belongs to
    const ownershipCheck = await db.select({
      imageId: productImagesTable.id,
      productId: productsTable.id
    })
      .from(productImagesTable)
      .innerJoin(productsTable, eq(productImagesTable.product_id, productsTable.id))
      .where(and(
        eq(productImagesTable.id, imageId),
        eq(productsTable.vendor_id, vendorId)
      ))
      .execute();

    if (ownershipCheck.length === 0) {
      throw new Error('Image not found or access denied');
    }

    // Build update object with only provided fields
    const updateData: { alt_text?: string | null; display_order?: number } = {};
    if (input.alt_text !== undefined) {
      updateData.alt_text = input.alt_text || null;
    }
    if (input.display_order !== undefined) {
      updateData.display_order = input.display_order;
    }

    // Update the image
    const result = await db.update(productImagesTable)
      .set(updateData)
      .where(eq(productImagesTable.id, imageId))
      .returning()
      .execute();

    return result[0];
  } catch (error) {
    console.error('Update product image failed:', error);
    throw error;
  }
}

// Delete product image
export async function deleteProductImage(vendorId: number, imageId: number): Promise<boolean> {
  try {
    // First verify that the vendor owns the product that this image belongs to
    const ownershipCheck = await db.select({
      imageId: productImagesTable.id,
      productId: productsTable.id
    })
      .from(productImagesTable)
      .innerJoin(productsTable, eq(productImagesTable.product_id, productsTable.id))
      .where(and(
        eq(productImagesTable.id, imageId),
        eq(productsTable.vendor_id, vendorId)
      ))
      .execute();

    if (ownershipCheck.length === 0) {
      throw new Error('Image not found or access denied');
    }

    // Delete the image
    const result = await db.delete(productImagesTable)
      .where(eq(productImagesTable.id, imageId))
      .returning()
      .execute();

    return result.length > 0;
  } catch (error) {
    console.error('Delete product image failed:', error);
    throw error;
  }
}

// Reorder product images
export async function reorderProductImages(vendorId: number, productId: number, imageOrders: { id: number; display_order: number }[]): Promise<ProductImage[]> {
  try {
    // First verify that the vendor owns the product
    const productOwnership = await db.select({ id: productsTable.id })
      .from(productsTable)
      .where(and(
        eq(productsTable.id, productId),
        eq(productsTable.vendor_id, vendorId)
      ))
      .execute();

    if (productOwnership.length === 0) {
      throw new Error('Product not found or access denied');
    }

    // Verify all images belong to this product
    const existingImages = await db.select({ id: productImagesTable.id })
      .from(productImagesTable)
      .where(eq(productImagesTable.product_id, productId))
      .execute();

    const existingImageIds = new Set(existingImages.map(img => img.id));
    const providedImageIds = new Set(imageOrders.map(order => order.id));

    // Check if all provided image IDs exist and belong to this product
    for (const order of imageOrders) {
      if (!existingImageIds.has(order.id)) {
        throw new Error(`Image ${order.id} not found for this product`);
      }
    }

    // Update display order for each image
    const updatedImages: ProductImage[] = [];
    for (const order of imageOrders) {
      const result = await db.update(productImagesTable)
        .set({ display_order: order.display_order })
        .where(eq(productImagesTable.id, order.id))
        .returning()
        .execute();

      updatedImages.push(result[0]);
    }

    // Return all images for the product ordered by display_order
    return await getProductImages(productId);
  } catch (error) {
    console.error('Reorder product images failed:', error);
    throw error;
  }
}