import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInventoryService, inventoryWarning, parseInventoryCsv } from '../src/inventory.mjs';

const header = 'product_code,product_name,stock_quantity\r\n';
const csv = '\uFEFF' + header + '0001,"Cáp, tên ""giả lập""",0\r\nA,b,12.3400\r\n';

test('CSV retains identifiers and exact quantities, including zero', () => {
  assert.deepEqual(parseInventoryCsv(csv), [
    { product_code: '0001', product_name: 'Cáp, tên "giả lập"', stock_quantity: '0' },
    { product_code: 'A', product_name: 'b', stock_quantity: '12.3400' },
  ]);
  assert.equal(parseInventoryCsv('m;t;q\nA;"a\nb";2,50', {
    delimiter: ';', headers: ['m', 't', 'q'], decimalMark: ',',
  })[0].stock_quantity, '2.50');
});

test('invalid batches fail before the activation call', async () => {
  const client = { rpc() { assert.fail('RPC must not run'); } };
  const service = createInventoryService(client);
  for (const body of ['A,x,1\nA,y,2', 'A,x,', 'A,x,-1', 'A,"bad,0', 'A,x,1,extra', ' A,x,0']) {
    await assert.rejects(service.importSnapshot('synthetic.csv', header + body));
  }
});

test('one call submits a whole snapshot, with quantities as strings', async () => {
  const service = createInventoryService({
    async rpc(name, payload) {
      assert.equal(name, 'activate_inventory_snapshot');
      assert.deepEqual(payload, { p_filename: 'synthetic.csv', p_rows: parseInventoryCsv(csv) });
      return { data: 'fake-snapshot-id', error: null };
    },
  });
  assert.equal(await service.importSnapshot('synthetic.csv', csv), 'fake-snapshot-id');
});

test('warnings distinguish unknown and zero and compare exact decimals', () => {
  assert.equal(inventoryWarning(null, '5'), 'stock_missing');
  assert.equal(inventoryWarning('0', '0.001'), 'stock_insufficient');
  assert.equal(inventoryWarning('11.10', '11.100'), null);
  assert.equal(inventoryWarning('9007199254740992','9007199254740993'), 'stock_insufficient');
});

test('lookup keeps missing active stock distinct from recorded zero', async () => {
  const service = createInventoryService({
    async rpc(name, { p_product_code }) {
      assert.equal(name, 'lookup_inventory_stock');
      const rows = new Map([
        ['prior', [{ product_code: 'prior', available_m: null }]],
        ['zero', [{ product_code: 'zero', available_m: '0' }]],
      ]);
      return { data: rows.get(p_product_code) ?? [], error: null };
    },
  });
  assert.equal(await service.lookupStock('missing'), null);
  assert.equal((await service.lookupStock('prior')).available_m, null);
  assert.equal((await service.lookupStock('zero')).available_m, '0');
});

test('private stock lookup uses exact-code RPC and preserves repeated blocks', async () => {
  const rows = [
    {product_code: 'SYN-B', stock_status: 'in_stock', available_m: '37.8', updated_date: '2026-12-11'},
    {product_code: 'SYN-B', stock_status: 'out_of_stock', available_m: '0', updated_date: '2026-12-11'},
  ];
  const service = createInventoryService({
    async rpc(name, params) {
      assert.equal(name, 'lookup_private_master_stock');
      assert.deepEqual(params, {p_code: 'SYN-B'});
      return {data: rows, error: null};
    },
  });
  assert.deepEqual(await service.lookupPrivateStock('SYN-B'), rows);
});

test('confirmation choices keep both opaque block identifiers for the same code', async () => {
  const rows = [
    {block_id: 'block-one', product_code: 'SYN-B', available_m: '37.8'},
    {block_id: 'block-two', product_code: 'SYN-B', available_m: '0'},
  ];
  const service = createInventoryService({
    async rpc(name, params) {
      assert.equal(name, 'list_private_stock_choices');
      assert.deepEqual(params, {p_code: 'SYN-B'});
      return {data: rows, error: null};
    },
  });
  assert.deepEqual(await service.privateStockChoices('SYN-B'), rows);
});
