const controller = require('./controller');
const customerController = require('./customer-controller');
const orderController = require('./order-controller');
const reportController = require('./report-controller');
const { sendJson } = require('./utils/http');
const { logRequest, requireAuth } = require('./middleware');

const routes = [
  { method: 'GET', pattern: ['products'], handler: controller.getList },
  { method: 'POST', pattern: ['products'], handler: controller.createProduct, middlewares: [requireAuth] },
  { method: 'GET', pattern: ['products', ':id'], handler: controller.getOne },
  { method: 'PUT', pattern: ['products', ':id'], handler: controller.replaceProduct, middlewares: [requireAuth] },
  { method: 'PATCH', pattern: ['products', ':id'], handler: controller.updateProduct, middlewares: [requireAuth] },
  { method: 'DELETE', pattern: ['products', ':id'], handler: controller.removeProduct, middlewares: [requireAuth] },
  { method: 'PATCH', pattern: ['products', ':id', 'stock'], handler: controller.updateStock, middlewares: [requireAuth] },
  { method: 'POST', pattern: ['products', ':id', 'restore'], handler: controller.restoreProduct, middlewares: [requireAuth] },

  { method: 'GET', pattern: ['customers'], handler: customerController.getList },
  { method: 'POST', pattern: ['customers'], handler: customerController.createCustomer, middlewares: [requireAuth] },
  { method: 'GET', pattern: ['customers', ':id'], handler: customerController.getOne },

  { method: 'GET', pattern: ['orders'], handler: orderController.getList },
  { method: 'POST', pattern: ['orders'], handler: orderController.createOrder, middlewares: [requireAuth] },
  { method: 'GET', pattern: ['orders', ':id'], handler: orderController.getOne },
  { method: 'PATCH', pattern: ['orders', ':id', 'status'], handler: orderController.updateOrderStatus, middlewares: [requireAuth] },

  { method: 'GET', pattern: ['reports', 'revenue-by-customer'], handler: reportController.revenueByCustomer },
  { method: 'GET', pattern: ['reports', 'top-products'], handler: reportController.topProducts },
  { method: 'GET', pattern: ['reports', 'revenue-by-month'], handler: reportController.revenueByMonth },
];

function notFound(res) {
  return sendJson(res, 404, { error: 'not found' });
}

// So khớp path với pattern; ':id' khớp bất kỳ segment nào
function matchPattern(pattern, parts) {
  if (pattern.length !== parts.length) return null;

  const params = {};
  for (let i = 0; i < pattern.length; i += 1) {
    const token = pattern[i];
    if (token.startsWith(':')) {
      params[token.slice(1)] = parts[i];
    } else if (token !== parts[i]) {
      return null;
    }
  }
  return params;
}

async function handleRequest(req, res) {
  try {
    logRequest(req, res);

    const url = new URL(req.url, 'http://localhost');
    const parts = url.pathname.split('/').filter(Boolean);

    for (const route of routes) {
      const params = matchPattern(route.pattern, parts);
      if (!params) continue;
      if (route.method !== req.method) continue;

      for (const middleware of route.middlewares || []) {
        if (!(await middleware(req, res))) return;
      }

      await route.handler(req, res, { url, id: params.id });
      return;
    }

    return notFound(res);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) {
      sendJson(res, 500, { error: 'internal server error' });
    } else {
      res.end();
    }
  }
}

module.exports = { handleRequest };
