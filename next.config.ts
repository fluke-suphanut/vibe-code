import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The dev-mode indicator sits over the sidebar footer (logout) and gets in the way of demos and e2e clicks.
  devIndicators: false,
};

export default nextConfig;
