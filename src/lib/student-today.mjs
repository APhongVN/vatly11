/**
 * Logic thuần cho khối "Hôm nay cần làm" (ưu tiên #4).
 * Tách khỏi React component để kiểm thử tự động:
 *  - bỏ qua hoạt động đã đóng nhận bài (accepting_submissions === false)
 *  - ưu tiên: chưa nộp > đã nộp; trong nhóm chưa nộp gần hạn nhất lên đầu
 *  - lấy tối đa `limit` mục (mặc định 3)
 */
export function pickTodayTasks(activities, submittedIds, now, limit = 3) {
  const done = submittedIds instanceof Set ? submittedIds : new Set(submittedIds || []);
  const timeOf = (deadline) => {
    if (!deadline) return Number.POSITIVE_INFINITY;
    const value = new Date(deadline).getTime();
    return Number.isFinite(value) ? value : Number.POSITIVE_INFINITY;
  };
  return (activities || [])
    .filter((activity) => activity && activity.accepting_submissions !== false)
    .map((activity) => ({
      activity,
      done: done.has(activity.id),
      deadlineTime: timeOf(activity.deadline),
    }))
    .sort((left, right) => {
      if (left.done !== right.done) return left.done ? 1 : -1;
      return left.deadlineTime - right.deadlineTime;
    })
    .slice(0, limit);
}

/** Mã % (0–100) cho thanh tiến độ 3 mục đề xuất: hoàn thành bao nhiêu mục. */
export function todayCompletionPercent(tasks) {
  if (!tasks || tasks.length === 0) return 0;
  const completed = tasks.filter((task) => task.done).length;
  return Math.round((completed / tasks.length) * 100);
}
