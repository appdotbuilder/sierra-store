import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { 
  usersTable, citiesTable, addressesTable, vendorProfilesTable, 
  categoriesTable, productsTable, cartItemsTable, ordersTable, orderItemsTable 
} from '../db/schema';
import { 
  createOrder, getOrderById, getUserOrders, getVendorOrders, 
  updateOrderStatus, getOrderItems, cancelOrder, getAllOrders 
} from '../handlers/orders';
import { type CreateOrderInput, type UpdateOrderStatusInput } from '../schema';
import { eq } from 'drizzle-orm';

describe('Order Handlers', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  let testUserId: number;
  let testVendorId: number;
  let testCityId: number;
  let testAddressId: number;
  let testCategoryId: number;
  let testProductId: number;

  beforeEach(async () => {
    // Create test city
    const cityResult = await db.insert(citiesTable)
      .values({ name: 'Test City' })
      .returning()
      .execute();
    testCityId = cityResult[0].id;

    // Create test user
    const userResult = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        password_hash: 'hashedpassword',
        first_name: 'Test',
        last_name: 'User',
        role: 'customer'
      })
      .returning()
      .execute();
    testUserId = userResult[0].id;

    // Create test vendor user
    const vendorUserResult = await db.insert(usersTable)
      .values({
        email: 'vendor@example.com',
        password_hash: 'hashedpassword',
        first_name: 'Vendor',
        last_name: 'User',
        role: 'vendor'
      })
      .returning()
      .execute();

    // Create vendor profile
    const vendorResult = await db.insert(vendorProfilesTable)
      .values({
        user_id: vendorUserResult[0].id,
        shop_name: 'Test Shop',
        city_id: testCityId,
        address: '123 Vendor St',
        status: 'verified'
      })
      .returning()
      .execute();
    testVendorId = vendorResult[0].id;

    // Create test address
    const addressResult = await db.insert(addressesTable)
      .values({
        user_id: testUserId,
        city_id: testCityId,
        street_address: '123 Test St',
        is_default: true
      })
      .returning()
      .execute();
    testAddressId = addressResult[0].id;

    // Create test category
    const categoryResult = await db.insert(categoriesTable)
      .values({
        name: 'Test Category',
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
        description: 'A test product',
        price: '29.99',
        status: 'published',
        is_featured: false
      })
      .returning()
      .execute();
    testProductId = productResult[0].id;
  });

  describe('createOrder', () => {
    it('should create order from cart items', async () => {
      // Add items to cart
      await db.insert(cartItemsTable)
        .values([
          {
            user_id: testUserId,
            product_id: testProductId,
            quantity: 2
          }
        ])
        .execute();

      const orderInput: CreateOrderInput = {
        shipping_address_id: testAddressId,
        payment_method: 'orange_money',
        notes: 'Test order notes'
      };

      const order = await createOrder(testUserId, orderInput);

      expect(order.user_id).toBe(testUserId);
      expect(order.shipping_address_id).toBe(testAddressId);
      expect(order.payment_method).toBe('orange_money');
      expect(order.notes).toBe('Test order notes');
      expect(order.status).toBe('pending');
      expect(order.payment_status).toBe('pending');
      expect(typeof order.subtotal).toBe('number');
      expect(typeof order.total_amount).toBe('number');
      expect(order.subtotal).toBeGreaterThan(0);
      expect(order.total_amount).toBeGreaterThan(order.subtotal);
      expect(order.order_number).toMatch(/^ORD-\d+-\d+$/);
    });

    it('should create order items', async () => {
      // Add items to cart
      await db.insert(cartItemsTable)
        .values([
          {
            user_id: testUserId,
            product_id: testProductId,
            quantity: 1
          }
        ])
        .execute();

      const orderInput: CreateOrderInput = {
        shipping_address_id: testAddressId,
        payment_method: 'orange_money'
      };

      const order = await createOrder(testUserId, orderInput);

      // Check order items were created
      const orderItems = await db.select()
        .from(orderItemsTable)
        .where(eq(orderItemsTable.order_id, order.id))
        .execute();

      expect(orderItems).toHaveLength(1);
      expect(orderItems[0].product_id).toBe(testProductId);
      expect(orderItems[0].vendor_id).toBe(testVendorId);
      expect(orderItems[0].quantity).toBe(1);
      expect(parseFloat(orderItems[0].unit_price)).toBeGreaterThan(0);
    });

    it('should clear cart after order creation', async () => {
      // Add items to cart
      await db.insert(cartItemsTable)
        .values([
          {
            user_id: testUserId,
            product_id: testProductId,
            quantity: 1
          }
        ])
        .execute();

      const orderInput: CreateOrderInput = {
        shipping_address_id: testAddressId,
        payment_method: 'orange_money'
      };

      await createOrder(testUserId, orderInput);

      // Check cart is empty
      const cartItems = await db.select()
        .from(cartItemsTable)
        .where(eq(cartItemsTable.user_id, testUserId))
        .execute();

      expect(cartItems).toHaveLength(0);
    });

    it('should throw error for empty cart', async () => {
      const orderInput: CreateOrderInput = {
        shipping_address_id: testAddressId,
        payment_method: 'orange_money'
      };

      await expect(createOrder(testUserId, orderInput)).rejects.toThrow(/cart is empty/i);
    });
  });

  describe('getOrderById', () => {
    it('should get order by ID without user restriction', async () => {
      // Create test order
      const orderResult = await db.insert(ordersTable)
        .values({
          user_id: testUserId,
          order_number: 'ORD-TEST-123',
          status: 'pending',
          subtotal: '100.00',
          tax_amount: '10.00',
          shipping_amount: '5.00',
          total_amount: '115.00',
          shipping_address_id: testAddressId,
          payment_method: 'orange_money',
          payment_status: 'pending'
        })
        .returning()
        .execute();

      const order = await getOrderById(orderResult[0].id);

      expect(order).toBeTruthy();
      expect(order!.id).toBe(orderResult[0].id);
      expect(order!.order_number).toBe('ORD-TEST-123');
      expect(typeof order!.subtotal).toBe('number');
      expect(order!.subtotal).toBe(100);
    });

    it('should get order with user access control', async () => {
      // Create test order
      const orderResult = await db.insert(ordersTable)
        .values({
          user_id: testUserId,
          order_number: 'ORD-TEST-123',
          status: 'pending',
          subtotal: '100.00',
          tax_amount: '10.00',
          shipping_amount: '5.00',
          total_amount: '115.00',
          shipping_address_id: testAddressId,
          payment_method: 'orange_money',
          payment_status: 'pending'
        })
        .returning()
        .execute();

      const order = await getOrderById(orderResult[0].id, testUserId);

      expect(order).toBeTruthy();
      expect(order!.user_id).toBe(testUserId);
    });

    it('should return null for non-existent order', async () => {
      const order = await getOrderById(99999, testUserId);
      expect(order).toBeNull();
    });

    it('should return null when user access denied', async () => {
      // Create order for different user
      const otherUserResult = await db.insert(usersTable)
        .values({
          email: 'other@example.com',
          password_hash: 'hashedpassword',
          first_name: 'Other',
          last_name: 'User',
          role: 'customer'
        })
        .returning()
        .execute();

      const orderResult = await db.insert(ordersTable)
        .values({
          user_id: otherUserResult[0].id,
          order_number: 'ORD-OTHER-123',
          status: 'pending',
          subtotal: '100.00',
          tax_amount: '10.00',
          shipping_amount: '5.00',
          total_amount: '115.00',
          shipping_address_id: testAddressId,
          payment_method: 'orange_money',
          payment_status: 'pending'
        })
        .returning()
        .execute();

      const order = await getOrderById(orderResult[0].id, testUserId);
      expect(order).toBeNull();
    });
  });

  describe('getUserOrders', () => {
    it('should get user orders with pagination', async () => {
      // Create test orders
      await db.insert(ordersTable)
        .values([
          {
            user_id: testUserId,
            order_number: 'ORD-1',
            status: 'pending',
            subtotal: '100.00',
            tax_amount: '10.00',
            shipping_amount: '5.00',
            total_amount: '115.00',
            shipping_address_id: testAddressId,
            payment_method: 'orange_money',
            payment_status: 'pending'
          },
          {
            user_id: testUserId,
            order_number: 'ORD-2',
            status: 'confirmed',
            subtotal: '50.00',
            tax_amount: '5.00',
            shipping_amount: '5.00',
            total_amount: '60.00',
            shipping_address_id: testAddressId,
            payment_method: 'orange_money',
            payment_status: 'paid'
          }
        ])
        .execute();

      const result = await getUserOrders(testUserId, 1, 10);

      expect(result.orders).toHaveLength(2);
      expect(result.total).toBe(2);
      expect(result.orders[0].user_id).toBe(testUserId);
      expect(typeof result.orders[0].subtotal).toBe('number');
    });

    it('should return empty result for user with no orders', async () => {
      const result = await getUserOrders(testUserId, 1, 10);

      expect(result.orders).toHaveLength(0);
      expect(result.total).toBe(0);
    });
  });

  describe('updateOrderStatus', () => {
    it('should update order status as admin', async () => {
      // Create test order
      const orderResult = await db.insert(ordersTable)
        .values({
          user_id: testUserId,
          order_number: 'ORD-TEST-123',
          status: 'pending',
          subtotal: '100.00',
          tax_amount: '10.00',
          shipping_amount: '5.00',
          total_amount: '115.00',
          shipping_address_id: testAddressId,
          payment_method: 'orange_money',
          payment_status: 'pending'
        })
        .returning()
        .execute();

      const updateInput: UpdateOrderStatusInput = {
        order_id: orderResult[0].id,
        status: 'confirmed'
      };

      const updatedOrder = await updateOrderStatus(updateInput, undefined, true);

      expect(updatedOrder.status).toBe('confirmed');
      expect(updatedOrder.id).toBe(orderResult[0].id);
    });

    it('should update order status as order owner', async () => {
      // Create test order
      const orderResult = await db.insert(ordersTable)
        .values({
          user_id: testUserId,
          order_number: 'ORD-TEST-123',
          status: 'pending',
          subtotal: '100.00',
          tax_amount: '10.00',
          shipping_amount: '5.00',
          total_amount: '115.00',
          shipping_address_id: testAddressId,
          payment_method: 'orange_money',
          payment_status: 'pending'
        })
        .returning()
        .execute();

      const updateInput: UpdateOrderStatusInput = {
        order_id: orderResult[0].id,
        status: 'cancelled'
      };

      const updatedOrder = await updateOrderStatus(updateInput, testUserId, false);

      expect(updatedOrder.status).toBe('cancelled');
    });

    it('should throw error when access denied', async () => {
      const updateInput: UpdateOrderStatusInput = {
        order_id: 99999,
        status: 'confirmed'
      };

      await expect(updateOrderStatus(updateInput, testUserId, false))
        .rejects.toThrow(/order not found or access denied/i);
    });
  });

  describe('getOrderItems', () => {
    it('should get order items without access control', async () => {
      // Create test order and items
      const orderResult = await db.insert(ordersTable)
        .values({
          user_id: testUserId,
          order_number: 'ORD-TEST-123',
          status: 'pending',
          subtotal: '100.00',
          tax_amount: '10.00',
          shipping_amount: '5.00',
          total_amount: '115.00',
          shipping_address_id: testAddressId,
          payment_method: 'orange_money',
          payment_status: 'pending'
        })
        .returning()
        .execute();

      await db.insert(orderItemsTable)
        .values({
          order_id: orderResult[0].id,
          product_id: testProductId,
          vendor_id: testVendorId,
          quantity: 2,
          unit_price: '29.99',
          total_price: '59.98'
        })
        .execute();

      const items = await getOrderItems(orderResult[0].id);

      expect(items).toHaveLength(1);
      expect(items[0].product_id).toBe(testProductId);
      expect(items[0].quantity).toBe(2);
      expect(typeof items[0].unit_price).toBe('number');
      expect(items[0].unit_price).toBe(29.99);
    });

    it('should get order items with user access control', async () => {
      // Create test order and items
      const orderResult = await db.insert(ordersTable)
        .values({
          user_id: testUserId,
          order_number: 'ORD-TEST-123',
          status: 'pending',
          subtotal: '100.00',
          tax_amount: '10.00',
          shipping_amount: '5.00',
          total_amount: '115.00',
          shipping_address_id: testAddressId,
          payment_method: 'orange_money',
          payment_status: 'pending'
        })
        .returning()
        .execute();

      await db.insert(orderItemsTable)
        .values({
          order_id: orderResult[0].id,
          product_id: testProductId,
          vendor_id: testVendorId,
          quantity: 1,
          unit_price: '29.99',
          total_price: '29.99'
        })
        .execute();

      const items = await getOrderItems(orderResult[0].id, testUserId);

      expect(items).toHaveLength(1);
      expect(items[0].product_id).toBe(testProductId);
    });
  });

  describe('cancelOrder', () => {
    it('should cancel pending order', async () => {
      // Create test order
      const orderResult = await db.insert(ordersTable)
        .values({
          user_id: testUserId,
          order_number: 'ORD-TEST-123',
          status: 'pending',
          subtotal: '100.00',
          tax_amount: '10.00',
          shipping_amount: '5.00',
          total_amount: '115.00',
          shipping_address_id: testAddressId,
          payment_method: 'orange_money',
          payment_status: 'pending'
        })
        .returning()
        .execute();

      const cancelledOrder = await cancelOrder(orderResult[0].id, testUserId);

      expect(cancelledOrder.status).toBe('cancelled');
      expect(cancelledOrder.payment_status).toBe('cancelled');
    });

    it('should throw error for non-pending order', async () => {
      // Create confirmed order
      const orderResult = await db.insert(ordersTable)
        .values({
          user_id: testUserId,
          order_number: 'ORD-TEST-123',
          status: 'confirmed',
          subtotal: '100.00',
          tax_amount: '10.00',
          shipping_amount: '5.00',
          total_amount: '115.00',
          shipping_address_id: testAddressId,
          payment_method: 'orange_money',
          payment_status: 'paid'
        })
        .returning()
        .execute();

      await expect(cancelOrder(orderResult[0].id, testUserId))
        .rejects.toThrow(/cannot be cancelled/i);
    });

    it('should throw error for access denied', async () => {
      await expect(cancelOrder(99999, testUserId))
        .rejects.toThrow(/cannot be cancelled/i);
    });
  });

  describe('getAllOrders', () => {
    it('should get all orders with pagination', async () => {
      // Create test orders for different users
      await db.insert(ordersTable)
        .values([
          {
            user_id: testUserId,
            order_number: 'ORD-1',
            status: 'pending',
            subtotal: '100.00',
            tax_amount: '10.00',
            shipping_amount: '5.00',
            total_amount: '115.00',
            shipping_address_id: testAddressId,
            payment_method: 'orange_money',
            payment_status: 'pending'
          }
        ])
        .execute();

      const result = await getAllOrders(1, 10);

      expect(result.orders).toHaveLength(1);
      expect(result.total).toBe(1);
      expect(typeof result.orders[0].subtotal).toBe('number');
    });

    it('should return empty result when no orders exist', async () => {
      const result = await getAllOrders(1, 10);

      expect(result.orders).toHaveLength(0);
      expect(result.total).toBe(0);
    });
  });
});