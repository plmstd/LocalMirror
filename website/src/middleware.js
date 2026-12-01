import { NextResponse } from "next/server";
import { reportCrawler } from "./lib/crawlerReporting";
import { ANALYTICS_PUBLIC_PATHS } from "./lib/analyticsPaths";

export default function middleware(request, event) {
  reportCrawler(request, event, {
    key: process.env.PALM_ANALYTICS_BOT_KEY,
    hosts: ["localmirror.app", "www.localmirror.app"],
    publicPath: (path) => (ANALYTICS_PUBLIC_PATHS.includes(path) ? path : null),
    production:
      process.env.NODE_ENV === "production" &&
      process.env.VERCEL_ENV === "production",
  });
  return NextResponse.next();
}
export const config = { matcher: "/((?!api|_next|_vercel|.*\\..*).*)" };
