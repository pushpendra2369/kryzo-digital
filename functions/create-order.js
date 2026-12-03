
const { randomUUID } = require('crypto');
const { db, json } = require('./_shared');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return json(405, { error: 'Method not allowed' });
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return json(400, { error: 'Invalid request' });
  }

  const productId = String(body.productId || '').trim();

  if (!/^[a-z0-9_-]{1,40}$/i.test(productId)) {
    return json(400, { error: 'Invalid product' });
  }

  let c;

  try {
    c = await db();

    const result = await c.query(
      `SELECT id, name, price_paise
       FROM products
       WHERE id = $1 AND is_active = TRUE`,
      [productId]
    );

    if (!result.rowCount) {
      return json(400, { error: 'Product unavailable' });
    }

    const product = result.rows[0];
    const amount = Number(product.price_paise);

    if (!Number.isSafeInteger(amount) || amount <= 0) {
      return json(500, { error: 'Invalid product price' });
    }

    const id = 'KZ-' + randomUUID()
      .replace(/-/g, '')
      .slice(0, 12)
      .toUpperCase();

    await c.query(
      `INSERT INTO orders
       (id, product_id, product_name, amount_paise)
       VALUES ($1, $2, $3, $4)`,
      [id, product.id, product.name, amount]
    );

    return json(200, {
      orderId: id,
      amount: amount / 100
    });

  } catch (e) {
    console.error('create-order error:', e.message);
    return json(500, {
      error: 'Order service setup pending. Please do not pay yet.'
    });
  } finally {
    if (c) await c.end().catch(() => {});
  }
};
