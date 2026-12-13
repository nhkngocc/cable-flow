const fields = ['product_code', 'product_name', 'stock_quantity'];
const decimalPattern = /^[0-9]+(?:\.[0-9]+)?$/;

function csvRecords(text, delimiter) {
  const records = [];
  let record = [];
  let value = '';
  let state = 'start';
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (state === 'quoted') {
      if (char !== '"') value += char;
      else if (text[i + 1] === '"') {
        value += '"';
        i++;
      } else state = 'closed';
    } else if (char === delimiter || char === '\n' || char === '\r') {
      record.push(value);
      value = '';
      state = 'start';
      if (char !== delimiter) {
        records.push(record);
        record = [];
        if (char === '\r' && text[i + 1] === '\n') i++;
      }
    } else if (char === '"' && state === 'start') {
      state = 'quoted';
    } else {
      if (char === '"' || state === 'closed') throw new Error('Invalid CSV quoting.');
      value += char;
      state = 'plain';
    }
  }
  if (state === 'quoted') throw new Error('Unclosed CSV field.');
  if (record.length || state !== 'start') records.push([...record, value]);
  return records;
}

export function parseInventoryCsv(text, { delimiter = ',', headers = fields, decimalMark = '.' } = {}) {
  if (![',', ';', '\t'].includes(delimiter) || !['.', ','].includes(decimalMark)
      || headers.length !== fields.length || new Set(headers).size !== fields.length) {
    throw new Error('Invalid CSV settings.');
  }
  const [header, ...rows] = csvRecords(text.replace(/^\uFEFF/, ''), delimiter);
  const indexes = header && headers.map(label => header.indexOf(label));
  if (!indexes || header.length !== fields.length || indexes.includes(-1) || rows.length === 0) {
    throw new Error('Expected three mapped columns and at least one inventory row.');
  }
  const codes = new Set();
  return rows.map((record, index) => {
    const rowNumber = index + 2;
    if (record.length !== fields.length) throw new Error(`Invalid record width at record ${rowNumber}.`);
    const [code, name, quantity] = indexes.map(i => record[i]);
    if (!code || code !== code.trim() || !name.trim() || /[\x00-\x1f\x7f]/.test(code)) {
      throw new Error(`Invalid product fields at record ${rowNumber}.`);
    }
    if (codes.has(code)) throw new Error(`Duplicate product code at record ${rowNumber}.`);
    const amount = decimalMark === ',' && !quantity.includes('.')
      ? quantity.replace(',', '.') : quantity;
    if ((decimalMark === ',' && quantity.includes('.')) || !decimalPattern.test(amount)) {
      throw new Error(`Invalid stock quantity at record ${rowNumber}.`);
    }
    codes.add(code);
    return { product_code: code, product_name: name.trim(), stock_quantity: amount };
  });
}

export function inventoryWarning(available, requested) {
  if (available === null || available === undefined) return 'stock_missing';
  if (!decimalPattern.test(available) || !decimalPattern.test(requested)) {
    throw new Error('Stock comparison requires nonnegative decimal quantities.');
  }
  const [actual, needed] = [String(available), String(requested)].map(value => value.split('.'));
  const scale = Math.max(actual[1]?.length ?? 0, needed[1]?.length ?? 0);
  const scaled = ([whole, fraction = '']) => BigInt(whole + fraction.padEnd(scale, '0'));
  return scaled(actual) < scaled(needed) ? 'stock_insufficient' : null;
}

function inventoryResult({ data, error }, operation) {
  if (error) throw new Error(operation);
  return data;
}

export function createInventoryService(client) {
  async function reviewRequest(action, body, contentType) {
    const { data, error } = await client.auth.getSession();
    const token = data.session?.access_token;
    if (error || !token) throw new Error('Phiên đã hết hạn. Vui lòng đăng nhập lại.');
    const response = await fetch('/api/master-stock/' + action, {
      method: 'POST', body, cache: 'no-store', redirect: 'error',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': contentType },
    }).catch(() => null);
    const result = await response?.json().catch(() => null);
    if (response?.ok && result) return result;
    const messages = {
      preview_missing_or_changed: 'Bản xem trước đã hết hạn hoặc đã thay đổi. Hãy chọn lại tệp.',
      unexpected_stock_headers: 'Tiêu đề cột tồn kho trong Excel không hợp lệ.',
      invalid_body_size: 'Tệp Excel phải có dữ liệu và không quá 25 MiB.',
      unreadable_request: 'Không đọc được tệp Excel.',
      active_admin_required: 'Chỉ Admin đang hoạt động được thực hiện thao tác này.',
      activation_unverified_private_file_retained: 'Chưa xác minh được kết quả kích hoạt. Hãy thử xác nhận lại.',
    };
    throw new Error(messages[result?.error] || 'Không thể xử lý Excel qua backend cục bộ.');
  }

  return {
    previewMasterStock: file => reviewRequest('preview', file, 'application/octet-stream'),
    confirmMasterStock: sha256 => reviewRequest('confirm', JSON.stringify({ sha256 }), 'application/json'),
    stockWarning: inventoryWarning,
    async importSnapshot(filename, csv, options) {
      const rows = parseInventoryCsv(csv, options);
      const response = await client.rpc('activate_inventory_snapshot', {
        p_filename: filename,
        p_rows: rows,
      });
      return inventoryResult(response, 'Inventory snapshot was not activated.');
    },
    async privateStockChoices(productCode) {
      const response = await client.rpc('list_private_stock_choices', { p_code: productCode });
      return inventoryResult(response, 'Không thể tải danh sách khối để xác nhận.');
    },
    async lookupPrivateStock(productCode) {
      const response = await client.rpc('lookup_private_master_stock', { p_code: productCode });
      return inventoryResult(response, 'Không thể tra cứu snapshot tồn kho.');
    },
    async lookupStock(productCode) {
      const response = await client.rpc('lookup_inventory_stock', { p_product_code: productCode });
      const rows = inventoryResult(response, 'Inventory stock could not be read.');
      return rows[0] ?? null;
    },
    async productByCode(code) {
      const response = await client.from('inventory_products')
        .select('id,product_code,product_name').eq('product_code', code).maybeSingle();
      return inventoryResult(response, 'Không đọc được mã sản phẩm.');
    },
    async activeSnapshot() {
      const result = await client.from('stock_imports')
        .select('id,filename,activated_at,row_count').eq('status', 'active').maybeSingle();
      return inventoryResult(result, 'Không đọc được snapshot hiện hành.');
    },
    async searchProducts(term, limit = 20) {
      const needle = term.trim();
      if (!needle || needle.length > 256) return [];
      const active = await this.activeSnapshot();
      // PostgREST's ilike treats * as an alias for %. Use exact lookup for
      // that literal rather than broadening a user's search.
      const pattern = '%' + needle.replace(/[\\%_]/g, '\\$&') + '%';
      const matches = async field => {
        let query = client.from('inventory_products')
          .select(active ? 'id,product_code,product_name,stock_levels(available_m::text)' :
            'id,product_code,product_name');
        if (active) query = query.eq('stock_levels.import_id', active.id);
        query = needle.includes('*') ? query.eq(field, needle) : query.ilike(field, pattern);
        return inventoryResult(await query.order('product_code').limit(limit), 'Không tìm được sản phẩm.');
      };
      const results = (await Promise.all([matches('product_code'), matches('product_name')])).flat();
      return Array.from(new Map(results.map(row => [row.id, row])).values()).slice(0, limit)
        .map(row => ({
          id: row.id, product_code: row.product_code, product_name: row.product_name,
          available_m: row.stock_levels?.[0]?.available_m ?? null,
        }));
    },
    async history(from = 0, to = 49) {
      const response = await client.from('stock_imports')
        .select('id,filename,status,row_count,created_at,created_by,activated_at,activated_by')
        .order('created_at', { ascending: false }).order('id').range(from, to);
      return inventoryResult(response, 'Inventory history could not be read.');
    },
    async snapshotRows(importId, from = 0, to = 49) {
      const response = await client.from('stock_levels')
        .select('product_id,product_name,available_m::text,inventory_products!inner(product_code)')
        .eq('import_id', importId).order('product_id').range(from, to);
      return inventoryResult(response, 'Inventory snapshot rows could not be read.');
    },
  };
}
