/* Dữ liệu mẫu và lưu trạng thái vào localStorage */
const LS='cableflow_dev_v4';
let S;
let useDemoStorage = true;
function mk(id,cust,contact,src,date,msg,status,o={}){
 const ex=extract(msg),f={};
 FIELDS.forEach(F=>{const x=ex[F.k];f[F.k]=x?{v:x.v,st:'ai',src:x.src}:{v:'',st:'miss',src:''};
  if(o.allOk)f[F.k].st=(f[F.k].st==='ai')?'ok':'na';});
 const hist=[{t:date,x:'Tạo yêu cầu từ '+src}];
 if(o.sent)hist.push({t:date,x:'Đã gửi tin nhắn hỏi lại khách'});
 if(status==='done')hist.push({t:date,x:'Xác nhận mã cáp '+o.decision.seed.join(', ')});
 if(o.quote)hist.push({t:date,x:'Tạo báo giá '+o.quote.no});
 return {id,cust,contact,src,date,msg,status,f,sent:!!o.sent,replies:[],hist,files:o.files||[],draft:null,
  items:null,itemsLocked:false,round:1,decision:o.decision||null,quote:o.quote||null,q:o.q||null};
}
function fresh(){return{user:null,tab:'all',q:'',seq:244,
 rules:RULES_DEFAULT.map(r=>({...r})),
 stock:{sample:true,file:'ton-kho-mau.xlsx',date:'08:00 · 25/11/2026',rows:Object.keys(STOCK).length,map:{...STOCK}},
 enq:[
  mk('YC-0243','Cty TNHH Năng lượng Phương Nam','Ms. Linh','Email','26/11 · 10:05','Chào anh, bên em cần báo giá cáp 0.6/1kV cho nhà xưởng, đi trên máng cáp trong nhà, vận hành liên tục, nhiệt độ tối đa 40°C, giao trong 7 ngày:\n- CVV 3x2.5mm2: 500m\n- CXV 4x10mm2: 600m\n- CV 1x6mm2: 200m\n- CXV 3x16mm2: 400m\n- CVV 2x4mm2: 300m','ready',{allOk:true}),
  mk('YC-0242','Nhà thầu điện Minh Phát','Mr. Long','Email','26/11 · 08:40','Hi, please quote 3x95 mm2 copper cable, PVC insulated, about 300 metres for indoor cable tray. Delivery within 2 weeks.','new'),
  mk('YC-0241','Cty CP Kỹ thuật Hải Đăng','anh Tuấn','Zalo','25/11 · 09:14','Chào anh, bên em cần báo giá cáp 4x16mm2 0.6/1kV cách điện XLPE, có giáp, đi chôn ngầm cho nhà xưởng ở Bình Dương. Số lượng khoảng 650m. Cần giao trong 10 ngày.','waiting',{sent:true}),
  mk('YC-0240','Cty TNHH Cơ điện Sao Việt','chị Hạnh','Email','24/11 · 15:02','Cần cáp CXV/DSTA 4x25mm2 0.6/1kV, giáp băng thép, chôn ngầm, vận hành liên tục, nhiệt độ 40°C, 400m, giao trong 7 ngày, ngân sách 180 triệu.','done',{allOk:true,decision:{seed:['CXV/DSTA'],matched:true,by:'Nguyễn Văn B',t:'24/11 · 16:10'},
   quote:{no:'BG-0240',t:'24/11 · 16:25',by:'Nguyễn Văn B'},
   q:{cust:'Cty TNHH Cơ điện Sao Việt',vat:10,rows:{'IT-1':{qty:400,unit:'m',cost:182000,margin:15,note:''}},manual:[],mseq:0}}),
  mk('YC-0239','Xưởng in Thành Công','anh Phúc','Điện thoại','24/11 · 10:21','Cáp CVV 3x10mm2 0.6/1kV không giáp, đi trên máng cáp trong nhà, vận hành liên tục, 35°C, 220m, giao trong 5 ngày.','ready',{allOk:true}),
  mk('YC-0238','BQL Dự án KCN Tân Phú','chị Mai','Email','23/11 · 16:45','Đề nghị báo giá cáp 4x50mm2 0.6/1kV XLPE có giáp sợi thép, chôn ngầm, vận hành liên tục, 40°C, 1200m, giao trong 3 tuần.','done',{allOk:true,decision:{seed:['CXV/SWA'],matched:true,by:'Nguyễn Văn C',t:'23/11 · 17:30'}}),
  mk('YC-0237','Cty CP Xây lắp Đại Phong','anh Khoa','Zalo','22/11 · 11:30','Báo giá giúp anh cáp điện cho tủ điều khiển, khoảng 150m. Thông số chi tiết trong file đính kèm.','waiting',{sent:true,files:[{name:'ban-ve-tu-dieu-khien.pdf',size:842113,type:'application/pdf'}]})
 ]}}
function load(){try{const r=localStorage.getItem(LS);if(r){S=JSON.parse(r);if(Object.hasOwn(S,'feedback')){delete S.feedback;save()}recoverItems();return}
 const legacy=localStorage.getItem('cableflow_dev_v3');
 if(legacy){S=JSON.parse(legacy);if(Array.isArray(S.enq)){
  for(const e of S.enq){
   if(e.decision?.code)e.decision={...e.decision,seed:[e.decision.code]};
   const previous=e.qf||e.quote;
   if(previous)e.q={cust:e.cust,vat:previous.vat??QUOTE_DEFAULT.vat,
    rows:{'IT-1':{qty:previous.qty??'',unit:'m',cost:previous.cost??'',margin:previous.margin??QUOTE_DEFAULT.margin,note:''}},manual:[],mseq:0};
  }
  recoverItems();save();return;
 }}
 }catch(e){}S=fresh()}
function save(){if(!useDemoStorage)return;try{localStorage.setItem(LS,JSON.stringify(S))}catch(e){}}
