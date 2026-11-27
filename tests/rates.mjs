import assert from 'node:assert/strict';
import {parseBOT,handleRates} from '../bot-rates.mjs';
import {mirroredQuote} from '../bot-mirror.mjs';
import worker from '../worker.mjs';

// Synthetic fixture; no customer data or copied bank dataset.
const html='<p>掛牌時間：2026/10/21 12:18</p><table><tr><td>日圓 (JPY)</td><td data-table="本行現金賣出">0.2091</td><td data-table="本行即期賣出">0.2076</td></tr></table>';
assert.equal(parseBOT(html,'JPY','cashSell').rate,.2091);
assert.equal(parseBOT(html,'JPY','spotSell').rate,.2076);
assert.throws(()=>parseBOT('<title>Challenge Validation</title>','JPY','cashSell'));
const now=new Date('2026-10-21T05:00:00Z');
const request=(currency,date,type='cashSell')=>new Request(`https://example.test/api/rates?currency=${currency}&date=${date}&type=${type}`);
let response=await handleRates(request('JPY','2026-10-21'),{now,fetcher:async()=>new Response(html)});
assert.equal(response.status,200);
assert.equal((await response.json()).rate,.2091);
response=await handleRates(request('TWD','2026-10-21'),{now,fetcher:()=>{throw Error('No upstream needed');}});
assert.equal((await response.json()).rate,1);
for(const [c,d,t] of [['ABC','2026-10-21','cashSell'],['JPY','2026-10-22','cashSell'],['JPY','2026-02-31','cashSell'],['JPY','2026-10-21','buy']]){
 response=await handleRates(request(c,d,t),{now,fetcher:()=>{throw Error('Invalid input should not fetch');}});
 assert.equal(response.status,400);
}
const mirror=mirroredQuote({currency:'JPY',type:'cashSell',rate:.2091,publishedAt:'2026-10-21T04:18:00Z',requestedDate:'2026-10-21'});
assert.equal(mirror.rate,.2091);
assert.throws(()=>mirroredQuote({currency:'JPY',type:'cashSell',rate:-1,publishedAt:'2026-10-21T04:18:00Z',requestedDate:'2026-10-21'}));
assert.equal((await worker.fetch(new Request('https://example.test/api/missing'),{})).status,404);
assert.equal(await (await worker.fetch(new Request('https://example.test/'),{ASSETS:{fetch:()=>new Response('static')}})).text(),'static');
console.log('Passed: bank sell columns, API validation, same-currency rates, mirror validation and Worker routes.');
