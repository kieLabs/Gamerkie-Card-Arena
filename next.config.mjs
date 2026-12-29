/** @type {import('next').NextConfig} */
const isProd = process.env.NODE_ENV === "production";

// IMPORTANT: Apne GitHub repository ka exact naam yahan likhein (case-sensitive)
// Example: agar URL https://kielabs.github.io/Gamerkie-Cards/ hai toh "/Gamerkie-Cards"
// Agar custom domain (jaise cards.gamerkie.com) par hai toh "" (empty) rakhein
const REPO_BASE_PATH = isProd ? "/Gamerkie-Card-Arena" : "";

const nextConfig = {
  output: "export",
  trailingSlash: true,
  basePath: REPO_BASE_PATH,
  assetPrefix: REPO_BASE_PATH,
  images: {
    unoptimized: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
};

export default nextConfig;
