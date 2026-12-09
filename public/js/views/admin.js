/* Quản trị: tồn kho, quy tắc chọn cáp */
let ADM_TAB='stock',STOCK_ERR=[];
function vAdmin(){
 const tabs=[['stock','Tồn kho','box'],['rules','Quy tắc','rule']].map(([k,l,i])=>`<button class="pill sm ${ADM_TAB===k?'pri':'soft'}" data-act="admTab" data-k="${k}" aria-pressed="${ADM_TAB===k}">${ic(i,15)}${l}</button>`).join('');
 return `<div class="ph"><div><h1 class="sf h1">Quản trị</h1><p>Tồn kho và quy tắc chọn cáp.</p></div><span class="sp"></span><button class="pill sm" data-act="reset">Đặt lại dữ liệu mẫu</button></div>
 <div class="tabs" role="group" aria-label="Mục quản trị">${tabs}</div>${ADM_TAB==='rules'?admRules():admStock()}`
}
function admStock(){
 return `<section class="status"><span class="ico">${ic('excel',22,'#F7B48F')}</span><div><span style="font-size:12.5px;color:#C9D2E0">File tồn kho đang dùng</span><b style="display:block;font-size:17px">${esc(S.stock.file)}</b><span style="font-size:12.5px;color:#C9D2E0">Cập nhật ${esc(S.stock.date)} · ${S.stock.rows} mã${S.stock.sample?' · dữ liệu mẫu':''}</span></div>
  <span class="sp"></span><label class="pill org" for="stockFile">${ic('upload',17)}Tải file mới</label><input type="file" id="stockFile" class="vh" accept=".xlsx,.xls,.csv"></section>
 ${STOCK_ERR.length?`<div class="ferr" role="alert">${STOCK_ERR.map(x=>`<div>! ${esc(x)}</div>`).join('')}</div>`:''}
 <section class="card stack" style="gap:12px;margin-top:16px"><h2 class="sf" style="font-size:19px">Định dạng file</h2><p style="margin:0">Cột bắt buộc (không phân biệt dấu, hoa thường):<br><code>ma_cap, so_loi, tiet_dien, ton_kho_m</code></p>
   <div><button class="pill sm soft" data-act="stockTpl">${ic('file',15)}Tải file mẫu (CSV)</button></div><p class="mute" style="margin:0;font-size:12.5px">Tồn kho chỉ là kiểm tra tham khảo. Hàng cắt lẻ cập nhật thủ công nên có thể lệch.</p></section>`
}
function admRules(){
 return `<section class="card"><h2 class="sf" style="font-size:19px">Quy tắc chọn cáp</h2><p class="mute" style="margin:4px 0 6px;font-size:13px">Quy tắc <b>Tự động</b> đang được dùng khi xếp hạng phương án. Quy tắc <b>Ghi chú</b> sẽ được chuyển thành tự động trong A3.</p>
 <ul class="rules">${S.rules.map((r,i)=>`<li class="${r.active?'':'off'}"><label class="switch"><input type="checkbox" data-rule="${i}" ${r.active?'checked':''} aria-label="Bật quy tắc: ${esc(r.cond)}"><span></span></label>
  <span style="flex:1;font-size:13.5px"><b>Nếu</b> ${esc(r.cond)} <b>thì</b> ${esc(r.eff)}<span class="mute" style="display:block;font-size:12px">Nguồn: ${esc(r.src)}</span></span>${r.auto?chip('Tự động','ok'):chip('Ghi chú','na')}</li>`).join('')}</ul>
 <form id="ruleForm" class="stack" style="gap:10px;margin-top:16px;background:var(--paper);border-radius:18px;padding:18px" novalidate><b>Thêm quy tắc</b>
  <div class="two" style="grid-template-columns:repeat(3,minmax(0,1fr));gap:10px"><div><label class="lb" for="rCond">Nếu</label><input class="inp" id="rCond" placeholder="Lắp trong nhà máy hoá chất"></div>
  <div><label class="lb" for="rEff">Thì</label><input class="inp" id="rEff" placeholder="Ưu tiên vỏ chống hoá chất"></div><div><label class="lb" for="rSrc">Nguồn</label><input class="inp" id="rSrc" placeholder="Kinh nghiệm DNG"></div></div>
  <div><button class="pill pri sm" type="submit">${ic('plus',15)}Thêm quy tắc</button></div></form></section>`
}
