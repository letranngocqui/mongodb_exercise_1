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

## 9. Kiến trúc

```text
server.js            connect MongoDB → listen
router.js            so khớp method + path pattern (hỗ trợ /:id/stock, /:id/restore)
middleware.js        log + xác thực JWT
controller.js        đọc query/body, validate, map lỗi → HTTP status
repository.js        truy vấn Mongo (filter, sort, pagination, $inc, xoá mềm)
data_source.js       quản lý kết nối (connect / getDb / close)
utils/               http helpers + validation dùng chung
```

## 10. Lỗi thường gặp

| Lỗi | Cách xử lý |
|---|---|
| `JWT_SECRET_KEY is not set in the .env file` | `.env` chưa đúng thư mục gốc |
| `MONGODB_URI is not set in the .env file` | Thiếu biến trong `.env` |
| `bad auth : authentication failed` | Sai user/password trong URI |
| `IP not whitelisted` | Thêm IP vào Atlas → Network Access |
| `EADDRINUSE :::3000` | Cổng 3000 đang bận |
| `E11000 duplicate key` | Trùng `name` — API trả `409` |
| `Database is not connected` | Chạy `server.js`, không phải file script khác |

## 11. Lưu ý

- `.env`, `node_modules`, `package-lock.json` không commit.
- `database.json` là dữ liệu gốc của bài tập cũ (schema trước khi thêm `cost`/`stock`/`category`), server **không** đọc file này nữa.
- `id` là số tự tăng do collection `counters` cấp; không dùng `ObjectId`.
- `_id` và `cost` không bao giờ trả ra client.
