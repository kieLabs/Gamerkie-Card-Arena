/** @type {import('next').NextConfig} */
const isProd = process.env.NODE_ENV === "production";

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
