/* Xử lý một yêu cầu: 4 bước, mỗi bước một màn (#/enquiry/<mã>/<bước>) */
const STEPS=[['Kiểm tra thông tin','msg'],['Hỏi lại khách','send'],['Gợi ý mã cáp','cable'],['Xác nhận & báo giá','excel']];
let REPLY={x:'',files:[],bad:[]};
function replyFilesHTML(){return `${REPLY.files.length?`<div class="fchips">${fileChips(REPLY.files,'rfileDel')}</div>`:''}${REPLY.bad.length?`<div class="ferr" role="alert">${REPLY.bad.map(x=>`<div>! ${esc(x)}</div>`).join('')}</div>`:''}`}
/* Bước mặc định khi mở một yêu cầu */
function defaultStep(e){return e.status==='done'?4:e.status==='ready'?3:(e.sent?2:1)}
const pct=s=>Math.round(s*100);
const confColor=p=>p>=85?'#3E8E63':p>=60?'#E9A23B':'#C8372D';
function stockInfo(stock,qty){
 if(stock===0)return['bad','x','Hết hàng','Không có trong kho'];
 if(!qty)return['ok','check',`Còn ${stock} m`,'Chưa có số lượng khách cần'];
 return stock>=qty?['ok','check',`Còn hàng · ${stock} m`,`Đủ cho ${qty} m khách cần`]:['warn','alert',`Thiếu · còn ${stock} m`,`Thiếu ${qty-stock} m so với ${qty} m`]}
function stockband(stock,qty,sm){const[k,i,t,s]=stockInfo(stock,qty);
 return `<div class="stockband ${k} ${sm?'sm':''}"><span class="ic">${ic(i,sm?16:20,'#fff',2.8)}</span><span><b>${t}</b><span>${s}</span></span></div>`}
const crit=o=>`<ul class="crit">${o.rows.map(r=>`<li class="chip ${r.ok?'ok':'bad'}">${ic(r.ok?'check':'x',13)}${esc(r.l)}</li>`).join('')}</ul>`;

function stepper(e,cur){
 const miss=reqMissing(e).length,done=[miss===0,e.sent||miss===0,!!e.decision,!!e.quote];
 return `<ol class="steps" aria-label="Các bước xử lý">${STEPS.map(([n],i)=>`<li><a href="#/enquiry/${e.id}/${i+1}" class="${i+1===cur?'cur':done[i]?'done':''}" ${i+1===cur?'aria-current="step"':''}>${done[i]&&i+1!==cur?ic('check',16,'#fff',2.6):`<b>${i+1}</b>`}<span>${n}</span></a></li>`).join('')}</ol>`
}
function vWork(e,step){
 const head=`<div class="ehead"><div><a class="back" href="#/enquiries">${ic('back',16)}Tổng quan</a>
  <h1 class="sf">${esc(e.cust)}</h1><p><b style="color:var(--ink)">${e.id}</b>${ic(CHIC[e.src]||'msg',15)}${esc(e.contact)} · ${esc(e.src)} · ${esc(e.date)}</p></div>
  <span class="sp"></span>${chip(STATUS[e.status][0],STATUS[e.status][1]+' big',STATUS[e.status][2])}</div>`;
 const body=[vStep1,vStep2,vStep3,vStep4][step-1](e);
 return head+stepper(e,step)+body
}
const actbar=(back,next)=>`<div class="actbar">${back?`<a class="pill" href="${back[1]}">${ic('back',17)}${back[0]}</a>`:''}${next}</div>`;

/* ---------- Bước 1: tin nhắn của khách + checklist ---------- */
function msgCard(e){
 return `<section class="msg" aria-label="Tin nhắn của khách"><div class="who"><span class="ico" style="background:var(--navy);color:#fff">${ic('chat',18)}</span><span><b style="display:block">Tin nhắn của khách</b><span style="font-size:12px" class="mute">${esc(e.src)} · ${esc(e.date)}</span></span></div>
 <p class="txt">${e.msg?hl(e.msg,e):'<span class="mute">Khách chỉ gửi file, không có nội dung chữ.</span>'}</p>
 ${e.files.length?`<div class="fchips">${fileChips(e.files)}</div><p class="mute" style="font-size:12px;margin:6px 0 0">Bản dev chưa đọc nội dung file. Mở file để xem rồi điền các mục còn thiếu.</p>`:''}
 ${e.replies.map(r=>`<div class="reply"><div class="mute" style="font-size:12px;margin-bottom:4px">Khách trả lời · ${esc(r.t)}</div>${r.x?`<p class="txt" style="font-size:15.5px">${hl(r.x,e)}</p>`:''}${(r.files||[]).length?`<div class="fchips">${fileChips(r.files)}</div>`:''}</div>`).join('')}
 <p class="mute" style="margin:14px 0 0;font-size:12px">Phần tô cam là thông tin hệ thống đã đọc được.</p></section>`
}
function vStep1(e){
 const n=reqFilled(e),c={ok:0,ai:0,miss:0};FIELDS.forEach(F=>{const s=e.f[F.k].st;if(s in c)c[s]++});
 const icn={ok:'check',ai:'q',miss:'alert',na:'x'};
 const tiles=FIELDS.map(F=>{const x=e.f[F.k];return `<li class="tile ${x.st}"><span class="dot">${ic(icn[x.st],17,'#fff',2.6)}</span>
  <span style="flex:1;min-width:0"><label class="lab" for="f_${F.k}">${F.l}${F.opt?' (tuỳ chọn)':''}</label><input id="f_${F.k}" data-field="${F.k}" value="${esc(x.v)}" placeholder="${x.st==='na'?'Không áp dụng':'Nhập giá trị'}"><span class="strow"><span class="st">${ST[x.st][0]}</span>
  <span class="acts">${x.st==='ai'?`<button class="mini" data-act="okField" data-k="${F.k}" aria-label="Xác nhận ${F.l}" title="Xác nhận">${ic('check',15)}</button>`:''}${x.st==='na'?`<button class="mini" data-act="unNa" data-k="${F.k}" aria-label="Bỏ đánh dấu không áp dụng" title="Bỏ đánh dấu">${ic('back',15)}</button>`:`<button class="mini" data-act="naField" data-k="${F.k}" aria-label="${F.l} không áp dụng" title="Không áp dụng">${ic('x',14)}</button>`}</span></span></span></li>`}).join('');
 const miss=reqMissing(e).length;
 return `<div class="two">${msgCard(e)}
 <section class="card"><div class="ckhead">${ring(n*10,84,9,'#EE6A2C',n+'/10')}<div><h2 class="sf h2">Checklist thông số</h2><p class="mute" style="margin:4px 0 0;font-size:13px">${miss?`Còn thiếu ${miss} thông số bắt buộc`:'Đã đủ thông số bắt buộc'}</p></div></div>
  <div class="row" style="gap:8px;margin-bottom:14px">${chip(c.ai+' AI đọc được','org','q')}${chip(c.ok+' đã xác nhận','ok','check')}${chip(c.miss+' còn thiếu','bad','alert')}</div>
  <ul class="tiles">${tiles}</ul>
  <p class="mute" style="margin:12px 0 0;font-size:12.5px">Bấm vào giá trị để sửa. Giá trị bạn nhập hoặc bấm ✓ được tính là đã xác nhận.</p></section></div>
 ${actbar(null,miss?`<a class="pill pri" href="#/enquiry/${e.id}/2">Tiếp: Hỏi lại khách${ic('next',17)}</a>`:`<a class="pill pri" href="#/enquiry/${e.id}/3">Đủ thông tin · Gợi ý mã cáp${ic('next',17)}</a>`)}`
}

/* ---------- Bước 2: tin nhắn hỏi lại ---------- */
function vStep2(e){
 const miss=FIELDS.filter(F=>e.f[F.k].st==='miss'),draft=e.draft??genDraft(e);
 return `<div style="max-width:880px">
 <div class="row" style="margin-bottom:16px"><b>Cần hỏi thêm:</b>${miss.length?miss.map(F=>chip(F.l,'bad','alert')).join(''):chip('Không còn mục thiếu','ok','check')}</div>
 ${draft?`<div class="bubble"><div class="row" style="margin-bottom:10px;font-weight:700;color:var(--orange-ink)">${ic('send',17)}Tin nhắn soạn sẵn · sửa trực tiếp nếu cần<span class="sp"></span>${e.sent?chip('Đã gửi','ok','check'):''}</div>
  <textarea id="draft" aria-label="Tin nhắn hỏi lại khách">${esc(draft)}</textarea></div>
 <div class="row" style="margin-top:14px"><button class="pill pri" data-act="copy">${ic('copy',17)}Sao chép tin nhắn</button><button class="pill" data-act="sent">${ic('check',17)}Đánh dấu đã gửi</button><button class="pill ghost sm" data-act="regen">Soạn lại theo checklist</button></div>`
 :`<div class="note">${ic('check',16)}Thông tin đã đủ và đã xác nhận, không cần hỏi lại khách.</div>`}
 <section class="card" style="margin-top:20px"><h2 class="sf" style="font-size:19px">Khách đã trả lời?</h2><p class="mute" style="margin:4px 0 12px;font-size:13px">Dán câu trả lời hoặc đính kèm file. Hệ thống sẽ cập nhật checklist.</p>
  <textarea class="inp" id="reply" rows="3" aria-label="Câu trả lời của khách" placeholder="Ví dụ: Nhiệt độ tối đa 40 độ C, vận hành liên tục.">${esc(REPLY.x)}</textarea>
  <input type="file" id="rfile" class="vh" multiple accept=".pdf,image/png,image/jpeg,image/webp"><div id="rfiles">${replyFilesHTML()}</div>
  <div class="row" style="margin-top:10px"><label class="pill sm soft" for="rfile">${ic('file',15)}Đính kèm PDF / ảnh</label><button class="pill sm pri" data-act="reply">Cập nhật checklist</button></div></section></div>
 ${actbar(['Kiểm tra thông tin',`#/enquiry/${e.id}/1`],`<a class="pill pri" href="#/enquiry/${e.id}/3">Tiếp: Gợi ý mã cáp${ic('next',17)}</a>`)}`
}


/* ---------- Bước 3: gợi ý mã cáp cho từng dòng khách yêu cầu ---------- */
let REGEN_BUSY=false;
const pad2=n=>String(n).padStart(2,'0');
function stockCell(it){const s=itemStock(it);if(!s)return '<span class="mute">—</span>';
 return `<span class="sdot ${s.state}">${STOCK_LBL[s.state]}</span><span class="rsub">${s.st.toLocaleString('vi-VN')} m${s.known?'':' · không có trong dữ liệu kho'}</span>`}
function confirmCell(it){
 if(it.status==='regenerating')return `<span class="rbusy" role="status"><span class="spin" aria-hidden="true"></span>Đang gợi ý lại…</span>`;
 const s=itemStock(it);
 if(!s||s.state!=='in')return '<span class="mute">—</span>';
 const yes=it.status==='confirmed',no=it.status==='rejected',dis=REGEN_BUSY?'disabled':'';
 return `<div class="yn" role="group" aria-label="Xác nhận gợi ý dòng ${pad2(it.seq)}"><button type="button" class="yes ${yes?'on':''}" data-act="itemYes" data-id="${it.id}" aria-pressed="${yes}" ${dis}>Yes</button><button type="button" class="no ${no?'on':''}" data-act="itemNo" data-id="${it.id}" aria-pressed="${no}" ${dis}>No</button></div>`
}
function itemRow(it){
 const q=it.req;
 return `<tr data-row="${it.id}"><td><b class="rt">${pad2(it.seq)}. ${esc(it.label)}</b>
  <span class="rsub">${it.sugg?`Suggested: ${esc(it.sugg.name)}`:'Không có mã phù hợp trong catalogue'}</span>
  <span class="rsub">Required: ${q.qty?q.qty.toLocaleString('vi-VN')+' m':'chưa có số lượng'}</span>
  ${it.noAlt&&it.sugg?`<span class="rnote">No suitable alternative found · giữ gợi ý hiện tại</span>`:''}
  ${it.tried.length?`<span class="rsub">Đã loại: ${it.tried.map(esc).join(', ')}</span>`:''}
  ${it.err?`<span class="rerr" role="alert">${esc(it.err)} <button type="button" class="lnk" data-act="regenRetry" data-id="${it.id}" ${REGEN_BUSY?'disabled':''}>Thử lại</button></span>`:''}</td>
  <td>${stockCell(it)}</td><td>${confirmCell(it)}</td></tr>`
}
function vStep3(e){
 const items=ensureItems(e);
 const manualQuote=`<a class="pill soft" href="#/enquiry/${e.id}/4">Báo giá thủ công</a>`;
 if(!items.length)return `<section class="card stack"><h2 class="sf h2">Chưa đủ thông tin để gợi ý</h2><p class="mute" style="margin:0">Cần tối thiểu <b>số lõi</b> và <b>tiết diện</b> cho từng loại cáp. Quay lại bước 1–2 để bổ sung hoặc hỏi lại khách.</p><div><a class="pill pri" href="#/enquiry/${e.id}/1">${ic('back',17)}Về checklist</a> ${manualQuote}</div></section>`;
 const rej=itemsOf(e,'rejected').length,conf=itemsOf(e,'confirmed').length,busy=REGEN_BUSY||items.some(it=>it.status==='regenerating');
 const waiting=items.filter(it=>it.status==='pending'&&itemStock(it)&&itemStock(it).state==='in').length;
 const regenBtn=rej||busy?`<button class="pill pri" data-act="regenerate" ${busy?'disabled':''}>${busy?'Regenerating…':`Regenerate ${rej} Suggestion${rej>1?'s':''}`}</button>`:'';
 return `<section class="card rcard">
  <div class="rhead"><div><h2 class="sf h2">Cable Recommendations</h2><p class="mute">${e.id} · Original item sequence</p></div><span class="mute">Round ${e.round||1}</span></div>
  ${e.decision?`<div class="note" style="margin-bottom:12px">${ic('check',16)}Đã chốt ${conf} mã. Đổi Yes/No sẽ mở lại để chốt lại; giá đã nhập ở báo giá được giữ.</div>`:''}
  <div class="twrap"><table class="rtab"><thead><tr><th>Cable / Suggestion</th><th>Stock</th><th>Confirm</th></tr></thead>
  <tbody>${items.map(itemRow).join('')}</tbody></table></div>
  <div class="rfoot"><div><b>${rej} item${rej===1?'':'s'} selected for regeneration</b><span class="rsub">${conf} confirmed · ${waiting} awaiting review</span></div><div class="row">${regenBtn}${manualQuote}</div></div>
  <p class="mute" style="margin:10px 0 0;font-size:12px">Yes: chấp nhận mã gợi ý. No: loại mã này và yêu cầu gợi ý khác. Chỉ dòng còn đủ hàng mới cần xác nhận; dòng thiếu hoặc hết hàng giữ nguyên.</p></section>
 ${actbar(['Hỏi lại khách',`#/enquiry/${e.id}/2`],e.decision?`<a class="pill pri" href="#/enquiry/${e.id}/4">Xem báo giá${ic('next',17)}</a>`:`<button class="pill pri" data-act="finalize" ${!conf||busy?'disabled':''}>${ic('check',17)}Chốt ${conf} mã &amp; tạo báo giá</button>`)}`
}

/* ---------- Bước 4: báo giá nhiều dòng (mã đã xác nhận + mã thêm thủ công) ---------- */
function confirmedQuoteItems(e){return e.decision?itemsOf(e,'confirmed'):[];}
function quoteState(e){
 const q=e.q||(e.q={cust:e.cust,vat:QUOTE_DEFAULT.vat,rows:{},manual:[],mseq:0});
 confirmedQuoteItems(e).forEach(it=>{if(!q.rows[it.id])q.rows[it.id]={qty:it.req.qty||'',unit:'m',cost:'',margin:QUOTE_DEFAULT.margin,note:''}});
 return q}
function quoteLines(e){
 const q=quoteState(e);
 const ai=confirmedQuoteItems(e).sort((a,b)=>a.seq-b.seq).map(it=>({kind:'ai',id:it.id,it,code:it.conf.code,desc:it.conf.name,...q.rows[it.id]}));
 return [...ai,...q.manual.map(m=>({kind:'m',...m,desc:m.code}))]}
const num=v=>(v===''||v==null)?NaN:Number(String(v).replace(/\s/g,'').replace(',','.'));
const demoDecimal = value => String(value ?? '').trim().replace(',', '.');
function decimalDemoLine(r){return {qty:demoDecimal(r.qty),cost:demoDecimal(r.cost),margin:demoDecimal(r.margin)}}
function lineCalc(r){const result=quoteCalc({...decimalDemoLine(r),vat:'0'});return result
 ? {ok:true,unit:result.unit,line:result.sub}
 : {ok:false,unit:null,line:null}}
function quoteTotals(e){
 const L=quoteLines(e),missing=L.filter(r=>!lineCalc(r).ok).length,rate=Number(e.q.vat);
 const result=!missing&&quoteCalc({lines:L.map(decimalDemoLine),vat:e.q.vat});
 return {L,sub:result?.sub,rate,vat:result?.tax,total:result?.total,miss:missing,complete:!!result};
}
function validateQuote(e){const errs=[],{L}=quoteTotals(e);
 if(!L.length)errs.push('Báo giá chưa có dòng nào.');
 if(!String(e.q.cust||'').trim())errs.push('Thiếu tên khách hàng.');
 L.forEach((r,i)=>{const n='Dòng '+pad2(i+1);
  if(!String(r.code||'').trim())errs.push(n+': thiếu mã cáp.');
  const values=quoteLineInput(decimalDemoLine(r));
  if(!values.qty?.digits)errs.push(n+': số lượng phải lớn hơn 0.');
  if(!String(r.unit||'').trim())errs.push(n+': thiếu đơn vị tính.');
  if(!values.cost)errs.push(n+': nhập giá vốn không âm, tối đa 4 chữ số thập phân.');
  if(!values.margin)errs.push(n+': lợi nhuận không hợp lệ.')});
 return errs}
const qin=(r,k,extra='')=>`<input class="qin" data-qr="${k}" data-rid="${r.id}" data-kind="${r.kind}" value="${esc(r[k]??'')}" ${extra}>`;
function stockWarn(r){
 const cost=quoteLineInput(decimalDemoLine(r)).cost;
 const warnings=cost?.digits===0n?['Giá vốn bằng 0.']:[];
 if(r.kind==='ai'){
  const {cores,size}=r.it.req;
  const stock=stockKnown(r.code,cores,size)?stockOf(r.code,cores,size):null;
  const warning=quoteStockWarning(stock,quoteDecimal(demoDecimal(r.qty),11,3));
  if(warning)warnings.push(warning);
 }
 return warnings.map(text=>`<span class="rerr">${esc(text)}</span>`).join('');
}
function quoteRow(r,i){const c=lineCalc(r),n=pad2(i+1);
 const desc=r.kind==='ai'?`<b class="rt">${n}. ${esc(r.desc)}</b><span class="rsub">Gợi ý demo đã xác nhận</span><span id="qw-${r.id}">${stockWarn(r)}</span>`
  :`<div class="row" style="gap:6px;flex-wrap:nowrap"><span class="rt">${n}.</span>${qin(r,'code','placeholder="Nhập mã cáp" aria-label="Mã cáp dòng '+n+'"')}</div>
   <span class="rsub">Manual item · <select class="qsel" data-qr="avail" data-rid="${r.id}" data-kind="m" aria-label="Tình trạng hàng dòng ${n}">${AVAIL.map(a=>`<option ${r.avail===a?'selected':''}>${a}</option>`).join('')}</select></span><span id="qw-${r.id}">${stockWarn(r)}</span>`;
 return `<tr data-qrow="${r.id}"><td class="qdesc">${desc}</td>
  <td>${qin(r,'qty','inputmode="decimal" aria-label="Số lượng dòng '+n+'"')}</td>
  <td>${qin(r,'unit','aria-label="Đơn vị dòng '+n+'"')}</td>
  <td>${qin(r,'cost','inputmode="numeric" placeholder="Nhập giá" aria-label="Giá vốn dòng '+n+'"')}</td>
  <td>${qin(r,'margin','inputmode="decimal" aria-label="Lợi nhuận trên giá vốn dòng '+n+'"')}</td>
  <td class="num" id="qs-${r.id}">${c.ok?quoteMoney(c.unit):'—'}</td>
  <td class="num" id="ql-${r.id}">${c.ok?quoteMoney(c.line):'—'}</td>
  <td>${qin(r,'note','placeholder="Ghi chú" aria-label="Ghi chú dòng '+n+'"')}</td>
  <td>${r.kind==='m'?`<button type="button" class="xbtn" data-act="qDel" data-id="${r.id}" aria-label="Xoá dòng ${n}">${ic('x',15)}</button>`:''}</td></tr>`}
function qtotHTML(e){const t=quoteTotals(e),f=v=>t.complete?quoteMoney(v):'—';
 return `<dl class="qtot"><dt>Subtotal</dt><dd>${f(t.sub)}</dd>
  <dt><label for="qVat">VAT</label> <select class="qsel" id="qVat" aria-label="Thuế suất VAT">${VAT_RATES.map(v=>`<option value="${v}" ${t.rate===v?'selected':''}>${v}%</option>`).join('')}</select></dt><dd>${f(t.vat)}</dd>
  <dt class="tt">Total</dt><dd class="tt">${f(t.total)}</dd></dl>
  ${t.miss&&t.L.length?`<p class="mute" style="text-align:right;margin:6px 0 0;font-size:12px">Còn ${t.miss} dòng chưa đủ số lượng hoặc giá vốn, chưa tính tổng.</p>`:''}`}
function vStep4(e){
 ensureItems(e);
 const q=quoteState(e),L=quoteLines(e),nm=q.manual.length;
 return `<section class="card rcard">
  <div class="rhead"><div><h2 class="sf h2">Báo giá</h2><p class="mute" id="qcount">${L.length} dòng sản phẩm · ${nm} mã thêm thủ công</p></div>${e.quote?chip('Đã xuất '+e.quote.no,'info','check'):chip('Quotation','na')}</div>
  ${e.decision?'':`<p class="note">${ic('alert',16)}Có thể thêm dòng báo giá thủ công khi chưa chốt mã cáp.</p>`}
  <label class="lb" for="qCust">Khách hàng</label><input class="inp" id="qCust" value="${esc(q.cust)}" style="margin-bottom:14px">
  <div class="twrap"><table class="rtab qtab"><thead><tr><th>Mã cáp / Mô tả</th><th>SL</th><th>ĐVT</th><th>Giá vốn (đ/ĐVT)</th><th title="Lợi nhuận tính trên giá vốn (markup), không phải biên lợi nhuận gộp">LN trên giá vốn (%)</th><th>Giá bán (đ/ĐVT)</th><th>Thành tiền</th><th>Ghi chú</th><th><span class="vh">Xoá</span></th></tr></thead>
  <tbody>${L.map(quoteRow).join('')}</tbody></table></div>
  <button class="pill sm" data-act="qAdd" style="margin-top:10px">${ic('plus',15)}Add Cable</button>
  <div class="qfoot"><p class="mute" style="margin:0;font-size:12px;max-width:420px">Giá bán = giá vốn × (1 + LN/100). Giá vốn và % lợi nhuận chỉ dùng nội bộ, không xuất ra file gửi khách.</p><div id="qtotWrap">${qtotHTML(e)}</div></div>
  <div id="qerr"></div>
  <div class="row" style="margin-top:16px"><button class="pill org" data-act="qXlsx">${ic('excel',17)}Xuất Excel</button><button class="pill" data-act="qPdf">${ic('file',17)}Xuất PDF</button></div></section>
 ${actbar(['Gợi ý mã cáp',`#/enquiry/${e.id}/3`],`<a class="pill pri" href="#/enquiries">Hoàn tất${ic('next',17)}</a>`)}`
}
