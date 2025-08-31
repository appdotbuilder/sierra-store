import { db } from '../db';
import { ordersTable, orderItemsTable, cartItemsTable, productsTable, productVariantsTable, vendorProfilesTable } from '../db/schema';
import { type Order, type OrderItem, type CreateOrderInput, type UpdateOrderStatusInput } from '../schema';
import { eq, and, desc, count, SQL } from 'drizzle-orm';

// Create order from cart items
export async function createOrder(userId: number, input: CreateOrderInput): Promise<Order> {
  try {
    // Get cart items for the user
    const cartItems = await db.select({
      id: cartItemsTable.id,
      product_id: cartItemsTable.product_id,
      variant_id: cartItemsTable.variant_id,
      quantity: cartItemsTable.quantity,
      product_price: productsTable.price,
      product_name: productsTable.name,
      vendor_id: productsTable.vendor_id,
      variant_price: productVariantsTable.price_adjustment
    })
    .from(cartItemsTable)
    .innerJoin(productsTable, eq(cartItemsTable.product_id, productsTable.id))
    .leftJoin(productVariantsTable, eq(cartItemsTable.variant_id, productVariantsTable.id))
    .where(eq(cartItemsTable.user_id, userId))
    .execute();

    if (cartItems.length === 0) {
      throw new Error('Cart is empty');
    }

    // Calculate totals
    let subtotal = 0;
    for (const item of cartItems) {
      const basePrice = parseFloat(item.product_price);
      const variantAdjustment = item.variant_price ? parseFloat(item.variant_price) : 0;
      const itemPrice = basePrice + variantAdjustment;
      subtotal += itemPrice * item.quantity;
    }

    const taxAmount = subtotal * 0.1; // 10% tax
    const shippingAmount = 5.00; // Fixed shipping
    const totalAmount = subtotal + taxAmount + shippingAmount;

    // Generate order number
    const orderNumber = `ORD-${Date.now()}-${userId}`;

    // Create order
    const orderResult = await db.insert(ordersTable)
      .values({
        user_id: userId,
        order_number: orderNumber,
        status: 'pending',
        subtotal: subtotal.toString(),
        tax_amount: taxAmount.toString(),
        shipping_amount: shippingAmount.toString(),
        total_amount: totalAmount.toString(),
        shipping_address_id: input.shipping_address_id,
        payment_method: input.payment_method,
        payment_status: 'pending',
        notes: input.notes || null
      })
      .returning()
      .execute();

    const order = orderResult[0];

    // Create order items
    const orderItemsData = cartItems.map(item => {
      const basePrice = parseFloat(item.product_price);
      const variantAdjustment = item.variant_price ? parseFloat(item.variant_price) : 0;
      const unitPrice = basePrice + variantAdjustment;
      const totalPrice = unitPrice * item.quantity;

      return {
        order_id: order.id,
        product_id: item.product_id,
        variant_id: item.variant_id,
        vendor_id: item.vendor_id,
        quantity: item.quantity,
        unit_price: unitPrice.toString(),
        total_price: totalPrice.toString()
      };
    });

    await db.insert(orderItemsTable)
      .values(orderItemsData)
      .execute();

    // Clear cart
    await db.delete(cartItemsTable)
      .where(eq(cartItemsTable.user_id, userId))
      .execute();

    // Return order with converted numeric fields
    return {
      ...order,
      subtotal: parseFloat(order.subtotal),
      tax_amount: parseFloat(order.tax_amount),
      shipping_amount: parseFloat(order.shipping_amount),
      total_amount: parseFloat(order.total_amount)
    };
  } catch (error) {
    console.error('Order creation failed:', error);
    throw error;
  }
}

// Get order by ID
export async function getOrderById(orderId: number, userId?: number): Promise<Order | null> {
  try {
    let query = db.select()
      .from(ordersTable)
      .where(eq(ordersTable.id, orderId));

    // Add user access control if userId provided
    if (userId) {
      query = db.select()
        .from(ordersTable)
        .where(and(eq(ordersTable.id, orderId), eq(ordersTable.user_id, userId)));
    }

    const results = await query.execute();
    
    if (results.length === 0) {
      return null;
    }

    const order = results[0];
    return {
      ...order,
      subtotal: parseFloat(order.subtotal),
      tax_amount: parseFloat(order.tax_amount),
      shipping_amount: parseFloat(order.shipping_amount),
      total_amount: parseFloat(order.total_amount)
    };
  } catch (error) {
    console.error('Get order by ID failed:', error);
    throw error;
  }
}

// Get user's orders
export async function getUserOrders(userId: number, page: number = 1, limit: number = 20): Promise<{ orders: Order[]; total: number }> {
  try {
    const offset = (page - 1) * limit;

    // Get total count
    const totalResult = await db.select({ count: count() })
      .from(ordersTable)
      .where(eq(ordersTable.user_id, userId))
      .execute();

    const total = totalResult[0].count;

    // Get orders with pagination
    const results = await db.select()
      .from(ordersTable)
      .where(eq(ordersTable.user_id, userId))
      .orderBy(desc(ordersTable.created_at))
      .limit(limit)
      .offset(offset)
      .execute();

    const orders = results.map(order => ({
      ...order,
      subtotal: parseFloat(order.subtotal),
      tax_amount: parseFloat(order.tax_amount),
      shipping_amount: parseFloat(order.shipping_amount),
      total_amount: parseFloat(order.total_amount)
    }));

    return { orders, total };
  } catch (error) {
    console.error('Get user orders failed:', error);
    throw error;
  }
}

// Get vendor's orders
export async function getVendorOrders(vendorId: number, page: number = 1, limit: number = 20): Promise<{ orders: Order[]; total: number }> {
  try {
    const offset = (page - 1) * limit;

    // Get orders that contain the vendor's products
    const baseQuery = db.select({
      id: ordersTable.id,
      user_id: ordersTable.user_id,
      order_number: ordersTable.order_number,
      status: ordersTable.status,
      subtotal: ordersTable.subtotal,
      tax_amount: ordersTable.tax_amount,
      shipping_amount: ordersTable.shipping_amount,
      total_amount: ordersTable.total_amount,
      shipping_address_id: ordersTable.shipping_address_id,
      payment_method: ordersTable.payment_method,
      payment_status: ordersTable.payment_status,
      notes: ordersTable.notes,
      created_at: ordersTable.created_at,
      updated_at: ordersTable.updated_at
    })
    .from(ordersTable)
    .innerJoin(orderItemsTable, eq(ordersTable.id, orderItemsTable.order_id))
    .where(eq(orderItemsTable.vendor_id, vendorId));

    // Get total count (distinct orders)
    const totalResult = await db.selectDistinct({ order_id: ordersTable.id })
      .from(ordersTable)
      .innerJoin(orderItemsTable, eq(ordersTable.id, orderItemsTable.order_id))
      .where(eq(orderItemsTable.vendor_id, vendorId))
      .execute();

    const total = totalResult.length;

    // Get orders with pagination
    const results = await baseQuery
      .orderBy(desc(ordersTable.created_at))
      .limit(limit)
      .offset(offset)
      .execute();

    // Remove duplicates and convert numeric fields
    const uniqueOrders = new Map();
    for (const result of results) {
      if (!uniqueOrders.has(result.id)) {
        uniqueOrders.set(result.id, {
          ...result,
          subtotal: parseFloat(result.subtotal),
          tax_amount: parseFloat(result.tax_amount),
          shipping_amount: parseFloat(result.shipping_amount),
          total_amount: parseFloat(result.total_amount)
        });
      }
    }

    const orders = Array.from(uniqueOrders.values());

    return { orders, total };
  } catch (error) {
    console.error('Get vendor orders failed:', error);
    throw error;
  }
}

// Update order status
export async function updateOrderStatus(input: UpdateOrderStatusInput, userId?: number, isAdmin: boolean = false): Promise<Order> {
  try {
    const conditions: SQL<unknown>[] = [eq(ordersTable.id, input.order_id)];

    // Add access control if not admin
    if (!isAdmin && userId) {
      conditions.push(eq(ordersTable.user_id, userId));
    }

    const whereClause = conditions.length === 1 ? conditions[0] : and(...conditions);

    const results = await db.update(ordersTable)
      .set({
        status: input.status,
        updated_at: new Date()
      })
      .where(whereClause)
      .returning()
      .execute();

    if (results.length === 0) {
      throw new Error('Order not found or access denied');
    }

    const order = results[0];
    return {
      ...order,
      subtotal: parseFloat(order.subtotal),
      tax_amount: parseFloat(order.tax_amount),
      shipping_amount: parseFloat(order.shipping_amount),
      total_amount: parseFloat(order.total_amount)
    };
  } catch (error) {
    console.error('Update order status failed:', error);
    throw error;
  }
}

// Get order items
export async function getOrderItems(orderId: number, userId?: number): Promise<OrderItem[]> {
  try {
    let results;

    // Add access control if userId provided
    if (userId) {
      results = await db.select({
        id: orderItemsTable.id,
        order_id: orderItemsTable.order_id,
        product_id: orderItemsTable.product_id,
        variant_id: orderItemsTable.variant_id,
        vendor_id: orderItemsTable.vendor_id,
        quantity: orderItemsTable.quantity,
        unit_price: orderItemsTable.unit_price,
        total_price: orderItemsTable.total_price,
        created_at: orderItemsTable.created_at
      })
      .from(orderItemsTable)
      .innerJoin(ordersTable, eq(orderItemsTable.order_id, ordersTable.id))
      .where(and(
        eq(orderItemsTable.order_id, orderId),
        eq(ordersTable.user_id, userId)
      ))
      .execute();
    } else {
      results = await db.select()
        .from(orderItemsTable)
        .where(eq(orderItemsTable.order_id, orderId))
        .execute();
    }

    return results.map(item => ({
      ...item,
      unit_price: parseFloat(item.unit_price),
      total_price: parseFloat(item.total_price)
    }));
  } catch (error) {
    console.error('Get order items failed:', error);
    throw error;
  }
}

// Cancel order (customer only for pending orders)
export async function cancelOrder(orderId: number, userId: number): Promise<Order> {
  try {
    // Check if order exists, belongs to user, and is pending
    const orderCheck = await db.select()
      .from(ordersTable)
      .where(and(
        eq(ordersTable.id, orderId),
        eq(ordersTable.user_id, userId),
        eq(ordersTable.status, 'pending')
      ))
      .execute();

    if (orderCheck.length === 0) {
      throw new Error('Order not found, access denied, or cannot be cancelled');
    }

    // Update order status
    const results = await db.update(ordersTable)
      .set({
        status: 'cancelled',
        payment_status: 'cancelled',
        updated_at: new Date()
      })
      .where(and(
        eq(ordersTable.id, orderId),
        eq(ordersTable.user_id, userId)
      ))
      .returning()
      .execute();

    const order = results[0];
    return {
      ...order,
      subtotal: parseFloat(order.subtotal),
      tax_amount: parseFloat(order.tax_amount),
      shipping_amount: parseFloat(order.shipping_amount),
      total_amount: parseFloat(order.total_amount)
    };
  } catch (error) {
    console.error('Cancel order failed:', error);
    throw error;
  }
}

// Get all orders (admin only)
export async function getAllOrders(page: number = 1, limit: number = 20): Promise<{ orders: Order[]; total: number }> {
  try {
    const offset = (page - 1) * limit;

    // Get total count
    const totalResult = await db.select({ count: count() })
      .from(ordersTable)
      .execute();

    const total = totalResult[0].count;

    // Get orders with pagination
    const results = await db.select()
      .from(ordersTable)
      .orderBy(desc(ordersTable.created_at))
      .limit(limit)
      .offset(offset)
      .execute();

    const orders = results.map(order => ({
      ...order,
      subtotal: parseFloat(order.subtotal),
      tax_amount: parseFloat(order.tax_amount),
      shipping_amount: parseFloat(order.shipping_amount),
      total_amount: parseFloat(order.total_amount)
    }));

    return { orders, total };
  } catch (error) {
    console.error('Get all orders failed:', error);
    throw error;
  }
}