import withPWAInit from "@ducanh2912/next-pwa";

const withPWA = withPWAInit({
  dest: "public",
  customWorkerSrc: "src/worker",
  disable: process.env.NODE_ENV === "development",
  register: true,
  skipWaiting: true,
  clientsClaim: true,
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    outputFileTracingIncludes: {
      "/**/*": [
        "./node_modules/web-push/**/*",
        "./node_modules/http_ece/**/*",
        "./node_modules/asn1.js/**/*",
        "./node_modules/jws/**/*",
        "./node_modules/jwa/**/*",
        "./node_modules/url-safe-base64/**/*",
        "./node_modules/safe-buffer/**/*",
        "./node_modules/bn.js/**/*",
        "./node_modules/inherits/**/*",
        "./node_modules/minimalistic-assert/**/*",
        "./node_modules/buffer-equal-constant-time/**/*",
        "./node_modules/ecdsa-sig-formatter/**/*",
        "./node_modules/https-proxy-agent/**/*",
        "./node_modules/agent-base/**/*",
        "./node_modules/debug/**/*",
        "./node_modules/ms/**/*",
      ],
    },
  },
};

export default withPWA(nextConfig);