import {mirrorBOT} from './bot-mirror.mjs';
const CURRENCIES=new Set(['JPY','USD','EUR','KRW','HKD','CNY','TWD','GBP','THB']);
const TYPES={spotSell:'即期賣出',cashSell:'現金賣出'};
const today=now=>now.toLocaleDateString('sv-SE',{timeZone:'Asia/Taipei'});
const validDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&!Number.isNaN(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const plain=s=>s.replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/\s+/g,' ').trim();
const json=(body,status=200,ttl=0)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':ttl?`public, max-age=${ttl}`:'no-store','X-Content-Type-Options':'nosniff'}});
export function parseBOT(html,currency,type){
 if(/Challenge Validation|challenge="|captcha/i.test(html))throw Error('臺灣銀行目前限制自動查詢，請開啟官方牌告頁核對並手動填寫。');
 const stamp=plain(html).match(/(?:最新)?掛牌時間[：:\s]*(\d{4}\/\d{2}\/\d{2})\s+(\d{2}:\d{2})/);
 if(!stamp)return null;
 const date=stamp[1].replaceAll('/','-');if(!validDate(date))return null;
 for(const match of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
  const row=match[1];if(!new RegExp('\\('+currency+'\\)').test(plain(row)))continue;
  const field=type==='cashSell'?'本行現金賣出':'本行即期賣出';
  const cell=row.match(new RegExp('<td\\b[^>]*data-table=["\']'+field+'["\'][^>]*>([\\s\\S]*?)<\\/td>','i'));
  const value=cell?plain(cell[1]):'';
  if(!/^\d+(?:\.\d+)?$/.test(value)||!(Number(value)>0))throw Error(`${currency} 沒有臺灣銀行${TYPES[type]}牌告，請改選${type==='spotSell'?'現金賣出':'其他牌告'}或手動填寫。`);
  return {base:currency,quote:'TWD',date,rate:Number(value),rateType:type,quotedAt:stamp[1]+' '+stamp[2],source:`臺灣銀行 ${TYPES[type]}`,sourceUrl:'https://rate.bot.com.tw/xrt'};
 }
 throw Error('臺灣銀行未提供該幣別牌告，請手動填寫。');
}
const cache=new Map(),pending=new Map();
async function officialPage(url,fetcher){
 if(fetcher===fetch){const entry=cache.get(url);if(entry&&entry.expires>Date.now())return entry.html;if(pending.has(url))return pending.get(url);}
 const task=(async()=>{const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);try{const r=await fetcher(url,{headers:{Accept:'text/html'},signal:controller.signal});if(r.status===404)return null;if(!r.ok)throw Error('臺灣銀行暫時無法查詢，請稍後再試或手動填寫。');const html=await r.text();if(fetcher===fetch&&!/Challenge Validation|challenge="|captcha/i.test(html)){cache.set(url,{html,expires:Date.now()+120000});if(cache.size>40)cache.delete(cache.keys().next().value);}return html;}finally{clearTimeout(timer);}})();
 if(fetcher===fetch)pending.set(url,task);
 try{return await task;}finally{if(fetcher===fetch)pending.delete(url);}
}
export async function handleRates(request,{fetcher=fetch,now=new Date()}={}){
 if(request.method!=='GET')return json({error:'只支援匯率查詢。'},405);
 const url=new URL(request.url),currency=(url.searchParams.get('currency')||'').toUpperCase(),date=url.searchParams.get('date')||'',type=url.searchParams.get('type')||'cashSell';
 if(!CURRENCIES.has(currency)||!validDate(date)||date>today(now)||!Object.hasOwn(TYPES,type))return json({error:'請選擇有效幣別、牌告類型，以及今天或過去的日期。'},400);
 if(currency==='TWD')return json({base:currency,quote:'TWD',date,rate:1,source:'同幣別',rateType:type},200,3600);
 try{
  for(let back=0;back<=7;back++){
   const target=new Date(Date.parse(date)-back*86400000).toISOString().slice(0,10);
   const upstream=back===0&&date===today(now)?'https://rate.bot.com.tw/xrt?Lang=zh-TW':`https://rate.bot.com.tw/xrt/all/${target}`;
   const html=await officialPage(upstream,fetcher);if(!html)continue;
   const result=parseBOT(html,currency,type);if(!result)continue;
   if(result.date>date||(Date.parse(date)-Date.parse(result.date))/86400000>7)throw Error('台銀牌告日期與指定日期不符，請手動填寫。');
   return json(result,200,date===today(now)?60:3600);
  }
 }catch{/* Public bank pages may require a browser. The attributed BOT mirror is a distinct, disclosed data path. */}
 try{return json(await mirrorBOT(currency,type,date,{fetcher,now}),200,60);}catch(err){return json({error:err.name==='AbortError'?'臺灣銀行資料查詢逾時，請重試或手動輸入。':err.message||'臺灣銀行資料暫時無法查詢，請手動輸入。'},503);}
}
