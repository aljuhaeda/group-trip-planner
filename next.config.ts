import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // No framing by other sites, no MIME sniffing, no URL leak to other origins. Not no-referrer:
  // that sends `Origin: null` on native form posts, so a Server Action sent before hydration gets aborted.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
