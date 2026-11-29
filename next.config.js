/**
 * Bảo mật phản hồi HTTP.
 *
 * Content-Security-Policy viết theo đúng danh sách nguồn mà ứng dụng cần:
 *  - Supabase REST/Realtime/Storage (URL lấy từ biến môi trường, không hard-code project),
 *  - Gemini API chỉ gọi từ máy chủ nên không cần mở cho trình duyệt,
 *  - KaTeX chèn CSS/font từ chính bundle (same-origin) nên chỉ cần 'self',
 *  - Google Fonts nếu có stylesheet/font ở fonts.googleapis.com + fonts.gstatic.com,
 *  - khung nhúng bài giảng: YouTube/YouTube-nocookie, PhET, Google Drive/Docs.
 *
 * 'unsafe-inline' ở style do React inline style + KaTeX sinh ra style tag; script chỉ
 * dùng 'unsafe-inline' khi chạy dev (Next.js HMR cần), production dùng nonce mặc định
 * của Next.js nên vẫn giữ 'unsafe-inline' cho tương thích hydration bootstrap.
 */
function supabaseOrigins() {
  const origins = new Set(["https://*.supabase.co", "https://*.supabase.in", "wss://*.supabase.co", "wss://*.supabase.in"]);
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      origins.add(parsed.origin);
      origins.add(`${parsed.protocol === "https:" ? "wss" : "ws"}://${parsed.host}`);
    } catch {
      // URL sai định dạng: vẫn dùng danh sách wildcard ở trên.
    }
  }
  return Array.from(origins).join(" ");
}

function contentSecurityPolicy() {
  const isDev = process.env.NODE_ENV !== "production";
  const scriptSrc = isDev
    ? "'self' 'unsafe-inline' 'unsafe-eval'"
    : "'self' 'unsafe-inline'";
  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    `img-src 'self' data: blob: ${supabaseOrigins()} https://*.googleusercontent.com https://i.ytimg.com https://*.ytimg.com`,
    `media-src 'self' blob: ${supabaseOrigins()}`,
    `connect-src 'self' ${supabaseOrigins()} https://generativelanguage.googleapis.com https://fonts.googleapis.com`,
    "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://phet.colorado.edu https://*.phet.colorado.edu https://docs.google.com https://drive.google.com",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
  ].join("; ");
}

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy() },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=()" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      // Tài liệu tải về từ Storage đi qua route /api/files: không cho nhúng, không cache.
      {
        source: "/api/files",
        headers: [
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
};
module.exports = nextConfig;

