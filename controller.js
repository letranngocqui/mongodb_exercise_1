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

// GET /products?minPrice=&maxPrice=&category=ao,giay&excludeCategory=&inStock=true&q=&limit=
async function getList(req, res, { url }) {
  const params = url.searchParams;

  if (params.get('limit') !== null && !/^\d+$/.test(params.get('limit'))) {
    return sendJson(res, 400, { error: 'limit must be an integer >= 0' });
  }

  const minPrice = readNonNegativeNumber(params, 'minPrice');
  if (minPrice.error) return sendJson(res, 400, { error: minPrice.error });

  const maxPrice = readNonNegativeNumber(params, 'maxPrice');
  if (maxPrice.error) return sendJson(res, 400, { error: maxPrice.error });

  if (minPrice.value !== undefined && maxPrice.value !== undefined && minPrice.value > maxPrice.value) {
    return sendJson(res, 400, { error: 'minPrice must be <= maxPrice' });
  }

  const categoryParam = params.get('category');
  const categories = categoryParam
    ? categoryParam.split(',').map((s) => s.trim()).filter(Boolean)
    : undefined;

  const items = await repo.findAll({
    minPrice: minPrice.value,
    maxPrice: maxPrice.value,
    categories,
    excludeCategory: params.get('excludeCategory') || undefined,
    inStock: params.get('inStock') === 'true',
    q: params.get('q') || undefined,
    limit: Number(params.get('limit') ?? NaN) || (params.get('limit') === '0' ? 0 : undefined),
  });

  return sendJson(res, 200, items);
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
  return sendJson(res, 201, await repo.create(fields));
}

// PUT /products/id
async function replaceProduct(req, res, { id }) {
  const { fields, error } = await readFields(req);
  if (error)
    return sendJson(res, 400, { error });
  const validationErr = validateProduct(fields);
  if (validationErr)
    return sendJson(res, 400, { validationErr });
  const product = await repo.replace(parseId(id), fields);
  if (product === null)
    return sendJson(res, 404, { error: 'NOT FOUND' });
  return sendJson(res, 200, product);
}

// PATCH /products/id
async function updateProduct(req, res, { id }) {
  const { fields, error } = await readFields(req);
  if (error)
    return sendJson(res, 400, { error });
  const validationErr = validatePatch(fields);
  if (validationErr)
    return sendJson(res, 400, { validationErr });
  const product = await repo.update(parseId(id), fields);
  if (product === null)
    return sendJson(res, 404, { error: 'NOT FOUND' });
  return sendJson(res, 200, product);
}

// DELETE /products/id
async function removeProduct(req, res, { id }) {
  const deleted = await repo.remove(parseId(id));
  if (deleted === null)
    return sendJson(res, 404, { error: 'NOT FOUND' });
  return sendJson(res, 200, deleted);
}

module.exports = { getList, getOne, createProduct, replaceProduct, updateProduct, removeProduct };
