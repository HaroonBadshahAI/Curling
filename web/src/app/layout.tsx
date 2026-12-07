import type { Metadata, Viewport } from "next";
import { Toaster } from "@/components/ui/toast";
import { captionFontCss } from "@/lib/caption-fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Cueline — word-perfect captions", template: "%s · Cueline" },
  description: "Upload a video and its script. Cueline syncs every word of your captions to the voiceover.",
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
