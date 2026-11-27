'use strict';
function loadImage(src){return new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(Error('商品照片無法讀取，請重新選擇照片。'));image.src=src;});}
const InvoiceExport=(()=>{
 const E=BuyBuddy,W=1190,H=1684,margin=72,money=n=>'NT$ '+Math.round(n).toLocaleString('zh-TW');
 function rounded(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
 function text(ctx,value,x,y,width,{size=24,color='#263a30',bold=false,lines=1}={}){
  ctx.font=`${bold?'600 ':''}${size}px -apple-system,BlinkMacSystemFont,"Microsoft JhengHei","PingFang TC",sans-serif`;ctx.fillStyle=color;ctx.textBaseline='top';
  let chunks=[],line='';for(const char of String(value??'')){if(char==='\n'||ctx.measureText(line+char).width>width){chunks.push(line);line=char==='\n'?'':char;}else line+=char;}chunks.push(line);
  chunks.slice(0,lines).forEach((s,k)=>{if(k===lines-1&&chunks.length>lines){while(s&&ctx.measureText(s+'…').width>width)s=s.slice(0,-1);s+='…';}ctx.fillText(s,x,y+k*(size+9));});
 }
 async function render(customer,items,invoice,payment){
  const canvases=[];let canvas,ctx,y;
  function page(){canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);ctx.fillStyle='#d46743';ctx.fillRect(margin,60,64,7);text(ctx,'買好記 · 代購請款單',margin,95,W-margin*2,{size:42,bold:true});text(ctx,'客戶：'+customer,margin,164,W-margin*2,{size:27,lines:2});text(ctx,`請款日期 ${invoice.date}　／　${invoice.basis==='billing'?'請款當日匯率':'購買當日匯率'}　／　TWD`,margin,244,W-margin*2,{size:22,color:'#7c8781'});ctx.strokeStyle='#e0e5df';ctx.beginPath();ctx.moveTo(margin,290);ctx.lineTo(W-margin,290);ctx.stroke();y=320;canvases.push(canvas);}
  page();
  for(const item of items){if(y+238>H-120)page();const img=await loadImage(item.photo);ctx.save();rounded(ctx,margin,y,145,155,10);ctx.clip();const scale=Math.max(145/img.naturalWidth,155/img.naturalHeight);ctx.drawImage(img,margin+(145-img.naturalWidth*scale)/2,y+(155-img.naturalHeight*scale)/2,img.naturalWidth*scale,img.naturalHeight*scale);ctx.restore();
   text(ctx,item.name,245,y,590,{size:27,bold:true,lines:2});text(ctx,money(E.total(item)),850,y,268,{size:26,bold:true});
   text(ctx,`${item.date} · ${item.currency} ${item.amount.toLocaleString()}`,245,y+80,850,{size:22,color:'#6a756e'});
   text(ctx,`1 ${item.currency} = ${item.rate} TWD · 代購費 ${money(E.fee(item))}`,245,y+115,850,{size:21,color:'#6a756e'});
   const quote=item.quote;const source=quote?`${quote.source} · 資料日 ${quote.dataDate}${quote.dataDate!==quote.requestedDate?'（非指定日期資料）':''}`:`手動輸入 · 資料日 ${item.date}`;
   text(ctx,source,245,y+150,850,{size:18,color:'#7c8781'});text(ctx,item.note||'',245,y+181,850,{size:19,color:'#7c8781'});y+=238;ctx.strokeStyle='#e8ece9';ctx.beginPath();ctx.moveTo(margin,y-15);ctx.lineTo(W-margin,y-15);ctx.stroke();
  }
  if(y+540>H-120)page();const total=E.invoiceTotal(items,invoice),paid=payment?.amount||0,summary=[['商品金額',money(items.reduce((s,i)=>s+E.cost(i),0))],['代購費',money(items.reduce((s,i)=>s+E.fee(i),0))],['寄送方式',invoice.shipping?.method||'未設定'],['郵寄運費',money(invoice.shipping?.amount||0)],['應收合計',money(total)],['累計已收',money(paid)],['尚欠',money(Math.max(0,total-paid))],['付款狀態',paid>=total?'已付清':paid?'部分付款':'待付款'],['收款更新日',payment?.date||'尚未收款']];if(paid>total)summary.push(['超收款項',money(paid-total)]);
  ctx.fillStyle='#f3f5ef';rounded(ctx,600,y,518,summary.length*42+35,12);ctx.fill();summary.forEach(([label,value],k)=>{const top=y+18+k*42;text(ctx,label,625,top,220,{size:22,bold:k===4||k===6});text(ctx,value,850,top,245,{size:22,bold:k===2||k===4});});
  canvases.forEach((c,k)=>{const cx=c.getContext('2d');text(cx,`${items.some(i=>i.quote?.publisher)?"資料整理：匯率好工具 RateWise https://app.haotool.org/ratewise/":"買好記 · 已確認金額不隨每日匯率自動變動"}`,margin,H-65,860,{size:17,color:'#98a199'});text(cx,`${k+1} / ${canvases.length}`,1030,H-65,100,{size:17,color:'#98a199'});});
  const blobs=[];for(const c of canvases){blobs.push(await new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('無法產生 JPG')), 'image/jpeg',.92)));c.width=c.height=1;}return blobs;
 }
 async function pdf(jpegs){
  const encoder=new TextEncoder(),parts=[],offsets=[0];let length=0;const append=s=>{const b=typeof s==='string'?encoder.encode(s):s;parts.push(b);length+=b.byteLength;};
  const object=(id,body)=>{offsets[id]=length;append(`${id} 0 obj\n`);append(body);append('\nendobj\n');};
  append('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');object(1,'<< /Type /Catalog /Pages 2 0 R >>');const pageIds=jpegs.map((_,k)=>3+k*3);object(2,`<< /Type /Pages /Count ${jpegs.length} /Kids [${pageIds.map(i=>i+' 0 R').join(' ')}] >>`);
  for(let k=0;k<jpegs.length;k++){const id=pageIds[k],jpeg=new Uint8Array(await jpegs[k].arrayBuffer());object(id,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 ${id+1} 0 R >> >> /Contents ${id+2} 0 R >>`);offsets[id+1]=length;append(`${id+1} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.byteLength} >>\nstream\n`);append(jpeg);append('\nendstream\nendobj\n');const commands='q\n595 0 0 842 0 0 cm\n/Im0 Do\nQ\n';object(id+2,`<< /Length ${encoder.encode(commands).byteLength} >>\nstream\n${commands}endstream`);}
  const xref=length;append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);for(let i=1;i<offsets.length;i++)append(`${String(offsets[i]).padStart(10,'0')} 00000 n \n`);append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);return new Blob(parts,{type:'application/pdf'});
 }
 return {render,pdf};
})();
