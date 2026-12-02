require('dotenv').config();
const { MongoClient } = require('mongodb');

// Di xuong qua FETCH / SORT de tim stage that su doc du lieu
function findAccessStage(plan) {
  let node = plan;

  while (node) {
    if (node.stage === 'IXSCAN' || node.stage === 'COLLSCAN') return node.stage;
    node = node.inputStage || node.inputStages?.[0];
  }
  return 'unknown';
}

const QUERIES = [
  {
    label: 'price >= 300, sort price asc',
    run: (col) => col.find({ price: { $gte: 300 }, deleted: { $ne: true } }).sort({ price: 1 }),
  },
  {
    label: 'category = "ao", sort price asc',
    run: (col) => col.find({ category: 'ao', deleted: { $ne: true } }).sort({ price: 1 }),
  },
];

async function main() {
  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  const col = client.db(process.env.MONGODB_DB).collection('products');

  for (const query of QUERIES) {
    const explained = await query.run(col).explain('executionStats');
    const stats = explained.executionStats;

    console.log(`\n${query.label}`);
    console.log('  access stage      :', findAccessStage(explained.queryPlanner.winningPlan));
    console.log('  totalKeysExamined :', stats.totalKeysExamined);
    console.log('  totalDocsExamined :', stats.totalDocsExamined);
    console.log('  nReturned         :', stats.nReturned);
    console.log('  executionTime     :', `${stats.executionTimeMillis} ms`);
  }

  await client.close();
}

main().catch((err) => {
  console.error('FAIL:', err.message);
  process.exit(1);
});
