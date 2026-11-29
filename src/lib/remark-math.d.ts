/**
 * Bù khai báo kiểu còn thiếu cho `remark-math`.
 *
 * Gói `remark-math@6` khai báo `index.d.ts` trong `files` nhưng bản cài từ npm
 * không kèm tệp đó, khiến `tsc --noEmit` báo TS7016 và toàn bộ pipeline kiểm tra
 * chất lượng dừng lại. Khai báo tối thiểu dưới đây đúng với API thực tế mà dự án
 * dùng (plugin remark cho cú pháp `$...$` và `$$...$$`).
 */
declare module "remark-math" {
  import type { Plugin } from "unified";

  export type RemarkMathOptions = {
    /** Cú pháp `$...$` một dòng. Mặc định bật. */
    singleDollarTextMath?: boolean;
  };

  const remarkMath: Plugin<[RemarkMathOptions?]>;
  export default remarkMath;
}
