import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { 
  usersTable, 
  citiesTable, 
  vendorProfilesTable, 
  categoriesTable, 
  productsTable, 
  productVariantsTable 
} from '../db/schema';
import { type CreateProductVariantInput } from '../schema';
import { 
  createProductVariant, 
  getProductVariants, 
  getProductVariantById, 
  updateProductVariant, 
  deleteProductVariant, 
  updateVariantStock, 
  getLowStockVariants 
} from '../handlers/product_variants';
import { eq } from 'drizzle-orm';

describe('Product Variants', () => {
  let testUserId: number;
  let testVendorId: number;
  let testCityId: number;
  let testCategoryId: number;
  let testProductId: number;
  let otherVendorId: number;

  beforeEach(async () => {
    await createDB();

    // Create test city
    const cityResult = await db.insert(citiesTable)
      .values({ name: 'Test City' })
      .returning()
      .execute();
    testCityId = cityResult[0].id;

    // Create test user
    const userResult = await db.insert(usersTable)
      .values({
        email: 'vendor@test.com',
        password_hash: 'hashed_password',
        first_name: 'Test',
        last_name: 'Vendor',
        phone: '+1234567890',
        role: 'vendor'
      })
      .returning()
      .execute();
    testUserId = userResult[0].id;

    // Create test vendor profile
    const vendorResult = await db.insert(vendorProfilesTable)
      .values({
        user_id: testUserId,
        shop_name: 'Test Shop',
        shop_description: 'A shop for testing',
        city_id: testCityId,
        address: '123 Test Street',
        status: 'verified'
      })
      .returning()
      .execute();
    testVendorId = vendorResult[0].id;

    // Create another vendor for permission testing
    const otherUserResult = await db.insert(usersTable)
      .values({
        email: 'othervendor@test.com',
        password_hash: 'hashed_password',
        first_name: 'Other',
        last_name: 'Vendor',
        phone: '+1234567891',
        role: 'vendor'
      })
      .returning()
      .execute();

    const otherVendorResult = await db.insert(vendorProfilesTable)
      .values({
        user_id: otherUserResult[0].id,
        shop_name: 'Other Shop',
        shop_description: 'Another shop',
        city_id: testCityId,
        address: '456 Other Street',
        status: 'verified'
      })
      .returning()
      .execute();
    otherVendorId = otherVendorResult[0].id;

    // Create test category
    const categoryResult = await db.insert(categoriesTable)
      .values({
        name: 'Electronics',
        description: 'Electronic products',
        is_active: true
      })
      .returning()
      .execute();
    testCategoryId = categoryResult[0].id;

    // Create test product
    const productResult = await db.insert(productsTable)
      .values({
        vendor_id: testVendorId,
        category_id: testCategoryId,
        name: 'Test Product',
        description: 'A product for testing',
        price: '99.99',
        status: 'published',
        is_featured: false
      })
      .returning()
      .execute();
    testProductId = productResult[0].id;
  });

  afterEach(resetDB);

  describe('createProductVariant', () => {
    it('should create a product variant successfully', async () => {
      const input: CreateProductVariantInput = {
        product_id: testProductId,
        variant_name: 'Size',
        variant_value: 'Large',
        price_adjustment: 5.00,
        stock_quantity: 50,
        low_stock_threshold: 10,
        sku: 'TEST-L',
        is_active: true
      };

      const result = await createProductVariant(testVendorId, input);

      expect(result.id).toBeDefined();
      expect(result.product_id).toEqual(testProductId);
      expect(result.variant_name).toEqual('Size');
      expect(result.variant_value).toEqual('Large');
      expect(result.price_adjustment).toEqual(5.00);
      expect(typeof result.price_adjustment).toEqual('number');
      expect(result.stock_quantity).toEqual(50);
      expect(result.low_stock_threshold).toEqual(10);
      expect(result.sku).toEqual('TEST-L');
      expect(result.is_active).toEqual(true);
      expect(result.created_at).toBeInstanceOf(Date);
      expect(result.updated_at).toBeInstanceOf(Date);
    });

    it('should save variant to database correctly', async () => {
      const input: CreateProductVariantInput = {
        product_id: testProductId,
        variant_name: 'Color',
        variant_value: 'Red',
        price_adjustment: 0,
        stock_quantity: 25,
        low_stock_threshold: 5,
        sku: 'TEST-RED',
        is_active: true
      };

      const result = await createProductVariant(testVendorId, input);

      const variants = await db.select()
        .from(productVariantsTable)
        .where(eq(productVariantsTable.id, result.id))
        .execute();

      expect(variants).toHaveLength(1);
      expect(variants[0].variant_name).toEqual('Color');
      expect(variants[0].variant_value).toEqual('Red');
      expect(parseFloat(variants[0].price_adjustment)).toEqual(0);
      expect(variants[0].stock_quantity).toEqual(25);
    });

    it('should reject creation if vendor does not own product', async () => {
      const input: CreateProductVariantInput = {
        product_id: testProductId,
        variant_name: 'Size',
        variant_value: 'Small',
        price_adjustment: 0,
        stock_quantity: 30,
        low_stock_threshold: 5,
        is_active: true
      };

      expect(createProductVariant(otherVendorId, input))
        .rejects.toThrow(/not found or not owned/i);
    });

    it('should handle variant with null sku', async () => {
      const input: CreateProductVariantInput = {
        product_id: testProductId,
        variant_name: 'Size',
        variant_value: 'Medium',
        price_adjustment: 2.50,
        stock_quantity: 40,
        low_stock_threshold: 8,
        is_active: true
      };

      const result = await createProductVariant(testVendorId, input);

      expect(result.sku).toBeNull();
      expect(result.variant_name).toEqual('Size');
      expect(result.price_adjustment).toEqual(2.50);
    });
  });

  describe('getProductVariants', () => {
    it('should return all variants for a product', async () => {
      // Create multiple variants
      await createProductVariant(testVendorId, {
        product_id: testProductId,
        variant_name: 'Size',
        variant_value: 'Small',
        price_adjustment: -2.00,
        stock_quantity: 30,
        low_stock_threshold: 5,
        is_active: true
      });

      await createProductVariant(testVendorId, {
        product_id: testProductId,
        variant_name: 'Size',
        variant_value: 'Large',
        price_adjustment: 3.00,
        stock_quantity: 20,
        low_stock_threshold: 3,
        is_active: true
      });

      const variants = await getProductVariants(testProductId);

      expect(variants).toHaveLength(2);
      expect(variants[0].price_adjustment).toEqual(-2.00);
      expect(variants[1].price_adjustment).toEqual(3.00);
      expect(typeof variants[0].price_adjustment).toEqual('number');
      expect(typeof variants[1].price_adjustment).toEqual('number');
    });

    it('should return empty array for product with no variants', async () => {
      const variants = await getProductVariants(testProductId);
      expect(variants).toHaveLength(0);
    });
  });

  describe('getProductVariantById', () => {
    it('should return variant by ID', async () => {
      const created = await createProductVariant(testVendorId, {
        product_id: testProductId,
        variant_name: 'Color',
        variant_value: 'Blue',
        price_adjustment: 1.50,
        stock_quantity: 15,
        low_stock_threshold: 2,
        sku: 'TEST-BLUE',
        is_active: true
      });

      const variant = await getProductVariantById(created.id);

      expect(variant).not.toBeNull();
      expect(variant!.id).toEqual(created.id);
      expect(variant!.variant_name).toEqual('Color');
      expect(variant!.variant_value).toEqual('Blue');
      expect(variant!.price_adjustment).toEqual(1.50);
      expect(typeof variant!.price_adjustment).toEqual('number');
      expect(variant!.sku).toEqual('TEST-BLUE');
    });

    it('should return null for non-existent variant', async () => {
      const variant = await getProductVariantById(99999);
      expect(variant).toBeNull();
    });
  });

  describe('updateProductVariant', () => {
    let testVariantId: number;

    beforeEach(async () => {
      const created = await createProductVariant(testVendorId, {
        product_id: testProductId,
        variant_name: 'Size',
        variant_value: 'Medium',
        price_adjustment: 0,
        stock_quantity: 25,
        low_stock_threshold: 5,
        sku: 'TEST-MED',
        is_active: true
      });
      testVariantId = created.id;
    });

    it('should update variant successfully', async () => {
      const updates = {
        variant_value: 'Extra Large',
        price_adjustment: 7.50,
        stock_quantity: 15,
        low_stock_threshold: 3,
        sku: 'TEST-XL'
      };

      const result = await updateProductVariant(testVendorId, testVariantId, updates);

      expect(result.variant_value).toEqual('Extra Large');
      expect(result.price_adjustment).toEqual(7.50);
      expect(typeof result.price_adjustment).toEqual('number');
      expect(result.stock_quantity).toEqual(15);
      expect(result.low_stock_threshold).toEqual(3);
      expect(result.sku).toEqual('TEST-XL');
    });

    it('should update only provided fields', async () => {
      const updates = {
        stock_quantity: 35
      };

      const result = await updateProductVariant(testVendorId, testVariantId, updates);

      expect(result.variant_name).toEqual('Size'); // Should remain unchanged
      expect(result.variant_value).toEqual('Medium'); // Should remain unchanged
      expect(result.stock_quantity).toEqual(35); // Should be updated
      expect(result.sku).toEqual('TEST-MED'); // Should remain unchanged
    });

    it('should reject update if vendor does not own product', async () => {
      const updates = {
        stock_quantity: 50
      };

      expect(updateProductVariant(otherVendorId, testVariantId, updates))
        .rejects.toThrow(/not found or not owned/i);
    });

    it('should handle setting sku to empty string (converted to null)', async () => {
      const updates = {
        sku: ''
      };

      const result = await updateProductVariant(testVendorId, testVariantId, updates);

      expect(result.sku).toBeNull();
    });
  });

  describe('deleteProductVariant', () => {
    let testVariantId: number;

    beforeEach(async () => {
      const created = await createProductVariant(testVendorId, {
        product_id: testProductId,
        variant_name: 'Size',
        variant_value: 'Small',
        price_adjustment: -1.00,
        stock_quantity: 20,
        low_stock_threshold: 4,
        is_active: true
      });
      testVariantId = created.id;
    });

    it('should delete variant successfully', async () => {
      const result = await deleteProductVariant(testVendorId, testVariantId);

      expect(result).toBe(true);

      // Verify variant is deleted
      const variant = await getProductVariantById(testVariantId);
      expect(variant).toBeNull();
    });

    it('should return false if vendor does not own product', async () => {
      const result = await deleteProductVariant(otherVendorId, testVariantId);
      expect(result).toBe(false);
    });

    it('should return false for non-existent variant', async () => {
      const result = await deleteProductVariant(testVendorId, 99999);
      expect(result).toBe(false);
    });
  });

  describe('updateVariantStock', () => {
    let testVariantId: number;

    beforeEach(async () => {
      const created = await createProductVariant(testVendorId, {
        product_id: testProductId,
        variant_name: 'Color',
        variant_value: 'Green',
        price_adjustment: 0,
        stock_quantity: 100,
        low_stock_threshold: 10,
        is_active: true
      });
      testVariantId = created.id;
    });

    it('should update stock quantity successfully', async () => {
      const result = await updateVariantStock(testVendorId, testVariantId, 75);

      expect(result.stock_quantity).toEqual(75);
      expect(result.variant_name).toEqual('Color'); // Other fields unchanged
      expect(result.variant_value).toEqual('Green');
    });

    it('should update stock to zero', async () => {
      const result = await updateVariantStock(testVendorId, testVariantId, 0);

      expect(result.stock_quantity).toEqual(0);
    });

    it('should reject update if vendor does not own product', async () => {
      expect(updateVariantStock(otherVendorId, testVariantId, 50))
        .rejects.toThrow(/not found or not owned/i);
    });
  });

  describe('getLowStockVariants', () => {
    it('should return variants with low stock', async () => {
      // Create variants with different stock levels
      await createProductVariant(testVendorId, {
        product_id: testProductId,
        variant_name: 'Size',
        variant_value: 'Small',
        price_adjustment: 0,
        stock_quantity: 3, // Below threshold of 5
        low_stock_threshold: 5,
        is_active: true
      });

      await createProductVariant(testVendorId, {
        product_id: testProductId,
        variant_name: 'Size',
        variant_value: 'Large',
        price_adjustment: 0,
        stock_quantity: 15, // Above threshold
        low_stock_threshold: 5,
        is_active: true
      });

      await createProductVariant(testVendorId, {
        product_id: testProductId,
        variant_name: 'Color',
        variant_value: 'Red',
        price_adjustment: 0,
        stock_quantity: 2, // Below threshold of 8
        low_stock_threshold: 8,
        is_active: true
      });

      const lowStockVariants = await getLowStockVariants(testVendorId);

      expect(lowStockVariants).toHaveLength(2);
      expect(lowStockVariants[0].stock_quantity).toBeLessThanOrEqual(lowStockVariants[0].low_stock_threshold);
      expect(lowStockVariants[1].stock_quantity).toBeLessThanOrEqual(lowStockVariants[1].low_stock_threshold);
      
      // Verify numeric conversion
      expect(typeof lowStockVariants[0].price_adjustment).toEqual('number');
      expect(typeof lowStockVariants[1].price_adjustment).toEqual('number');
    });

    it('should not return inactive variants', async () => {
      await createProductVariant(testVendorId, {
        product_id: testProductId,
        variant_name: 'Size',
        variant_value: 'Small',
        price_adjustment: 0,
        stock_quantity: 2, // Below threshold
        low_stock_threshold: 5,
        is_active: false // Inactive
      });

      const lowStockVariants = await getLowStockVariants(testVendorId);
      expect(lowStockVariants).toHaveLength(0);
    });

    it('should only return variants for the specified vendor', async () => {
      // Create variant for test vendor
      await createProductVariant(testVendorId, {
        product_id: testProductId,
        variant_name: 'Size',
        variant_value: 'Small',
        price_adjustment: 0,
        stock_quantity: 2,
        low_stock_threshold: 5,
        is_active: true
      });

      const lowStockVariants = await getLowStockVariants(otherVendorId);
      expect(lowStockVariants).toHaveLength(0); // Other vendor should see no variants
    });

    it('should return empty array when no low stock variants exist', async () => {
      await createProductVariant(testVendorId, {
        product_id: testProductId,
        variant_name: 'Size',
        variant_value: 'Large',
        price_adjustment: 0,
        stock_quantity: 100, // Well above threshold
        low_stock_threshold: 5,
        is_active: true
      });

      const lowStockVariants = await getLowStockVariants(testVendorId);
      expect(lowStockVariants).toHaveLength(0);
    });
  });
});