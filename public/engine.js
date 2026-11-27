(function(root){
'use strict';
const currencies=['JPY','USD','EUR','KRW','HKD','CNY','TWD','GBP','THB'];
const own=(o,k)=>o&&Object.hasOwn(o,k)?o[k]:undefined;
const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Taipei'});
const cost=i=>Math.round(i.amount*i.rate);
const fee=i=>Math.round(i.feeType==='percent'?cost(i)*i.fee/100:i.fee);
const total=i=>cost(i)+fee(i);
const sum=items=>items.reduce((s,i)=>s+total(i),0);
const manual=(base,rate,date)=>({base,rate,requestedDate:date,dataDate:date,source:'手動輸入',fetchedAt:new Date().toISOString()});
function dateValid(s){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;}
function quoteValid(q){return q&&currencies.includes(q.base)&&Number.isFinite(q.rate)&&q.rate>0&&dateValid(q.requestedDate)&&dateValid(q.dataDate)&&q.dataDate<=q.requestedDate&&typeof q.source==='string'&&q.source.length<200;}
function itemValid(i){return i&&typeof i.id==='string'&&typeof i.customer==='string'&&i.customer.trim()&&i.customer.length<=80&&typeof i.name==='string'&&i.name.trim()&&i.name.length<=150&&typeof i.note==='string'&&i.note.length<=300&&typeof i.photo==='string'&&i.photo.length<8_000_000&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(i.photo)&&currencies.includes(i.currency)&&dateValid(i.date)&&[i.amount,i.rate,i.fee].every(Number.isFinite)&&i.amount>0&&i.rate>0&&i.fee>=0&&['fixed','percent'].includes(i.feeType)&&Number.isSafeInteger(total(i))&&total(i)<1e12&&(!i.quote||(quoteValid(i.quote)&&i.quote.base===i.currency&&i.quote.rate===i.rate&&i.quote.requestedDate===i.date));}
const shippingMethods=['郵局','7-11','全家','其他'];
function shippingValid(s){return s===undefined||(s&&typeof s==='object'&&shippingMethods.includes(s.method)&&Number.isSafeInteger(s.amount)&&s.amount>=0&&s.amount<1e12);}
const invoiceTotal=(items,invoice)=>sum(applyInvoice(items,invoice))+(invoice?.shipping?.amount||0);
function makeInvoice(items,basis,date,quotes={},shipping){
 if(!shippingValid(shipping))throw Error('請選擇寄送方式，並填寫非負整數運費。');
 if(!items.length||!['purchase','billing'].includes(basis)||!dateValid(date)||date>today()||items.some(i=>i.date>date))throw Error('請款日期不得早於購買日期或晚於今天。');
 const lines=items.map(i=>{let q;if(basis==='purchase')q=i.quote||manual(i.currency,i.rate,i.date);else {q=own(quotes,i.currency);if(!quoteValid(q)||q.base!==i.currency||q.requestedDate!==date)throw Error('請填齊所有幣別的請款日匯率。');}if(i.currency==='TWD'&&q.rate!==1)throw Error('台幣對台幣匯率須為 1。');return {id:i.id,rate:q.rate,quote:JSON.parse(JSON.stringify(q))};});
 const invoice={basis,date,lines,...(shipping?{shipping:{method:shipping.method,amount:shipping.amount}}:{}),confirmedAt:new Date().toISOString()};
 if(!Number.isSafeInteger(invoiceTotal(items,invoice))||invoiceTotal(items,invoice)>=1e12)throw Error('請款金額超出可處理範圍。');
 return invoice;
}
function applyInvoice(items,invoice){if(!invoice)return items;return items.map(i=>{const line=invoice.lines.find(l=>l.id===i.id);if(!line)throw Error('請款商品已變更，請重新確認請款。');return {...i,rate:line.rate,quote:line.quote};});}
const itemsFor=(d,n)=>d.items.filter(i=>i.customer===n);
const invoiceFor=(d,n)=>own(d.invoices,n);
const billed=(d,n)=>applyInvoice(itemsFor(d,n),invoiceFor(d,n));
const paid=(d,n)=>own(d.payments,n)?.amount||0;
const amountFor=(d,n)=>invoiceTotal(itemsFor(d,n),invoiceFor(d,n));
function validate(d){
 if(!d||![1,2].includes(d.version)||!Array.isArray(d.items)||!d.items.every(itemValid)||new Set(d.items.map(i=>i.id)).size!==d.items.length||!d.payments||typeof d.payments!=='object'||Array.isArray(d.payments))throw Error('備份檔格式不正確。');
 if(!Object.values(d.payments).every(p=>p&&Number.isSafeInteger(p.amount)&&p.amount>=0&&p.amount<1e12&&dateValid(p.date)))throw Error('收款資料不正確。');
 const invoices=d.invoices||{};
 if(typeof invoices!=='object'||Array.isArray(invoices))throw Error('請款資料不正確。');
 for(const [n,inv] of Object.entries(invoices)){
  const items=itemsFor(d,n);
  if(!inv||!shippingValid(inv.shipping)||!['purchase','billing'].includes(inv.basis)||!dateValid(inv.date)||!Array.isArray(inv.lines)||!items.length||inv.lines.length!==items.length||new Set(inv.lines.map(l=>l.id)).size!==items.length||inv.lines.some(l=>!items.some(i=>i.id===l.id)||!quoteValid(l.quote)||l.rate!==l.quote.rate||l.quote.base!==items.find(i=>i.id===l.id).currency))throw Error('請款資料與商品不一致。');
  for(const line of inv.lines){const item=items.find(i=>i.id===line.id);if(inv.date<item.date||(inv.basis==='purchase'&&(line.rate!==item.rate||line.quote.requestedDate!==item.date))||(inv.basis==='billing'&&line.quote.requestedDate!==inv.date)||(item.currency==='TWD'&&line.rate!==1))throw Error('請款匯率日期或金額不一致。');}
  if(!Number.isSafeInteger(invoiceTotal(items,inv))||invoiceTotal(items,inv)>=1e12)throw Error('請款金額不正確。');
 }
 return {version:2,items:d.items,payments:d.payments,invoices};
}
function invalidate(d,names){const invoices={...d.invoices};names.forEach(n=>delete invoices[n]);return {...d,invoices};}
function removeItem(d,id){const item=d.items.find(i=>i.id===id);if(!item)return d;const next={...invalidate(d,[item.customer]),items:d.items.filter(i=>i.id!==id),payments:{...d.payments}};if(!next.items.some(i=>i.customer===item.customer))delete next.payments[item.customer];return next;}
function collectionRows(d){return [...new Set(d.items.map(i=>i.customer))].map(customer=>{const inv=invoiceFor(d,customer),total=amountFor(d,customer),paidAmount=paid(d,customer),applied=Math.min(total,paidAmount),fees=billed(d,customer).reduce((s,i)=>s+fee(i),0),receivedFee=total?Math.min(fees,Math.round(fees*applied/total)):0;return {customer,confirmed:!!inv,total,paid:paidAmount,outstanding:Math.max(0,total-paidAmount),overpaid:Math.max(0,paidAmount-total),fees,receivedFee,pendingFee:fees-receivedFee,paymentDate:own(d.payments,customer)?.date||''};});}
function removeSettledCustomer(d,n){if(!itemsFor(d,n).length||!invoiceFor(d,n)||paid(d,n)<amountFor(d,n))throw Error('只能整筆刪除已確認且已付清的客戶紀錄。');const payments={...d.payments};delete payments[n];return {...invalidate(d,[n]),items:d.items.filter(i=>i.customer!==n),payments};}
root.BuyBuddy={removeSettledCustomer,collectionRows,shippingMethods,shippingValid,invoiceTotal,removeItem,currencies,own,today,cost,fee,total,sum,manual,dateValid,quoteValid,itemValid,makeInvoice,applyInvoice,itemsFor,invoiceFor,billed,paid,amountFor,validate,invalidate};
if(typeof module!=='undefined')module.exports=root.BuyBuddy;
})(globalThis);
