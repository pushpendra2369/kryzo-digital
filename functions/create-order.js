const { randomUUID } = require('crypto');
const { db, json, PRODUCTS } = require('./_shared');
exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405,{error:'Method not allowed'});
  let body; try { body=JSON.parse(event.body || '{}'); } catch { return json(400,{error:'Invalid request'}); }
  const p=PRODUCTS[body.productId]; if(!p) return json(400,{error:'Invalid product'});
  let c; try {
    c=await db(); const id='KZ-'+randomUUID().replace(/-/g,'').slice(0,12).toUpperCase();
    await c.query('INSERT INTO orders(id,product_id,product_name,amount_paise) VALUES($1,$2,$3,$4)',[id,body.productId,p.name,p.amount]);
    return json(200,{orderId:id,amount:p.amount/100});
  } catch(e) { console.error('create-order error',e.message); return json(500,{error:'Order service setup pending. Please do not pay yet.'}); }
  finally { if(c) await c.end().catch(()=>{}); }
};
