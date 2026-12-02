const { getDb } = require('./data_source');

// Không trả _id ra client; cost (giá nhập) là dữ liệu nội bộ, cũng không trả
const PROJECTION = { _id: 0, cost: 0 };

// Chỉ cho sort theo các field này
const SORTABLE = new Set(['id', 'price', 'name', 'stock']);

function products() {
  return getDb().collection('products');
}

// Mọi truy vấn đọc chỉ thấy document chưa bị xoá mềm
function aliveFilter(extra = {}) {
  return { ...extra, deleted: { $ne: true } };
}

// Dùng chung cho findAll và count — filter phải giống nhau, không thì total sai
function buildFilter({ minPrice, maxPrice, categories, excludeCategory, inStock, q }) {
  const filter = {};
  if (minPrice !== undefined || maxPrice !== undefined) {
    filter.price = {};
    if (minPrice !== undefined) filter.price.$gte = minPrice;
    if (maxPrice !== undefined) filter.price.$lte = maxPrice;
  }
  if (categories && categories.length > 0) filter.category = { $in: categories };
  if (excludeCategory) filter.category = { ...(filter.category || {}), $ne: excludeCategory };
  if (inStock === true) filter.stock = { $gt: 0 };
  if (q) filter.name = { $regex: q, $options: 'i' };
  return filter;
}

// Bỏ cost trên object trả về từ create/replace (projection không áp cho insert)
function toClient(doc) {
  if (!doc) return doc;
  const { cost, ...rest } = doc;
  return rest;
}

// GET /products — { filters..., sort, order, skip, limit }
async function findAll(query = {}) {
  const { sort, order, skip, limit } = query;
  const field = SORTABLE.has(sort) ? sort : 'id';
  const direction = order === 'desc' ? -1 : 1;
  let cursor = products()
    .find(aliveFilter(buildFilter(query)), { projection: PROJECTION })
    .sort({ [field]: direction });
  if (skip) cursor = cursor.skip(skip);
  if (limit === undefined) return cursor.toArray();
  if (limit === 0) return [];
  return cursor.limit(limit).toArray();
}

// Tổng số document còn sống khớp filter (để tính totalPages)
async function count(query = {}) {
  return products().countDocuments(aliveFilter(buildFilter(query)));
}

async function findById(id) {
  if (!Number.isInteger(id)) return null;
  return products().findOne({ id, deleted: { $ne: true } }, { projection: PROJECTION });
}

// Bộ đếm id tự tăng, atomic
async function nextId() {
  const counter = await getDb()
    .collection('counters')
    .findOneAndUpdate(
      { _id: 'products' },
      { $inc: { seq: 1 } },
      { returnDocument: 'after' }
    );
  return counter.seq;
}

// POST
async function create(fields) {
  const product = { id: await nextId(), ...fields };
  await products().insertOne({ ...product });
  return toClient(product);
}

// PUT
async function replace(id, fields) {
  if (!Number.isInteger(id)) return null;
  const doc = { id, ...fields };
  const result = await products().replaceOne({ id, deleted: { $ne: true } }, doc);
  if (result.matchedCount === 0) return null;
  return toClient(doc);
}

// PATCH
async function update(id, fields) {
  if (!Number.isInteger(id)) return null;
  const result = await products().findOneAndUpdate(
    { id, deleted: { $ne: true } },
    { $set: fields },
    { returnDocument: 'after', projection: PROJECTION }
  );
  return result ?? null;
}

// DELETE — xoá mềm: đánh dấu, không xoá document
async function remove(id) {
  if (!Number.isInteger(id)) return null;
  const result = await products().findOneAndUpdate(
    { id, deleted: { $ne: true } },
    { $set: { deleted: true, deletedAt: new Date() } },
    { returnDocument: 'after', projection: PROJECTION }
  );
  return result ?? null;
}

// POST /products/:id/restore
async function restore(id) {
  if (!Number.isInteger(id)) return null;
  const result = await products().findOneAndUpdate(
    { id, deleted: true },
    { $unset: { deleted: '', deletedAt: '' } },
    { returnDocument: 'after', projection: PROJECTION }
  );
  return result ?? null;
}

// PATCH /products/:id/stock — $inc atomic, không cho stock xuống âm
async function changeStock(id, change) {
  if (!Number.isInteger(id)) return null;

  const filter = { id, deleted: { $ne: true } };
  if (change < 0) filter.stock = { $gte: -change };

  const result = await products().findOneAndUpdate(
    filter,
    { $inc: { stock: change } },
    { returnDocument: 'after', projection: PROJECTION }
  );
  return result ?? null;
}

module.exports = { findAll, count, findById, create, replace, update, remove, restore, changeStock };
