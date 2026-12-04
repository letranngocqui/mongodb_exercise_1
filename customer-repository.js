const { getDb } = require('./data_source');

const PROJECTION = { _id: 0 };

function customers() {
  return getDb().collection('customers');
}

async function nextId() {
  const counter = await getDb()
    .collection('counters')
    .findOneAndUpdate({ _id: 'customers' }, { $inc: { seq: 1 } }, { returnDocument: 'after' });
  return counter.seq;
}

async function findAll({ limit } = {}) {
  let cursor = customers().find({}, { projection: PROJECTION }).sort({ id: 1 });
  if (limit === undefined) return cursor.toArray();
  if (limit === 0) return [];
  return cursor.limit(limit).toArray();
}

async function findById(id) {
  if (!Number.isInteger(id)) return null;
  return customers().findOne({ id }, { projection: PROJECTION });
}

async function create({ name, email }) {
  const customer = { id: await nextId(), name, email };
  await customers().insertOne({ ...customer });
  return customer;
}

module.exports = { findAll, findById, create };
