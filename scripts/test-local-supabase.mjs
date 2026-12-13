import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { createAuthService } from '../src/auth.mjs';
import { createWorkflowService } from '../src/workflows.mjs';
import { createInventoryService } from '../src/inventory.mjs';

const origin = new URL(process.env.CF_LOCAL_API_URL);
assert.equal(origin.protocol, 'http:');
assert.equal(origin.hostname, '127.0.0.1');
assert.ok(origin.port && origin.href === origin.origin + '/');
const publicKey = process.env.CF_LOCAL_PUBLIC_KEY;
const serviceKey = process.env.CF_LOCAL_SERVICE_KEY;
assert.ok(publicKey && serviceKey && publicKey !== serviceKey);

function localFetch(input, options) {
  assert.equal(new URL(input instanceof Request ? input.url : String(input)).origin, origin.origin);
  return fetch(input, { ...options, redirect: 'error' });
}

function client(key = publicKey) {
  return createClient(origin.origin, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: localFetch },
  });
}

function ok(result, operation) {
  assert.ok(!result.error, operation + ' failed: ' + (result.error?.code ?? '') +
    ' ' + (result.error?.message ?? ''));
  return result.data;
}

function denied(result, operation) {
  assert.equal(result.error?.code, '42501', operation + ' must be denied');
}

const suffix = randomBytes(5).toString('hex');
const password = 'Synthetic-' + randomBytes(24).toString('base64url');
const privileged = client(serviceKey);
const staffClient = client();
const adminClient = client();
const staffAuth = createAuthService(staffClient);
const adminAuth = createAuthService(adminClient);
const emails = { staff: 'staff-' + suffix + '@example.invalid', admin: 'admin-' + suffix + '@example.invalid' };
const users = {};

for (const role of ['staff', 'admin']) {
  const { user } = ok(await privileged.auth.admin.createUser({
    email: emails[role], password, email_confirm: true, user_metadata: { role: 'admin' },
  }), 'Create synthetic ' + role);
  users[role] = user.id;
}
ok(await privileged.from('profiles').insert([
  { id: users.staff, role: 'staff', display_name: 'Synthetic Staff' },
  { id: users.admin, role: 'admin', display_name: 'Synthetic Admin' },
]), 'Insert synthetic profiles');

await assert.rejects(staffAuth.signIn(emails.staff, 'incorrect synthetic password'), { code: 'sign_in_failed' });
const staff = await staffAuth.signIn(emails.staff, password);
const admin = await adminAuth.signIn(emails.admin, password);
assert.equal(staff.role, 'staff');
assert.equal(admin.role, 'admin');
assert.deepEqual(await staffAuth.currentMember(), staff);
assert.deepEqual(await adminAuth.currentMember(), admin);
assert.deepEqual(ok(await staffClient.from('profiles').select('id'), 'Read own profile'), [{ id: staff.id }]);
console.log('PASS GoTrue password signin, independent sessions, profile-backed roles and invalid credentials');

const number = BigInt('0x' + suffix).toString();
const { id: enquiryId } = ok(await privileged.from('enquiries').insert({
  reference: 'YC-' + number, customer_name: 'Synthetic enquiry', channel: 'Email',
  created_by: admin.id, updated_by: admin.id,
}).select('id').single(), 'Create synthetic enquiry');
const staffWorkflow = createWorkflowService(staffClient);
await staffWorkflow.update(enquiryId, 0, { customer_name: 'Synthetic Staff edit' }, null);
const edited = await staffWorkflow.enquiry(enquiryId);
denied(await staffClient.from('enquiries').update({ customer_name: 'Direct stale write' }).eq('id', enquiryId),
  'Staff direct update bypass');
assert.equal(edited.customer_name, 'Synthetic Staff edit');
assert.equal(edited.created_by, admin.id);
assert.equal(edited.updated_by, staff.id);
assert.equal(Number(edited.revision), 1);
denied(await staffClient.from('enquiries').update({ status: 'done' }).eq('id', enquiryId), 'Staff status mutation');
denied(await staffClient.from('profiles').update({ role: 'admin' }).eq('id', staff.id), 'Staff self promotion');

const productCode = 'TEST-' + suffix;
const snapshot = {
  p_filename: 'synthetic.csv',
  p_rows: [{ product_code: productCode, product_name: 'Synthetic product', stock_quantity: '0' }],
};
denied(await staffClient.rpc('activate_inventory_snapshot', snapshot), 'Staff activation despite user metadata');
const id = ok(await adminClient.rpc('activate_inventory_snapshot', snapshot), 'Admin activation');
assert.ok(id);
for (const invalidCode of ['tab\tcode', '\u00a0leading', 'trailing\u2000']) {
  const invalid = await adminClient.rpc('activate_inventory_snapshot', {
    p_filename: 'invalid-synthetic.csv',
    p_rows: [{ product_code: invalidCode, product_name: 'Synthetic invalid', stock_quantity: '0' }],
  });
  assert.equal(invalid.error?.code, '23514');
}
const remaining = ok(await staffClient.from('stock_imports').select('id').eq('status', 'active').single(),
  'Snapshot unchanged after invalid imports');
assert.equal(remaining.id, id);
const history = ok(await staffClient.from('stock_imports').select('id,status').eq('id', id), 'Staff inventory history');
assert.deepEqual(history, [{ id, status: 'active' }]);
const stock = ok(await staffClient.rpc('lookup_inventory_stock', { p_product_code: productCode }), 'Staff inventory lookup');
assert.equal(stock[0].available_m, '0');

const reference = 'BG-' + number;
ok(await privileged.from('quote_references').insert({ enquiry_id: enquiryId, reference }), 'Seed quote reference');
const { id: quoteId } = ok(await privileged.from('quotes').insert({
  enquiry_id: enquiryId, reference, vat_percent: 10, customer_snapshot: {},
  created_by: admin.id, updated_by: admin.id,
}).select('id').single(), 'Seed draft');
ok(await privileged.from('quote_lines').insert({
  enquiry_id: enquiryId, quote_id: quoteId, position: 1, source: 'manual',
  description: 'Synthetic line', unit: 'm', quantity: 10, cost_unit: 101, markup_percent: 10,
}), 'Seed quote line');
for (const account of [staffClient, adminClient]) {
  const prices = ok(await account.from('quote_lines').select('cost_unit').eq('quote_id', quoteId), 'Read team cost');
  assert.deepEqual(prices, [{ cost_unit: 101 }]);
}
denied(await client().from('enquiries').select('id'), 'Anonymous enquiry read');
const workflow = createWorkflowService(staffClient);
const adminWorkflow = createWorkflowService(adminClient);
const inventory = createInventoryService(staffClient);
const p5Id = await workflow.create({
  customer_name: 'Synthetic Phase 5 customer', contact_name: 'Synthetic contact', channel: 'Email',
  original_message: 'Synthetic enquiry',
}, [{ original_requirement: 'Synthetic cable A' }, { original_requirement: 'Synthetic cable B' }]);
const created = await workflow.enquiry(p5Id);
assert.equal(created.enquiry_items.length, 2);
assert.equal((await adminWorkflow.enquiry(p5Id)).customer_name, created.customer_name);
await adminWorkflow.update(p5Id, created.revision, { contact_name: 'Admin edit' }, null);
await assert.rejects(workflow.update(p5Id, created.revision, { contact_name: 'Stale edit' }, null), /phiên khác/);
const editedPhase5 = await workflow.enquiry(p5Id);
assert.equal(editedPhase5.contact_name, 'Admin edit');
await workflow.reply(p5Id, editedPhase5.revision, 'outbound', 'Synthetic outbound');
const concurrent = await workflow.enquiry(p5Id);
const writes = await Promise.allSettled([
  workflow.update(p5Id, concurrent.revision, { contact_name: 'Concurrent Staff' }, null),
  adminWorkflow.update(p5Id, concurrent.revision, { contact_name: 'Concurrent Admin' }, null),
]);
assert.equal(writes.filter(write => write.status === 'fulfilled').length, 1);
assert.match(writes.find(write => write.status === 'rejected').reason.message, /phiên khác/);
const replied = await workflow.enquiry(p5Id);
assert.equal(replied.enquiry_replies[0].body, 'Synthetic outbound');
const product = await inventory.productByCode(productCode);
const item = replied.enquiry_items.find(row => row.position === 1);
const otherId = await adminWorkflow.create({ customer_name: 'Another synthetic enquiry', channel: 'Email' },
  [{ original_requirement: 'Synthetic cross-enquiry test' }]);
const other = await adminWorkflow.enquiry(otherId);
const crossing = await adminClient.rpc('cf_confirm_product', {
  p_enquiry_id: p5Id, p_item_id: other.enquiry_items[0].id, p_product_id: product.id,
  p_expected_revision: replied.revision, p_reason: null,
});
assert.equal(crossing.error?.code, 'P0002');
await assert.rejects(workflow.confirm(p5Id, item.id, product.id, replied.revision, null), /không có quyền/);
await adminWorkflow.confirm(p5Id, item.id, product.id, replied.revision, null);
const confirmed = await workflow.enquiry(p5Id);
assert.equal(confirmed.status, 'new');
let lines = [{
  source: 'confirmed', item_id: item.id,
  decision_id: confirmed.enquiry_items.find(row => row.id === item.id).cable_decisions[0].id,
  description: 'Confirmed synthetic line', unit: 'm', quantity: '10', cost_unit: null, markup_percent: '10',
}, {
  source: 'manual', item_id: null, decision_id: null, description: 'Manual synthetic line',
  unit: 'm', quantity: '1', cost_unit: '0', markup_percent: '0',
}];
await assert.rejects(adminWorkflow.saveQuote(otherId, null, '10', lines, false), /chưa hợp lệ/);
for (const table of ['enquiry_attachments', 'enquiry_feedback', 'cable_rules']) {
  denied(await staffClient.from(table).select('id'), 'Staff pending permission on ' + table);
  denied(await adminClient.from(table).select('id'), 'Admin pending permission on ' + table);
}
const draftId = await workflow.saveQuote(p5Id, null, '10', lines, false);
const draft = await workflow.quote(draftId);
assert.equal(draft.lines[0].cost_unit, null);
assert.equal(draft.lines[1].cost_unit, '0');
assert.equal(draft.total, null);
await assert.rejects(workflow.saveQuote(p5Id, draft, '10', lines, true), /điều kiện/);
assert.equal((await workflow.quote(draftId)).revision, draft.revision);
lines = [{ ...lines[0], cost_unit: '101' }, lines[1]];
assert.equal(await workflow.saveQuote(p5Id, draft, '10', lines, true), draftId);
const finalized = await adminWorkflow.quote(draftId);
assert.equal(finalized.status, 'finalized');
assert.equal(finalized.lines[0].selling_unit_price, '111.10');
assert.equal(Number(finalized.total), 1222.1);
await assert.rejects(workflow.saveQuote(p5Id, finalized, '10', lines, false), /phiên khác/);
const secondId = await workflow.saveQuote(p5Id, null, '10', lines, false);
const second = await workflow.quote(secondId);
assert.equal(second.version, 2);
const concurrentQuoteWrites = await Promise.allSettled([
  workflow.saveQuote(p5Id, second, '11', lines, false),
  adminWorkflow.saveQuote(p5Id, second, '12', lines, false),
]);
assert.equal(concurrentQuoteWrites.filter(write => write.status === 'fulfilled').length, 1);
assert.match(concurrentQuoteWrites.find(write => write.status === 'rejected').reason.message, /phiên khác/);
assert.equal((await workflow.quote(draftId)).status, 'finalized');
assert.equal((await inventory.lookupStock(productCode)).available_m, '0');
denied(await client().rpc('cf_create_enquiry', { p_enquiry: {}, p_items: [] }), 'Anonymous Phase 5 create');
console.log('PASS Phase 5: enquiry revisions, team reads, replies, manual confirmation, exact drafts and finalized quote versions');

ok(await privileged.from('profiles').update({ active: false }).eq('id', staff.id), 'Deactivate Staff');
assert.deepEqual(ok(await staffClient.from('enquiries').select('id'), 'Inactive read filtered'), []);
assert.equal(await staffAuth.currentMember(), null);
await assert.rejects(workflow.create({ customer_name: 'Unauthorized', channel: 'Email' },
  [{ original_requirement: 'Synthetic' }]), /không có quyền/);
await staffAuth.signOut();
await adminAuth.signOut();
assert.equal(await adminAuth.currentMember(), null);
console.log('PASS Live PostgREST RLS: team edit/costs, Admin import, Staff history, anonymous/inactive denial and signout');
