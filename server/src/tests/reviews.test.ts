import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { 
  usersTable, 
  citiesTable, 
  vendorProfilesTable, 
  categoriesTable, 
  productsTable, 
  addressesTable,
  ordersTable,
  orderItemsTable,
  reviewsTable 
} from '../db/schema';
import { type CreateReviewInput } from '../schema';
import { createReview } from '../handlers/reviews';
import { eq, and } from 'drizzle-orm';

describe('createReview', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  // Helper function to create test data
  const createTestData = async () => {
    // Create a city
    const [city] = await db.insert(citiesTable)
      .values({ name: 'Test City' })
      .returning()
      .execute();

    // Create a customer user
    const [customer] = await db.insert(usersTable)
      .values({
        email: 'customer@example.com',
        password_hash: 'hashedpassword',
        first_name: 'John',
        last_name: 'Doe',
        role: 'customer'
      })
      .returning()
      .execute();

    // Create a vendor user
    const [vendorUser] = await db.insert(usersTable)
      .values({
        email: 'vendor@example.com',
        password_hash: 'hashedpassword',
        first_name: 'Jane',
        last_name: 'Smith',
        role: 'vendor'
      })
      .returning()
      .execute();

    // Create vendor profile
    const [vendor] = await db.insert(vendorProfilesTable)
      .values({
        user_id: vendorUser.id,
        shop_name: 'Test Shop',
        city_id: city.id,
        address: '123 Test Street'
      })
      .returning()
      .execute();

    // Create a category
    const [category] = await db.insert(categoriesTable)
      .values({
        name: 'Electronics',
        description: 'Electronic products'
      })
      .returning()
      .execute();

    // Create a product
    const [product] = await db.insert(productsTable)
      .values({
        vendor_id: vendor.id,
        category_id: category.id,
        name: 'Test Product',
        description: 'A great product for testing',
        price: '99.99',
        status: 'published'
      })
      .returning()
      .execute();

    // Create an address
    const [address] = await db.insert(addressesTable)
      .values({
        user_id: customer.id,
        city_id: city.id,
        street_address: '456 Customer St',
        is_default: true
      })
      .returning()
      .execute();

    // Create an order
    const [order] = await db.insert(ordersTable)
      .values({
        user_id: customer.id,
        order_number: 'ORD-001',
        status: 'delivered',
        subtotal: '99.99',
        tax_amount: '10.00',
        shipping_amount: '5.00',
        total_amount: '114.99',
        shipping_address_id: address.id,
        payment_method: 'credit_card',
        payment_status: 'paid'
      })
      .returning()
      .execute();

    // Create an order item
    const [orderItem] = await db.insert(orderItemsTable)
      .values({
        order_id: order.id,
        product_id: product.id,
        vendor_id: vendor.id,
        quantity: 1,
        unit_price: '99.99',
        total_price: '99.99'
      })
      .returning()
      .execute();

    return {
      customer,
      vendor,
      product,
      order,
      orderItem,
      city,
      category,
      address
    };
  };

  const testInput: CreateReviewInput = {
    product_id: 0, // Will be set in tests
    order_id: 0,   // Will be set in tests
    rating: 5,
    title: 'Excellent Product!',
    comment: 'Really happy with this purchase. Great quality and fast delivery.'
  };

  it('should create a review successfully', async () => {
    const testData = await createTestData();
    
    const reviewInput: CreateReviewInput = {
      ...testInput,
      product_id: testData.product.id,
      order_id: testData.order.id
    };

    const result = await createReview(testData.customer.id, reviewInput);

    // Verify review fields
    expect(result.user_id).toEqual(testData.customer.id);
    expect(result.product_id).toEqual(testData.product.id);
    expect(result.order_id).toEqual(testData.order.id);
    expect(result.rating).toEqual(5);
    expect(result.title).toEqual('Excellent Product!');
    expect(result.comment).toEqual('Really happy with this purchase. Great quality and fast delivery.');
    expect(result.is_verified).toEqual(true);
    expect(result.id).toBeDefined();
    expect(result.created_at).toBeInstanceOf(Date);
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should save review to database', async () => {
    const testData = await createTestData();
    
    const reviewInput: CreateReviewInput = {
      ...testInput,
      product_id: testData.product.id,
      order_id: testData.order.id
    };

    const result = await createReview(testData.customer.id, reviewInput);

    // Verify review is saved in database
    const savedReviews = await db.select()
      .from(reviewsTable)
      .where(eq(reviewsTable.id, result.id))
      .execute();

    expect(savedReviews).toHaveLength(1);
    const savedReview = savedReviews[0];
    expect(savedReview.user_id).toEqual(testData.customer.id);
    expect(savedReview.product_id).toEqual(testData.product.id);
    expect(savedReview.order_id).toEqual(testData.order.id);
    expect(savedReview.rating).toEqual(5);
    expect(savedReview.title).toEqual('Excellent Product!');
    expect(savedReview.comment).toEqual('Really happy with this purchase. Great quality and fast delivery.');
    expect(savedReview.is_verified).toEqual(true);
  });

  it('should create review with minimal data', async () => {
    const testData = await createTestData();
    
    const minimalInput: CreateReviewInput = {
      product_id: testData.product.id,
      order_id: testData.order.id,
      rating: 3
      // No title or comment
    };

    const result = await createReview(testData.customer.id, minimalInput);

    expect(result.rating).toEqual(3);
    expect(result.title).toBeNull();
    expect(result.comment).toBeNull();
    expect(result.is_verified).toEqual(true);
  });

  it('should throw error if user did not purchase the product', async () => {
    const testData = await createTestData();
    
    // Create another product that wasn't purchased
    const [anotherProduct] = await db.insert(productsTable)
      .values({
        vendor_id: testData.vendor.id,
        category_id: testData.category.id,
        name: 'Another Product',
        description: 'Not purchased',
        price: '49.99',
        status: 'published'
      })
      .returning()
      .execute();

    const reviewInput: CreateReviewInput = {
      product_id: anotherProduct.id, // Different product not in order
      order_id: testData.order.id,
      rating: 5,
      title: 'Test Review'
    };

    await expect(() => 
      createReview(testData.customer.id, reviewInput)
    ).toThrow(/Order verification failed/i);
  });

  it('should throw error if order does not belong to user', async () => {
    const testData = await createTestData();
    
    // Create another user
    const [anotherUser] = await db.insert(usersTable)
      .values({
        email: 'another@example.com',
        password_hash: 'hashedpassword',
        first_name: 'Alice',
        last_name: 'Johnson',
        role: 'customer'
      })
      .returning()
      .execute();

    const reviewInput: CreateReviewInput = {
      product_id: testData.product.id,
      order_id: testData.order.id,
      rating: 5,
      title: 'Test Review'
    };

    // Try to create review with different user
    await expect(() => 
      createReview(anotherUser.id, reviewInput)
    ).toThrow(/Order verification failed/i);
  });

  it('should throw error if order does not exist', async () => {
    const testData = await createTestData();
    
    const reviewInput: CreateReviewInput = {
      product_id: testData.product.id,
      order_id: 99999, // Non-existent order
      rating: 5,
      title: 'Test Review'
    };

    await expect(() => 
      createReview(testData.customer.id, reviewInput)
    ).toThrow(/Order verification failed/i);
  });

  it('should throw error if product does not exist', async () => {
    const testData = await createTestData();
    
    const reviewInput: CreateReviewInput = {
      product_id: 99999, // Non-existent product
      order_id: testData.order.id,
      rating: 5,
      title: 'Test Review'
    };

    await expect(() => 
      createReview(testData.customer.id, reviewInput)
    ).toThrow(/Product not found/i);
  });

  it('should throw error if user already reviewed this product for this order', async () => {
    const testData = await createTestData();
    
    const reviewInput: CreateReviewInput = {
      product_id: testData.product.id,
      order_id: testData.order.id,
      rating: 5,
      title: 'First Review'
    };

    // Create first review
    await createReview(testData.customer.id, reviewInput);

    // Try to create second review for same product/order
    const secondReviewInput: CreateReviewInput = {
      product_id: testData.product.id,
      order_id: testData.order.id,
      rating: 4,
      title: 'Second Review'
    };

    await expect(() => 
      createReview(testData.customer.id, secondReviewInput)
    ).toThrow(/Review already exists/i);
  });

  it('should allow different users to review the same product', async () => {
    const testData = await createTestData();
    
    // Create another customer
    const [anotherCustomer] = await db.insert(usersTable)
      .values({
        email: 'customer2@example.com',
        password_hash: 'hashedpassword',
        first_name: 'Bob',
        last_name: 'Wilson',
        role: 'customer'
      })
      .returning()
      .execute();

    // Create another order for the second customer
    const [anotherOrder] = await db.insert(ordersTable)
      .values({
        user_id: anotherCustomer.id,
        order_number: 'ORD-002',
        status: 'delivered',
        subtotal: '99.99',
        tax_amount: '10.00',
        shipping_amount: '5.00',
        total_amount: '114.99',
        shipping_address_id: testData.address.id,
        payment_method: 'credit_card',
        payment_status: 'paid'
      })
      .returning()
      .execute();

    // Create order item for second customer
    await db.insert(orderItemsTable)
      .values({
        order_id: anotherOrder.id,
        product_id: testData.product.id,
        vendor_id: testData.vendor.id,
        quantity: 1,
        unit_price: '99.99',
        total_price: '99.99'
      })
      .returning()
      .execute();

    // First customer creates review
    const firstReview = await createReview(testData.customer.id, {
      product_id: testData.product.id,
      order_id: testData.order.id,
      rating: 5,
      title: 'Great product!'
    });

    // Second customer creates review for same product
    const secondReview = await createReview(anotherCustomer.id, {
      product_id: testData.product.id,
      order_id: anotherOrder.id,
      rating: 4,
      title: 'Good product'
    });

    expect(firstReview.user_id).toEqual(testData.customer.id);
    expect(secondReview.user_id).toEqual(anotherCustomer.id);
    expect(firstReview.product_id).toEqual(secondReview.product_id);
    expect(firstReview.id).not.toEqual(secondReview.id);
  });

  it('should allow same user to review different products', async () => {
    const testData = await createTestData();
    
    // Create another product
    const [anotherProduct] = await db.insert(productsTable)
      .values({
        vendor_id: testData.vendor.id,
        category_id: testData.category.id,
        name: 'Second Product',
        description: 'Another great product',
        price: '149.99',
        status: 'published'
      })
      .returning()
      .execute();

    // Add second product to the same order
    await db.insert(orderItemsTable)
      .values({
        order_id: testData.order.id,
        product_id: anotherProduct.id,
        vendor_id: testData.vendor.id,
        quantity: 1,
        unit_price: '149.99',
        total_price: '149.99'
      })
      .returning()
      .execute();

    // Create reviews for both products
    const firstReview = await createReview(testData.customer.id, {
      product_id: testData.product.id,
      order_id: testData.order.id,
      rating: 5,
      title: 'First product review'
    });

    const secondReview = await createReview(testData.customer.id, {
      product_id: anotherProduct.id,
      order_id: testData.order.id,
      rating: 4,
      title: 'Second product review'
    });

    expect(firstReview.product_id).toEqual(testData.product.id);
    expect(secondReview.product_id).toEqual(anotherProduct.id);
    expect(firstReview.user_id).toEqual(secondReview.user_id);
    expect(firstReview.id).not.toEqual(secondReview.id);
  });
});