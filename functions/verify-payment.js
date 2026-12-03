const { google } = require('googleapis');
const { db, json, parseAmount, extractText } = require('./_shared');
exports.handler = async (event) => {
  if(event.httpMethod!=='POST') return json(405,{error:'Method not allowed'});
  let b; try { b=JSON.parse(event.body||'{}'); } catch { return json(400,{error:'Invalid request'}); }
  const orderId=String(b.orderId||'').trim(), utr=String(b.utr||'').trim(), transactionId=String(b.transactionId||'').trim();
  if(!/^KZ-[A-F0-9]{12}$/.test(orderId)||!/^[0-9]{8,24}$/.test(utr)||!/^[A-Za-z0-9-]{8,40}$/.test(transactionId)) return json(400,{error:'Order ID, UTR ya Transaction ID ka format check karein.'});
  const required=['GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','GOOGLE_REFRESH_TOKEN','GMAIL_USER','DATABASE_URL'];
  if(required.some(k=>!process.env[k])) return json(503,{error:'Gmail/database connection abhi setup nahi hua. Payment verification unavailable hai.'});
  let c;
  try {
    c=await db();
    const q=await c.query('SELECT * FROM orders WHERE id=$1',[orderId]);
    if(!q.rowCount) return json(404,{error:'Order nahi mila.'});
    const order=q.rows[0];
    if(order.status==='paid') return json(409,{error:'Is order ka payment pehle hi verify ho chuka hai.'});
    const oauth=new google.auth.OAuth2(process.env.GOOGLE_CLIENT_ID,process.env.GOOGLE_CLIENT_SECRET);
    oauth.setCredentials({refresh_token:process.env.GOOGLE_REFRESH_TOKEN});
    const gmail=google.gmail({version:'v1',auth:oauth});
    const list=await gmail.users.messages.list({userId:'me',q:`from:no-reply@famapp.in newer_than:45d "${utr}"`,maxResults:10});
    for(const m of (list.data.messages||[])) {
      const full=await gmail.users.messages.get({userId:'me',id:m.id,format:'full'});
      const headers=full.data.payload?.headers||[];
      const get=(n)=>(headers.find(h=>h.name.toLowerCase()===n.toLowerCase())||{}).value||'';
      const from=get('From');
      if(!/no-reply@famapp\.in/i.test(from)) continue;
      const auth=get('Authentication-Results').toLowerCase();
      if(!(/dkim=pass/.test(auth)||/spf=pass/.test(auth))) continue;
      const text=[get('Subject'),extractText(full.data.payload)].join('\n');
      const foundTxn=text.match(/Transaction\s*ID\s*:?\s*([A-Za-z0-9-]+)/i)?.[1];
      const foundUtr=text.match(/UTR\s*:?\s*([0-9]{8,24})/i)?.[1];
      const amount=parseAmount(text);
      const receivedAt=new Date(Number(full.data.internalDate));
      if(foundTxn!==transactionId||foundUtr!==utr||amount!==Number(order.amount_paise)||receivedAt<new Date(order.created_at)) continue;
      await c.query('BEGIN');
      try {
        await c.query('INSERT INTO verified_payments(order_id,utr,transaction_id,gmail_message_id,amount_paise,received_at) VALUES($1,$2,$3,$4,$5,$6)',[orderId,utr,transactionId,m.id,amount,receivedAt]);
        await c.query("UPDATE orders SET status='paid',paid_at=NOW() WHERE id=$1 AND status='pending'",[orderId]);
        await c.query('COMMIT');
        return json(200,{verified:true,message:'Payment verified successfully. Order paid mark ho gaya.'});
      } catch(e) { await c.query('ROLLBACK'); if(e.code==='23505') return json(409,{error:'Ye UTR, Transaction ID, Gmail receipt ya order pehle use ho chuka hai.'}); throw e; }
    }
    return json(422,{error:'Matching FamX Gmail receipt nahi mili. Amount, UTR, Transaction ID check karein; email aane mein delay ho toh baad mein retry karein.'});
  } catch(e) { console.error('verify-payment error',e.message); return json(500,{error:'Verification abhi complete nahi ho saki. Payment pending rakhein aur guardian/admin se check karwayein.'}); }
  finally { if(c) await c.end().catch(()=>{}); }
};
