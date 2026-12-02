require('dotenv').config();
const { MongoClient } = require('mongodb');

async function main() {
  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  const products = client.db(process.env.MONGODB_DB).collection('products');

  // 1) Single-field index: filter + sort theo price
  console.log('1)', await products.createIndex({ price: 1 }, { name: 'idx_price' }));

  // 2) Compound index theo quy tac ESR: Equality (category) -> Sort (price) -> Range (stock)
  console.log('2)', await products.createIndex(
    { category: 1, price: 1, stock: 1 },
    { name: 'idx_category_price_stock' }
  ));

  // 3) Unique index: khong cho trung ten
  console.log('3)', await products.createIndex({ name: 1 }, { unique: true, name: 'uniq_name' }));

  const indexes = await products.indexes();
  console.log('\nIndexes hien co:', indexes.map((i) => i.name).join(', '));

  await client.close();
}

main().catch((err) => {
  console.error('FAIL:', err.message);
  process.exit(1);
});
