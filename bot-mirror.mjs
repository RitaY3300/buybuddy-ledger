const BASE='https://cdn.jsdelivr.net/gh/haotool/app@data/public/rates/';
const PUBLISHER={name:'資料整理：匯率好工具 RateWise',url:'https://app.haotool.org/ratewise/'};
const day=date=>date.toLocaleDateString('sv-SE',{timeZone:'Asia/Taipei'});
const fetched=new Map();
async function read(url,fetcher){
 if(!url.startsWith(BASE))throw Error('轉載資料路徑不符。');
 if(fetcher===fetch){const cached=fetched.get(url);if(cached&&cached.until>Date.now())return cached.text;}
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6000);
 try{const response=await fetcher(url,{signal:controller.signal,headers:{Accept:'application/json'}});if(response.status===404)return null;if(!response.ok)throw Error('台銀公開轉載資料暫時無法查詢。');const text=await response.text();if(fetcher===fetch){fetched.set(url,{text,until:Date.now()+60000});if(fetched.size>40)fetched.delete(fetched.keys().next().value);}return text;}finally{clearTimeout(timer);}
}
async function verified(ref,fetcher){
 if(!ref||!/^[a-f0-9]{64}$/.test(ref.sha256))throw Error('轉載資料驗證碼不正確。');
 const url=new URL(ref.path,BASE+'v3/').toString(),text=await read(url,fetcher);if(!text)throw Error('轉載資料未就緒。');
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));const hash=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');if(hash!==ref.sha256)throw Error('轉載資料驗證失敗，請手動輸入。');return JSON.parse(text);
}
export function mirroredQuote({currency,type,rate,publishedAt,requestedDate,history=false}){
 const stamp=new Date(publishedAt),date=Number.isNaN(stamp.getTime())?'':day(stamp),age=(Date.parse(requestedDate)-Date.parse(date))/86400000;
 if(!date||date>requestedDate||age>7||!Number.isFinite(Number(rate))||Number(rate)<=0)throw Error('台銀轉載資料日期或報價不符，請手動輸入。');
 const time=stamp.toLocaleTimeString('en-GB',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit'}),label=type==='cashSell'?'現金賣出':'即期賣出';
 return {base:currency,quote:'TWD',rate:Number(rate),date,rateType:type,quotedAt:date.replaceAll('-','/')+' '+time,source:`臺灣銀行 ${label}（${history?'歷史快照轉載':'公開轉載'}；RateWise 整理）`,sourceUrl:'https://rate.bot.com.tw/xrt',publisher:PUBLISHER,dataMode:history?'historical-snapshot':'published-board'};
}
export async function mirrorBOT(currency,type,date,{fetcher=fetch,now=new Date()}={}){
 if(date===day(now)){
  const pointerText=await read(BASE+'v3/current.json',fetcher);if(!pointerText)throw Error('台銀轉載資料尚未更新。');const pointer=JSON.parse(pointerText),manifest=await verified(pointer.manifest,fetcher),provider=manifest.providers.find(p=>p.providerId==='bot');if(!provider)throw Error('查無台銀牌告來源。');const snapshot=await verified(provider.snapshot,fetcher);if(snapshot.providerId!=='bot')throw Error('轉載來源非台銀。');
  const field=type==='cashSell'?'cash.sell':'spot.sell',record=snapshot.quotes.find(q=>q.providerId==='bot'&&q.sourceQuote?.providerId==='bot'&&q.sourceQuote.subjectCurrency===currency&&q.sourceQuote.priceCurrency==='TWD'&&q.sourceQuote.unitAmount==='1'&&q.sourceQuote.originalSellField===field&&q.fromCurrency===currency&&q.toCurrency==='TWD');
  const source=record?.sourceQuote;if(!source||!source.providerSellPrice||Number(source.providerSellPrice)<=0)throw Error('臺灣銀行未提供所選賣出牌告，請改選牌告類型或手動填寫。');
  return mirroredQuote({currency,type,rate:source.providerSellPrice,publishedAt:source.sourcePublishedAt,requestedDate:date});
 }
 for(let back=0;back<=7;back++){
  const target=new Date(Date.parse(date)-back*86400000).toISOString().slice(0,10),text=await read(BASE+`history/${target}.json`,fetcher);if(!text)continue;const data=JSON.parse(text);
  if(!/Taiwan Bank|臺灣銀行/.test(data.source||'')||!String(data.sourceUrl||'').startsWith('https://rate.bot.com.tw/'))throw Error('歷史轉載來源非臺灣銀行。');
  const field=type==='cashSell'?'cash':'spot',rate=data.details?.[currency]?.[field]?.sell;
  if(!(Number(rate)>0))throw Error('台銀歷史資料沒有所選賣出牌告，請手動填寫。');
  return mirroredQuote({currency,type,rate,publishedAt:data.sourcePublishedAt,requestedDate:date,history:true});
 }
 throw Error('查無該日台銀歷史資料，請開啟官方網站核對後手動填寫。');
}
