import { describe, expect, it } from "vitest";
import { pickTodayTasks, todayCompletionPercent } from "../src/lib/student-today.mjs";

describe("pickTodayTasks — Hôm nay cần làm", () => {
  const now = Date.parse("2026-12-30T00:00:00+07:00");
  const activities = [
    { id: 1, title: "Khởi động", deadline: "2027-01-05T00:00:00+07:00", accepting_submissions: true },
    { id: 2, title: "Microteaching", deadline: "2026-12-31T00:00:00+07:00", accepting_submissions: true },
    { id: 3, title: "Giả thuyết", deadline: null, accepting_submissions: true },
    { id: 4, title: "Thí nghiệm ảo", deadline: "2026-12-29T00:00:00+07:00", accepting_submissions: true },
    { id: 5, title: "Đã đóng", deadline: "2026-12-28T00:00:00+07:00", accepting_submissions: false },
  ];

  it("bỏ hoạt động đã đóng nhận bài", () => {
    const tasks = pickTodayTasks(activities, [], now);
    expect(tasks.map((task) => task.activity.id)).not.toContain(5);
  });

  it("xếp việc chưa nộp gần hạn nhất lên đầu, việc không có hạn xuống cuối", () => {
    const tasks = pickTodayTasks(activities, [], now);
    expect(tasks.map((task) => task.activity.id)).toEqual([4, 2, 1]);
  });

  it("việc đã nộp xuống sau việc chưa nộp", () => {
    const tasks = pickTodayTasks(activities, [4], now, 10);
    expect(tasks[0].activity.id).toBe(2);
    expect(tasks.find((task) => task.activity.id === 4)?.done).toBe(true);
    expect(tasks[tasks.length - 1].activity.id).toBe(4);
  });

  it("tôn trọng limit", () => {
    expect(pickTodayTasks(activities, [], now, 2)).toHaveLength(2);
    expect(pickTodayTasks([], [], now)).toEqual([]);
  });

  it("tính % hoàn thành 3 mục đề xuất", () => {
    const tasks = pickTodayTasks(activities, [4, 2], now, 3);
    // Sau khi chốt [4,2]: 3 mục đề xuất là [1,3,4] -> 1/3 đã nộp = 33%
    expect(tasks.map((task) => task.activity.id)).toEqual([1, 3, 4]);
    expect(todayCompletionPercent(tasks)).toBe(33);
    expect(todayCompletionPercent([])).toBe(0);
  });
});
