/* Quản trị: tồn kho, quy tắc chọn cáp */
let ADM_TAB='stock',STOCK_ERR=[];
function vAdmin(){
 if(localAuthMode)return vLocalInventory();
 const tabs=[['stock','Tồn kho','box'],['rules','Quy tắc','rule']].map(([k,l,i])=>`<button class="pill sm ${ADM_TAB===k?'pri':'soft'}" data-act="admTab" data-k="${k}" aria-pressed="${ADM_TAB===k}">${ic(i,15)}${l}</button>`).join('');
 return `<div class="ph"><div><h1 class="sf h1">Quản trị</h1><p>Tồn kho và quy tắc chọn cáp.</p></div><span class="sp"></span><button class="pill sm" data-act="reset">Đặt lại dữ liệu mẫu</button></div>
 <div class="tabs" role="group" aria-label="Mục quản trị">${tabs}</div>${ADM_TAB==='rules'?admRules():admStock()}`
}
function admStock(){
 return `<section class="status"><span class="ico">${ic('excel',22,'#F7B48F')}</span><div><span style="font-size:12.5px;color:#C9D2E0">File tồn kho CSV đang dùng</span><b style="display:block;font-size:17px">${esc(S.stock.file)}</b><span style="font-size:12.5px;color:#C9D2E0">Cập nhật ${esc(S.stock.date)} · ${S.stock.rows} mã${S.stock.sample?' · dữ liệu mẫu':''}</span></div>
  <span class="sp"></span><label class="pill org" for="stockFile">${ic('upload',17)}Tải CSV</label><input type="file" id="stockFile" class="vh" accept=".xlsx,.xls,.csv"></section>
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

/* Supabase local inventory. Demo inventory and rules keep their own state. */
const INVENTORY_PAGE_SIZE = 20;
let localInventoryService;
let localInventory = newLocalInventoryState();

function newLocalInventoryState() {
 return {
  active: null, history: [], historyPage: 0, details: null, detailsPage: 0,
  masterReview: null, masterResult: null,
  term: '', results: null, busy: false, error: '', firstLoad: false,
 };
}

function configureLocalInventory(service) {
 localInventoryService = service;
}

function resetLocalInventory() {
 localInventory = newLocalInventoryState();
}

function showLocalInventory() {
 if (localAuthMode && S?.user && /^#\/?(?:inventory|admin)\/?$/.test(location.hash)) rerender();
}

async function updateLocalInventory(operation, failure) {
 const state = localInventory;
 if (!localInventoryService || state.busy || !S?.user) return;
 state.busy = true;
 state.error = '';
 showLocalInventory();
 try {
  await operation(state, localInventoryService);
 } catch (error) {
  state.error = failure?.(error) || 'Không thể truy cập tồn kho cục bộ. Vui lòng thử lại.';
 } finally {
  state.busy = false;
  if (state === localInventory) showLocalInventory();
 }
}

async function loadInventoryHistory(state, service, page = state.historyPage) {
 const from = page * INVENTORY_PAGE_SIZE;
 const [active, history] = await Promise.all([
  service.activeSnapshot(), service.history(from, from + INVENTORY_PAGE_SIZE),
 ]);
 state.active = active;
 state.history = history;
 state.historyPage = page;
 state.firstLoad = true;
}

function refreshLocalInventory() {
 if (S?.user?.r === 'admin') return updateLocalInventory(loadInventoryHistory);
}

function localInventoryPaging(action, page, rows, disabled) {
 return `<div class="row" style="gap:8px">
  <button class="pill sm soft" data-inventory-action="${action}" data-page="${page-1}" ${page===0||disabled?'disabled':''}>Trang trước</button>
  <span class="mute">Trang ${page+1}</span>
  <button class="pill sm soft" data-inventory-action="${action}" data-page="${page+1}" ${rows<=INVENTORY_PAGE_SIZE||disabled?'disabled':''}>Trang sau</button>
 </div>`;
}

function localInventoryTable(rows) {
 return rows.length ? `<table><thead><tr><th>Mã</th><th>Tên sản phẩm</th><th>Tồn kho (m)</th></tr></thead>
  <tbody>${rows.map(row=>`<tr><td>${esc(row.product_code)}</td><td>${esc(row.product_name)}</td>
   <td>${row.available_m==null?'Chưa có dữ liệu':esc(row.available_m)}</td></tr>`).join('')}</tbody></table>`
  : '<p class="mute">Không tìm thấy sản phẩm.</p>';
}

function privateStockStatus(row) {
 return row.stock_status === 'out_of_stock' ? 'Hết hàng' : 'Còn hàng';
}

function privateStockTable(rows) {
 if (!rows.length) return '<p class="mute">Không tìm thấy mã trong snapshot hiện hành.</p>';
 return `<div class="twrap"><table class="rtab">
   <thead><tr><th>Mã</th><th>Trạng thái</th><th>Tồn (m)</th><th>Ngày cập nhật</th></tr></thead>
   <tbody>${rows.map(row => `<tr><td>${esc(row.product_code)}</td>
     <td>${privateStockStatus(row)}</td><td>${esc(row.available_m)}</td>
     <td>${esc(row.updated_date)}</td></tr>`).join('')}</tbody></table></div>`;
}

function vStaffInventory() {
 const state = localInventory;
 return `<div class="ph"><div><h1 class="sf h1">Tồn kho</h1></div></div>
   <section class="card stack" style="gap:12px">
     <form id="localInventorySearch" class="row" style="gap:8px">
       <input class="inp" name="term" aria-label="Mã sản phẩm" placeholder="Nhập mã sản phẩm"
        value="${esc(state.term)}" maxlength="256" required>
       <button type="submit" class="pill sm pri" ${state.busy?'disabled':''}>Tra tồn</button>
     </form>
     ${state.error?`<p class="ferr" role="alert">${esc(state.error)}</p>`:''}
     ${state.busy?'<p role="status">Đang tra tồn…</p>':''}
     ${state.results===null?'':privateStockTable(state.results)}
   </section>`;
}

function vMasterStockReview(state, disabled) {
 const review = state.masterReview;
 const labels = {in_stock:'Còn hàng',out_of_stock:'Hết hàng',needs_confirmation:'Cần kiểm tra'};
 return `<section class="card stack" style="gap:12px;margin-top:16px">
  <h2 class="sf" style="font-size:19px">Stocklist chính thức (Excel)</h2>
  <div><label class="pill org" for="localMasterStockFile">${ic('upload',17)}Chọn Excel để xem trước</label>
  <input type="file" id="localMasterStockFile" class="vh" accept=".xlsx" ${disabled}></div>
  ${state.masterResult ? `<p role="status">${state.masterResult.status==='historical' ? 'Snapshot này đã được thay thế. Bản đang dùng vẫn giữ nguyên.' : `Đã kích hoạt snapshot riêng tư · ${esc(state.masterResult.blocks)} khối.`}</p>` : ''}
  ${review ? `<p>${esc(review.blocks)} khối · ${esc(review.in_stock)} còn hàng · ${esc(review.out_of_stock)} hết hàng · ${esc(review.needs_confirmation)} cần kiểm tra</p>
   <details><summary>Vị trí các khối (tối đa 20 khối đầu)</summary><ul>
    ${review.preview.map(row=>`<li>Hàng ${esc(row.start_row)} · Ô ${row.stock_row ? 'L'+esc(row.stock_row) : '—'} · ${esc(labels[row.status])}</li>`).join('')}
   </ul></details>
   ${review.status === 'ready_for_confirmation' ? `<div><button class="pill pri" data-inventory-action="confirm-master" ${disabled}>Xác nhận kích hoạt snapshot</button></div>` : ''}
  ` : ''}
 </section>`;
}

function vLocalInventory() {
 if (S.user.r === 'staff') return vStaffInventory();
 const state = localInventory;
 const active = state.active;
 const admin = S.user.r==='admin';
 const disabled = state.busy ? 'disabled' : '';
 const fmt = date => date ? new Date(date).toLocaleString('vi-VN') : '—';
 const statusLabel = { active:'Đang dùng', retired:'Đã thay thế', staged:'Chờ xử lý', validated:'Đã kiểm tra', rejected:'Bị từ chối' };
 return `<div class="ph"><div><h1 class="sf h1">Tồn kho</h1><p>Tồn kho và lịch sử nhập tệp.</p></div></div>
 <section class="status"><span class="ico">${ic('excel',22,'#F7B48F')}</span><div>
  <span style="font-size:12.5px;color:#C9D2E0">File tồn kho CSV đang dùng</span>
  <b style="display:block;font-size:17px">${esc(active?.filename ?? (state.firstLoad?'Chưa có snapshot':'Đang tải tồn kho…'))}</b>
  ${active?`<span style="font-size:12.5px;color:#C9D2E0">Cập nhật ${esc(fmt(active.activated_at))} · ${esc(active.row_count)} mã</span>`:''}</div>
  ${admin?`<span class="sp"></span><label class="pill org" for="localStockFile">${ic('upload',17)}Tải CSV</label>
   <input type="file" id="localStockFile" class="vh" accept=".csv,text/csv" ${disabled}>`:''}
 </section>
 ${state.error?`<div class="ferr" role="alert">${esc(state.error)}</div>`:''}
 ${state.busy?'<p class="mute" role="status">Đang tải dữ liệu tồn kho…</p>':''}
 ${admin?vMasterStockReview(state,disabled):''}
 ${admin?`<section class="card stack" style="gap:12px;margin-top:16px"><h2 class="sf" style="font-size:19px">Định dạng file</h2>
  <p style="margin:0"><code>product_code,product_name,stock_quantity</code><br>Số lượng theo mét, dùng dấu chấm thập phân. File hợp lệ thay thế toàn bộ snapshot hiện hành.</p>
  <div><button class="pill sm soft" data-inventory-action="template">${ic('file',15)}Tải file mẫu (CSV)</button></div></section>`:''}
 <section class="card stack" style="gap:12px;margin-top:16px"><h2 class="sf" style="font-size:19px">Tra cứu sản phẩm</h2>
  <form id="localInventorySearch" class="row" style="gap:8px">
   <input class="inp" name="term" aria-label="Mã hoặc tên sản phẩm" placeholder="Mã hoặc tên sản phẩm" value="${esc(state.term)}" maxlength="256" required>
   <button type="submit" class="pill sm pri" ${disabled}>Tìm</button></form>
   ${state.results===null?'':localInventoryTable(state.results)}
 </section>
 <section class="card stack" style="gap:12px;margin-top:16px"><div class="row" style="gap:8px">
  <h2 class="sf" style="font-size:19px">Lịch sử nhập tồn kho</h2><button class="pill sm soft" data-inventory-action="refresh" ${disabled}>Làm mới</button></div>
  ${!state.history.length?'<p class="mute">Chưa có lịch sử để hiển thị.</p>':`<table><thead><tr><th>File</th><th>Thời điểm</th><th>Trạng thái</th><th>Số mã</th><th></th></tr></thead>
   <tbody>${state.history.slice(0,INVENTORY_PAGE_SIZE).map(row=>`<tr><td>${esc(row.filename)}</td><td>${esc(fmt(row.activated_at || row.created_at))}</td>
    <td>${esc(statusLabel[row.status] || row.status)}</td><td>${esc(row.row_count)}</td>
    <td><button class="pill sm soft" data-inventory-action="details" data-id="${esc(row.id)}" ${disabled}>Chi tiết</button></td></tr>`).join('')}</tbody></table>`}
  ${localInventoryPaging('history-page',state.historyPage,state.history.length,state.busy)}
  ${!state.details?'':`<h3 class="sf" style="font-size:17px">${esc(state.details.filename)}</h3>${localInventoryTable(state.details.rows.slice(0,INVENTORY_PAGE_SIZE))}
    ${localInventoryPaging('details-page',state.detailsPage,state.details.rows.length,state.busy)}`}
 </section>`;
}

function renderLocalInventoryDetails(state, service, id, filename, page) {
 return service.snapshotRows(id, page * INVENTORY_PAGE_SIZE, (page+1) * INVENTORY_PAGE_SIZE)
  .then(rows => {
   state.details = { id, filename, rows: rows.map(row=>({
    product_code: row.inventory_products.product_code,
    product_name: row.product_name, available_m: row.available_m,
   })) };
   state.detailsPage = page;
  });
}

document.addEventListener('submit', event => {
 if (!localAuthMode || event.target.id!=='localInventorySearch') return;
 event.preventDefault();
 const term = event.target.elements.term.value.trim();
 if (!term) return;
 void updateLocalInventory(async (state,service) => {
  state.term = term;
  state.results = null;
  state.results = S.user.r === 'staff'
    ? await service.lookupPrivateStock(term)
    : await service.searchProducts(term);
 });
});

document.addEventListener('change', event => {
 const input = event.target;
 if (!localAuthMode || S?.user?.r!=='admin' ||
     !['localStockFile','localMasterStockFile'].includes(input.id) || !input.files.length) return;
 const file = input.files[0];
 input.value = '';
 if (input.id === 'localMasterStockFile') {
  void updateLocalInventory(async (state,service) => {
   state.masterReview = null;
   state.masterResult = null;
   if (!/\.xlsx$/i.test(file.name)) throw new Error('Chọn tệp Excel .xlsx.');
   state.masterReview = await service.previewMasterStock(file);
  }, error => error.message);
  return;
 }
 void updateLocalInventory(async (state,service) => {
  if (!/\.csv$/i.test(file.name)) throw new Error('Chọn tệp CSV.');
  const bytes = await file.arrayBuffer();
  let csv;
  try { csv = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { throw new Error('Tệp CSV cần dùng mã hóa UTF-8 hợp lệ.'); }
  if (state !== localInventory) return;
  await service.importSnapshot(file.name,csv);
  state.details = null;
  state.results = null;
  try { await loadInventoryHistory(state,service,0); }
  catch { throw new Error('Đã kích hoạt snapshot. Chưa tải được lịch sử, hãy tải lại danh sách.'); }
 }, error => error.message);
});

document.addEventListener('click', event => {
 if (!localAuthMode || S?.user?.r !== 'admin') return;
 const button = event.target.closest('[data-inventory-action]');
 if (!button || button.disabled) return;
 const action = button.dataset.inventoryAction;
 switch (action) {
  case 'confirm-master':
   void updateLocalInventory(async (state,service) => {
    if (state.masterReview?.status !== 'ready_for_confirmation') return;
    state.masterResult = await service.confirmMasterStock(state.masterReview.sha256);
    state.masterReview = null;
   }, error => error.message);
   break;
  case 'template':
   if (S.user.r==='admin') download('mau-ton-kho.csv',new Blob(['product_code,product_name,stock_quantity\nTEST-001,Sản phẩm giả lập,0\n'],{type:'text/csv'}));
   break;
  case 'refresh':
   void refreshLocalInventory();
   break;
  case 'history-page':
   void updateLocalInventory((state,service)=>loadInventoryHistory(state,service,Number(button.dataset.page)));
   break;
  case 'details':
   void updateLocalInventory((state,service)=>renderLocalInventoryDetails(
    state,service,button.dataset.id,state.history.find(row=>row.id===button.dataset.id).filename,0));
   break;
  case 'details-page':
   void updateLocalInventory((state,service)=>renderLocalInventoryDetails(
    state,service,state.details.id,state.details.filename,Number(button.dataset.page)));
   break;
 }
});
