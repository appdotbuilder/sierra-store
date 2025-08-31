import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, citiesTable, vendorProfilesTable, categoriesTable, productsTable, addressesTable, ordersTable, orderItemsTable } from '../db/schema';
import { type AnalyticsFilterInput } from '../schema';
import { getSalesAnalytics, getVendorAnalytics } from '../handlers/analytics';

describe('getSalesAnalytics', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  // Helper function to create test data
  const createTestData = async () => {
    // Create city
    const cities = await db.insert(citiesTable)
      .values({ name: 'Test City' })
      .returning()
      .execute();
    const cityId = cities[0].id;

    // Create users
    const users = await db.insert(usersTable)
      .values([
        {
          email: 'customer1@test.com',
          password_hash: 'hash1',
          first_name: 'John',
          last_name: 'Doe',
          role: 'customer'
        },
        {
          email: 'customer2@test.com',
          password_hash: 'hash2',
          first_name: 'Jane',
          last_name: 'Smith',
          role: 'customer'
        },
        {
          email: 'vendor1@test.com',
          password_hash: 'hash3',
          first_name: 'Vendor',
          last_name: 'One',
          role: 'vendor'
        },
        {
          email: 'vendor2@test.com',
          password_hash: 'hash4',
          first_name: 'Vendor',
          last_name: 'Two',
          role: 'vendor'
        }
      ])
      .returning()
      .execute();

    // Create vendor profiles
    const vendorProfiles = await db.insert(vendorProfilesTable)
      .values([
        {
          user_id: users[2].id,
          shop_name: 'Test Shop 1',
          city_id: cityId,
          address: '123 Test St'
        },
        {
          user_id: users[3].id,
          shop_name: 'Test Shop 2',
          city_id: cityId,
          address: '456 Test Ave'
        }
      ])
      .returning()
      .execute();

    // Create category
    const categories = await db.insert(categoriesTable)
      .values({ name: 'Electronics', description: 'Electronic products' })
      .returning()
      .execute();

    // Create products
    const products = await db.insert(productsTable)
      .values([
        {
          vendor_id: vendorProfiles[0].id,
          category_id: categories[0].id,
          name: 'Product 1',
          description: 'Test product 1',
          price: '99.99',
          status: 'published'
        },
        {
          vendor_id: vendorProfiles[0].id,
          category_id: categories[0].id,
          name: 'Product 2',
          description: 'Test product 2',
          price: '149.99',
          status: 'published'
        },
        {
          vendor_id: vendorProfiles[1].id,
          category_id: categories[0].id,
          name: 'Product 3',
          description: 'Test product 3',
          price: '79.99',
          status: 'published'
        }
      ])
      .returning()
      .execute();

    // Create addresses
    const addresses = await db.insert(addressesTable)
      .values([
        {
          user_id: users[0].id,
          city_id: cityId,
          street_address: '123 Main St',
          is_default: true
        },
        {
          user_id: users[1].id,
          city_id: cityId,
          street_address: '456 Oak Ave',
          is_default: true
        }
      ])
      .returning()
      .execute();

    return {
      users,
      vendorProfiles,
      products,
      addresses,
      cityId
    };
  };

  it('should calculate basic analytics with no data', async () => {
    const filters: AnalyticsFilterInput = {};
    const result = await getSalesAnalytics(filters);

    expect(result.total_orders).toBe(0);
    expect(result.total_revenue).toBe(0);
    expect(result.total_products).toBe(0);
    expect(result.total_customers).toBe(0);
    expect(result.period_start).toBeInstanceOf(Date);
    expect(result.period_end).toBeInstanceOf(Date);
  });

  it('should calculate analytics with test data', async () => {
    const testData = await createTestData();

    // Create orders with different dates
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    const orders = await db.insert(ordersTable)
      .values([
        {
          user_id: testData.users[0].id,
          order_number: 'ORD-001',
          status: 'delivered',
          subtotal: '99.99',
          tax_amount: '8.00',
          shipping_amount: '10.00',
          total_amount: '117.99',
          shipping_address_id: testData.addresses[0].id,
          payment_method: 'credit_card',
          payment_status: 'paid',
          created_at: today
        },
        {
          user_id: testData.users[1].id,
          order_number: 'ORD-002',
          status: 'delivered',
          subtotal: '149.99',
          tax_amount: '12.00',
          shipping_amount: '10.00',
          total_amount: '171.99',
          shipping_address_id: testData.addresses[1].id,
          payment_method: 'credit_card',
          payment_status: 'paid',
          created_at: yesterday
        },
        {
          user_id: testData.users[0].id,
          order_number: 'ORD-003',
          status: 'delivered',
          subtotal: '79.99',
          tax_amount: '6.40',
          shipping_amount: '10.00',
          total_amount: '96.39',
          shipping_address_id: testData.addresses[0].id,
          payment_method: 'credit_card',
          payment_status: 'paid',
          created_at: today
        }
      ])
      .returning()
      .execute();

    // Create order items
    await db.insert(orderItemsTable)
      .values([
        {
          order_id: orders[0].id,
          product_id: testData.products[0].id,
          vendor_id: testData.vendorProfiles[0].id,
          quantity: 1,
          unit_price: '99.99',
          total_price: '99.99'
        },
        {
          order_id: orders[1].id,
          product_id: testData.products[1].id,
          vendor_id: testData.vendorProfiles[0].id,
          quantity: 1,
          unit_price: '149.99',
          total_price: '149.99'
        },
        {
          order_id: orders[2].id,
          product_id: testData.products[2].id,
          vendor_id: testData.vendorProfiles[1].id,
          quantity: 1,
          unit_price: '79.99',
          total_price: '79.99'
        }
      ])
      .execute();

    // Test platform-wide analytics
    const filters: AnalyticsFilterInput = {};
    const result = await getSalesAnalytics(filters);

    expect(result.total_orders).toBe(3);
    expect(result.total_revenue).toBe(386.37); // 117.99 + 171.99 + 96.39
    expect(result.total_products).toBe(3);
    expect(result.total_customers).toBe(2); // Unique customers: users[0] and users[1]
    expect(result.period_start).toBeInstanceOf(Date);
    expect(result.period_end).toBeInstanceOf(Date);
  });

  it('should filter analytics by date range', async () => {
    const testData = await createTestData();

    // Create orders with different dates
    const today = new Date();
    const lastWeek = new Date(today);
    lastWeek.setDate(lastWeek.getDate() - 7);

    const orders = await db.insert(ordersTable)
      .values([
        {
          user_id: testData.users[0].id,
          order_number: 'ORD-001',
          status: 'delivered',
          subtotal: '99.99',
          tax_amount: '8.00',
          shipping_amount: '10.00',
          total_amount: '117.99',
          shipping_address_id: testData.addresses[0].id,
          payment_method: 'credit_card',
          payment_status: 'paid',
          created_at: today
        },
        {
          user_id: testData.users[1].id,
          order_number: 'ORD-002',
          status: 'delivered',
          subtotal: '149.99',
          tax_amount: '12.00',
          shipping_amount: '10.00',
          total_amount: '171.99',
          shipping_address_id: testData.addresses[1].id,
          payment_method: 'credit_card',
          payment_status: 'paid',
          created_at: lastWeek
        }
      ])
      .returning()
      .execute();

    // Create order items
    await db.insert(orderItemsTable)
      .values([
        {
          order_id: orders[0].id,
          product_id: testData.products[0].id,
          vendor_id: testData.vendorProfiles[0].id,
          quantity: 1,
          unit_price: '99.99',
          total_price: '99.99'
        },
        {
          order_id: orders[1].id,
          product_id: testData.products[1].id,
          vendor_id: testData.vendorProfiles[0].id,
          quantity: 1,
          unit_price: '149.99',
          total_price: '149.99'
        }
      ])
      .execute();

    // Test filtering by date range (only today)
    const todayString = today.toISOString().split('T')[0];
    const filters: AnalyticsFilterInput = {
      start_date: todayString,
      end_date: todayString
    };
    const result = await getSalesAnalytics(filters);

    expect(result.total_orders).toBe(1);
    expect(result.total_revenue).toBe(117.99);
    expect(result.total_customers).toBe(1);
    expect(result.period_start.toDateString()).toBe(today.toDateString());
    expect(result.period_end.toDateString()).toBe(today.toDateString());
  });

  it('should filter analytics by vendor', async () => {
    const testData = await createTestData();

    const orders = await db.insert(ordersTable)
      .values([
        {
          user_id: testData.users[0].id,
          order_number: 'ORD-001',
          status: 'delivered',
          subtotal: '99.99',
          tax_amount: '8.00',
          shipping_amount: '10.00',
          total_amount: '117.99',
          shipping_address_id: testData.addresses[0].id,
          payment_method: 'credit_card',
          payment_status: 'paid'
        },
        {
          user_id: testData.users[1].id,
          order_number: 'ORD-002',
          status: 'delivered',
          subtotal: '79.99',
          tax_amount: '6.40',
          shipping_amount: '10.00',
          total_amount: '96.39',
          shipping_address_id: testData.addresses[1].id,
          payment_method: 'credit_card',
          payment_status: 'paid'
        }
      ])
      .returning()
      .execute();

    // Create order items - one for each vendor
    await db.insert(orderItemsTable)
      .values([
        {
          order_id: orders[0].id,
          product_id: testData.products[0].id,
          vendor_id: testData.vendorProfiles[0].id, // Vendor 1
          quantity: 1,
          unit_price: '99.99',
          total_price: '99.99'
        },
        {
          order_id: orders[1].id,
          product_id: testData.products[2].id,
          vendor_id: testData.vendorProfiles[1].id, // Vendor 2
          quantity: 1,
          unit_price: '79.99',
          total_price: '79.99'
        }
      ])
      .execute();

    // Test vendor-specific analytics
    const filters: AnalyticsFilterInput = {
      vendor_id: testData.vendorProfiles[0].id
    };
    const result = await getSalesAnalytics(filters);

    expect(result.total_orders).toBe(1);
    expect(result.total_revenue).toBe(117.99);
    expect(result.total_products).toBe(2); // Vendor 1 has 2 products
    expect(result.total_customers).toBe(1);
  });

  it('should handle numeric conversions correctly', async () => {
    const testData = await createTestData();

    const orders = await db.insert(ordersTable)
      .values({
        user_id: testData.users[0].id,
        order_number: 'ORD-001',
        status: 'delivered',
        subtotal: '99.99',
        tax_amount: '8.00',
        shipping_amount: '10.00',
        total_amount: '117.99',
        shipping_address_id: testData.addresses[0].id,
        payment_method: 'credit_card',
        payment_status: 'paid'
      })
      .returning()
      .execute();

    await db.insert(orderItemsTable)
      .values({
        order_id: orders[0].id,
        product_id: testData.products[0].id,
        vendor_id: testData.vendorProfiles[0].id,
        quantity: 1,
        unit_price: '99.99',
        total_price: '99.99'
      })
      .execute();

    const result = await getSalesAnalytics({});

    // Verify types
    expect(typeof result.total_orders).toBe('number');
    expect(typeof result.total_revenue).toBe('number');
    expect(typeof result.total_products).toBe('number');
    expect(typeof result.total_customers).toBe('number');

    // Verify values
    expect(result.total_orders).toBe(1);
    expect(result.total_revenue).toBe(117.99);
    expect(result.total_products).toBe(3);
    expect(result.total_customers).toBe(1);
  });

  it('should work with getVendorAnalytics wrapper function', async () => {
    const testData = await createTestData();

    const orders = await db.insert(ordersTable)
      .values({
        user_id: testData.users[0].id,
        order_number: 'ORD-001',
        status: 'delivered',
        subtotal: '99.99',
        tax_amount: '8.00',
        shipping_amount: '10.00',
        total_amount: '117.99',
        shipping_address_id: testData.addresses[0].id,
        payment_method: 'credit_card',
        payment_status: 'paid'
      })
      .returning()
      .execute();

    await db.insert(orderItemsTable)
      .values({
        order_id: orders[0].id,
        product_id: testData.products[0].id,
        vendor_id: testData.vendorProfiles[0].id,
        quantity: 1,
        unit_price: '99.99',
        total_price: '99.99'
      })
      .execute();

    // Test vendor analytics wrapper
    const result = await getVendorAnalytics(testData.vendorProfiles[0].id, {});

    expect(result.total_orders).toBe(1);
    expect(result.total_revenue).toBe(117.99);
    expect(result.total_products).toBe(2); // Vendor 1 has 2 products
    expect(result.total_customers).toBe(1);
  });

  it('should handle edge cases with empty results', async () => {
    const testData = await createTestData();

    // Test with future date range (no orders)
    const futureDate = new Date();
    futureDate.setFullYear(futureDate.getFullYear() + 1);
    
    const filters: AnalyticsFilterInput = {
      start_date: futureDate.toISOString().split('T')[0],
      end_date: futureDate.toISOString().split('T')[0]
    };

    const result = await getSalesAnalytics(filters);

    expect(result.total_orders).toBe(0);
    expect(result.total_revenue).toBe(0);
    expect(result.total_products).toBe(3); // Products exist regardless of date filter
    expect(result.total_customers).toBe(0);
  });
});