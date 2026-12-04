require('dotenv').config();
const { MongoClient } = require('mongodb');

const CUSTOMERS = [
  { id: 1, name: 'Nguyễn An', email: 'an@example.com' },
  { id: 2, name: 'Trần Bình', email: 'binh@example.com' },
  { id: 3, name: 'Lê Chi', email: 'chi@example.com' },
  { id: 4, name: 'Phạm Dũng', email: 'dung@example.com' },
];

// name/price chép từ products lúc mua (snapshot) — không đọc lại giá hiện tại khi xem đơn
const ORDERS = [
  {
    id: 1,
    code: 'ORD-001',
    customerId: 1,
    items: [
      { productId: 1, name: 'áo thun', price: 100, qty: 2 },
      { productId: 6, name: 'dép lê', price: 45, qty: 1 },
    ],
    total: 245,
    status: 'paid',
    createdAt: new Date('2026-10-05T03:00:00Z'),
  },
  {
    id: 2,
    code: 'ORD-002',
    customerId: 2,
    items: [{ productId: 3, name: 'giày thể thao', price: 500, qty: 1 }],
    total: 500,
    status: 'paid',
    createdAt: new Date('2026-10-20T08:30:00Z'),
  },
  {
    id: 3,
    code: 'ORD-003',
    customerId: 1,
    items: [
      { productId: 9, name: 'áo khoác', price: 420, qty: 1 },
      { productId: 12, name: 'thắt lưng', price: 120, qty: 1 },
    ],
    total: 540,
    status: 'paid',
    createdAt: new Date('2026-11-02T02:15:00Z'),
  },
  {
    id: 4,
    code: 'ORD-004',
    customerId: 3,
    items: [{ productId: 11, name: 'giày tây', price: 650, qty: 1 }],
    total: 650,
    status: 'pending',
    createdAt: new Date('2026-11-15T09:45:00Z'),
  },
  {
    id: 5,
    code: 'ORD-005',
    customerId: 4,
    items: [{ productId: 8, name: 'ba lô', price: 350, qty: 2 }],
    total: 700,
    status: 'paid',
    createdAt: new Date('2026-11-28T11:00:00Z'),
  },
  {
    id: 6,
    code: 'ORD-006',
    customerId: 2,
    items: [{ productId: 5, name: 'quần short', price: 150, qty: 3 }],
    total: 450,
    status: 'cancelled',
    createdAt: new Date('2026-11-30T15:20:00Z'),
  },
];

async function main() {
  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  const db = client.db(process.env.MONGODB_DB);

  await db.collection('customers').deleteMany({});
  await db.collection('orders').deleteMany({});

  await db.collection('customers').insertMany(CUSTOMERS.map((c) => ({ ...c })));
  await db.collection('orders').insertMany(ORDERS.map((o) => ({ ...o })));

  const counters = db.collection('counters');
  await counters.updateOne({ _id: 'customers' }, { $set: { seq: 4 } }, { upsert: true });
  await counters.updateOne({ _id: 'orders' }, { $set: { seq: 6 } }, { upsert: true });

  console.log('customers:', await db.collection('customers').countDocuments());
  console.log('orders:', await db.collection('orders').countDocuments());
  console.log('counters:', await counters.find({}).toArray());

  await client.close();
}

main().catch((err) => {
  console.error('FAIL:', err.message);
  process.exit(1);
});
