# n_layer — API CRUD sản phẩm (Node.js + MongoDB)

API CRUD sản phẩm bằng Node.js thuần (không Express), dữ liệu lưu trong MongoDB (Atlas hoặc local).

## 1. Cần cài

- **Node.js 18+**
- **MongoDB**: Atlas (M0 free) hoặc MongoDB Community chạy local
- **MongoDB Compass** (tuỳ chọn, để xem dữ liệu)

```bash
node -v
npm -v
```

## 2. Cấu hình `.env`

Tạo `.env` ở thư mục gốc:

```env
JWT_SECRET_KEY=<chuỗi bí mật bất kỳ>
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/
MONGODB_DB=mongodb_ex_1
```

`MONGODB_DB` phải khai báo riêng: URI không có tên database thì driver ghi vào `test`.
Nếu password chứa ký tự đặc biệt (`@ : / ? # [ ] %`) thì phải URL-encode.

## 3. Cài thư viện

```bash
npm install
```

Ba thư viện: `dotenv`, `jsonwebtoken`, `mongodb`.

## 4. Chuẩn bị dữ liệu

Trong Compass, trên database `mongodb_ex_1`:

1. Collection `products` — **Import data** → chọn `products_v2.json` → **Import** (15 document)
2. Collection `counters` — insert 1 document:

```json
{ "_id": "products", "seq": 15 }
```

`seq` là **id đã cấp cuối cùng** (không phải id tiếp theo): POST kế tiếp nhận `seq + 1 = 16`.

### Đơn hàng (Day 34)

```bash
node create-schemas.js   # $jsonSchema cho customers + orders, unique index orders.code
node seed-day34.js       # 4 khách + 6 đơn mẫu (3 paid, 1 pending, 2 cancelled)
```

`create-schemas.js` tạo:

- validator `$jsonSchema` cho `customers` và `orders` (`validationAction: 'error'`)
- unique index `uniq_order_code` trên `orders.code`
- index `idx_order_customer`, `idx_order_status_created`

`seed-day34.js` đặt `counters` cho `customers` = 4 và `orders` = 6.

## 5. Tạo index

```bash
node create-indexes.js
```

Ba index:

| Index | Kiểu | Dùng cho |
|---|---|---|
| `idx_price` | đơn | lọc + sort theo `price` |
| `idx_category_price_stock` | compound (ESR) | lọc `category`, sort `price`, lọc `stock` |
| `uniq_name` | unique | không cho trùng tên sản phẩm |

Kiểm chứng hiệu năng trước/sau khi có index:

```bash
node explain.js
```

Trước index: `COLLSCAN`, `totalDocsExamined = 15`. Sau index: `IXSCAN`, `totalDocsExamined = 6` (query `price >= 300`).

## 6. Chạy server

```bash
npm start
```

```text
Connected to MongoDB: mongodb_ex_1
Server listening on http://localhost:3000
```

## 7. API

| Method | Endpoint | Auth |
|---|---|---|
| GET | `/products` | Không |
| GET | `/products/:id` | Không |
| POST | `/products` | Bearer |
| PUT | `/products/:id` | Bearer |
| PATCH | `/products/:id` | Bearer |
| PATCH | `/products/:id/stock` | Bearer |
| DELETE | `/products/:id` | Bearer (xoá mềm) |
| POST | `/products/:id/restore` | Bearer |

Product hợp lệ:

```json
{ "name": "Keyboard", "price": 49.99, "cost": 30, "stock": 10, "category": "phu-kien" }
```

- `name`: string không rỗng, **duy nhất** (trùng → `409`)
- `price`, `cost`: number >= 0
- `stock`: số nguyên >= 0
- `category`: string không rỗng
- `id` do server tự cấp qua collection `counters`
- `cost` là dữ liệu nội bộ, **không bao giờ trả về client**

### Lọc, sắp xếp, phân trang — `GET /products`

| Param | Ý nghĩa |
|---|---|
| `minPrice`, `maxPrice` | khoảng giá (`$gte` / `$lte`) |
| `category=ao,giay` | thuộc danh sách (`$in`) |
| `excludeCategory=giay` | loại trừ (`$ne`) |
| `inStock=true` | chỉ còn hàng (`stock > 0`) |
| `q=...` | tìm trong tên, không phân biệt hoa thường |
| `sort=price\|name\|stock\|id`, `order=asc\|desc` | sắp xếp |
| `limit=n` | giới hạn số document |
| `page=n&limit=m` | phân trang |

Không có `page` → trả **mảng**. Có `page` → trả object:

```json
{ "data": [], "page": 1, "limit": 5, "total": 15, "totalPages": 3 }
```

`limit` khi phân trang phải trong khoảng 1–100.

### Cập nhật kho — `PATCH /products/:id/stock`

```json
{ "change": -3 }
```

Dùng `$inc` (atomic), không đọc-rồi-ghi. Trừ quá số lượng → `409 {"message":"not enough stock"}`. `change` không phải số nguyên → `400`.

### Xoá mềm — `DELETE /products/:id`

Không xoá document, chỉ set `deleted: true` + `deletedAt`. Mọi truy vấn đọc tự động lọc `deleted: { $ne: true }`.
Phục hồi: `POST /products/:id/restore`.

### Khách hàng — `/customers`

| Method | Endpoint | Auth |
|---|---|---|
| GET | `/customers` | Không |
| GET | `/customers/:id` | Không |
| POST | `/customers` | Bearer |

```json
{ "name": "Nguyễn An", "email": "an@example.com" }
```

### Đơn hàng — `/orders`

| Method | Endpoint | Auth |
|---|---|---|
| GET | `/orders?status=paid&customerId=1&limit=n` | Không |
| GET | `/orders/:id` | Không |
| POST | `/orders` | Bearer |
| PATCH | `/orders/:id/status` | Bearer |

Tạo đơn — chỉ gửi `code`, `customerId`, `items[].productId`, `items[].qty`:

```json
{ "code": "ORD-007", "customerId": 1, "items": [{ "productId": 2, "qty": 2 }] }
```

Server tự đọc `name` + `price` từ `products` để **snapshot** vào `items`. Client gửi kèm `price` cũng bị bỏ qua — giá luôn lấy từ DB.

Lỗi:

| Tình huống | Status | Body |
|---|---|---|
| `customerId` không tồn tại | 404 | `CUSTOMER_NOT_FOUND` |
| `productId` không tồn tại | 404 | `PRODUCT_NOT_FOUND` |
| Không đủ `stock` | 409 | `OUT_OF_STOCK` + `productId` |
| Trùng `code` (E11000) | 409 | `DUPLICATE_CODE` |
| Sai kiểu / thiếu field | 400 | `validationErr` |

Đổi trạng thái:

```json
{ "status": "paid" }
```

`status` chỉ nhận `pending`, `paid`, `cancelled`. Đơn đã `cancelled` không đổi được nữa.

### Báo cáo aggregate — `/reports`

| Endpoint | Pipeline |
|---|---|
| GET `/reports/revenue-by-customer` | `$match paid` → `$group` theo `customerId` → `$sort` → `$lookup customers` → `$project` |
| GET `/reports/top-products?limit=5` | `$match paid` → `$unwind items` → `$group` theo `productId` → `$sort` → `$limit` → `$project` |
| GET `/reports/revenue-by-month` | `$match paid` → `$group` theo `$dateToString('%Y-%m')` → `$sort` → `$project` |

Tất cả chỉ tính đơn `paid`. Tính trong DB nên chỉ trả về vài dòng kết quả thay vì kéo toàn bộ đơn về Node.

## 8. Test nhanh

```bash
curl http://localhost:3000/products
curl "http://localhost:3000/products?page=1&limit=5"
curl "http://localhost:3000/products?minPrice=300&sort=price&order=desc"
curl "http://localhost:3000/products?category=ao,giay&inStock=true"
```

API ghi cần JWT:

```bash
node -e "require('dotenv').config(); console.log(require('jsonwebtoken').sign({sub:'tester'}, process.env.JWT_SECRET_KEY, {expiresIn:'1h'}))"
```

Gửi kèm header `Authorization: Bearer <token>`.

> Query có tiếng Việt phải percent-encode. Với curl dùng
> `curl -G --data-urlencode "q=giày" http://localhost:3000/products`.

## 9. Thiết kế dữ liệu đơn hàng

**Ba collection:** `products`, `customers`, `orders`.

**Nhúng hay tách** — theo câu app hay hỏi:

- `items` **nhúng** vào `orders`: các món luôn đọc cùng đơn, một đơn chỉ vài món.
- `customers` **tách** riêng, `orders` chỉ giữ `customerId`: một khách có nhiều đơn, sửa email chỉ sửa một chỗ.
- Review sản phẩm nên tách collection: mảng review trong product phình mãi, document tối đa 16MB.

**Snapshot giá:** mỗi item chép `name` + `price` tại lúc mua. Giá lấy từ DB, client gửi kèm cũng bỏ qua. Nhờ vậy đổi giá hôm nay không làm sai hoá đơn cũ.

**Không có khoá ngoại:** `customerId` trỏ tới khách không tồn tại vẫn được MongoDB nhận, nên server phải kiểm khách trước khi tạo đơn (404 nếu không thấy).

**Đúng kiểu dữ liệu:** `createdAt` là `Date` (không phải chuỗi `%d/%m/%Y`), tiền là số nguyên. Sai kiểu thì Mongo không báo lỗi nhưng lọc theo khoảng và sort sẽ sai — vì vậy có `$jsonSchema`:

| Ràng buộc | Ý nghĩa |
|---|---|
| `required` | field bắt buộc |
| `properties` + `bsonType` | nếu có field thì phải đúng kiểu (`int`, `number`, `date`, `objectId`) |
| `enum` | `status` chỉ `pending`/`paid`/`cancelled` |
| `validationAction: 'error'` | ghi sai → `Document failed validation` |

Schema là lớp chặn cuối cho mọi đường ghi không qua server (Compass, script). Server vẫn kiểm body trước để trả 400 dễ hiểu.

**Mã đơn không trùng:** unique index trên `orders.code`. Khách bấm "Đặt hàng" 2 lần → request thứ hai bị `E11000 duplicate key` → API trả 409, kho không bị trừ 2 lần.

**Transaction:** tạo đơn là 3 lần ghi (đọc giá, trừ kho từng món, ghi đơn). Nếu sập giữa lúc trừ món 1 và món 2 thì không có transaction sẽ mất hàng mà không có đơn. `session.withTransaction` bảo đảm xong hết hoặc không gì thay đổi. Huỷ đơn cũng dùng transaction để hoàn kho.

## 10. Kiến trúc

```text
server.js                connect MongoDB → listen
router.js                so khớp method + path pattern (/:id/stock, /:id/restore, /orders/:id/status)
middleware.js            log + xác thực JWT
controller.js            sản phẩm: query/body, validate, map lỗi → HTTP status
customer-controller.js   khách hàng
order-controller.js      đơn hàng (kiểm khách, map lỗi transaction → 404/409)
report-controller.js     báo cáo
repository.js            products: filter, sort, pagination, $inc, xoá mềm
customer-repository.js   customers
order-repository.js      orders: transaction tạo đơn / huỷ đơn
report-repository.js     aggregate pipelines
data_source.js           kết nối (connect / getDb / getClient / close)
utils/                   http helpers + validate sản phẩm / khách / đơn
```

## 11. Lỗi thường gặp

| Lỗi | Cách xử lý |
|---|---|
| `JWT_SECRET_KEY is not set in the .env file` | `.env` chưa đúng thư mục gốc |
| `MONGODB_URI is not set in the .env file` | Thiếu biến trong `.env` |
| `bad auth : authentication failed` | Sai user/password trong URI |
| `IP not whitelisted` | Thêm IP vào Atlas → Network Access |
| `EADDRINUSE :::3000` | Cổng 3000 đang bận |
| `E11000 duplicate key` | Trùng `name` (products) hoặc `code` (orders) — API trả `409` |
| `Document failed validation` | Ghi sai `$jsonSchema` — xem lại kiểu field (`int`/`number`/`date`/`enum`) |
| `Transaction numbers are only allowed on a replica set` | MongoDB local đang chạy standalone; dùng Atlas hoặc bật replica set |
| `Database is not connected` | Chạy `server.js`, không phải file script khác |

## 12. Lưu ý

- `.env`, `node_modules`, `package-lock.json` không commit.
- `database.json` là dữ liệu gốc của bài tập cũ (schema trước khi thêm `cost`/`stock`/`category`), server **không** đọc file này nữa.
- `id` là số tự tăng do collection `counters` cấp; không dùng `ObjectId`.
- `_id` và `cost` không bao giờ trả ra client.
- Transaction (tạo đơn, huỷ đơn) cần MongoDB chạy dạng **replica set** — Atlas có sẵn, MongoDB cài local mặc định là standalone nên sẽ báo lỗi.
- Đơn đã `cancelled` thì không đổi trạng thái được nữa; huỷ đơn tự hoàn kho trong cùng transaction.
