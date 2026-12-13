/* Router (#/...) và xử lý sự kiện. File này chạy sau cùng */
let localAuthMode = false;
let localAuth;
let authPending = false;
let restoringLocalSession = false;
let authFeedback = '';

function openEnquiries() {
 location.hash='#/enquiries';
 render();
}

async function submitLocalLogin(form) {
 if (!localAuth || authPending) return;
 const email = form.querySelector('#em').value.trim();
 const passwordInput = form.querySelector('#pw');
 const password = passwordInput.value;
 if (!form.reportValidity()) return;
 passwordInput.value = '';
 authPending = true;
 authFeedback = '';
 const submit = form.querySelector('button[type="submit"]');
 submit.disabled = true;
 form.querySelector('#authFeedback').textContent = '';
 try {
  const member = await localAuth.signIn(email, password);
  S.user = { id: member.id, r: member.role, displayName: member.displayName };
  localSessionStarted();
  openEnquiries();
 } catch (error) {
  const messages = {
   sign_in_failed: 'Không thể đăng nhập. Kiểm tra email và mật khẩu.',
   profile_required: 'Tài khoản chưa có hồ sơ nội bộ đang hoạt động.',
  };
  authFeedback = messages[error?.code] || 'Không thể xác minh tài khoản lúc này.';
  $('#authFeedback').textContent = authFeedback;
 } finally {
  authPending = false;
  const currentSubmit = $('#loginForm button[type="submit"]');
  if (currentSubmit) currentSubmit.disabled = false;
 }
}

globalThis.startCableFlow = async function ({ mode, service }) {
 localAuthMode = mode === 'local';
 localAuth = service?.auth;
 if (localAuthMode && service) {
  configureLocalWorkflows(service.workflow, service.inventory);
  service.onSessionLost(() => {
   if (!S?.user) return;
   onLocalLogout();
   S = {user:null};
   authFeedback = 'Phiên đăng nhập đã kết thúc. Hãy đăng nhập lại.';
   location.hash = '#/login';
   render();
  });
 }
 useDemoStorage = !localAuthMode;
 if (!localAuthMode) {
  load();
  render();
  return;
 }
 S = {user:null};
 if (localAuth) {
  restoringLocalSession = true;
  render();
  try {
   const member = await localAuth.currentMember();
   if (member) {
    S.user = { id: member.id, r: member.role, displayName: member.displayName };
    localSessionStarted();
   }
  } catch {
   authFeedback = 'Không thể xác minh phiên cục bộ. Vui lòng đăng nhập lại.';
  } finally {
   restoringLocalSession = false;
  }
 }
 render();
};

function render(){
 const h=location.hash.replace(/^#\/?/,'');const[p,id,st]=h.split('/');
 const app=$('#app');
 if (restoringLocalSession) {
  app.innerHTML = '<p role="status">Đang xác minh phiên đăng nhập…</p>';
  return;
 }
 if(!S.user){app.innerHTML=vLogin();document.title='Đăng nhập – '+APP_TITLE;return}
 if(localAuthMode){
  renderLocalWorkspace(p,id,app);
  return;
 }
 if(p==='new'){app.innerHTML=shell('new',vNew(),'Tạo yêu cầu','#/enquiries');document.title='Tạo yêu cầu – CableFlow'}
 else if(p==='admin'&&S.user.r==='admin'){app.innerHTML=shell('admin',vAdmin(),'Quản trị');document.title='Quản trị – CableFlow'}
 else if(p==='enquiry'&&getE(id)){const e=getE(id),n=+st;
  if(!(n>=1&&n<=4)){history.replaceState(null,'',`#/enquiry/${id}/${defaultStep(e)}`);return render()}
  app.innerHTML=shell('list',vWork(e,n),e.id,'#/enquiries');document.title=`${e.id} · Bước ${n} – CableFlow`}
 else{if(p!=='enquiries'){history.replaceState(null,'','#/enquiries')}app.innerHTML=shell('list',vList(),'Yêu cầu của khách');document.title='Tổng quan – CableFlow'}
}
function rerender(keepScroll=true){const y=window.scrollY;render();if(keepScroll)window.scrollTo(0,y)}
window.addEventListener('hashchange',()=>{if(!S)return;if(localAuthMode&&S.user&&!guardLocalNavigation())return;REPLY={x:'',files:[],bad:[]};STOCK_ERR=[];render();window.scrollTo(0,0)});


const curE=()=>{const m=location.hash.match(/enquiry\/([\w-]+)/);return m&&getE(m[1])};
function recompute(e){if(['new','waiting'].includes(e.status)&&reqMissing(e).length===0)e.status='ready'}
const A={
 async logout(){
  if (!S.user || authPending) return;
  if (localAuthMode) {
   if (!confirmLocalDiscard()) return;
   authPending = true;
   authFeedback = '';
   onLocalLogout();
   S = {user:null};
   location.hash = '#/login';
   render();
   try {
    await localAuth.signOut();
   } catch {
    localAuth = undefined;
    authFeedback = 'Không thể kết thúc phiên. Tải lại trang trước khi đăng nhập.';
   } finally {
    authPending = false;
    render();
   }
   return;
  }
  S.user=null;save();location.hash='#/login';render()
 },
 switchRole(){if(localAuthMode || !S.user)return;S.user.r=S.user.r==='admin'?'staff':'admin';save();rerender();toast('Đang dùng vai trò: '+USERS[S.user.r].role)},
 tab(b){S.tab=b.dataset.k;save();rerender()},
 open(b){location.hash='#/enquiry/'+b.dataset.id},
 src(b){NEW.src=b.dataset.k;b.parentNode.querySelectorAll('button').forEach(x=>{const on=x===b;x.classList.toggle('pri',on);x.classList.toggle('soft',!on);x.setAttribute('aria-pressed',on)})},
 sample(){$('#nmsg').value=SAMPLE;NEW.msg=SAMPLE;if(!$('#ncust').value){$('#ncust').value='Cty TNHH Năng lượng Phương Nam';NEW.cust=$('#ncust').value}if(!$('#ncontact').value){$('#ncontact').value='Ms. Linh';NEW.contact='Ms. Linh'}},
 okField(b){const e=curE();e.f[b.dataset.k].st='ok';e.draft=null;recompute(e);save();rerender()},
 naField(b){const e=curE();const x=e.f[b.dataset.k];x.st='na';x.v='';e.draft=null;recompute(e);save();rerender()},
 unNa(b){const e=curE();e.f[b.dataset.k].st='miss';e.draft=null;save();rerender()},
 regen(){const e=curE();e.draft=null;save();rerender();toast('Đã soạn lại tin nhắn theo checklist')},
 async copy(){const t=$('#draft').value;try{await navigator.clipboard.writeText(t);toast('Đã sao chép tin nhắn')}catch(err){$('#draft').select();toast('Hãy nhấn Ctrl/Cmd + C để sao chép')}},
 sent(){const e=curE();if(!e.sent){e.sent=true;e.hist.push({t:now(),x:'Đã gửi tin nhắn hỏi lại khách'})}if(e.status==='new')e.status='waiting';save();rerender();toast('Đã đánh dấu là đã gửi cho khách')},
 reply(){const e=curE(),t=($('#reply').value||'').trim();if(!t&&!REPLY.files.length){toast('Hãy dán câu trả lời hoặc đính kèm file của khách');return}
  const ex=t?extract(t):{};let n=0;FIELDS.forEach(F=>{const x=e.f[F.k];if(ex[F.k]&&(x.st==='miss'||x.st==='ai')){e.f[F.k]={v:ex[F.k].v,st:'ai',src:ex[F.k].src};n++}});
  const nf=REPLY.files.length;e.replies.push({t:now(),x:t,files:REPLY.files});
  e.hist.push({t:now(),x:`Khách trả lời${nf?` · ${nf} file`:''} · cập nhật ${n} thông số`});REPLY={x:'',files:[],bad:[]};e.draft=null;recompute(e);save();rerender();
  toast(n?`Đã cập nhật ${n} thông số. Kiểm tra các ô màu cam ở bước 1.`:nf?'Đã lưu file trả lời. Bản dev chưa đọc nội dung file, hãy điền checklist thủ công.':'Không nhận ra thông số mới. Hãy nhập tay vào checklist.')},
 rfileDel(b){REPLY.files.splice(+b.dataset.i,1);$('#rfiles').innerHTML=replyFilesHTML()},
 nfileDel(b){NEW.files.splice(+b.dataset.i,1);$('#nfiles').innerHTML=newFilesHTML()},
 /* ----- Bước 3: Yes/No từng dòng và gợi ý lại theo lô ----- */
 itemYes(b){const e=curE(),it=e.items.find(x=>x.id===b.dataset.id);if(!it||REGEN_BUSY)return;
  const st=itemStock(it);if(!st||st.state!=='in')return;
  if(it.status==='confirmed'){it.status='pending';it.conf=null}
  else{it.status='confirmed';it.err='';it.conf={code:it.sugg.code,name:it.sugg.name,by:USERS[S.user.r].name,t:now()}}
  touchItems(e);save();rerender()},
 itemNo(b){const e=curE(),it=e.items.find(x=>x.id===b.dataset.id);if(!it||REGEN_BUSY)return;
  if(it.status==='rejected'){it.status='pending';it.err=''}else{it.status='rejected';it.conf=null;it.noAlt=false}
  touchItems(e);save();rerender()},
 regenerate(){const e=curE();runRegen(e,itemsOf(e,'rejected').map(x=>x.id))},
 regenRetry(b){const e=curE();runRegen(e,[b.dataset.id])},
 finalize(){const e=curE(),conf=itemsOf(e,'confirmed');
  if(!conf.length){toast('Hãy chọn Yes cho ít nhất một mã cáp');return}
  if(REGEN_BUSY||e.items.some(x=>x.status==='regenerating')){toast('Đang gợi ý lại, chờ hoàn tất rồi chốt');return}
  const codes=conf.sort((a,b)=>a.seq-b.seq).map(x=>x.conf.code);
  e.decision={codes,matched:conf.every(x=>!x.tried.length),by:USERS[S.user.r].name,t:now()};e.status='done';e.itemsLocked=true;
  e.hist.push({t:now(),x:'Chốt '+codes.length+' mã cáp: '+codes.join(', ')});
  save();location.hash=`#/enquiry/${e.id}/4`;toast(`Đã chốt ${codes.length} mã. Nhập giá vốn để tạo báo giá.`)},
 srcLink(b,ev){ev.preventDefault();toast('Bản dev: liên kết tới trang catalogue sẽ có khi nạp tài liệu thật')},
 /* ----- Bước 4: báo giá ----- */
 qAdd(){const e=curE(),q=quoteState(e);const id='M-'+(++q.mseq);
  q.manual.push({id,code:'',qty:'',unit:'m',cost:'',margin:QUOTE_DEFAULT.margin,note:'',avail:AVAIL[0]});save();rerender();
  const el=document.querySelector(`[data-rid="${id}"][data-qr="code"]`);if(el)el.focus()},
 qDel(b){const e=curE(),q=quoteState(e),i=q.manual.findIndex(m=>m.id===b.dataset.id);if(i<0)return;
  q.manual.splice(i,1);save();rerender();toast('Đã xoá dòng thêm thủ công')},
 qXlsx(){const e=curE();if(makeDemoQuote(e))exportXlsx(demoQuoteExportData(e))},qPdf(){const e=curE();if(makeDemoQuote(e))printQuote(demoQuoteExportData(e))},
 stockTpl(){download('mau-ton-kho.csv',new Blob(['\ufeffma_cap,so_loi,tiet_dien,ton_kho_m\nCXV/DSTA,4,16,820\nCXV/SWA,4,16,300\nCVV,3,10,500\n'],{type:'text/csv'}))},
 admTab(b){ADM_TAB=b.dataset.k;STOCK_ERR=[];rerender()},
 reset(){const u=S.user;S=fresh();S.user=u;save();rerender();toast('Đã đặt lại dữ liệu mẫu')}
};
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-act]');if(!b||b.disabled)return;
 if(b.tagName==='TR'&&ev.target.closest('a'))return;
 const f=A[b.dataset.act];if(f){if(b.tagName==='A'&&b.dataset.act!=='open')ev.preventDefault();f(b,ev)}});
document.addEventListener('input',ev=>{if(localAuthMode)return;const t=ev.target;
 if(t.id==='q'){S.q=t.value;save();$('#listBody').innerHTML=listBody()}
 else if(t.id==='draft'){const e=curE();e.draft=t.value;save()}
 else if(t.id==='ncust')NEW.cust=t.value;else if(t.id==='ncontact')NEW.contact=t.value;else if(t.id==='nmsg')NEW.msg=t.value;
 else if(t.id==='reply')REPLY.x=t.value;
 else if(t.id==='qCust'){const e=curE();quoteState(e).cust=t.value;save()}
 else if(t.dataset.qr){qInput(t)}});
document.addEventListener('change',ev=>{if(localAuthMode)return;const t=ev.target;
 if(t.dataset.field){const e=curE(),x=e.f[t.dataset.field],v=t.value.trim();x.v=v;x.st=v?'ok':'miss';x.src='';e.draft=null;recompute(e);save();rerender()}
 else if(t.id==='qVat'){const e=curE();quoteState(e).vat=+t.value;save();$('#qtotWrap').innerHTML=qtotHTML(e)}
 else if(t.dataset.qr==='avail'){qInput(t)}
 else if(t.id==='nfile'){const r=checkFiles(t.files);NEW.files.push(...r.ok);NEW.bad=r.bad;t.value='';$('#nfiles').innerHTML=newFilesHTML()}
 else if(t.id==='rfile'){const r=checkFiles(t.files);REPLY.files.push(...r.ok);REPLY.bad=r.bad;t.value='';$('#rfiles').innerHTML=replyFilesHTML()}
 else if(t.id==='stockFile'){const f=t.files[0];t.value='';if(f)importStock(f)}
 else if(t.dataset.rule!==undefined){const r=S.rules[+t.dataset.rule];r.active=t.checked;save();rerender();toast((r.active?'Đã bật':'Đã tắt')+' quy tắc: '+r.cond)}});
document.addEventListener('submit',ev=>{ev.preventDefault();const f=ev.target;
 if(f.id==='loginForm'){
  if (localAuthMode) { void submitLocalLogin(f); return; }
  S.user={r:f.querySelector('input[name=role]:checked').value,email:$('#em').value.trim()};save();openEnquiries()
 }
 else if(localAuthMode)return;
 else if(f.id==='newForm'){const cust=NEW.cust.trim(),msg=NEW.msg.trim();
  if(!cust){toast('Hãy nhập tên khách hoặc công ty');$('#ncust').focus();return}
  if(!msg&&!NEW.files.length){toast('Hãy dán nội dung hoặc đính kèm file khách gửi');$('#nmsg').focus();return}
  const id='YC-'+String(S.seq++).padStart(4,'0');const e=mk(id,cust,NEW.contact.trim()||'anh/chị',NEW.src,now(),msg,'new',{files:NEW.files});recompute(e);
  S.enq.unshift(e);NEW={cust:'',contact:'',src:'Zalo',msg:'',files:[],bad:[]};save();location.hash=`#/enquiry/${id}/1`;
  toast(msg?`Đã đọc ${reqFilled(e)}/10 thông số bắt buộc. Kiểm tra các ô màu cam.`:'Đã lưu yêu cầu. Bản dev chưa đọc nội dung file, hãy điền checklist thủ công.')}
 else if(f.id==='ruleForm'){const c=$('#rCond').value.trim(),x=$('#rEff').value.trim();
  if(!c||!x){toast('Hãy nhập đủ phần Nếu và Thì');(!c?$('#rCond'):$('#rEff')).focus();return}
  S.rules.push({id:'u'+Date.now(),cond:c,eff:x,src:$('#rSrc').value.trim()||'Chưa ghi nguồn',active:true,auto:false});save();rerender();toast('Đã thêm quy tắc')}});


/* ===== Tồn kho: đọc file Excel/CSV do Admin tải lên ===== */
function nowFull(){const d=new Date(),p=n=>String(n).padStart(2,'0');return `${p(d.getHours())}:${p(d.getMinutes())} · ${p(d.getDate())}/${p(d.getMonth()+1)}/${d.getFullYear()}`}
async function importStock(file){
 STOCK_ERR=[];
 try{
  const X=await loadXLSX(),isCsv=/\.csv$/i.test(file.name),wb=isCsv?X.read((await file.text()).replace(/^\ufeff/,''),{type:'string'}):X.read(await file.arrayBuffer()),rows=X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,blankrows:false});
  if(!rows.length)throw new Error('File không có dữ liệu.');
  const h=rows[0].map(normHead),find=f=>h.findIndex(f);
  const ci=find(x=>x==='ma_cap'||x==='ma'||x.startsWith('ma_cap')),ni=find(x=>x.includes('so_loi')||x==='loi'),
        si=find(x=>x.includes('tiet_dien')),qi=find(x=>x.includes('ton_kho')||x==='ton');
  const miss=[['ma_cap',ci],['so_loi',ni],['tiet_dien',si],['ton_kho_m',qi]].filter(x=>x[1]<0).map(x=>x[0]);
  if(miss.length)throw new Error('Thiếu cột: '+miss.join(', ')+'. Tải file mẫu để xem đúng định dạng.');
  const map={};let bad=0;
  rows.slice(1).forEach(r=>{const c=String(r[ci]??'').trim(),n=parseInt(r[ni]),s=parseFloat(String(r[si]).replace(',','.')),q=parseFloat(String(r[qi]).replace(',','.'));
   if(!c||!(n>0)||!(s>0)||!(q>=0)){bad++;return}const k=stockKey(c,n,s);map[k]=(map[k]||0)+q});
  const n=Object.keys(map).length;if(!n)throw new Error('Không đọc được dòng hợp lệ nào.');
  S.stock={sample:false,file:file.name,date:nowFull(),rows:n,map};save();rerender();
  toast(`Đã nạp ${n} dòng tồn kho${bad?`, bỏ qua ${bad} dòng thiếu hoặc sai dữ liệu`:''}`);
 }catch(err){STOCK_ERR=[err.message];rerender()}
}

/* ===== Gợi ý lại theo lô: chỉ gửi các dòng bị loại, chỉ áp kết quả vào đúng các dòng đó ===== */
function touchItems(e){e.itemsLocked=true;if(e.decision){e.decision=null;e.status='ready';e.hist.push({t:now(),x:'Mở lại để chốt mã'})}}
async function runRegen(e,ids){
 if(REGEN_BUSY)return;
 const batch=e.items.filter(x=>ids.includes(x.id)&&x.status==='rejected');
 if(!batch.length)return;
 /* Mã đang bị loại được thêm vào lịch sử để không gợi ý lại */
 batch.forEach(x=>{if(x.sugg&&!x.tried.includes(x.sugg.code))x.tried.push(x.sugg.code);x.status='regenerating';x.err=''});
 touchItems(e);REGEN_BUSY=true;save();rerender();
 const sent=new Set(batch.map(x=>x.id));let ok=0,none=0,fail=0;
 try{
  const res=await RecAPI.regenerate({enquiryId:e.id,items:batch.map(x=>({id:x.id,requirement:x.req,rejected:[...x.tried]}))});
  const got=new Map((res&&res.results||[]).filter(r=>sent.has(r.id)).map(r=>[r.id,r]));
  batch.forEach(x=>{
   if(x.status!=='regenerating')return;/* không ghi đè dòng đã thay đổi */
   const r=got.get(x.id);
   if(!r||r.error){x.status='rejected';x.err=(r&&r.error)||'Không nhận được kết quả cho dòng này.';fail++;return}
   const c=r.suggestion&&CAT.find(k=>k.code===r.suggestion.code);
   if(r.suggestion&&(!c||x.tried.includes(c.code)||!techValid(c,x.req))){x.status='rejected';x.err='Gợi ý trả về không hợp lệ với yêu cầu kỹ thuật.';fail++;return}
   if(!c){x.status='pending';x.noAlt=true;x.tried=x.tried.filter(t=>t!==(x.sugg&&x.sugg.code));none++;return}
   x.sugg=suggOf(c.code,x.req);x.status='pending';x.noAlt=false;x.err='';x.rounds++;ok++});
  if(ok)e.round=(e.round||1)+1;
  e.hist.push({t:now(),x:`Gợi ý lại ${batch.length} dòng: ${ok} mã mới${none?`, ${none} không có phương án khác`:''}${fail?`, ${fail} lỗi`:''}`});
 }catch(err){
  batch.forEach(x=>{if(x.status==='regenerating'){x.status='rejected';x.err='Không gọi được dịch vụ gợi ý: '+err.message}});fail=batch.length;
 }finally{REGEN_BUSY=false;save();if(curE()===e)rerender()}
 toast(fail?`Có ${fail} dòng lỗi. Bấm “Thử lại” ở dòng đó.`:none&&!ok?'Không tìm được phương án khác phù hợp.':`Đã có ${ok} gợi ý mới. Kiểm tra và chọn Yes/No.`);
}

/* Báo giá demo và xuất dữ liệu khách hàng dùng chung với chế độ Supabase */
function qInput(t){const e=curE(),q=quoteState(e),id=t.dataset.rid,k=t.dataset.qr;
 const row=t.dataset.kind==='ai'?q.rows[id]:q.manual.find(m=>m.id===id);if(!row)return;
 row[k]=t.value;save();
 const r=quoteLines(e).find(x=>x.id===id),c=lineCalc(r);
 const s=$('#qs-'+id),l=$('#ql-'+id),w=$('#qw-'+id);
 if(s)s.textContent=c.ok?quoteMoney(c.unit):'—';if(l)l.textContent=c.ok?quoteMoney(c.line):'—';if(w)w.innerHTML=stockWarn(r);
 $('#qtotWrap').innerHTML=qtotHTML(e);$('#qerr').innerHTML=''}
function makeDemoQuote(e){quoteState(e);const errs=validateQuote(e);
 if(errs.length){$('#qerr').innerHTML=`<div class="ferr" role="alert">${errs.map(x=>`<div>! ${esc(x)}</div>`).join('')}</div>`;toast('Báo giá chưa đủ thông tin để xuất');return false}
 const first=!e.quote;e.quote={no:'BG-'+e.id.slice(3),t:now(),by:USERS[S.user.r].name};
 if(first)e.hist.push({t:now(),x:'Tạo báo giá '+e.quote.no});save();rerender();return true}
function demoQuoteExportData(e) {
 const state = quoteState(e);
 return {
  id: e.id, cust: state.cust, contact: e.contact,
  quote: {...e.quote, vat: state.vat, lines: quoteLines(e).map(r => ({
   ...decimalDemoLine(r),
   description: r.kind === 'ai' ? r.desc : r.code.trim(),
   measure: r.unit.trim(),
   note: [r.kind === 'm' ? r.avail : '', r.note].filter(Boolean).join(' · ')
  }))}
 };
}
async function exportXlsx(e,stillAllowed = () => true){
 try{
  const q=customerQuote(e),X=await loadXLSX();
  if (!stillAllowed()) return;
  // Dùng chuỗi thập phân chính xác vì ô số Excel chỉ giữ tối đa 15 chữ số có nghĩa.
  const aoa=[['BÁO GIÁ'],['Số',q.no],['Ngày',q.date],['Khách hàng',q.customer],['Người liên hệ',q.contact],['Mã yêu cầu',q.enquiryNo],['Người lập',q.preparedBy],[],
   ['STT','Mô tả','ĐVT','Số lượng','Đơn giá (đ)','Thành tiền (đ)','Ghi chú'],
   ...q.lines.map((line,index)=>[index+1,line.description,line.measure,line.qty,line.unit,line.total,line.note]),[],
   ['','','','','Cộng',q.sub],['','','','VAT',q.vat+'%',q.tax],['','','','','Tổng cộng',q.total],[],
   ['Số lượng và giá trị được ghi dạng văn bản thập phân để giữ đầy đủ chữ số.']];
  const ws=X.utils.aoa_to_sheet(aoa);
  ws['!cols']=[{wch:14},{wch:40},{wch:6},{wch:14},{wch:20},{wch:24},{wch:28}];
  const wb=X.utils.book_new();X.utils.book_append_sheet(wb,ws,'Bao gia');X.writeFile(wb,q.no+'.xlsx');toast('Đã tải '+q.no+'.xlsx');
 }catch(err){if(stillAllowed())toast('Không tạo được file Excel: '+err.message)}
}
function printQuote(e,stillAllowed = () => true){
 const q=customerQuote(e);
 const info=[['Ngày',q.date],['Khách hàng',q.customer],['Người liên hệ',q.contact],['Mã yêu cầu',q.enquiryNo],['Người lập',q.preparedBy]];
 $('#print').innerHTML=`<div class="pq"><div class="pqh"><div style="display:flex;align-items:center;gap:14px"><img src="${LOGO}" alt="Logo Đông Nguyên Gia"><div><b>Đông Nguyên Gia</b><div>Nhập khẩu và phân phối cáp điện</div></div></div><div class="pqt">BÁO GIÁ<div>${esc(q.no)}</div></div></div>
  <table class="pqi">${info.map(r=>`<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`).join('')}</table>
  <table class="pql"><thead><tr><th>STT</th><th>Mô tả</th><th>ĐVT</th><th>Số lượng</th><th>Đơn giá (đ)</th><th>Thành tiền (đ)</th><th>Ghi chú</th></tr></thead>
  <tbody>${q.lines.map((line,index)=>`<tr><td>${index+1}</td><td>${esc(line.description)}</td><td>${esc(line.measure)}</td><td>${esc(line.qty)}</td><td>${quoteMoney(line.unit)}</td><td>${quoteMoney(line.total)}</td><td>${esc(line.note)}</td></tr>`).join('')}</tbody>
  <tfoot><tr><td colspan="5">Cộng</td><td>${quoteMoney(q.sub)}</td><td></td></tr><tr><td colspan="5">VAT ${q.vat}%</td><td>${quoteMoney(q.tax)}</td><td></td></tr><tr class="tt"><td colspan="5">Tổng cộng</td><td>${quoteMoney(q.total)}</td><td></td></tr></tfoot></table>
  <p class="pqn">Mẫu báo giá tạm (bản dev). Điều khoản và mẫu chính thức chờ Đông Nguyên Gia chốt.</p></div>`;
 setTimeout(()=>{if(stillAllowed())window.print()},300);
}
