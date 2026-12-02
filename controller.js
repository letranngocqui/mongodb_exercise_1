const { sendJson, readJsonBody } = require('./utils/http');
const { validateProduct, validatePatch } = require('./utils/validate');
const repo = require('./repository');

function parseId(idParam) {
  return /^\d+$/.test(idParam) ? Number(idParam) : NaN;
}

async function readFields(req) {
  try {
    const body = await readJsonBody(req);
    const { id: _ignored, ...fields } = body;
    return { fields };
  } catch (err) {
    return { error: err.message };
  }
}

// Query param dạng số >= 0: { value } hoặc { error }
function readNonNegativeNumber(params, name) {
  const raw = params.get(name);
  if (raw === null) return { value: undefined };
  if (!/^\d+(\.\d+)?$/.test(raw)) return { error: `${name} must be a number >= 0` };
  return { value: Number(raw) };
}

// Unique index trên name: Mongo trả lỗi E11000
function isDuplicateKey(err) {
  return Boolean(err) && err.code === 11000;
}

// Đọc các filter/sort dùng chung cho list và count
function buildListQuery(params) {
  const minPrice = readNonNegativeNumber(params, 'minPrice');
  if (minPrice.error) return { error: minPrice.error };

  const maxPrice = readNonNegativeNumber(params, 'maxPrice');
  if (maxPrice.error) return { error: maxPrice.error };

  if (minPrice.value !== undefined && maxPrice.value !== undefined && minPrice.value > maxPrice.value) {
    return { error: 'minPrice must be <= maxPrice' };
  }

  const categoryParam = params.get('category');
  const categories = categoryParam
    ? categoryParam.split(',').map((s) => s.trim()).filter(Boolean)
    : undefined;

  return {
    query: {
      minPrice: minPrice.value,
      maxPrice: maxPrice.value,
      categories,
      excludeCategory: params.get('excludeCategory') || undefined,
      inStock: params.get('inStock') === 'true',
      q: params.get('q') || undefined,
      sort: params.get('sort') || undefined,
      order: params.get('order') || undefined,
    },
  };
}

// GET /products — không có page: mảng; có page: { data, page, limit, total, totalPages }
async function getList(req, res, { url }) {
  const params = url.searchParams;

  const built = buildListQuery(params);
  if (built.error) return sendJson(res, 400, { error: built.error });
  const filterQuery = built.query;

  const pageRaw = params.get('page');

  if (pageRaw === null) {
    const limitRaw = params.get('limit');
    if (limitRaw !== null && !/^\d+$/.test(limitRaw)) {
      return sendJson(res, 400, { error: 'limit must be an integer >= 0' });
    }
    const limit = limitRaw === null ? undefined : Number(limitRaw);
    return sendJson(res, 200, await repo.findAll({ ...filterQuery, limit }));
  }

  if (!/^\d+$/.test(pageRaw) || Number(pageRaw) < 1) {
    return sendJson(res, 400, { error: 'page must be an integer >= 1' });
  }

  const limitRaw = params.get('limit') ?? '10';
  if (!/^\d+$/.test(limitRaw) || Number(limitRaw) < 1 || Number(limitRaw) > 100) {
    return sendJson(res, 400, { error: 'limit must be an integer between 1 and 100' });
  }

  const page = Number(pageRaw);
  const limit = Number(limitRaw);
  const skip = (page - 1) * limit;

  const [data, total] = await Promise.all([
    repo.findAll({ ...filterQuery, skip, limit }),
    repo.count(filterQuery),
  ]);

  return sendJson(res, 200, {
    data,
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  });
}

// GET /products/id
async function getOne(req, res, { id }) {
  const product = await repo.findById(parseId(id));
  if (product === null)
    return sendJson(res, 404, { error: 'NOT FOUND' });
  return sendJson(res, 200, product);
}

// POST /products
async function createProduct(req, res) {
  const { fields, error } = await readFields(req);
  if (error)
    return sendJson(res, 400, { error });

  const validationErr = validateProduct(fields);
  if (validationErr)
    return sendJson(res, 400, { validationErr });

  try {
    return sendJson(res, 201, await repo.create(fields));
  } catch (err) {
    if (isDuplicateKey(err))
      return sendJson(res, 409, { message: 'name already exists' });
    throw err;
  }
}

// PUT /products/id
async function replaceProduct(req, res, { id }) {
  const { fields, error } = await readFields(req);
  if (error)
    return sendJson(res, 400, { error });

  const validationErr = validateProduct(fields);
  if (validationErr)
    return sendJson(res, 400, { validationErr });

  try {
    const product = await repo.replace(parseId(id), fields);
    if (product === null)
      return sendJson(res, 404, { error: 'NOT FOUND' });
    return sendJson(res, 200, product);
  } catch (err) {
    if (isDuplicateKey(err))
      return sendJson(res, 409, { message: 'name already exists' });
    throw err;
  }
}

// PATCH /products/id
async function updateProduct(req, res, { id }) {
  const { fields, error } = await readFields(req);
  if (error)
    return sendJson(res, 400, { error });

  const validationErr = validatePatch(fields);
  if (validationErr)
    return sendJson(res, 400, { validationErr });

  try {
    const product = await repo.update(parseId(id), fields);
    if (product === null)
      return sendJson(res, 404, { error: 'NOT FOUND' });
    return sendJson(res, 200, product);
  } catch (err) {
    if (isDuplicateKey(err))
      return sendJson(res, 409, { message: 'name already exists' });
    throw err;
  }
}

// DELETE /products/id — xoá mềm
async function removeProduct(req, res, { id }) {
  const deleted = await repo.remove(parseId(id));
  if (deleted === null)
    return sendJson(res, 404, { error: 'NOT FOUND' });
  return sendJson(res, 200, deleted);
}

// POST /products/id/restore
async function restoreProduct(req, res, { id }) {
  const restored = await repo.restore(parseId(id));
  if (restored === null)
    return sendJson(res, 404, { error: 'NOT FOUND' });
  return sendJson(res, 200, restored);
}

// PATCH /products/id/stock — body: { "change": -3 }
async function updateStock(req, res, { id }) {
  const { fields, error } = await readFields(req);
  if (error)
    return sendJson(res, 400, { error });

  const { change } = fields;
  if (!Number.isInteger(change))
    return sendJson(res, 400, { message: 'change must be an integer' });

  const productId = parseId(id);
  const product = await repo.changeStock(productId, change);

  if (product) return sendJson(res, 200, product);

  // null: không tồn tại, hoặc không đủ hàng để trừ
  const existing = await repo.findById(productId);
  if (existing === null)
    return sendJson(res, 404, { error: 'NOT FOUND' });

  return sendJson(res, 409, { message: 'not enough stock' });
}

module.exports = {
  getList,
  getOne,
  createProduct,
  replaceProduct,
  updateProduct,
  removeProduct,
  restoreProduct,
  updateStock,
};
