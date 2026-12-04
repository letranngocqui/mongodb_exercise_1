const { sendJson, readJsonBody } = require('./utils/http');
const { validateCustomer } = require('./utils/validate-customer');
const repo = require('./customer-repository');

function parseId(idParam) {
  return /^\d+$/.test(idParam) ? Number(idParam) : NaN;
}

// GET /customers[?limit=n]
async function getList(req, res, { url }) {
  const limitRaw = url.searchParams.get('limit');
  if (limitRaw !== null && !/^\d+$/.test(limitRaw)) {
    return sendJson(res, 400, { error: 'limit must be an integer >= 0' });
  }

  const limit = limitRaw === null ? undefined : Number(limitRaw);
  return sendJson(res, 200, await repo.findAll({ limit }));
}

// GET /customers/:id
async function getOne(req, res, { id }) {
  const customer = await repo.findById(parseId(id));
  if (customer === null) return sendJson(res, 404, { error: 'NOT FOUND' });
  return sendJson(res, 200, customer);
}

// POST /customers
async function createCustomer(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, 400, { error: err.message });
  }

  const { id: _ignored, ...fields } = body;

  const validationErr = validateCustomer(fields);
  if (validationErr) return sendJson(res, 400, { validationErr });

  return sendJson(res, 201, await repo.create(fields));
}

module.exports = { getList, getOne, createCustomer };
