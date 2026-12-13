import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import vm from "node:vm";

const html = { innerHTML: "" };
let rows, workbookName, warning, printCount = 0;
const context = vm.createContext({
  document: {
    querySelector: selector => selector === "#print" ? html : { focus() {} },
    addEventListener() {}
  },
  window: { addEventListener() {}, print() { printCount++; } },
  setTimeout(callback) { callback(); },
  load() {},
  location: { hash: "" },
  history: { replaceState() {} },
  vLogin() { return ""; },
  S: { user: null },
  USERS: { staff: { name: "Synthetic Staff" } },
  LOGO: "",
  APP_TITLE: "CableFlow",
  FIELDS: [],
  save() {},
  STOCK_ERR: []
});
for (const file of ["utils.js", "items.js", "views/workspace.js", "app.js"]) {
  vm.runInContext(readFileSync(new URL("../public/js/" + file, import.meta.url), "utf8"), context);
}
context.fixture = {
  id: "YC-0456", cust: "Synthetic Customer", contact: "Synthetic Contact", hist: [],
  quote: {
    no: "BG-0456", code: "Synthetic Cable", qty: "10", cost: "101",
    margin: "10", vat: "10", by: "Synthetic Staff", t: "10/12"
  }
};
context.xlsx = {
  utils: {
    aoa_to_sheet(value) { rows = value; return {}; },
    book_new() { return {}; },
    book_append_sheet() {}
  },
  writeFile(_workbook, name) { workbookName = name; }
};
context.captureWarning = message => { warning = message; };
vm.runInContext(`
 loadXLSX = async () => xlsx;
 toast = captureWarning;
 rerender = () => {};
`, context);

const evaluate = script => vm.runInContext(script, context);
assert.equal(evaluate("quoteCalc(fixture.quote).unit"), "111.1");
assert.equal(evaluate("quoteCalc(fixture.quote).sub"), "1111");
assert.equal(evaluate("quoteCalc(fixture.quote).tax"), "111.1");
assert.equal(evaluate("quoteCalc(fixture.quote).total"), "1222.1");
assert.equal(evaluate("quoteCalc({...fixture.quote, cost: null})"), null);
assert.equal(evaluate("quoteCalc({...fixture.quote, cost: '-1'})"), null);
assert.equal(evaluate("quoteCalc({...fixture.quote, cost: '0'}).total"), "0");
assert.equal(evaluate("quoteCalc({...fixture.quote, cost: '0.00001'})"), null);
assert.equal(evaluate("quoteCalc({qty:'0.3',cost:'0.1',margin:'0',vat:'0'}).total"), "0.03");
assert.equal(evaluate(`quoteCalc({vat: '10', lines: [
 {description: 'A', qty:'10', cost:'101', margin:'10'},
 {description: 'B', qty:'0.3', cost:'0.1', margin:'0'}
]}).total`), "1222.133");
assert.match(evaluate("stockWarn({kind:'m', qty:'1', cost:'0', margin:'0'})"), /Giá vốn bằng 0/);
context.stockKnown = () => false;
context.stockOf = () => 0;
const stockFixture = "stockWarn({...fixture.quote, kind:'ai',it:{req:{cores:1,size:6}}})";
assert.match(evaluate(stockFixture), /Chưa có dữ liệu tồn kho/);
context.stockKnown = () => true;
context.stockOf = () => 1;
assert.match(evaluate(stockFixture), /vượt tồn kho/);
assert.doesNotMatch(evaluate("JSON.stringify(customerQuote(fixture))"), /"(cost|markup|margin)"/);

await evaluate("exportXlsx(fixture)");
evaluate("printQuote(fixture)");
assert.equal(workbookName, "BG-0456.xlsx");
assert.equal(rows[9][4], "111.1");
assert.equal(rows[9][5], "1111");
assert.equal(rows[13][5], "1222.1");
assert.match(html.innerHTML, /111,1 đ/);
assert.match(html.innerHTML, /1\.111 đ/);
assert.match(html.innerHTML, /1\.222,1 đ/);
assert.doesNotMatch(html.innerHTML + JSON.stringify(rows), /101|giá vốn|markup|margin/i);

evaluate(`
 S.user = {r: 'staff'};
 fixture.items = [];
 fixture.q = {cust:fixture.cust,vat:10,rows:{},mseq:1,manual:[
  {id:'M-1',code:'Manual cable',qty:'10',unit:'m',cost:null,margin:'10'}
 ]};
`);
assert.equal(evaluate("makeDemoQuote(fixture)"), false);
assert.match(warning, /chưa đủ thông tin/);
assert.equal(evaluate("fixture.q.manual[0].cost = '0'; makeDemoQuote(fixture)"), true);
assert.equal(evaluate("quoteTotals(fixture).total"), "0");
assert.equal(evaluate("fixture.q.manual[0].cost = '101'; makeDemoQuote(fixture)"), true);
const demo = evaluate("demoQuoteExportData(fixture)");
assert.equal(demo.quote.lines[0].cost, "101");
assert.equal(evaluate("quoteCalc(demoQuoteExportData(fixture).quote).total"), "1222.1");

context.fixture = demo;
context.exportAllowed = true;
context.settleWorkbook = undefined;
evaluate('loadXLSX = () => new Promise(resolve => { settleWorkbook = () => resolve(xlsx); })');
workbookName = undefined;
const pendingWorkbook = evaluate('exportXlsx(fixture, () => exportAllowed)');
context.exportAllowed = false;
evaluate('settleWorkbook()');
await pendingWorkbook;
assert.equal(workbookName, undefined, 'a queued workbook must not write after logout');

context.exportAllowed = true;
context.setTimeout = callback => { context.delayedPrint = callback; };
evaluate('printQuote(fixture, () => exportAllowed)');
context.exportAllowed = false;
context.delayedPrint();
assert.equal(printCount, 1, 'a queued print must not run after logout');

if (process.env.CABLEFLOW_TEST_PRINT_HTML) {
  writeFileSync(process.env.CABLEFLOW_TEST_PRINT_HTML, "<meta charset=utf-8>" + html.innerHTML);
}
console.log("PASS: exact totals, draft validation, advisory inventory, shared customer Excel payload and PDF markup");

const legacy = {user:null, enq:[{id:'YC-1',cust:'Synthetic',decision:{code:'TEST'},qf:{cost:101,qty:10,margin:10,vat:10}}]};
const storage = new Map([['cableflow_dev_v3',JSON.stringify(legacy)]]);
const storageContext = vm.createContext({
  localStorage: {getItem: key => storage.get(key),setItem: (key, value) => storage.set(key,value)},
  recoverItems() {},
  QUOTE_DEFAULT: {vat: 10, margin: 0}
});
vm.runInContext(readFileSync(new URL('../public/js/state.js',import.meta.url),'utf8'),storageContext);
vm.runInContext('load()',storageContext);
const migrated = JSON.parse(storage.get('cableflow_dev_v4'));
assert.deepEqual(migrated.enq[0].decision.seed,['TEST']);
assert.equal(migrated.enq[0].q.rows['IT-1'].cost,101);
assert.equal(storage.get('cableflow_dev_v3'),JSON.stringify(legacy));
console.log('PASS: previous demo storage is migrated into the new schema without changing its original value');
