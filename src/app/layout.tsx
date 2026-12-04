import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: { default: "IntentFlow — A little intent. A better search.", template: "%s · IntentFlow" }, description: "Explore real prefix search, transparent benchmarks and a private foundation for connected search memory." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
