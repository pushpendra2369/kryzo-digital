
const { db, json } = require('./_shared');

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') {
    return json(405, { error: 'Method not allowed' });
  }

  let c;

  try {
    c = await db();

    const result = await c.query(
      `SELECT id, name, price_paise, description, image_url
       FROM products
       WHERE is_active = TRUE
       ORDER BY sort_order ASC, created_at ASC`
    );

    const products = result.rows.map((p) => ({
      id: p.id,
      name: p.name,
      price: Number(p.price_paise) / 100,
      description: p.description,
      imageUrl: p.image_url
    }));

    return json(200, { products });

  } catch (e) {
    console.error('list-products error:', e.message);

    return json(500, {
      error: 'Products could not be loaded.'
    });
  } finally {
    if (c) await c.end().catch(() => {});
  }
};

