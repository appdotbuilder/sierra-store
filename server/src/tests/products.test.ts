import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { 
  usersTable, 
  citiesTable, 
  vendorProfilesTable, 
  categoriesTable, 
  productsTable 
} from '../db/schema';
import { 
  type CreateProductInput, 
  type UpdateProductInput, 
  type ProductFilterInput 
} from '../schema';
import {
  createProduct,
  getProductById,
  getProducts,
  getVendorProducts,
  updateProduct,
  deleteProduct,
  getFeaturedProducts,
  searchProducts,
  getProductsByCategory,
  updateProductStatus
} from '../handlers/products';
import { eq } from 'drizzle-orm';

// Test data setup
let testUserId: number;
let testVendorId: number;
let testCategoryId: number;
let testCityId: number;

const createTestData = async () => {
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
      password_hash: 'hashedpassword',
      first_name: 'Test',
      last_name: 'Vendor',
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
      shop_description: 'A test shop',
      city_id: testCityId,
      address: '123 Test Street',
      status: 'verified'
    })
    .returning()
    .execute();
  testVendorId = vendorResult[0].id;

  // Create test category
  const categoryResult = await db.insert(categoriesTable)
    .values({
      name: 'Test Category',
      description: 'A test category',
      is_active: true
    })
    .returning()
    .execute();
  testCategoryId = categoryResult[0].id;
};

const testProductInput: CreateProductInput = {
  category_id: 0, // Will be set in beforeEach
  name: 'Test Product',
  description: 'A product for testing',
  price: 99.99,
  compare_price: 149.99,
  sku: 'TEST-001',
  status: 'draft',
  is_featured: false,
  weight: 1.5,
  meta_title: 'Test Product Meta',
  meta_description: 'Meta description for test product'
};

describe('Products Handler', () => {
  beforeEach(async () => {
    await createDB();
    await createTestData();
    testProductInput.category_id = testCategoryId;
  });

  afterEach(resetDB);

  describe('createProduct', () => {
    it('should create a product successfully', async () => {
      const result = await createProduct(testVendorId, testProductInput);

      expect(result.id).toBeDefined();
      expect(result.vendor_id).toEqual(testVendorId);
      expect(result.category_id).toEqual(testCategoryId);
      expect(result.name).toEqual('Test Product');
      expect(result.description).toEqual('A product for testing');
      expect(result.price).toEqual(99.99);
      expect(typeof result.price).toBe('number');
      expect(result.compare_price).toEqual(149.99);
      expect(result.sku).toEqual('TEST-001');
      expect(result.status).toEqual('draft');
      expect(result.is_featured).toEqual(false);
      expect(result.weight).toEqual(1.5);
      expect(result.meta_title).toEqual('Test Product Meta');
      expect(result.created_at).toBeInstanceOf(Date);
      expect(result.updated_at).toBeInstanceOf(Date);
    });

    it('should save product to database with correct numeric conversions', async () => {
      const result = await createProduct(testVendorId, testProductInput);

      const products = await db.select()
        .from(productsTable)
        .where(eq(productsTable.id, result.id))
        .execute();

      expect(products).toHaveLength(1);
      const dbProduct = products[0];
      expect(dbProduct.name).toEqual('Test Product');
      expect(parseFloat(dbProduct.price)).toEqual(99.99);
      expect(parseFloat(dbProduct.compare_price!)).toEqual(149.99);
      expect(parseFloat(dbProduct.weight!)).toEqual(1.5);
    });

    it('should throw error for non-existent vendor', async () => {
      await expect(createProduct(999, testProductInput))
        .rejects.toThrow(/vendor not found/i);
    });

    it('should throw error for non-existent category', async () => {
      const invalidInput = { ...testProductInput, category_id: 999 };
      await expect(createProduct(testVendorId, invalidInput))
        .rejects.toThrow(/category not found/i);
    });

    it('should create product with optional fields as null', async () => {
      const minimalInput: CreateProductInput = {
        category_id: testCategoryId,
        name: 'Minimal Product',
        price: 19.99,
        status: 'published',
        is_featured: true
      };

      const result = await createProduct(testVendorId, minimalInput);

      expect(result.description).toBeNull();
      expect(result.compare_price).toBeNull();
      expect(result.sku).toBeNull();
      expect(result.weight).toBeNull();
      expect(result.meta_title).toBeNull();
      expect(result.meta_description).toBeNull();
      expect(result.is_featured).toEqual(true);
    });
  });

  describe('getProductById', () => {
    it('should return product by ID', async () => {
      const createdProduct = await createProduct(testVendorId, testProductInput);
      
      const result = await getProductById(createdProduct.id);

      expect(result).not.toBeNull();
      expect(result!.id).toEqual(createdProduct.id);
      expect(result!.name).toEqual('Test Product');
      expect(result!.price).toEqual(99.99);
      expect(typeof result!.price).toBe('number');
    });

    it('should return null for non-existent product', async () => {
      const result = await getProductById(999);
      expect(result).toBeNull();
    });
  });

  describe('getProducts', () => {
    beforeEach(async () => {
      // Create multiple test products
      await createProduct(testVendorId, {
        ...testProductInput,
        name: 'Product 1',
        price: 10.00,
        status: 'published',
        is_featured: true
      });

      await createProduct(testVendorId, {
        ...testProductInput,
        name: 'Product 2',
        price: 20.00,
        status: 'published',
        is_featured: false
      });

      await createProduct(testVendorId, {
        ...testProductInput,
        name: 'Product 3',
        price: 30.00,
        status: 'draft',
        is_featured: true
      });
    });

    it('should return all products with pagination', async () => {
      const filters: ProductFilterInput = {
        page: 1,
        limit: 20
      };

      const result = await getProducts(filters);

      expect(result.products).toHaveLength(3);
      expect(result.total).toEqual(3);
      expect(result.products[0].price).toBeDefined();
      expect(typeof result.products[0].price).toBe('number');
    });

    it('should filter by status', async () => {
      const filters: ProductFilterInput = {
        status: 'published',
        page: 1,
        limit: 20
      };

      const result = await getProducts(filters);

      expect(result.products).toHaveLength(2);
      expect(result.total).toEqual(2);
      result.products.forEach(product => {
        expect(product.status).toEqual('published');
      });
    });

    it('should filter by featured status', async () => {
      const filters: ProductFilterInput = {
        is_featured: true,
        page: 1,
        limit: 20
      };

      const result = await getProducts(filters);

      expect(result.products).toHaveLength(2);
      expect(result.total).toEqual(2);
      result.products.forEach(product => {
        expect(product.is_featured).toEqual(true);
      });
    });

    it('should filter by price range', async () => {
      const filters: ProductFilterInput = {
        min_price: 15.00,
        max_price: 25.00,
        page: 1,
        limit: 20
      };

      const result = await getProducts(filters);

      expect(result.products).toHaveLength(1);
      expect(result.products[0].name).toEqual('Product 2');
      expect(result.products[0].price).toEqual(20.00);
    });

    it('should filter by vendor', async () => {
      const filters: ProductFilterInput = {
        vendor_id: testVendorId,
        page: 1,
        limit: 20
      };

      const result = await getProducts(filters);

      expect(result.products).toHaveLength(3);
      result.products.forEach(product => {
        expect(product.vendor_id).toEqual(testVendorId);
      });
    });

    it('should search by name and description', async () => {
      const filters: ProductFilterInput = {
        search: 'Product 1',
        page: 1,
        limit: 20
      };

      const result = await getProducts(filters);

      expect(result.products).toHaveLength(1);
      expect(result.products[0].name).toEqual('Product 1');
    });

    it('should handle pagination correctly', async () => {
      const filters: ProductFilterInput = {
        page: 2,
        limit: 2
      };

      const result = await getProducts(filters);

      expect(result.products).toHaveLength(1); // Only 1 product on page 2 with limit 2
      expect(result.total).toEqual(3);
    });
  });

  describe('getVendorProducts', () => {
    beforeEach(async () => {
      await createProduct(testVendorId, {
        ...testProductInput,
        name: 'Vendor Product 1',
        status: 'published'
      });

      await createProduct(testVendorId, {
        ...testProductInput,
        name: 'Vendor Product 2',
        status: 'draft'
      });
    });

    it('should return all vendor products', async () => {
      const result = await getVendorProducts(testVendorId);

      expect(result).toHaveLength(2);
      result.forEach(product => {
        expect(product.vendor_id).toEqual(testVendorId);
        expect(typeof product.price).toBe('number');
      });
    });

    it('should filter vendor products by status', async () => {
      const result = await getVendorProducts(testVendorId, { status: 'published' });

      expect(result).toHaveLength(1);
      expect(result[0].name).toEqual('Vendor Product 1');
      expect(result[0].status).toEqual('published');
    });

    it('should search vendor products', async () => {
      const result = await getVendorProducts(testVendorId, { search: 'Product 1' });

      expect(result).toHaveLength(1);
      expect(result[0].name).toEqual('Vendor Product 1');
    });
  });

  describe('updateProduct', () => {
    let testProductId: number;

    beforeEach(async () => {
      const product = await createProduct(testVendorId, testProductInput);
      testProductId = product.id;
    });

    it('should update product successfully', async () => {
      const updateInput: UpdateProductInput = {
        id: testProductId,
        name: 'Updated Product',
        price: 199.99,
        status: 'published'
      };

      const result = await updateProduct(testVendorId, updateInput);

      expect(result.id).toEqual(testProductId);
      expect(result.name).toEqual('Updated Product');
      expect(result.price).toEqual(199.99);
      expect(typeof result.price).toBe('number');
      expect(result.status).toEqual('published');
      expect(result.updated_at).toBeInstanceOf(Date);
    });

    it('should throw error when updating non-existent product', async () => {
      const updateInput: UpdateProductInput = {
        id: 999,
        name: 'Updated Product'
      };

      await expect(updateProduct(testVendorId, updateInput))
        .rejects.toThrow(/product not found or access denied/i);
    });

    it('should throw error when vendor tries to update another vendor\'s product', async () => {
      const updateInput: UpdateProductInput = {
        id: testProductId,
        name: 'Updated Product'
      };

      await expect(updateProduct(999, updateInput))
        .rejects.toThrow(/product not found or access denied/i);
    });

    it('should throw error for invalid category', async () => {
      const updateInput: UpdateProductInput = {
        id: testProductId,
        category_id: 999
      };

      await expect(updateProduct(testVendorId, updateInput))
        .rejects.toThrow(/category not found/i);
    });
  });

  describe('deleteProduct', () => {
    let testProductId: number;

    beforeEach(async () => {
      const product = await createProduct(testVendorId, testProductInput);
      testProductId = product.id;
    });

    it('should delete product successfully', async () => {
      const result = await deleteProduct(testVendorId, testProductId);
      expect(result).toBe(true);

      // Verify product is deleted
      const deletedProduct = await getProductById(testProductId);
      expect(deletedProduct).toBeNull();
    });

    it('should throw error when deleting non-existent product', async () => {
      await expect(deleteProduct(testVendorId, 999))
        .rejects.toThrow(/product not found or access denied/i);
    });

    it('should throw error when vendor tries to delete another vendor\'s product', async () => {
      await expect(deleteProduct(999, testProductId))
        .rejects.toThrow(/product not found or access denied/i);
    });
  });

  describe('getFeaturedProducts', () => {
    beforeEach(async () => {
      await createProduct(testVendorId, {
        ...testProductInput,
        name: 'Featured Product 1',
        status: 'published',
        is_featured: true
      });

      await createProduct(testVendorId, {
        ...testProductInput,
        name: 'Featured Product 2',
        status: 'published',
        is_featured: true
      });

      await createProduct(testVendorId, {
        ...testProductInput,
        name: 'Not Featured',
        status: 'published',
        is_featured: false
      });

      await createProduct(testVendorId, {
        ...testProductInput,
        name: 'Featured Draft',
        status: 'draft',
        is_featured: true
      });
    });

    it('should return only published featured products', async () => {
      const result = await getFeaturedProducts();

      expect(result).toHaveLength(2);
      result.forEach(product => {
        expect(product.is_featured).toBe(true);
        expect(product.status).toEqual('published');
        expect(typeof product.price).toBe('number');
      });
    });

    it('should limit results when limit is specified', async () => {
      const result = await getFeaturedProducts(1);

      expect(result).toHaveLength(1);
      expect(result[0].is_featured).toBe(true);
      expect(result[0].status).toEqual('published');
    });
  });

  describe('searchProducts', () => {
    beforeEach(async () => {
      await createProduct(testVendorId, {
        ...testProductInput,
        name: 'Smartphone Case',
        description: 'Protective case for smartphones'
      });

      await createProduct(testVendorId, {
        ...testProductInput,
        name: 'Laptop Stand',
        description: 'Adjustable stand for laptops'
      });
    });

    it('should search products by query', async () => {
      const result = await searchProducts('Smartphone');

      expect(result.products).toHaveLength(1);
      expect(result.products[0].name).toEqual('Smartphone Case');
      expect(result.total).toEqual(1);
    });

    it('should search with additional filters', async () => {
      const result = await searchProducts('Case', { 
        page: 1,
        limit: 10 
      });

      expect(result.products).toHaveLength(1);
      expect(result.total).toEqual(1);
    });
  });

  describe('getProductsByCategory', () => {
    let otherCategoryId: number;

    beforeEach(async () => {
      // Create another category
      const categoryResult = await db.insert(categoriesTable)
        .values({
          name: 'Other Category',
          description: 'Another test category',
          is_active: true
        })
        .returning()
        .execute();
      otherCategoryId = categoryResult[0].id;

      await createProduct(testVendorId, {
        ...testProductInput,
        category_id: testCategoryId,
        name: 'Product in Test Category'
      });

      await createProduct(testVendorId, {
        ...testProductInput,
        category_id: otherCategoryId,
        name: 'Product in Other Category'
      });
    });

    it('should return products from specific category', async () => {
      const result = await getProductsByCategory(testCategoryId);

      expect(result.products).toHaveLength(1);
      expect(result.products[0].category_id).toEqual(testCategoryId);
      expect(result.products[0].name).toEqual('Product in Test Category');
      expect(result.total).toEqual(1);
    });

    it('should return products from category with additional filters', async () => {
      const result = await getProductsByCategory(testCategoryId, {
        page: 1,
        limit: 5
      });

      expect(result.products).toHaveLength(1);
      expect(result.total).toEqual(1);
    });
  });

  describe('updateProductStatus', () => {
    let testProductId: number;

    beforeEach(async () => {
      const product = await createProduct(testVendorId, testProductInput);
      testProductId = product.id;
    });

    it('should update product status', async () => {
      const result = await updateProductStatus(testProductId, 'published');

      expect(result.id).toEqual(testProductId);
      expect(result.status).toEqual('published');
      expect(result.updated_at).toBeInstanceOf(Date);
      expect(typeof result.price).toBe('number');
    });

    it('should update product status as admin', async () => {
      const result = await updateProductStatus(testProductId, 'discontinued', true);

      expect(result.id).toEqual(testProductId);
      expect(result.status).toEqual('discontinued');
    });

    it('should throw error for non-existent product', async () => {
      await expect(updateProductStatus(999, 'published'))
        .rejects.toThrow(/product not found/i);
    });
  });
});