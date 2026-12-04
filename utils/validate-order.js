const STATUSES = ['pending', 'paid', 'cancelled'];

// POST /orders
// items chỉ cần productId + qty; name/price do server đọc từ DB (snapshot),
// client có gửi kèm cũng bỏ qua nên không chặn.
function validateOrder(fields) {
  const unknown = Object.keys(fields).filter(
    (key) => key !== 'code' && key !== 'customerId' && key !== 'items'
  );
  if (unknown.length > 0) return `Fields are not allowed: ${unknown.join(',')}`;

  if (typeof fields.code !== 'string' || fields.code.trim() === '') {
    return 'Code must be a non-empty string';
  }

  if (!Number.isInteger(fields.customerId) || fields.customerId < 1) {
    return 'customerId must be an integer >= 1';
  }

  if (!Array.isArray(fields.items) || fields.items.length === 0) {
    return 'Items must be a non-empty array';
  }

  for (const [index, item] of fields.items.entries()) {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      return `items[${index}] must be an object`;
    }
    if (!Number.isInteger(item.productId) || item.productId < 1) {
      return `items[${index}].productId must be an integer >= 1`;
    }
    if (!Number.isInteger(item.qty) || item.qty < 1) {
      return `items[${index}].qty must be an integer >= 1`;
    }
  }

  return null;
}

// PATCH /orders/:id/status
function validateStatus(body) {
  const unknown = Object.keys(body).filter((key) => key !== 'status');
  if (unknown.length > 0) return `Fields are not allowed: ${unknown.join(',')}`;

  if (!STATUSES.includes(body.status)) {
    return 'status must be pending, paid or cancelled';
  }

  return null;
}

module.exports = { validateOrder, validateStatus, STATUSES };
