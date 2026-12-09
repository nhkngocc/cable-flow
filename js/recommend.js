/* Xếp hạng phương án cáp và kiểm tra tồn kho */
function req(e){
 const g=k=>['miss','na'].includes(e.f[k].st)?'':e.f[k].v;
 const t=g('type'),sh=g('shield'),env=g('env'),v=g('voltage');
 return{ins:/xlpe|cxv/i.test(t)?'XLPE':/pvc|cvv/i.test(t)?'PVC':null,
  arm:/không/i.test(sh)?'no':/giáp|thép|swa|dsta/i.test(sh)?'yes':null,
  armType:/sợi|swa/i.test(sh)?'Sợi thép':/băng|dsta/i.test(sh)?'Băng thép':null,
  ug:/ngầm/i.test(env),v,
  cores:(g('cores').match(/\d+/)||[])[0],size:(g('size').match(/[\d.]+/)||[])[0],
  qty:parseInt((g('qty').match(/\d+/)||[])[0])||null}
}
function stockKey(code,c,s){return `${String(code).toUpperCase().replace(/\s+/g,'')}|${c}|${Number(s)}`}
/* Tồn kho lấy từ dữ liệu tồn kho (mẫu hoặc file Admin tải lên). Không có dòng = 0 m, không tự sinh số */
function stockOf(code,c,s){const m=S.stock.map,k=stockKey(code,c,s);return k in m?m[k]:0}
function stockKnown(code,c,s){return stockKey(code,c,s) in S.stock.map}
/* Trạng thái kho của một dòng: in = đủ hàng, short = thiếu, out = hết hàng */
function stockState(stock,qty){return stock<=0?'out':(qty&&stock<qty)?'short':'in'}
const STOCK_LBL={in:'In Stock',short:'Insufficient',out:'Out of Stock'};
const ruleOn=id=>{const x=S.rules.find(r=>r.id===id);return !!(x&&x.active)};
function options(e){
 const r=req(e);if(!r.cores||!r.size)return null;
 return CAT.map(c=>{const rows=[];const add=(l,ok)=>rows.push({l,ok});
  add(`${r.cores} lõi × ${r.size} mm²`,true);
  if(r.ins&&ruleOn('r2'))add('Cách điện '+c.ins,c.ins===r.ins);
  if(r.arm)add(c.arm==='Không'?'Không giáp':'Giáp '+c.arm.toLowerCase(),r.arm==='yes'?(c.arm!=='Không'&&(!r.armType||!ruleOn('r3')||r.armType===c.arm)):c.arm==='Không');
  if(r.ug&&ruleOn('r1'))add('Phù hợp chôn ngầm (có giáp)',c.ug);
  if(r.v)add('Điện áp '+c.v,/0\.6\/1/.test(r.v));
  const score=rows.filter(x=>x.ok).length/rows.length,stock=stockOf(c.code,r.cores,r.size);
  return{...c,rows,score,stock,qty:r.qty,cores:r.cores,size:r.size,name:`${c.code} ${r.cores}×${r.size} mm² · ${c.v}`}
 }).sort((a,b)=>b.score-a.score||b.stock-a.stock).slice(0,3)
}
function conf(s){return s>=.99?['Tin cậy: Cao','ok']:s>=.6?['Tin cậy: Trung bình','ai']:['Tin cậy: Thấp','miss']}
function stockChip(o){if(o.stock===0)return chip('! Hết hàng','miss');if(!o.qty)return chip('Còn '+o.stock+' m','info');
 return o.stock>=o.qty?chip('✓ Đủ · còn '+o.stock+' m','ok'):chip('! Thiếu · còn '+o.stock+' / cần '+o.qty+' m','ai')}
