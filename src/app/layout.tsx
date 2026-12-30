import type { Metadata } from "next";
import "./globals.css";
import "./studio-motion.css";
import "./phen-lab.css";
import "katex/dist/katex.min.css";
import ChatbotLoader from "@/components/ChatbotLoader";
import ProfessorLoader from "@/components/phen/ProfessorLoader";
import FeedbackProvider from "@/components/ui/FeedbackProvider";
import ThemeScript from "@/components/phen/ThemeScript";

export const metadata: Metadata = {
  title: "Vật lí 11 — Cổng học tập Tụ điện",
  description: "Website học tập Tụ điện theo mô hình lớp học đảo ngược",
  icons: {
    icon: [{ url: "/branding/favicon.svg", type: "image/svg+xml" }],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <head>
        <ThemeScript />
      </head>
      <body>
        <FeedbackProvider>
          {children}
          <ChatbotLoader />
          <ProfessorLoader />
        </FeedbackProvider>
      </body>
    </html>
  );
}
