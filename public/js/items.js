/* Danh sách cáp khách yêu cầu (nhiều dòng / một yêu cầu) và dịch vụ gợi ý mã cáp.
   Mỗi dòng giữ: yêu cầu gốc (req), gợi ý hiện tại (sugg), trạng thái xác nhận (status)
   và lịch sử các mã đã bị loại (tried). ID và thứ tự dòng không đổi sau khi tạo. */

const ITEM_ST={pending:'pending',confirmed:'confirmed',rejected:'rejected',regenerating:'regenerating'};
const TYPE_CODES=['CXV/DSTA','CXV/SWA','CVV/DSTA','CXV','CVV','CV'];

/* Tách nhiều dòng cáp từ tin nhắn: mỗi đoạn (xuống dòng, dấu ; hoặc gạch đầu dòng) có dạng
   "CVV 3x2.5mm2 ... 500m". Chỉ trả về danh sách khi có từ 2 dòng trở lên. */
function extractItems(text){
 if(!text)return null;
 const out=[],re=/(?:\b(CXV\/DSTA|CXV\/SWA|CVV\/DSTA|CXV|CVV|CV)\b[\s:–-]*)?(\d{1,2})\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(?:mm2|mm²|mm)?/gi;
 text.split(/\n|;|•/).forEach(seg=>{
  const ms=[...seg.matchAll(re)];if(!ms.length)return;
  const q=extract(seg).qty;
  ms.forEach(m=>out.push({type:m[1]?m[1].toUpperCase():null,cores:m[2],size:String(Number(m[3].replace(',','.'))),qty:q?parseInt(q.v):null,src:m[0].trim()}));
 });
 return out.length>=2?out:null;
}

/* Yêu cầu kỹ thuật của một dòng: thông số riêng của dòng + thông số chung từ checklist */
function itemReq(e,x){
 const r=req(e),t=x&&x.type;
 const ins=t?(/^CXV/.test(t)?'XLPE':'PVC'):r.ins;
 const arm=t?(/DSTA|SWA/.test(t)?'yes':r.arm):r.arm;
 const armType=t?(/SWA/.test(t)?'Sợi thép':/DSTA/.test(t)?'Băng thép':r.armType):r.armType;
 return{type:t||null,ins,arm,armType,ug:r.ug,v:r.v,cores:x?x.cores:r.cores,size:x?x.size:r.size,qty:x?(x.qty||null):r.qty};
}
function itemLabel(q){const t=q.type||(q.ins==='XLPE'?'CXV':q.ins==='PVC'?'CVV':'Cáp');return `${t} ${q.cores||'?'}×${q.size||'?'}`}
function cableName(code,q){return `${code} ${q.cores}×${q.size} mm² · 0.6/1 kV`}

/* Kiểm tra một mã trong catalogue có đúng yêu cầu kỹ thuật không (dùng cho cả gợi ý ban đầu và gợi ý lại) */
function techValid(c,q){
 if(!q.cores||!q.size)return false;
 if(+q.cores===1?!c.single:c.single)return false;
 if(q.v&&!/0\.6\/1/.test(q.v))return false;
 if(q.ins&&ruleOn('r2')&&c.ins!==q.ins)return false;
 if(q.arm==='yes'&&c.arm==='Không')return false;
 if(q.arm==='no'&&c.arm!=='Không')return false;
 if(q.arm==='yes'&&q.armType&&ruleOn('r3')&&c.arm!==q.armType)return false;
 if(q.ug&&ruleOn('r1')&&!c.ug)return false;
 return true;
}
/* Chọn mã phù hợp nhất, bỏ qua các mã đã bị loại. Ưu tiên: đúng loại khách nêu, đủ hàng, tồn kho nhiều hơn */
function bestCandidate(q,exclude=[]){
 const ex=new Set(exclude);
 const list=CAT.filter(c=>!ex.has(c.code)&&techValid(c,q)).map(c=>{const st=stockOf(c.code,q.cores,q.size);
  return{c,exact:q.type===c.code?1:0,enough:stockState(st,q.qty)==='in'?1:0,st}});
 list.sort((a,b)=>b.exact-a.exact||b.enough-a.enough||b.st-a.st);
 return list.length?list[0].c:null;
}
/* Ở lần gợi ý lại, ưu tiên đủ hàng trước rồi mới tới loại khách nêu (loại đó đã bị loại) */
function bestAlternative(q,exclude){
 const ex=new Set(exclude);
 const list=CAT.filter(c=>!ex.has(c.code)&&techValid(c,q)).map(c=>{const st=stockOf(c.code,q.cores,q.size);
  return{c,enough:stockState(st,q.qty)==='in'?1:0,st}});
 list.sort((a,b)=>b.enough-a.enough||b.st-a.st);
 return list.length?list[0].c:null;
}

/* Dữ liệu gợi ý của một dòng (tồn kho luôn đọc lại từ dữ liệu kho, không lấy từ phản hồi API) */
function suggOf(code,q){const c=CAT.find(x=>x.code===code);return c?{code,name:cableName(code,q),src:c.src}:null}
function itemStock(it){if(!it.sugg)return null;const st=stockOf(it.sugg.code,it.req.cores,it.req.size);
 return{st,state:stockState(st,it.req.qty),known:stockKnown(it.sugg.code,it.req.cores,it.req.size)}}

/* Tạo danh sách dòng cho yêu cầu. Khi nhân viên chưa thao tác, danh sách được dựng lại theo checklist mới nhất.
   Khi đã có Yes/No, gợi ý lại hoặc đã chốt, danh sách được giữ nguyên (ID, thứ tự, quyết định). */
function ensureItems(e){
 if(e.items&&e.itemsLocked)return e.items;
 const multi=e.decision?.seed?.length===1?null:extractItems(e.msg),src=multi||[null];
 const items=[];
 src.forEach((x,i)=>{const q=itemReq(e,x);if(!q.cores||!q.size)return;
  const c=bestCandidate(q);
  items.push({id:'IT-'+(i+1),seq:i+1,label:itemLabel(q),req:q,sugg:c?suggOf(c.code,q):null,status:'pending',tried:[],noAlt:!c,err:'',conf:null,rounds:0})});
 e.items=items;e.round=e.round||1;
 /* Dữ liệu mẫu đã chốt: đánh dấu dòng tương ứng là đã xác nhận */
 if(e.decision&&e.decision.seed){
  items.forEach(it=>{const code=e.decision.seed[it.seq-1];if(!code)return;it.sugg=suggOf(code,it.req)||{code,name:cableName(code,it.req),src:''};it.status='confirmed';
   it.conf={code,name:it.sugg.name,by:e.decision.by,t:e.decision.t}});
  delete e.decision.seed;e.itemsLocked=true;
 }
 return items;
}
const itemsOf=(e,st)=>(e.items||[]).filter(it=>it.status===st);
/* Dòng ở trạng thái "đang tạo lại" khi tải lại trang (yêu cầu bị ngắt): trả về trạng thái bị loại để thử lại */
function recoverItems(){S.enq.forEach(e=>(e.items||[]).forEach(it=>{if(it.status==='regenerating'){it.status='rejected';it.err='Yêu cầu gợi ý lại bị ngắt. Bấm thử lại.'}}))}

/* ===== Dịch vụ gợi ý mã cáp =====
   Hợp đồng: một request cho cả lô dòng bị loại.
   Gửi:  {enquiryId, items:[{id, requirement, rejected:[mã đã loại]}]}
   Nhận: {results:[{id, suggestion:{code}|null, error?}]}
   Bản dev chạy bằng quy tắc trong trình duyệt. Khi có backend (Vercel Function + AI API),
   chỉ cần thay thân hàm regenerate bằng fetch('/api/recommend', …) với cùng định dạng. */
const RecAPI={
 async regenerate(payload){
  await new Promise(r=>setTimeout(r,900));
  return{results:payload.items.map(x=>{
   const q=x.requirement;
   if(!q.cores||!q.size)return{id:x.id,suggestion:null,error:'Thiếu số lõi hoặc tiết diện để gợi ý lại.'};
   const c=bestAlternative(q,x.rejected);
   return{id:x.id,suggestion:c?{code:c.code}:null};
  })};
 }
};
