const { getDb } = require('./data_source');
// Không bao giờ trả _id ra client
const PROJECTION = { _id: 0 };

function products() {
  return getDb().collection('products');
}

// GET /products — { minPrice, maxPrice, categories, excludeCategory, inStock, q, limit }
async function findAll(query = {}) {
  const { minPrice, maxPrice, categories, excludeCategory, inStock, q, limit } = query;
  const filter = {};

  // $gte / $lte: phải gộp vào CÙNG một object price.
  // Gán filter.price 2 lần liên tiếp sẽ ghi đè, mất điều kiện đầu.
  if (minPrice !== undefined || maxPrice !== undefined) {
    filter.price = {};
    if (minPrice !== undefined) filter.price.$gte = minPrice;
    if (maxPrice !== undefined) filter.price.$lte = maxPrice;
  }

  // $in: thuộc danh sách category
  if (categories && categories.length > 0) {
    filter.category = { $in: categories };
  }

  // $ne: loại trừ 1 category (gộp được với $in ở trên)
  if (excludeCategory) {
    filter.category = { ...(filter.category || {}), $ne: excludeCategory };
  }

  // $gt: còn hàng
  if (inStock === true) {
    filter.stock = { $gt: 0 };
  }

  if (q) filter.name = { $regex: q, $options: 'i' };

  const cursor = products().find(filter, { projection: PROJECTION }).sort({ id: 1 });

  if (limit === undefined) return cursor.toArray();
  if (limit === 0) return [];
  return cursor.limit(limit).toArray();
}


async function findById(id) {
  if (!Number.isInteger(id)) return null;
  return products().findOne({ id }, { projection: PROJECTION });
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
  await products().insertOne({ ...product });   // spread: insertOne gắn _id vào object gốc
  return product;
}

// PUT
async function replace(id, fields) {
  if (!Number.isInteger(id)) return null;
  const doc = { id, ...fields };                // thay toàn bộ, bỏ field cũ
  const result = await products().replaceOne({ id }, doc);
  if (result.matchedCount === 0) return null;
  return doc;
}

// PATCH
async function update(id, fields) {
  if (!Number.isInteger(id)) return null;
  const result = await products().findOneAndUpdate(
    { id },
    { $set: fields },                           // chỉ sửa field được gửi lên
    { returnDocument: 'after', projection: PROJECTION }
  );
  return result ?? null;
}

// DELETE
async function remove(id) {
  if (!Number.isInteger(id)) return null;
  const result = await products().findOneAndDelete({ id }, { projection: PROJECTION });
  return result ?? null;
}
module.exports = { findAll, findById, create, replace, update, remove };
