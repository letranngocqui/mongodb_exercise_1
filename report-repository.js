const { getDb } = require('./data_source');

function orders() {
  return getDb().collection('orders');
}

// Doanh thu từng khách, chỉ tính đơn paid
// $match -> $group -> $sort -> $lookup -> $project
async function revenueByCustomer() {
  return orders()
    .aggregate([
      { $match: { status: 'paid' } },
      {
        $group: {
          _id: '$customerId',
          revenue: { $sum: '$total' },
          orderCount: { $sum: 1 },
        },
      },
      { $sort: { revenue: -1 } },
      {
        $lookup: {
          from: 'customers',
          localField: '_id',
          foreignField: 'id',
          as: 'customer',
        },
      },
      {
        $project: {
          _id: 0,
          customerId: '$_id',
          revenue: 1,
          orderCount: 1,
          customerName: { $first: '$customer.name' },
          email: { $first: '$customer.email' },
        },
      },
    ])
    .toArray();
}

// Sản phẩm bán chạy: $unwind items -> $group theo productId
async function topProducts(limit = 5) {
  return orders()
    .aggregate([
      { $match: { status: 'paid' } },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.productId',
          name: { $first: '$items.name' },
          quantity: { $sum: '$items.qty' },
          revenue: { $sum: { $multiply: ['$items.price', '$items.qty'] } },
        },
      },
      { $sort: { revenue: -1 } },
      { $limit: limit },
      { $project: { _id: 0, productId: '$_id', name: 1, quantity: 1, revenue: 1 } },
    ])
    .toArray();
}

// Doanh thu theo tháng: $group theo $dateToString(%Y-%m)
async function revenueByMonth() {
  return orders()
    .aggregate([
      { $match: { status: 'paid' } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
          revenue: { $sum: '$total' },
          orderCount: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, month: '$_id', revenue: 1, orderCount: 1 } },
    ])
    .toArray();
}

module.exports = { revenueByCustomer, topProducts, revenueByMonth };
