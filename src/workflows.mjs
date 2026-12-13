function result({ data, error }) {
  if (!error) return data;
  const message = {
    '40001': 'Dữ liệu đã đổi trong phiên khác. Tải lại yêu cầu trước khi lưu.',
    '42501': 'Tài khoản không có quyền thực hiện thao tác này.',
    '22023': 'Dữ liệu nhập chưa hợp lệ.',
    'P0002': 'Không tìm thấy mục hoặc khối tồn đã chọn. Tra cứu lại trước khi xác nhận.',
    '23514': 'Dữ liệu chưa đáp ứng điều kiện lưu hoặc chốt.',
  }[error.code] || 'Không thể hoàn thành thao tác với cơ sở dữ liệu.';
  throw new Error(message);
}

export function createWorkflowService(client) {
  async function rpc(name, args) {
    return result(await client.rpc(name, args));
  }
  return {
    async list(from = 0) {
      return result(await client.from('enquiries')
        .select('id,reference,customer_name,contact_name,channel,status,created_at,enquiry_items(id,cable_decisions(reopened_at))')
        .order('created_at', { ascending: false }).order('id').range(from, from + 49));
    },
    async enquiry(id) {
      return result(await client.from('enquiries')
        .select('*,enquiry_items(*,cable_decisions(*)),enquiry_replies(*),quotes(id,reference,version,status,revision)')
        .eq('id', id).single());
    },
    create(enquiry, items) {
      return rpc('cf_create_enquiry', { p_enquiry: enquiry, p_items: items });
    },
    update(id, revision, enquiry, items) {
      return rpc('cf_update_enquiry', {
        p_enquiry_id: id, p_expected_revision: revision, p_enquiry: enquiry, p_items: items,
      });
    },
    reply(id, revision, direction, body) {
      return rpc('cf_add_enquiry_reply', {
        p_enquiry_id: id, p_expected_revision: revision, p_direction: direction, p_body: body,
      });
    },
    confirm(id, itemId, productId, revision, reason) {
      return rpc('cf_confirm_product', {
        p_enquiry_id: id, p_item_id: itemId, p_product_id: productId,
        p_expected_revision: revision, p_reason: reason,
      });
    },
    confirmPrivateBlock(id, itemId, blockId, code, revision, reason) {
      return rpc('cf_confirm_private_stock_block', {
        p_enquiry_id: id, p_item_id: itemId, p_block_id: blockId, p_code: code,
        p_expected_revision: revision, p_reason: reason,
      });
    },
    saveQuote(id, quote, vat, lines, finalize) {
      return rpc('cf_save_quote', {
        p_enquiry_id: id, p_quote_id: quote?.id ?? null, p_expected_revision: quote?.revision ?? null,
        p_vat_percent: vat, p_lines: lines, p_finalize: finalize,
      });
    },
    quote(id) {
      return rpc('cf_quote_detail', { p_quote_id: id });
    },
  };
}
