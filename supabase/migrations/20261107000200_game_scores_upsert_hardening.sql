-- Siết chặt bảng game_scores cho đường ghi "một dòng / một học sinh".
--
-- Vì sao cần: route /api/game-scores giữ kỷ lục tốt nhất bằng cách SELECT rồi
-- UPDATE dòng đã có. Nhưng migration 20261104000300 KHÔNG có ràng buộc UNIQUE
-- theo student_id, và RLS cũng KHÔNG có policy UPDATE cho học sinh. Hệ quả thật:
--  1. Hai request đồng thời (bấm "Kiểm tra" nhanh, hoặc mở 2 tab) đều thấy
--     "chưa có dòng" -> cả hai INSERT -> sinh nhiều dòng cho cùng một em, bảng
--     điểm và báo cáo Excel bị trùng.
--  2. Khi đã có dòng, UPDATE bị RLS từ chối (không policy) -> máy chủ trả 503 và
--     học sinh không lưu được kỷ lục mới.
-- Migration này bổ sung đúng hai thiếu sót đó, an toàn chạy lại nhiều lần.

-- 1) Gộp dòng trùng trước khi tạo ràng buộc UNIQUE (giữ kết quả tốt nhất).
WITH ranked AS (
  SELECT id,
         ROW_NUMBER() OVER (
           PARTITION BY student_id
           ORDER BY score DESC, correct_count DESC, attempt_count ASC, updated_at DESC
         ) AS rn
  FROM public.game_scores
  WHERE student_id IS NOT NULL
)
DELETE FROM public.game_scores AS g
USING ranked
WHERE g.id = ranked.id AND ranked.rn > 1;

-- 2) Ràng buộc UNIQUE để ON CONFLICT luôn xác định được dòng cần cập nhật.
CREATE UNIQUE INDEX IF NOT EXISTS idx_game_scores_one_per_student
  ON public.game_scores (student_id) WHERE student_id IS NOT NULL;

-- 3) Học sinh phải cập nhật được dòng của chính mình (nếu thiếu, upsert thất bại).
DROP POLICY IF EXISTS "game_scores_student_update_own" ON public.game_scores;
CREATE POLICY "game_scores_student_update_own"
  ON public.game_scores FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.students s
    WHERE s.id = game_scores.student_id AND s.auth_user_id = auth.uid()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.students s
    WHERE s.id = game_scores.student_id AND s.auth_user_id = auth.uid()
  ));

-- 4) Chặn dữ liệu vô lý ở tầng dữ liệu (máy chủ đã kiểm tra, đây là lớp thứ hai).
ALTER TABLE public.game_scores DROP CONSTRAINT IF EXISTS game_scores_score_range;
ALTER TABLE public.game_scores
  ADD CONSTRAINT game_scores_score_range CHECK (score >= 0 AND score <= 100);

ALTER TABLE public.game_scores DROP CONSTRAINT IF EXISTS game_scores_correct_within_attempts;
ALTER TABLE public.game_scores
  ADD CONSTRAINT game_scores_correct_within_attempts CHECK (correct_count <= attempt_count);
