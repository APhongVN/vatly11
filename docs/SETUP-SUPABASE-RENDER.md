# Làm trên Supabase + Render — từng bước cụ thể

Tài liệu này chỉ gồm thao tác bấm chuột. Không có bước nào xóa dữ liệu học sinh.

---

## PHẦN A — Supabase (database). Làm 1 lần, ~5 phút

### A1. Mở đúng project
1. Vào `https://supabase.com/dashboard`
2. Chọn đúng project của web Vật lí (project **đang** được Render dùng — đối chiếu URL trong Render → Environment → `NEXT_PUBLIC_SUPABASE_URL`).
3. Menu trái → **SQL Editor** → nút **New query**.

### A2. Dán và chạy file SQL đã gộp
Trên máy, mở file:

```text
supabase/sql-editor/full_setup_repeatable.sql
```

File này **an toàn chạy nhiều lần**: mọi `CREATE TABLE` đều có `IF NOT EXISTS`, mọi
`CREATE POLICY` đều có `DROP POLICY IF EXISTS` ngay trước, và **không có lệnh
`DROP TABLE` / `TRUNCATE`** trên bảng dữ liệu học sinh.

Cách dán (Windows PowerShell):

```powershell
Get-Content .\supabase\sql-editor\full_setup_repeatable.sql -Raw | Set-Clipboard
```

Rồi trong trang **SQL Editor** của Supabase: `Ctrl+V` → bấm **Run** (hoặc `Ctrl+Enter`).
Chờ đến khi hiện **Success. No rows returned**.

### A3. Xác nhận đã chạy đúng (dán 3 câu này, bấm Run)

```sql
-- 1) Phải thấy 3 cột mới của nhật ký mật khẩu
SELECT column_name FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'profiles'
  AND column_name IN ('password_changed_at','password_changed_by','password_change_count')
ORDER BY column_name;
-- Mong đợi: 3 dòng

-- 2) Phải thấy unique index chống trùng điểm trò chơi
SELECT indexname FROM pg_indexes
WHERE tablename = 'game_scores' AND indexname = 'idx_game_scores_one_per_student';
-- Mong đợi: 1 dòng

-- 3) Phải thấy đủ 4 policy trên game_scores
SELECT policyname, cmd FROM pg_policies
WHERE tablename = 'game_scores' ORDER BY policyname;
-- Mong đợi: game_scores_student_insert_own / read_own / update_own / teacher_manage
```

Nếu câu 1 trả 0 dòng → phần migration `20261107000100` chưa chạy: mở file
`supabase/sql-editor/apply_new_migrations.sql`, dán và Run.

### A4. Kiểm tra không mất dữ liệu

```sql
SELECT (SELECT count(*) FROM public.students) AS hoc_sinh,
       (SELECT count(*) FROM public.submissions) AS bai_nop,
       (SELECT count(*) FROM public.activities) AS bai_hoc;
```

Ghi lại 3 số này TRƯỚC và SAU khi chạy SQL — phải **giống nhau**.

### A5. Sửa lỗi đăng nhập học sinh (nếu còn)
Migration không đụng mật khẩu. Nếu một em vẫn không đăng nhập được, kiểm tra:

```sql
SELECT s.full_name, s.username, s.is_active, s.auth_user_id,
       u.email AS auth_email, u.email_confirmed_at,
       p.role, p.must_change_password
FROM public.students s
LEFT JOIN auth.users u ON u.id = s.auth_user_id
LEFT JOIN public.profiles p ON p.id = s.auth_user_id
WHERE s.username = 'TEN_DANG_NHAP_CUA_EM';
```

| Kết quả | Nghĩa | Cách sửa |
| --- | --- | --- |
| `auth_user_id` NULL | chưa có tài khoản | Cổng giáo viên → lớp → **Cấp tài khoản** |
| `email_confirmed_at` NULL | chưa xác nhận email | Cổng giáo viên → **Cấp lại mật khẩu** |
| `is_active = false` | hồ sơ đã lưu trữ | Cổng giáo viên → khôi phục hồ sơ |
| `must_change_password = true` | bắt buộc đổi lần đầu | Đăng nhập bằng mật khẩu 6 số → đổi ≥ 12 ký tự |
| tất cả bình thường | sai mật khẩu | **Cấp lại mật khẩu** → dùng đúng 6 số mới hiện ra |

> Đây chính là lỗi đã sửa ở code: trước đây API chặn mật khẩu `< 8` ký tự nên mật
> khẩu 6 số luôn bị từ chối. Code mới cho phép 6–128 ký tự.

---

## PHẦN B — Render (biến môi trường). Làm 1 lần, ~3 phút

### B1. Mở đúng service
Render Dashboard → chọn Web Service của `APhongVN/vatly11` → tab **Environment**.

### B2. Thêm key Gemini
Bấm **Add Environment Variable** và tạo hai biến:

| Key | Value |
| --- | --- |
| `GEMINI_API_KEY` | `<KEY_1_CUA_CO>` |
| `GEMINI_API_KEYS` | `<KEY_2_CUA_CO>,<KEY_3_CUA_CO>` |

Ba key nằm trong tin nhắn chat cô đã gửi — **không lưu vào repo** (GitHub chặn push
khi phát hiện khóa thật, và khóa trong repo công khai coi như đã lộ).

**Cách dán:** `GEMINI_API_KEYS` là **nhiều key trên cùng một dòng**, ngăn bằng **dấu
phẩy**, **không dấu cách**, **không xuống dòng**. Nếu Render thêm dấu nháy, xóa đi.

Muốn thêm key thứ 4, 5 về sau: chỉ nối thêm `,<KEY_MOI>` vào `GEMINI_API_KEYS` rồi
Save & deploy. Không cần sửa code.

### B3. Giữ nguyên 4 biến Supabase đã có
Không sửa: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
`SUPABASE_SECRET_KEY`, `STUDENT_AUTH_EMAIL_DOMAIN`.

### B4. Deploy
Bấm **Save, rebuild, and deploy** (hoặc **Manual Deploy → Deploy latest commit**). Chờ **Live**.

---

## PHẦN C — Kiểm tra sau deploy (theo thứ tự)

### C1. Máy chủ sống + đếm key
Mở: `https://<tên-service>.onrender.com/api/health`

```json
"dependencies": [
  { "name": "supabase", "status": "ok" },
  { "name": "gemini", "status": "configured", "detail": "3/3 key sẵn sàng" }
]
```
- `3/3 key sẵn sàng` → nạp đúng.
- `0/3` hoặc `1/3` → dán lại biến, chú ý dấu phẩy.

### C2. Gọi thử Gemini THẬT (quan trọng nhất)
Mở: `https://<tên-service>.onrender.com/api/health?probe=gemini`

Bước này **chứng minh key dùng được**, không chỉ đếm số key:

| `geminiProbe` | Nghĩa | Việc cần làm |
| --- | --- | --- |
| `ok: true` | Key + model hoạt động | Xong |
| `httpStatus: 429` | Hết hạn mức miễn phí | Tạo key mới, thêm vào `GEMINI_API_KEYS` |
| `httpStatus: 403` | Key sai/bị khóa | Kiểm tra key đã dán đúng |
| `httpStatus: 404` + nhắc `gemini-3.8-flash` | Key **tốt**, sai tên model | Đặt `GEMINI_MODELS=gemini-3.8-flash` |
| `httpStatus: 503` | Google quá tải | Thử lại; code tự đổi key/model |
| `httpStatus: 0` | Không gọi được mạng | Kiểm tra service đã Live |

### C3. Đăng nhập thử
1. `/login` → tab **Học sinh / Sinh viên**
2. Chọn lớp → chọn tên → nhập **mật khẩu 6 số** cô đã cấp
3. Nếu lỗi, thông báo giờ ghi **đúng nguyên nhân** — đối chiếu bảng ở **A5**.

---

## PHẦN D — Nếu probe trả 404 (sai tên model)

Google đã thông báo `gemini-2.5-flash` không còn cho người dùng mới và khuyên dùng
`models/gemini-3.8-flash`. Code hiện thử `gemini-3.8-flash` rồi `gemini-3.6-flash`.
Nếu vẫn 404:

1. Render → Environment → thêm `GEMINI_MODELS` = `gemini-3.8-flash` → Save & deploy → probe lại.
2. Xem model mà **key của cô** được phép dùng, mở trong trình duyệt:
   `https://generativelanguage.googleapis.com/v1beta/models?key=<KEY_CUA_CO>`
3. Chỉ đặt `GEMINI_MODELS` bằng tên có trong danh sách đó (ví dụ `gemini-3.5-flash`).

Không cần sửa code — chỉ đổi biến môi trường.

---

## Thứ tự bắt buộc

```text
A2 (dán full_setup_repeatable.sql → Run)
  → A3 (3 câu kiểm tra phải đúng)
  → B2 (thêm 2 biến key)
  → B4 (deploy)
  → C1 (/api/health → 3/3)
  → C2 (/api/health?probe=gemini → ok:true)
  → C3 (đăng nhập học sinh)
```

