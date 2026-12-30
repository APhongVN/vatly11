import Link from "next/link";
import {
  GraduationCap, LayoutDashboard, ArrowRight, Microscope, Bot, BarChart,
  ShieldCheck, BookOpen, FlaskConical, CheckCircle2, Sparkles, Sigma, Atom, Users,
} from "lucide-react";
import ExamCountdown from "@/components/phen/ExamCountdown";

const TOPICS = [
  { title: "Cấu tạo & nguyên lí", desc: "Hai bản tụ, điện môi, tích điện và phóng điện." },
  { title: "Điện dung", desc: "C = εS / 4πkd và bộ tụ ghép nối tiếp, song song." },
  { title: "Năng lượng", desc: "Năng lượng điện trường tích trữ trong tụ." },
  { title: "Vận dụng & AI", desc: "Ứng dụng thực tế, câu hỏi củng cố có AI hỗ trợ." },
];

const FEATURES = [
  { icon: Microscope, title: "Mô phỏng & thí nghiệm ảo", desc: "Thao tác trực tiếp trên phòng thí nghiệm ảo: thay đổi điện áp, khoảng cách, diện tích bản tụ và quan sát kết quả tức thì." },
  { icon: BookOpen, title: "Video tương tác", desc: "Video dừng đúng lúc ở các đoạn quan trọng, đặt câu hỏi rồi mới cho tiếp tục — không học thụ động." },
  { icon: Bot, title: "AI chấm tự luận", desc: "AI đánh giá theo ý kiến thức, đưa gợi ý hướng dẫn chứ không công bố ngay đáp án. Giáo viên duyệt và sửa được." },
  { icon: Sparkles, title: "Trợ lý Vật lí", desc: "Chatbot trả lời theo đúng học liệu đã duyệt, đọc được ảnh và tài liệu đính kèm, lưu hội thoại 3 giờ." },
  { icon: BarChart, title: "Theo dõi kết quả thật", desc: "Số câu làm, đúng ngay lần đầu, số lần dùng gợi ý — lấy từ dữ liệu thực, không có số liệu mẫu." },
  { icon: ShieldCheck, title: "Phân quyền & an toàn", desc: "Học sinh chỉ thấy dữ liệu của mình và nhóm mình; giáo viên quản lý toàn lớp theo đúng quyền." },
];

const STEPS = [
  { title: "Đăng nhập lớp học", desc: "Học sinh chọn lớp, chọn tên và nhập mật khẩu được giáo viên cấp." },
  { title: "Học & thực hành", desc: "Xem video, trả lời câu hỏi, làm thí nghiệm ảo và hoàn thành phiếu học tập." },
  { title: "Nhận phản hồi", desc: "AI gợi ý ngay, giáo viên chấm và nhận xét; kết quả hiện trong trang của em." },
];

const STATS = [
  { icon: Atom, value: "5", unit: "chủ đề", label: "Kiến thức trọng tâm của chương" },
  { icon: Sigma, value: "14", unit: "mục", label: "Lý thuyết có câu hỏi kiểm tra" },
  { icon: FlaskConical, value: "11", unit: "hoạt động", label: "Học liệu số đã số hoá" },
  { icon: Users, value: "4–6", unit: "HS/nhóm", label: "Làm việc nhóm theo phiếu" },
];

/** Trang chủ công khai — shell sáng kiểu PHILOSOPHY-LAB: logo BK, hero đếm ngược, thẻ số liệu. */
export default function HomePage() {
  return (
    <div className="vl-shell overflow-x-hidden" style={{ flexDirection: "column", height: "auto", minHeight: "100dvh", background: "var(--vl-bg)", overflowX: "hidden" }}>
      <aside className="vl-side" style={{ width: "100%", flexDirection: "row", alignItems: "center", borderBottom: "1px solid var(--vl-border)", position: "sticky", top: 0, zIndex: 40 }}>
        <div className="vl-side-top" style={{ borderBottom: "none", padding: "10px 14px" }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- SVG tĩnh trong public */}
          <img className="vl-logo-bk" src="/branding/logo-bk.svg" alt="Đại học Bách khoa – Đại học Đà Nẵng" />
          <div className="vl-logo-txt">
            <span className="vl-brand-main">VẬT LÍ 11 · TỤ ĐIỆN</span>
            <small>Cổng học tập lớp học đảo ngược</small>
          </div>
        </div>
        <nav className="vl-nav hidden sm:flex" style={{ flexDirection: "row", padding: "4px 10px" }}>
          <a className="vl-nav-link" href="#chu-de"><span className="vl-ico">◧</span><span className="vl-side-label">Chủ đề</span></a>
          <a className="vl-nav-link" href="#tin-nang"><span className="vl-ico">◎</span><span className="vl-side-label">Tính năng</span></a>
          <a className="vl-nav-link" href="#quy-trinh"><span className="vl-ico">✎</span><span className="vl-side-label">Quy trình</span></a>
          <a className="vl-nav-link" href="#thong-ke"><span className="vl-ico">◔</span><span className="vl-side-label">Thống kê</span></a>
        </nav>
        <div className="vl-side-foot" style={{ borderTop: "none", display: "flex", gap: 8, alignItems: "center", padding: "10px 14px" }}>
          <Link href="/hoc-sinh" className="vl-btn sm hidden md:inline-flex">Vào lớp học</Link>
          <Link href="/giao-vien" className="vl-btn sm primary hidden sm:inline-flex"><LayoutDashboard className="h-3.5 w-3.5" /> Cổng giáo viên</Link>
        </div>
      </aside>

      <main className="vl-main" style={{ height: "auto", flex: "none", maxWidth: 1280, margin: "0 auto", width: "100%", boxSizing: "border-box" }}>
        {/* HERO + đếm ngược */}
        <section className="vl-panel" style={{ background: "linear-gradient(135deg, rgba(47,107,255,.09) 0%, rgba(124,58,237,.05) 55%, var(--vl-panel) 100%)" }}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[var(--vl-accent)]">Hệ thống dạy học Vật lí tương tác</p>
              <h1 className="mt-2 text-3xl font-black leading-tight tracking-tight text-[var(--vl-text)] md:text-5xl">
                Khám phá Vật lí <span className="bg-gradient-to-r from-[var(--vl-accent)] to-[var(--vl-accent-2)] bg-clip-text text-transparent">bằng trải nghiệm</span>
              </h1>
              <p className="mt-4 max-w-2xl text-[15px] leading-7 text-[var(--vl-dim)]">
                Học qua mô phỏng, trả lời câu hỏi tương tác, được AI đồng hành chấm điểm — trực quan, sinh động và hiện đại.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link href="/hoc-sinh" className="vl-btn primary lg"><GraduationCap className="h-5 w-5" /> Vào lớp học <ArrowRight className="h-4 w-4" /></Link>
                <Link href="/giao-vien" className="vl-btn lg"><LayoutDashboard className="h-5 w-5" /> Cổng giáo viên</Link>
              </div>
            </div>
            <div className="vl-exam-cd" style={{ minWidth: 260 }}>
              <ExamCountdown dateISO="2027-01-10T00:00:00+07:00" label="Mốc học kỳ 2 (tham khảo)" />
              <p className="vl-sub-txt" style={{ marginTop: 8 }}>Giáo viên mở hạn nộp từng bài; học sinh theo dõi hạn ngay trong bài học.</p>
            </div>
          </div>
          <div className="vl-exam-hero-facts" style={{ marginTop: 14 }}>
            <span className="vl-tag acc">Tụ điện · 14 mục nguồn</span>
            <span className="vl-tag good">11 hoạt động số hoá</span>
            <span className="vl-tag">Thí nghiệm ảo 6 mô phỏng</span>
            <span className="vl-tag warn">AI chấm + duyệt bởi giáo viên</span>
          </div>
        </section>

        {/* THẺ SỐ LIỆU */}
        <section id="thong-ke" className="vl-grid vl-g4" style={{ marginBottom: 20 }}>
          {STATS.map((stat) => {
            const Icon = stat.icon;
            return (
              <div key={stat.label} className="vl-card vl-stat-card">
                <h3>{stat.label}</h3>
                <div className="flex items-baseline gap-2">
                  <span className="vl-big">{stat.value}</span>
                  <span className="vl-tag acc">{stat.unit}</span>
                </div>
                <div className="mt-3 text-[var(--vl-accent)]"><Icon className="h-5 w-5" /></div>
              </div>
            );
          })}
        </section>

        {/* CHỦ ĐỀ */}
        <section id="chu-de" className="vl-panel">
          <h2>Chủ đề của chương Tụ điện</h2>
          <div className="vl-grid vl-g2 mt-4">
            {TOPICS.map((topic) => (
              <div key={topic.title} className="vl-row-item" style={{ marginBottom: 0, alignItems: "flex-start" }}>
                <div className="vl-num">◆</div>
                <div className="vl-txt">
                  <strong>{topic.title}</strong>
                  <div className="vl-sub">{topic.desc}</div>
                </div>
                <Link href="/hoc-sinh" className="vl-btn xs primary">Học ngay</Link>
              </div>
            ))}
          </div>
        </section>

        {/* TÍNH NĂNG */}
        <section id="tin-nang" className="vl-panel">
          <h2>Một hệ thống, đầy đủ cho lớp học</h2>
          <p className="vl-sub-txt">Mọi thứ học sinh và giáo viên cần được tích hợp trong cùng một nơi — từ lý thuyết đến chấm điểm.</p>
          <div className="vl-grid vl-g3 mt-4">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <div key={feature.title} className="vl-card" style={{ marginBottom: 0 }}>
                  <div className="mb-3 text-[var(--vl-accent)]"><Icon className="h-6 w-6" /></div>
                  <h3 style={{ textTransform: "none", letterSpacing: 0, fontSize: 15, color: "var(--vl-text)", fontWeight: 700 }}>{feature.title}</h3>
                  <p className="mt-1 text-sm leading-6 text-[var(--vl-dim)]">{feature.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* QUY TRÌNH */}
        <section id="quy-trinh" className="vl-panel">
          <h2>Ba bước, rõ ràng</h2>
          <div className="vl-grid vl-g3 mt-4">
            {STEPS.map((step, index) => (
              <div key={step.title} className="vl-card" style={{ marginBottom: 0 }}>
                <span className="vl-tag acc">Bước {index + 1}</span>
                <h3 style={{ textTransform: "none", letterSpacing: 0, fontSize: 16, color: "var(--vl-text)", fontWeight: 750, marginTop: 8 }}>{step.title}</h3>
                <p className="mt-1 text-sm leading-6 text-[var(--vl-dim)]">{step.desc}</p>
              </div>
            ))}
          </div>
          <div className="vl-info-box mt-4">
            <CheckCircle2 className="mr-1 inline h-4 w-4 text-[var(--vl-good)]" />
            Khách chưa đăng nhập vẫn xem được bài học công khai; nộp bài và xem điểm cần tài khoản lớp.
          </div>
        </section>

        {/* CTA */}
        <section className="vl-panel" style={{ textAlign: "center", background: "var(--vl-soft-grad-55)" }}>
          <h2 style={{ justifyContent: "center" }}>Sẵn sàng bước vào lớp học?</h2>
          <p className="vl-sub-txt mx-auto max-w-xl">Tham gia ngay hôm nay để khám phá Vật lí theo cách mới — tương tác, trực quan và được AI hỗ trợ từng bước.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/hoc-sinh" className="vl-btn primary lg"><GraduationCap className="h-5 w-5" /> Vào lớp học</Link>
            <Link href="/giao-vien" className="vl-btn lg"><LayoutDashboard className="h-5 w-5" /> Cổng giáo viên</Link>
          </div>
        </section>

        <footer className="pb-8 pt-4 text-center text-xs text-[var(--vl-dim-2)]">
          © 2026 Vật lí 11 · Cổng học tập Tụ điện — Lớp học đảo ngược · Tương tác · Trực quan · AI hỗ trợ
        </footer>
      </main>
    </div>
  );
}
