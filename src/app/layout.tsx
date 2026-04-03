import type { Metadata } from "next";
import { Toaster } from "sonner";
import "./globals.css";
import { ComfyUIConnection } from "@/components/ComfyUIConnection";

export const metadata: Metadata = {
  title: "KarakterGen - AI Character Sprite Generator",
  description: "Generate full-body 2D character sprites using AI for Godot Engine",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="bg-[#0A0A0F] text-[#E8E8F0] font-sans antialiased">
        <div className="h-screen flex flex-col">
          {/* Top Header */}
          <header className="h-12 flex items-center justify-between px-4 bg-[#0A0A0F] border-b border-[#1a1a2e] shrink-0">
            <nav className="flex items-center gap-4">
              <button className="text-[#8888A0] text-sm hover:text-[#E8E8F0] flex items-center gap-2">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
                Home
              </button>
              <button className="text-[#8888A0] text-sm hover:text-[#E8E8F0] flex items-center gap-2">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                </svg>
                Projects
              </button>
            </nav>
            <h1 className="text-lg font-semibold text-[#9333EA]">
              KarakterGen
            </h1>
            <button className="bg-[#12121A] border border-[#1a1a2e] rounded-lg px-4 py-1.5 text-sm text-[#E8E8F0] hover:bg-[#151520] flex items-center gap-2">
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
              Login
            </button>
          </header>

          {/* Main Content */}
          <main className="flex-1 flex overflow-hidden">
            {children}
          </main>

          {/* Bottom Status Bar */}
          <footer className="h-8 flex items-center px-4 bg-[#0A0A0F] border-t border-[#1a1a2e] gap-4 shrink-0">
            <ComfyUIConnection />
            <div className="flex-1 max-w-[400px] h-1.5 bg-[#1a1a2e] rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-purple-600 to-purple-500 rounded-full" style={{ width: '0%' }} />
            </div>
          </footer>
        </div>

        {/* Toast Notifications */}
        <Toaster
          position="bottom-right"
          theme="dark"
          toastOptions={{
            style: {
              background: '#12121A',
              border: '1px solid #1a1a2e',
              color: '#E8E8F0',
            },
          }}
        />
      </body>
    </html>
  );
}
