const { getDb, getClient } = require('./data_source');

const PROJECTION = { _id: 0 };
const STATUSES = ['pending', 'paid', 'cancelled'];

function orders() {
  return getDb().collection('orders');
}

function products() {
  return getDb().collection('products');
}

function counters() {
  return getDb().collection('counters');
}

// Lỗi nghiệp vụ: controller đổi thành HTTP status tương ứng
function bizError(bizCode, extra = {}) {
  const err = new Error(bizCode);
  err.bizCode = bizCode;
  Object.assign(err, extra);
  return err;
}

async function findAll({ status, customerId, limit } = {}) {
  const filter = {};
  if (status) filter.status = status;
  if (customerId !== undefined) filter.customerId = customerId;

  let cursor = orders().find(filter, { projection: PROJECTION }).sort({ createdAt: -1, id: -1 });
  if (limit === undefined) return cursor.toArray();
  if (limit === 0) return [];
  return cursor.limit(limit).toArray();
}

async function findById(id) {
  if (!Number.isInteger(id)) return null;
  return orders().findOne({ id }, { projection: PROJECTION });
}

async function nextId() {
  // Cấp id ngoài transaction: transaction abort thì mất 1 id, không ảnh hưởng tính duy nhất
  const counter = await counters().findOneAndUpdate(
    { _id: 'orders' },
    { $inc: { seq: 1 } },
    { returnDocument: 'after' }
  );
  return counter.seq;
}

// Tạo đơn: đọc giá từ DB (snapshot), trừ kho, ghi đơn — trong 1 transaction
async function create({ code, customerId, items }) {
  const id = await nextId();
  const session = getClient().startSession();

  try {
    let created = null;

    await session.withTransaction(async () => {
      created = null;

      // 1. Đọc product để chép name + price ngay lúc mua (client gửi giá thì bỏ qua)
      const lines = [];
      for (const item of items) {
        const product = await products().findOne(
          { id: item.productId, deleted: { $ne: true } },
          { projection: PROJECTION, session }
        );
        if (!product) throw bizError('PRODUCT_NOT_FOUND', { productId: item.productId });

        lines.push({
          productId: product.id,
          name: product.name,
          price: product.price,
          qty: item.qty,
        });
      }

      // 2. Trừ kho atomic từng món; thiếu hàng thì throw để rollback toàn bộ
      for (const line of lines) {
        const result = await products().updateOne(
          { id: line.productId, stock: { $gte: line.qty } },
          { $inc: { stock: -line.qty } },
          { session }
        );
        if (result.modifiedCount !== 1) {
          throw bizError('OUT_OF_STOCK', { productId: line.productId });
        }
      }

      // 3. Ghi đơn
      const total = lines.reduce((sum, line) => sum + line.price * line.qty, 0);
      const doc = {
        id,
        code,
        customerId,
        items: lines,
        total,
        status: 'pending',
        createdAt: new Date(),
      };

      await orders().insertOne({ ...doc }, { session });
      created = doc;
    });

    return created;
  } finally {
    await session.endSession();
  }
}

// Đổi trạng thái; huỷ đơn thì hoàn kho (transaction)
async function updateStatus(id, status) {
  if (!Number.isInteger(id)) return null;

  const order = await orders().findOne({ id });
  if (!order) return null;
  if (order.status === 'cancelled') return null; // đơn đã huỷ thì không đổi nữa

  if (status === 'cancelled') {
    const session = getClient().startSession();
    try {
      let updated = null;

      await session.withTransaction(async () => {
        for (const line of order.items) {
          await products().updateOne(
            { id: line.productId },
            { $inc: { stock: line.qty } },
            { session }
          );
        }

        updated = await orders().findOneAndUpdate(
          { id, status: { $ne: 'cancelled' } },
          { $set: { status: 'cancelled' } },
          { returnDocument: 'after', projection: PROJECTION, session }
        );

        if (!updated) throw bizError('ALREADY_CANCELLED');
      });

      return updated;
    } finally {
      await session.endSession();
    }
  }

  const result = await orders().findOneAndUpdate(
    { id },
    { $set: { status } },
    { returnDocument: 'after', projection: PROJECTION }
  );

  return result ?? null;
}

module.exports = { findAll, findById, create, updateStatus, STATUSES };
