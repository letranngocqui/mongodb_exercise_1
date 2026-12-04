const { sendJson } = require('./utils/http');
const reports = require('./report-repository');

// GET /reports/revenue-by-customer
async function revenueByCustomer(req, res) {
  return sendJson(res, 200, await reports.revenueByCustomer());
}

// GET /reports/top-products[?limit=n]
async function topProducts(req, res, { url }) {
  const limitRaw = url.searchParams.get('limit') ?? '5';
  if (!/^\d+$/.test(limitRaw) || Number(limitRaw) < 1) {
    return sendJson(res, 400, { error: 'limit must be an integer >= 1' });
  }

  return sendJson(res, 200, await reports.topProducts(Number(limitRaw)));
}

// GET /reports/revenue-by-month
async function revenueByMonth(req, res) {
  return sendJson(res, 200, await reports.revenueByMonth());
}

module.exports = { revenueByCustomer, topProducts, revenueByMonth };
