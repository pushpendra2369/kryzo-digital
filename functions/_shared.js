const { Client } = require('pg');
const PRODUCTS = {
  mega: { name: 'Mega Cloner Bundle', amount: 29900 },
  creator: { name: 'Creator Vault', amount: 19900 },
  business: { name: 'Seller Starter', amount: 24900 },
  study: { name: 'Study Vault', amount: 14900 },
  design: { name: 'Design Drop', amount: 17900 }
};
async function db() {
  if (!process.env.DATABASE_URL) throw new Error('Database setup pending');
  const c = new Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  await c.connect(); return c;
}
function json(statusCode, body) { return { statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) }; }
function parseAmount(text) {
  const m = text.match(/₹\s*([0-9,]+(?:\.\d{1,2})?)/);
  if (!m) return null;
  return Math.round(Number(m[1].replace(/,/g,'')) * 100);
}
function extractText(part, out=[]) {
  if (part?.mimeType === 'text/plain' && part.body?.data) out.push(Buffer.from(part.body.data.replace(/-/g,'+').replace(/_/g,'/'),'base64').toString('utf8'));
  for (const p of (part?.parts || [])) extractText(p,out);
  return out.join('\n');
}
module.exports = { PRODUCTS, db, json, parseAmount, extractText };
