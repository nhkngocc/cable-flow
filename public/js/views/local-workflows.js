/* Supabase local. Các màn demo giữ luồng đồng bộ riêng. */
let localWorkflow;
let workflowInventory;
let localPage = 0;
let localRequest = 0;
let localSession = 0;
let localBusy = false;
let localDetail;
let localQuote;
let localRenderedHash;
const localDirtyForms = new Set();

function confirmLocalDiscard(predicate = () => true) {
  const dirty = [...localDirtyForms].some(form => form.isConnected && predicate(form));
  return !dirty || window.confirm('Bạn có thay đổi chưa lưu. Rời phần đang sửa?');
}

function guardLocalNavigation() {
  if (confirmLocalDiscard()) return true;
  history.replaceState(null, '', localRenderedHash || '#/enquiries');
  return false;
}

window.addEventListener('beforeunload', event => {
  if (localAuthMode && [...localDirtyForms].some(form => form.isConnected)) {
    event.preventDefault();
    event.returnValue = '';
  }
});

function configureLocalWorkflows(workflow, inventory) {
  localWorkflow = workflow;
  workflowInventory = inventory;
  configureLocalInventory(inventory);
}

function localSessionStarted() {
  localPage = 0;
  localSession++;
  void refreshLocalInventory();
}

function onLocalLogout() {
  localSession++;
  localRequest++;
  localDetail = localQuote = null;
  localBusy = false;
  localDirtyForms.clear();
  $('#print').replaceChildren();
  resetLocalInventory();
}

const localDate = value => value ? new Date(value).toLocaleString('vi-VN') : '';
const workflowMessage = (text, bad = false) =>
  `<p class="${bad ? 'ferr' : 'note'}" role="status">${esc(text)}</p>`;
const workflowField = (label, input) => `<label><span class="lb">${label}</span>${input}</label>`;
const workflowInput = (name, value, attrs = '') =>
  `<input class="inp" name="${name}" value="${esc(value)}" ${attrs}>`;
const workflowText = (name, value, attrs = '') =>
  `<textarea class="inp" name="${name}" ${attrs}>${esc(value)}</textarea>`;
const workflowButton = (text, action) =>
  `<button class="pill sm ${action ? 'soft' : 'pri'}" ${action
    ? `type="button" data-local-action="${action}"` : 'type="submit"'}>${text}</button>`;

function workflowStatus(text, bad = false) {
  const target = $('#workflowStatus');
  if (target) target.innerHTML = workflowMessage(text, bad);
}

function renderLocalWorkspace(route, id, app) {
  localRenderedHash = location.hash;
  localDirtyForms.clear();
  const request = ++localRequest;
  localDetail = localQuote = null;
  if (route === 'inventory' || route === 'admin' && S.user.r === 'admin') {
    app.innerHTML = shell('inventory', vLocalInventory(), 'Tồn kho', '#/enquiries');
    return;
  }
  if (route === 'new') {
    app.innerHTML = shell('new', enquiryEditor(), 'Tạo yêu cầu', '#/enquiries');
    return;
  }
  const detail = route === 'enquiry' && /^[a-f0-9-]{36}$/i.test(id ?? '');
  const header = detail ? 'Yêu cầu của khách' : 'Tổng quan';
  app.innerHTML = shell('list', workflowMessage('Đang tải…'), header, detail ? '#/enquiries' : undefined);
  const query = detail ? localWorkflow.enquiry(id) : localWorkflow.list(localPage);
  query.then(data => {
    if (localRequest !== request || !S.user) return;
    if (detail) localDetail = data;
    $('#main').innerHTML = detail ? localEnquiryView(data) : localEnquiryList(data);
    document.title = (detail ? data.reference : 'Tổng quan') + ' – CableFlow';
  }).catch(error => {
    if (localRequest === request && S.user) {
      $('#main').innerHTML = workflowMessage(error.message, true) + workflowButton('Tải lại', 'reload');
    }
  });
}

function localEnquiryList(rows) {
  const cards = rows.map(row => {
    const items = row.enquiry_items;
    const confirmed = items.filter(workflowActiveDecision).length;
    const ratio = items.length ? confirmed / items.length * 100 : 0;
    return `<a class="ecard" href="#/enquiry/${esc(row.id)}">
      <div class="row" style="justify-content:space-between"><span style="font-size:12.5px;font-weight:600;color:var(--mute)">${esc(row.reference)}</span>${stChip(row.status)}</div>
      <h3>${esc(row.customer_name)}</h3>
      <p class="meta">${ic(CHIC[row.channel] || 'msg',14)}${esc(row.channel)} · ${esc(localDate(row.created_at))}</p>
      <div class="prog" aria-label="Mục cáp đã xác nhận"><span class="pbar"><i style="width:${ratio}%"></i></span><b>${confirmed}/${items.length}</b></div>
      <span class="pill sm pri" style="align-self:flex-start">Mở yêu cầu${ic('next',15)}</span>
    </a>`;
  }).join('');
  return `<div class="ph"><div><h1 class="h1 sf">Yêu cầu của khách</h1></div><a class="pill org" href="#/new">${ic('plus',17)}Tạo yêu cầu</a></div>
    ${rows.length ? `<div class="grid4">${cards}</div>` : '<div class="empty">Chưa có yêu cầu ở trang này.</div>'}
    <div class="row rfoot">${localPage ? workflowButton('Trang trước', 'prev') : ''}
    ${rows.length === 50 ? workflowButton('Trang sau', 'next') : ''}</div>`;
}

function workflowItem(item = {}) {
  return `<div data-workflow-item data-id="${esc(item.id)}" class="two">
    ${workflowField('Yêu cầu cáp', workflowText('original_requirement', item.original_requirement, 'required rows="2"'))}
    ${workflowField('Mã cáp khách yêu cầu', workflowInput('requested_cable_code', item.requested_cable_code))}
    </div>`;
}

function enquiryEditor(data) {
  const items = data ? [...data.enquiry_items].sort((a,b) => a.position-b.position) : [{}];
  return `<section class="card stack" style="padding:24px">
    <h2 class="sf">${data ? 'Thông tin yêu cầu' : 'Tạo yêu cầu mới'}</h2>
    ${data ? '' : '<div id="workflowStatus"></div>'}
    <form class="stack" data-workflow-form="enquiry">
      <div class="two">
        ${workflowField('Tên khách / công ty', workflowInput('customer_name', data?.customer_name, 'required'))}
        ${workflowField('Người liên hệ', workflowInput('contact_name', data?.contact_name))}
      </div>
      ${workflowField('Kênh nhận', `<select class="inp" name="channel">${['Zalo','Email','Điện thoại','Khác'].map(c =>
        `<option ${c === data?.channel ? 'selected' : ''}>${c}</option>`).join('')}</select>`)}
      ${workflowField('Nội dung khách gửi', workflowText('original_message', data?.original_message, 'rows="3"'))}
      <div class="stack" data-workflow-items>${items.map(workflowItem).join('')}</div>
      <div class="row">${workflowButton('Thêm mục cáp', 'add-item')} ${workflowButton(data ? 'Lưu yêu cầu' : 'Tạo yêu cầu')}</div>
    </form>
    </section>`;
}

const workflowActiveDecision = item => item.cable_decisions.find(decision => !decision.reopened_at);

function localEnquiryView(enquiry) {
  const items = [...enquiry.enquiry_items].sort((a,b) => a.position-b.position);
  const messages = [...enquiry.enquiry_replies].sort((a,b) => a.created_at.localeCompare(b.created_at));
  const versions = [...enquiry.quotes].sort((a,b) => b.version-a.version);
  return `<div class="ph"><div><h1 class="h1 sf">${esc(enquiry.reference)}</h1>
    <p>${esc(enquiry.customer_name)}</p></div>${workflowButton('Tải lại', 'reload')}</div>
    <div id="workflowStatus"></div><div class="stack">${enquiryEditor(enquiry)}
    <section class="card stack" style="padding:24px"><h2 class="sf">Tin nhắn</h2>
    ${messages.map(message => `<p><strong>${message.direction === 'inbound' ? 'Khách gửi' : 'Gửi khách'}</strong>
      · ${esc(localDate(message.created_at))}<br>${esc(message.body)}</p>`).join('')}
    <form class="stack" data-workflow-form="reply">
      ${workflowField('Hướng tin nhắn', '<select class="inp" name="direction"><option value="inbound">Khách gửi</option><option value="outbound">Gửi khách</option></select>')}
      ${workflowField('Nội dung', workflowText('body', '', 'required rows="3"'))}
      <div>${workflowButton('Ghi tin nhắn')}</div>
    </form></section>
    <section class="card stack" style="padding:24px"><h2 class="sf">Xác nhận mã cáp</h2>
    ${items.map(item => {
      const decision = workflowActiveDecision(item);
      return `<form class="stack" data-workflow-form="confirm" data-item-id="${esc(item.id)}">
        <p><strong>${esc(item.original_requirement)}</strong>${decision
          ? ' · Đã xác nhận ' + esc(decision.snapshot?.product_code || '') +
            (decision.snapshot?.block_position ? ' · Khối ' + esc(decision.snapshot.block_position) : '') : ''}</p>
        ${decision ? '' : `<div class="two">
          ${workflowField('Mã sản phẩm', workflowInput('code', item.requested_cable_code, 'required'))}
          ${workflowField('Số mét cần kiểm tra', workflowInput('requested', '', 'inputmode="decimal"'))}
          ${workflowField('Ghi chú xác nhận', workflowInput('reason', ''))}
          </div><div class="row">${workflowButton('Kiểm tra tồn', 'stock')} ${workflowButton('Xác nhận thủ công')}</div>`}
        <div data-local-stock></div></form>`;
    }).join('')}</section>
    <section class="card stack" style="padding:24px"><h2 class="sf">Báo giá</h2>
      <div class="row" data-quote-versions>${versions.map(version => `<button class="pill sm soft" type="button"
        data-local-action="open-quote" data-id="${esc(version.id)}">${esc(version.reference)} · v${esc(version.version)} · ${version.status === 'draft' ? 'Nháp' : 'Đã chốt'}</button>`).join('')}
        ${versions.some(version => version.status === 'draft') ? '' : workflowButton('Tạo bản nháp', 'new-quote')}</div>
      <div id="localQuoteEditor"></div>
    </section></div>`;
}

function workflowQuoteLine(line = {}) {
  const options = localDetail.enquiry_items.flatMap(item => {
    const decision = workflowActiveDecision(item);
    if (!decision) return [];
    return [`<option value="${esc(item.id)}" ${line.item_id === item.id ? 'selected' : ''}>
       ${esc(item.original_requirement)} · ${esc(decision.snapshot?.product_code || '')}</option>`];
  }).join('');
  const cell = (label, name, value, attrs = '') =>
    `<td><input class="qin" name="${name}" aria-label="${label}" value="${esc(value)}" ${attrs}></td>`;
  return `<tr data-workflow-line>
     <td><select class="qsel" name="item_id" aria-label="Nguồn dòng"><option value="">Thủ công</option>${options}</select></td>
     ${cell('Mô tả', 'description', line.description, 'required')}
     ${cell('Đơn vị', 'unit', line.unit ?? 'm', 'required')}
     ${cell('Số lượng', 'quantity', line.quantity ?? '1', 'inputmode="decimal" required')}
     ${cell('Giá vốn', 'cost_unit', line.cost_unit, 'inputmode="decimal"')}
     ${cell('Markup (%)', 'markup_percent', line.markup_percent ?? '0', 'inputmode="decimal" required')}
     <td class="num" data-line-unit>—</td><td class="num" data-line-total>—</td>
     <td>${workflowButton('Bỏ dòng', 'remove-quote-line')}</td></tr>`;
}

function storedQuoteMoney(value) {
  return quoteMoney(value?.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, ''));
}

function workflowQuoteEditor(quote) {
  localQuote = quote;
  const target = $('#localQuoteEditor');
  if (quote?.status === 'finalized') {
    target.innerHTML = `<div class="stack">
      <p><strong>${esc(quote.reference)} · v${esc(quote.version)}</strong> · ${storedQuoteMoney(quote.total)}</p>
      <ul>${quote.lines.map(line => `<li>${esc(line.description)} · ${esc(line.quantity)} ${esc(line.unit)} · ${storedQuoteMoney(line.line_total)}</li>`).join('')}</ul>
      <div class="row">${workflowButton('Xuất PDF', 'quote-pdf')} ${workflowButton('Xuất Excel', 'quote-xlsx')}</div></div>`;
    return;
  }
  target.innerHTML = `<form class="stack" data-workflow-form="quote">
    ${workflowField('VAT (%)', workflowInput('vat_percent', quote?.vat_percent ?? '0', 'inputmode="decimal" required'))}
    <div class="twrap"><table class="rtab qtab">
    <thead><tr><th>Nguồn dòng</th><th class="qdesc">Mô tả</th><th>ĐVT</th><th>Số lượng</th>
    <th>Giá vốn</th><th>Markup (%)</th><th>Đơn giá bán</th><th>Thành tiền</th><th></th></tr></thead>
    <tbody data-quote-lines>${(quote?.lines?.length ? quote.lines : [{}]).map(workflowQuoteLine).join('')}</tbody>
    </table></div>
    <div data-quote-warnings></div><dl class="qtot" data-quote-preview></dl>
    <div class="row">${workflowButton('Thêm dòng', 'add-quote-line')}${workflowButton('Lưu bản nháp')}
      <button type="submit" class="pill sm org" name="finalize">Chốt báo giá</button></div></form>`;
  renderQuoteWarnings(target.querySelector('form'));
}

function renderQuoteWarnings(form) {
  const vat = workflowValue(form, 'vat_percent');
  const lines = [...form.querySelectorAll('[data-workflow-line]')].map(row => {
    const line = {
      qty: workflowValue(row, 'quantity'), cost: workflowValue(row, 'cost_unit'),
      margin: workflowValue(row, 'markup_percent'),
    };
    const amounts = quoteCalc({ ...line, vat: '0' });
    row.querySelector('[data-line-unit]').textContent = quoteMoney(amounts?.unit);
    row.querySelector('[data-line-total]').textContent = quoteMoney(amounts?.sub);
    return line;
  });
  const warnings = [];
  if (lines.some(line => !line.cost)) warnings.push('Dòng thiếu giá vốn chỉ có thể lưu bản nháp.');
  if (lines.some(line => /^0+(?:\.0+)?$/.test(line.cost))) warnings.push('Có dòng giá vốn bằng 0.');
  form.querySelector('[data-quote-warnings]').innerHTML = warnings.map(text => workflowMessage(text)).join('');
  const totals = quoteCalc({ vat, lines });
  form.querySelector('[data-quote-preview]').innerHTML =
    `<dt>Cộng</dt><dd>${quoteMoney(totals?.sub)}</dd><dt>VAT</dt><dd>${quoteMoney(totals?.tax)}</dd>
     <dt class="tt">Tổng cộng</dt><dd class="tt">${quoteMoney(totals?.total)}</dd>`;
}

function quoteExportData() {
  const snapshot = localQuote.customer_snapshot ?? {};
  return {
    id: localDetail.reference, cust: snapshot.customer_name ?? localDetail.customer_name,
    contact: snapshot.contact_name ?? '',
    quote: {
      no: localQuote.reference, t: localDate(localQuote.finalized_at),
      by: localQuote.prepared_by ??
        (S.user?.id && S.user.id === localQuote.created_by ? S.user.displayName : ''),
      vat: localQuote.vat_percent,
      lines: localQuote.lines.map(line => ({
        description: line.description, measure: line.unit, qty: line.quantity,
        cost: line.cost_unit, margin: line.markup_percent,
      })),
    },
  };
}

function workflowValue(container, name) {
  return container.querySelector(`[name="${name}"]`).value.trim();
}

async function runLocalAction(operation) {
  if (localBusy || !S.user) return;
  const session = localSession;
  const request = localRequest;
  localBusy = true;
  try {
    await operation(session);
  } catch (error) {
    if (session === localSession && request === localRequest && S.user) workflowStatus(error.message, true);
  } finally {
    if (session === localSession) localBusy = false;
  }
}

const localAction = {
  reload() { if (confirmLocalDiscard()) render(); },
  prev() { localPage = Math.max(0, localPage - 50); render(); },
  next() { localPage += 50; render(); },
  'add-item'(button) {
    localDirtyForms.add(button.form);
    button.form.querySelector('[data-workflow-items]').insertAdjacentHTML('beforeend', workflowItem());
  },
  'new-quote'() {
    if (confirmLocalDiscard(form => form.dataset.workflowForm === 'quote')) workflowQuoteEditor(null);
  },
  'add-quote-line'(button) {
    localDirtyForms.add(button.form);
    button.form.querySelector('[data-quote-lines]').insertAdjacentHTML('beforeend', workflowQuoteLine());
    renderQuoteWarnings(button.form);
  },
  'remove-quote-line'(button) {
    const form = button.form;
    localDirtyForms.add(form);
    button.closest('[data-workflow-line]').remove();
    renderQuoteWarnings(form);
  },
  'open-quote'(button) {
    void runLocalAction(async () => {
      const enquiry = localDetail;
      const quote = await localWorkflow.quote(button.dataset.id);
      if (localDetail === enquiry && confirmLocalDiscard(form => form.dataset.workflowForm === 'quote')) {
        workflowQuoteEditor(quote);
      }
    });
  },
  'quote-pdf'() {
    const session = localSession;
    printQuote(quoteExportData(), () => session === localSession);
  },
  'quote-xlsx'() {
    const session = localSession;
    void exportXlsx(quoteExportData(), () => session === localSession);
  },
  stock(button) {
    void runLocalAction(async () => {
      const form = button.form;
      const code = workflowValue(form,'code');
      const requested = workflowValue(form,'requested');
      if (!code) throw new Error('Nhập mã sản phẩm.');
      if (requested && !/^[0-9]+(?:\.[0-9]+)?$/.test(requested)) throw new Error('Nhập số mét hợp lệ.');
      if (S.user.r === 'staff') {
        const rows = await workflowInventory.privateStockChoices(code);
        if (!form.isConnected || workflowValue(form, 'code') !== code) return;
        const stock = form.querySelector('[data-local-stock]');
        const choice = rows.length ? workflowField('Chọn khối tồn',
          `<select class="inp" name="block_id" required><option value="">Chọn một khối</option>
          ${rows.map((row, index) => `<option value="${esc(row.block_id)}">Khối ${index + 1} · ${privateStockStatus(row)} · ${esc(row.available_m)} m · ${esc(row.updated_date)}</option>`).join('')}</select>`)
          : workflowMessage('Không tìm thấy mã trong snapshot hiện hành.');
        stock.innerHTML = choice;
        stock.dataset.code = code;
        if (requested && rows.length && rows.every(row =>
          workflowInventory.stockWarning(row.available_m, requested) === 'stock_insufficient')) {
          stock.insertAdjacentHTML('beforeend', workflowMessage(
            'Không có khối nào đủ số mét yêu cầu. Vẫn có thể báo giá thủ công.'));
        }
        return;
      }
      const row = await workflowInventory.lookupStock(code);
      const warning = row?.available_m == null ? 'Chưa có dữ liệu tồn kho.'
        : requested && workflowInventory.stockWarning(row.available_m, requested) === 'stock_insufficient'
          ? 'Số lượng vượt tồn kho. Vẫn có thể báo giá thủ công.' : '';
      if (!form.isConnected) return;
      form.querySelector('[data-local-stock]').textContent = row?.available_m == null
        ? warning : `Tồn: ${row.available_m} m${warning ? ' · '+warning : ''}`;
    });
  },
};

document.addEventListener('click', event => {
  const button = event.target.closest('[data-local-action]');
  if (localAuthMode && S.user && button) localAction[button.dataset.localAction]?.(button);
});

document.addEventListener('input', event => {
  const form = event.target.form;
  if (!localAuthMode || !form?.dataset.workflowForm) return;
  if (form.dataset.workflowForm === 'confirm') {
    if (S.user?.r === 'staff' && event.target.name === 'code') {
      form.querySelector('[data-local-stock]').replaceChildren();
    }
    return;
  }
  localDirtyForms.add(form);
  if (form.dataset.workflowForm === 'quote') renderQuoteWarnings(form);
});

document.addEventListener('submit', event => {
  const form = event.target;
  if (!localAuthMode || !S.user || !form.dataset.workflowForm) return;
  event.preventDefault();
  if (!confirmLocalDiscard(candidate => candidate !== form)) return;
  void runLocalAction(async session => {
    const enquiry = localDetail;
    const type = form.dataset.workflowForm;
    if (type === 'enquiry') {
      const header = Object.fromEntries(['customer_name','contact_name','channel','original_message']
        .map(field => [field, workflowValue(form, field)]));
      const items = [...form.querySelectorAll('[data-workflow-item]')].map(row => ({
        ...(row.dataset.id ? {id: row.dataset.id} : {}),
        original_requirement: workflowValue(row,'original_requirement'),
        requested_cable_code: workflowValue(row,'requested_cable_code') || null,
      }));
      if (!enquiry) {
        const id = await localWorkflow.create(header, items);
        if (session === localSession && form.isConnected) {
          localDirtyForms.delete(form);
          location.hash = '#/enquiry/' + id;
        }
        return;
      }
      await localWorkflow.update(enquiry.id, enquiry.revision, header, items);
    } else if (type === 'reply') {
      await localWorkflow.reply(enquiry.id, enquiry.revision,
        workflowValue(form,'direction'), workflowValue(form,'body'));
    } else if (type === 'confirm') {
      const reason = workflowValue(form,'reason') || null;
      const code = workflowValue(form,'code');
      if (S.user.r === 'staff') {
        const stock = form.querySelector('[data-local-stock]');
        const block = stock.querySelector('[name=block_id]')?.value;
        if (stock.dataset.code !== code || !block) {
          throw new Error('Hãy tra tồn và chọn đúng một khối trước khi xác nhận.');
        }
        await localWorkflow.confirmPrivateBlock(enquiry.id, form.dataset.itemId, block, code,
          enquiry.revision, reason);
      } else {
        const product = await workflowInventory.productByCode(code);
        if (session !== localSession || !form.isConnected) return;
        if (!product) throw new Error('Không tìm thấy mã sản phẩm. Có thể thêm dòng báo giá thủ công.');
        await localWorkflow.confirm(enquiry.id, form.dataset.itemId, product.id,
          enquiry.revision, reason);
      }
    } else if (type === 'quote') {
      const lines = [...form.querySelectorAll('[data-workflow-line]')].map(row => {
        const itemId = workflowValue(row,'item_id');
        const item = enquiry.enquiry_items.find(candidate => candidate.id === itemId);
        return {
          source: item ? 'confirmed' : 'manual', item_id: item?.id ?? null,
          decision_id: item ? workflowActiveDecision(item).id : null,
          ...Object.fromEntries(['description','unit','quantity','cost_unit','markup_percent']
            .map(field => [field, workflowValue(row,field) || null])),
        };
      });
      const finalize = event.submitter?.name === 'finalize';
      const id = await localWorkflow.saveQuote(enquiry.id, localQuote,
        workflowValue(form,'vat_percent'), lines, finalize);
      if (session !== localSession || localDetail !== enquiry) return;
      localDirtyForms.clear();
      const savedMessage = finalize ? 'Đã chốt báo giá.' : 'Đã lưu bản nháp.';
      for (const button of document.querySelectorAll('[data-quote-versions] button')) button.disabled = true;
      $('#localQuoteEditor').innerHTML = workflowMessage(savedMessage + ' Đang tải lại…');
      try {
        const [updated, quote] = await Promise.all([localWorkflow.enquiry(enquiry.id), localWorkflow.quote(id)]);
        if (session !== localSession || localDetail !== enquiry) return;
        localDetail = updated;
        $('#main').innerHTML = localEnquiryView(updated);
        workflowQuoteEditor(quote);
        workflowStatus(savedMessage);
      } catch {
        if (session !== localSession || localDetail !== enquiry) return;
        $('#localQuoteEditor').innerHTML = workflowButton('Tải lại', 'reload');
        workflowStatus(savedMessage + ' Chưa tải được dữ liệu mới.', true);
      }
      return;
    }
    if (session === localSession && form.isConnected) render();
  });
});
