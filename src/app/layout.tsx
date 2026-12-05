import type { Metadata } from "next";
import "./globals.css";
import "./studio-motion.css";
import "katex/dist/katex.min.css";
import ChatbotLoader from "@/components/ChatbotLoader";
import FeedbackProvider from "@/components/ui/FeedbackProvider";

export const metadata: Metadata = {
  title: "Vật lí - Tụ điện",
  description: "Website học tập Tụ điện theo mô hình lớp học đảo ngược",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>
        <FeedbackProvider>
          {children}
          <ChatbotLoader />
        </FeedbackProvider>
      </body>
    </html>
  );
}