import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { 
  usersTable, 
  citiesTable, 
  vendorProfilesTable, 
  categoriesTable, 
  productsTable, 
  productImagesTable 
} from '../db/schema';
import { type CreateProductImageInput } from '../schema';
import { 
  addProductImage, 
  getProductImages, 
  updateProductImage, 
  deleteProductImage, 
  reorderProductImages 
} from '../handlers/product_images';
import { eq } from 'drizzle-orm';

// Test data setup
const testUser = {
  email: 'vendor@example.com',
  password_hash: 'hashedpassword',
  first_name: 'John',
  last_name: 'Vendor',
  role: 'vendor' as const
};

const testCity = {
  name: 'Test City'
};

const testCategory = {
  name: 'Test Category',
  is_active: true
};

const testVendorProfile = {
  shop_name: 'Test Shop',
  address: '123 Test Street',
  status: 'verified' as const
};

const testProduct = {
  name: 'Test Product',
  description: 'A test product',
  price: '29.99',
  status: 'published' as const,
  is_featured: false
};

const testImageInput: CreateProductImageInput = {
  product_id: 1, // Will be set dynamically in tests
  cloudinary_url: 'https://res.cloudinary.com/test/image/upload/v1/test-image.jpg',
  cloudinary_public_id: 'test-image-123',
  alt_text: 'Test product image',
  display_order: 0
};

describe('Product Images Handlers', () => {
  let userId: number;
  let cityId: number;
  let vendorId: number;
  let categoryId: number;
  let productId: number;

  beforeEach(async () => {
    await createDB();

    // Create test user
    const userResult = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();
    userId = userResult[0].id;

    // Create test city
    const cityResult = await db.insert(citiesTable)
      .values(testCity)
      .returning()
      .execute();
    cityId = cityResult[0].id;

    // Create test category
    const categoryResult = await db.insert(categoriesTable)
      .values(testCategory)
      .returning()
      .execute();
    categoryId = categoryResult[0].id;

    // Create vendor profile
    const vendorResult = await db.insert(vendorProfilesTable)
      .values({
        ...testVendorProfile,
        user_id: userId,
        city_id: cityId
      })
      .returning()
      .execute();
    vendorId = vendorResult[0].id;

    // Create test product
    const productResult = await db.insert(productsTable)
      .values({
        ...testProduct,
        vendor_id: vendorId,
        category_id: categoryId
      })
      .returning()
      .execute();
    productId = productResult[0].id;
  });

  afterEach(resetDB);

  describe('addProductImage', () => {
    it('should add an image to a product', async () => {
      const input = { ...testImageInput, product_id: productId };
      
      const result = await addProductImage(vendorId, input);

      expect(result.id).toBeDefined();
      expect(result.product_id).toEqual(productId);
      expect(result.cloudinary_url).toEqual(input.cloudinary_url);
      expect(result.cloudinary_public_id).toEqual(input.cloudinary_public_id);
      expect(result.alt_text).toEqual(input.alt_text || null);
      expect(result.display_order).toEqual(input.display_order);
      expect(result.created_at).toBeInstanceOf(Date);
    });

    it('should add image without alt_text', async () => {
      const { alt_text, ...inputWithoutAltText } = testImageInput;
      const input = { 
        ...inputWithoutAltText, 
        product_id: productId
      };
      
      const result = await addProductImage(vendorId, input);

      expect(result.alt_text).toBeNull();
      expect(result.cloudinary_url).toEqual(input.cloudinary_url);
    });

    it('should throw error when vendor does not own product', async () => {
      // Create another vendor
      const otherUserResult = await db.insert(usersTable)
        .values({
          ...testUser,
          email: 'other@example.com'
        })
        .returning()
        .execute();

      const otherVendorResult = await db.insert(vendorProfilesTable)
        .values({
          ...testVendorProfile,
          user_id: otherUserResult[0].id,
          city_id: cityId,
          shop_name: 'Other Shop'
        })
        .returning()
        .execute();

      const input = { ...testImageInput, product_id: productId };
      
      await expect(addProductImage(otherVendorResult[0].id, input))
        .rejects.toThrow(/Product not found or access denied/i);
    });

    it('should throw error when product does not exist', async () => {
      const input = { ...testImageInput, product_id: 999 };
      
      await expect(addProductImage(vendorId, input))
        .rejects.toThrow(/Product not found or access denied/i);
    });

    it('should save image to database', async () => {
      const input = { ...testImageInput, product_id: productId };
      
      const result = await addProductImage(vendorId, input);

      const savedImages = await db.select()
        .from(productImagesTable)
        .where(eq(productImagesTable.id, result.id))
        .execute();

      expect(savedImages).toHaveLength(1);
      expect(savedImages[0].cloudinary_url).toEqual(input.cloudinary_url);
      expect(savedImages[0].product_id).toEqual(productId);
    });
  });

  describe('getProductImages', () => {
    it('should return empty array when product has no images', async () => {
      const result = await getProductImages(productId);
      expect(result).toEqual([]);
    });

    it('should return product images ordered by display_order', async () => {
      // Add multiple images with different display orders
      await addProductImage(vendorId, { 
        ...testImageInput, 
        product_id: productId, 
        display_order: 2,
        cloudinary_public_id: 'image-2' 
      });
      
      await addProductImage(vendorId, { 
        ...testImageInput, 
        product_id: productId, 
        display_order: 0,
        cloudinary_public_id: 'image-0' 
      });
      
      await addProductImage(vendorId, { 
        ...testImageInput, 
        product_id: productId, 
        display_order: 1,
        cloudinary_public_id: 'image-1' 
      });

      const result = await getProductImages(productId);

      expect(result).toHaveLength(3);
      expect(result[0].display_order).toEqual(0);
      expect(result[0].cloudinary_public_id).toEqual('image-0');
      expect(result[1].display_order).toEqual(1);
      expect(result[1].cloudinary_public_id).toEqual('image-1');
      expect(result[2].display_order).toEqual(2);
      expect(result[2].cloudinary_public_id).toEqual('image-2');
    });

    it('should only return images for specific product', async () => {
      // Create another product
      const otherProductResult = await db.insert(productsTable)
        .values({
          ...testProduct,
          vendor_id: vendorId,
          category_id: categoryId,
          name: 'Other Product'
        })
        .returning()
        .execute();

      // Add image to first product
      await addProductImage(vendorId, { 
        ...testImageInput, 
        product_id: productId 
      });

      // Add image to second product
      await addProductImage(vendorId, { 
        ...testImageInput, 
        product_id: otherProductResult[0].id,
        cloudinary_public_id: 'other-image'
      });

      const result = await getProductImages(productId);

      expect(result).toHaveLength(1);
      expect(result[0].product_id).toEqual(productId);
    });
  });

  describe('updateProductImage', () => {
    let imageId: number;

    beforeEach(async () => {
      const image = await addProductImage(vendorId, { 
        ...testImageInput, 
        product_id: productId 
      });
      imageId = image.id;
    });

    it('should update image alt text', async () => {
      const newAltText = 'Updated alt text';
      
      const result = await updateProductImage(vendorId, imageId, { 
        alt_text: newAltText 
      });

      expect(result.alt_text).toEqual(newAltText);
      expect(result.display_order).toEqual(testImageInput.display_order); // Unchanged
    });

    it('should update image display order', async () => {
      const newDisplayOrder = 5;
      
      const result = await updateProductImage(vendorId, imageId, { 
        display_order: newDisplayOrder 
      });

      expect(result.display_order).toEqual(newDisplayOrder);
      expect(result.alt_text).toEqual(testImageInput.alt_text || null); // Unchanged
    });

    it('should update both alt text and display order', async () => {
      const updates = { 
        alt_text: 'New alt text', 
        display_order: 3 
      };
      
      const result = await updateProductImage(vendorId, imageId, updates);

      expect(result.alt_text).toEqual(updates.alt_text);
      expect(result.display_order).toEqual(updates.display_order);
    });

    it('should set alt text to null when empty string provided', async () => {
      const result = await updateProductImage(vendorId, imageId, { 
        alt_text: '' 
      });

      expect(result.alt_text).toBeNull();
    });

    it('should throw error when vendor does not own product', async () => {
      // Create another vendor
      const otherUserResult = await db.insert(usersTable)
        .values({
          ...testUser,
          email: 'other@example.com'
        })
        .returning()
        .execute();

      const otherVendorResult = await db.insert(vendorProfilesTable)
        .values({
          ...testVendorProfile,
          user_id: otherUserResult[0].id,
          city_id: cityId,
          shop_name: 'Other Shop'
        })
        .returning()
        .execute();

      await expect(updateProductImage(otherVendorResult[0].id, imageId, { alt_text: 'New' }))
        .rejects.toThrow(/Image not found or access denied/i);
    });

    it('should throw error when image does not exist', async () => {
      await expect(updateProductImage(vendorId, 999, { alt_text: 'New' }))
        .rejects.toThrow(/Image not found or access denied/i);
    });
  });

  describe('deleteProductImage', () => {
    let imageId: number;

    beforeEach(async () => {
      const image = await addProductImage(vendorId, { 
        ...testImageInput, 
        product_id: productId 
      });
      imageId = image.id;
    });

    it('should delete product image', async () => {
      const result = await deleteProductImage(vendorId, imageId);

      expect(result).toBe(true);

      // Verify image is deleted from database
      const images = await db.select()
        .from(productImagesTable)
        .where(eq(productImagesTable.id, imageId))
        .execute();

      expect(images).toHaveLength(0);
    });

    it('should throw error when vendor does not own product', async () => {
      // Create another vendor
      const otherUserResult = await db.insert(usersTable)
        .values({
          ...testUser,
          email: 'other@example.com'
        })
        .returning()
        .execute();

      const otherVendorResult = await db.insert(vendorProfilesTable)
        .values({
          ...testVendorProfile,
          user_id: otherUserResult[0].id,
          city_id: cityId,
          shop_name: 'Other Shop'
        })
        .returning()
        .execute();

      await expect(deleteProductImage(otherVendorResult[0].id, imageId))
        .rejects.toThrow(/Image not found or access denied/i);
    });

    it('should return false when image does not exist', async () => {
      await expect(deleteProductImage(vendorId, 999))
        .rejects.toThrow(/Image not found or access denied/i);
    });
  });

  describe('reorderProductImages', () => {
    let image1Id: number;
    let image2Id: number;
    let image3Id: number;

    beforeEach(async () => {
      const image1 = await addProductImage(vendorId, { 
        ...testImageInput, 
        product_id: productId,
        display_order: 0,
        cloudinary_public_id: 'image-1'
      });
      image1Id = image1.id;

      const image2 = await addProductImage(vendorId, { 
        ...testImageInput, 
        product_id: productId,
        display_order: 1,
        cloudinary_public_id: 'image-2'
      });
      image2Id = image2.id;

      const image3 = await addProductImage(vendorId, { 
        ...testImageInput, 
        product_id: productId,
        display_order: 2,
        cloudinary_public_id: 'image-3'
      });
      image3Id = image3.id;
    });

    it('should reorder product images', async () => {
      const newOrder = [
        { id: image3Id, display_order: 0 },
        { id: image1Id, display_order: 1 },
        { id: image2Id, display_order: 2 }
      ];

      const result = await reorderProductImages(vendorId, productId, newOrder);

      expect(result).toHaveLength(3);
      expect(result[0].id).toEqual(image3Id);
      expect(result[0].display_order).toEqual(0);
      expect(result[1].id).toEqual(image1Id);
      expect(result[1].display_order).toEqual(1);
      expect(result[2].id).toEqual(image2Id);
      expect(result[2].display_order).toEqual(2);
    });

    it('should handle partial reordering', async () => {
      const partialOrder = [
        { id: image2Id, display_order: 5 }
      ];

      const result = await reorderProductImages(vendorId, productId, partialOrder);

      expect(result).toHaveLength(3);
      
      // Find the reordered image
      const reorderedImage = result.find(img => img.id === image2Id);
      expect(reorderedImage?.display_order).toEqual(5);
    });

    it('should throw error when vendor does not own product', async () => {
      // Create another vendor
      const otherUserResult = await db.insert(usersTable)
        .values({
          ...testUser,
          email: 'other@example.com'
        })
        .returning()
        .execute();

      const otherVendorResult = await db.insert(vendorProfilesTable)
        .values({
          ...testVendorProfile,
          user_id: otherUserResult[0].id,
          city_id: cityId,
          shop_name: 'Other Shop'
        })
        .returning()
        .execute();

      const newOrder = [{ id: image1Id, display_order: 0 }];

      await expect(reorderProductImages(otherVendorResult[0].id, productId, newOrder))
        .rejects.toThrow(/Product not found or access denied/i);
    });

    it('should throw error when product does not exist', async () => {
      const newOrder = [{ id: image1Id, display_order: 0 }];

      await expect(reorderProductImages(vendorId, 999, newOrder))
        .rejects.toThrow(/Product not found or access denied/i);
    });

    it('should throw error when image does not belong to product', async () => {
      const newOrder = [{ id: 999, display_order: 0 }];

      await expect(reorderProductImages(vendorId, productId, newOrder))
        .rejects.toThrow(/Image 999 not found for this product/i);
    });
  });
});