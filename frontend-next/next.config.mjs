const backend = new URL(process.env.SMOOTHIE_API || "http://127.0.0.1:8010");
if (!["http:", "https:"].includes(backend.protocol) || backend.username || backend.password || backend.pathname !== "/" || backend.search || backend.hash) {
  throw new Error("SMOOTHIE_API must be a backend HTTP(S) origin, without credentials or a path.");
}

/** @type {import('next').NextConfig} */
const config = {
  poweredByHeader: false,
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${backend.origin}/api/:path*` }];
  },
};
export default config;
