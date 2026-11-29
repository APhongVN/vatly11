/**
 * Cấu hình Vitest.
 *
 * `tests/support/supabase-mock.ts` dựng một Supabase giả tối thiểu để chạy
 * integration test cho API routes mà không cần mạng hay project thật.
 */
export type FakeResult = { data?: unknown; error?: unknown; count?: number | null };

type TableConfig = Record<string, FakeResult | FakeResult[]>;

/**
 * Tạo client Supabase giả.
 *
 * Mỗi bảng khai báo trong `tables` là một FakeResult hoặc mảng FakeResult; mảng
 * được trả lần lượt theo từng lần "await" để mô phỏng nhiều bước (đọc trước, ghi
 * sau). Mọi lời gọi được ghi vào `calls` để test khẳng định đúng truy vấn.
 */
export function createSupabaseMock(tables: TableConfig) {
  const calls: Array<{ table: string; method: string; args: unknown[] }> = [];
  const cursors = new Map<string, number>();
  const nextResult = (table: string): FakeResult => {
    const entry = tables[table];
    if (!entry) return { data: null, error: null };
    if (Array.isArray(entry)) {
      const index = cursors.get(table) ?? 0;
      cursors.set(table, index + 1);
      return entry[Math.min(index, entry.length - 1)] ?? { data: null, error: null };
    }
    return entry;
  };

  const makeBuilder = (table: string) => {
    const builder: Record<string, unknown> = {};
    const chain = ["select", "eq", "in", "is", "not", "gte", "order", "limit", "range", "update", "insert", "delete", "upsert"];
    for (const method of chain) {
      builder[method] = (...args: unknown[]) => {
        calls.push({ table, method, args });
        return builder;
      };
    }
    builder.single = () => Promise.resolve(nextResult(table));
    builder.maybeSingle = () => Promise.resolve(nextResult(table));
    builder.then = (resolve: (value: FakeResult) => unknown) => Promise.resolve(nextResult(table)).then(resolve);
    return builder;
  };

  return {
    calls,
    client: {
      from: (table: string) => makeBuilder(table),
      rpc: async (_name: string, _args?: unknown) => ({ data: true, error: null }),
      auth: {
        getUser: async () => ({ data: { user: { id: "teacher-1", email: "giaovien@vatly.com" } }, error: null }),
        updateUser: async () => ({ data: { user: { id: "teacher-1" } }, error: null }),
        signInWithPassword: async () => ({ data: { user: { id: "teacher-1" } }, error: null }),
        signOut: async () => ({ error: null }),
      },
      storage: { from: () => ({ upload: async () => ({ error: null }), download: async () => ({ data: null, error: null }), remove: async () => ({ error: null }) }) },
    },
  };
}
