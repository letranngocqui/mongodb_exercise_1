const { sendJson, readJsonBody } = require('./utils/http');
const { validateOrder, validateStatus } = require('./utils/validate-order');
const repo = require('./order-repository');
const customerRepo = require('./customer-repository');

function parseId(idParam) {
  return /^\d+$/.test(idParam) ? Number(idParam) : NaN;
}

// GET /orders[?status=paid&customerId=1&limit=n]
async function getList(req, res, { url }) {
  const params = url.searchParams;

  const status = params.get('status') || undefined;
  if (status && !repo.STATUSES.includes(status)) {
    return sendJson(res, 400, { error: 'status must be pending, paid or cancelled' });
  }

  const customerIdRaw = params.get('customerId');
  if (customerIdRaw !== null && !/^\d+$/.test(customerIdRaw)) {
    return sendJson(res, 400, { error: 'customerId must be an integer >= 1' });
  }

  const limitRaw = params.get('limit');
  if (limitRaw !== null && !/^\d+$/.test(limitRaw)) {
    return sendJson(res, 400, { error: 'limit must be an integer >= 0' });
  }

  const orders = await repo.findAll({
    status,
    customerId: customerIdRaw === null ? undefined : Number(customerIdRaw),
    limit: limitRaw === null ? undefined : Number(limitRaw),
  });

  return sendJson(res, 200, orders);
}

// GET /orders/:id
async function getOne(req, res, { id }) {
  const order = await repo.findById(parseId(id));
  if (order === null) return sendJson(res, 404, { error: 'NOT FOUND' });
  return sendJson(res, 200, order);
}

// POST /orders
async function createOrder(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, 400, { error: err.message });
  }

  const { id: _ignored, ...fields } = body;
  const validationErr = validateOrder(fields);
  if (validationErr) return sendJson(res, 400, { validationErr });

  // MongoDB không có khoá ngoại: phải tự kiểm khách tồn tại
  const customer = await customerRepo.findById(fields.customerId);
  if (customer === null) {
    return sendJson(res, 404, { error: 'CUSTOMER_NOT_FOUND', customerId: fields.customerId });
  }

  try {
    const order = await repo.create({
      code: fields.code,
      customerId: fields.customerId,
      items: fields.items,
    });
    return sendJson(res, 201, order);
  } catch (err) {
    if (err && err.code === 11000) {
      return sendJson(res, 409, { error: 'DUPLICATE_CODE', message: 'order code already exists' });
    }
    if (err && err.bizCode === 'PRODUCT_NOT_FOUND') {
      return sendJson(res, 404, { error: 'PRODUCT_NOT_FOUND', productId: err.productId });
    }
    if (err && err.bizCode === 'OUT_OF_STOCK') {
      return sendJson(res, 409, { error: 'OUT_OF_STOCK', productId: err.productId });
    }
    throw err;
  }
}

// PATCH /orders/:id/status — body: { "status": "paid" }
async function updateOrderStatus(req, res, { id }) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, 400, { error: err.message });
  }

  const validationErr = validateStatus(body);
  if (validationErr) return sendJson(res, 400, { validationErr });

  const order = await repo.updateStatus(parseId(id), body.status);
  if (order === null) {
    return sendJson(res, 404, { error: 'NOT FOUND' });
  }

  return sendJson(res, 200, order);
}

module.exports = { getList, getOne, createOrder, updateOrderStatus };
