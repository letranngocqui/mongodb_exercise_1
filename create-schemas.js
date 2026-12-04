require('dotenv').config();
const { MongoClient } = require('mongodb');

const CUSTOMERS_SCHEMA = {
  $jsonSchema: {
    bsonType: 'object',
    required: ['id', 'name', 'email'],
    properties: {
      id: { bsonType: 'int', minimum: 1 },
      name: { bsonType: 'string', minLength: 1 },
      email: { bsonType: 'string', pattern: '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$' },
    },
  },
};

const ORDERS_SCHEMA = {
  $jsonSchema: {
    bsonType: 'object',
    required: ['id', 'code', 'customerId', 'items', 'total', 'status', 'createdAt'],
    properties: {
      id: { bsonType: 'int', minimum: 1 },
      code: { bsonType: 'string', minLength: 1 },
      customerId: { bsonType: 'int', minimum: 1 },
      items: {
        bsonType: 'array',
        minItems: 1,
        items: {
          bsonType: 'object',
          required: ['productId', 'name', 'price', 'qty'],
          properties: {
            productId: { bsonType: 'int', minimum: 1 },
            name: { bsonType: 'string', minLength: 1 },
            price: { bsonType: 'number', minimum: 0 },
            qty: { bsonType: 'int', minimum: 1 },
          },
        },
      },
      total: { bsonType: 'number', minimum: 0 },
      status: { bsonType: 'string', enum: ['pending', 'paid', 'cancelled'] },
      createdAt: { bsonType: 'date' },
    },
  },
};

async function ensureCollection(db, name) {
  const exists = await db.listCollections({ name }).hasNext();
  if (!exists) await db.createCollection(name);
}

async function applySchema(db, name, schema) {
  const exists = await db.listCollections({ name }).hasNext();
  if (!exists) {
    await db.createCollection(name, { validator: schema, validationLevel: 'strict', validationAction: 'error' });
    console.log(`${name}: created with validator`);
    return;
  }

  await db.command({
    collMod: name,
    validator: schema,
    validationLevel: 'strict',
    validationAction: 'error',
  });
  console.log(`${name}: validator updated`);
}

async function main() {
  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  const db = client.db(process.env.MONGODB_DB);

  await ensureCollection(db, 'customers');
  await ensureCollection(db, 'orders');

  await applySchema(db, 'customers', CUSTOMERS_SCHEMA);
  await applySchema(db, 'orders', ORDERS_SCHEMA);

  // Rang buoc du lieu: ma don khong duoc trung
  console.log('orders index:', await db.collection('orders').createIndex({ code: 1 }, { unique: true, name: 'uniq_order_code' }));

  // Index phu cho truy van thuong dung
  console.log('orders customerId:', await db.collection('orders').createIndex({ customerId: 1 }, { name: 'idx_order_customer' }));
  console.log('orders status+createdAt:', await db.collection('orders').createIndex({ status: 1, createdAt: -1 }, { name: 'idx_order_status_created' }));

  await client.close();
  console.log('done');
}

main().catch((err) => {
  console.error('FAIL:', err.message);
  process.exit(1);
});
