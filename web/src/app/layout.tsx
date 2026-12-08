import type { Metadata, Viewport } from "next";
import { Toaster } from "@/components/ui/toast";
import { captionFontCss } from "@/lib/caption-fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Cueline — free video captions", template: "%s · Cueline" },
  description: "Generate free English captions from your video. Edit the words, choose a style, and export your clip without creating an account.",
};

export const viewport: Viewport = { themeColor: "#09090b", colorScheme: "dark" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full">
      <head>
        <style>{captionFontCss}</style>
        <link rel="preload" href="/fonts/InterDisplay-ExtraBold.otf" as="font" type="font/otf" crossOrigin="" />
      </head>
      <body className="min-h-full">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
