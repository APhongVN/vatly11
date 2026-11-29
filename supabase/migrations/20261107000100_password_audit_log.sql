-- Mục 5 (mở rộng): theo dõi nhật ký đổi mật khẩu để máy chủ kiểm tra được.
--
-- Vấn đề trước đây: đổi mật khẩu giáo viên xảy ra ở Supabase Auth, nhưng máy
-- chủ không có dấu vết nào để (a) biết lần đổi gần nhất, (b) buộc các phiên
-- khác đăng nhập lại, (c) hiển thị trạng thái bảo mật cho giáo viên khác dùng
-- chung hệ thống. Ba cột dưới đây lấp khoảng trống đó.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS password_changed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
-- Đếm số lần đổi để phát hiện bất thường và hiển thị lịch sử ngắn gọn.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS password_change_count INTEGER NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.profiles.password_changed_at IS 'Thời điểm máy chủ xác nhận đổi mật khẩu thành công (không do trình duyệt tự khai).';
COMMENT ON COLUMN public.profiles.password_changed_by IS 'Tài khoản thực hiện đổi mật khẩu; dùng để phân biệt tự đổi và quản trị cấp lại.';
COMMENT ON COLUMN public.profiles.password_change_count IS 'Số lần đổi mật khẩu đã xác nhận phía máy chủ.';

-- Bảng nhật ký: một dòng cho mỗi lần đổi, kèm lý do và liên kết phiên.
CREATE TABLE IF NOT EXISTS public.password_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'teacher',
  reason TEXT NOT NULL DEFAULT 'self-service',
  changed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_password_audit_user_created
  ON public.password_audit_log (user_id, created_at DESC);

ALTER TABLE public.password_audit_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.password_audit_log FROM anon, authenticated;
GRANT ALL ON public.password_audit_log TO service_role;

-- Chỉ service_role (route /api/teacher/update-password) ghi nhật ký; người dùng
-- đọc được bản ghi của chính mình để hiển thị trạng thái bảo mật trong cổng.
DROP POLICY IF EXISTS "password_audit_read_own" ON public.password_audit_log;
CREATE POLICY "password_audit_read_own"
  ON public.password_audit_log FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "password_audit_service_manage" ON public.password_audit_log;
CREATE POLICY "password_audit_service_manage"
  ON public.password_audit_log FOR ALL TO service_role
  USING (true) WITH CHECK (true);
