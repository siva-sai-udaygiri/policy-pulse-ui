import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [react()],
    server: {
      proxy: {
        "^/api/payments(?:/|\\?|$)": {
          target: env.BILLING_PROXY_TARGET || "http://localhost:8081",
          changeOrigin: true,
        },
        "^/api/notifications(?:/|\\?|$)": {
          target: env.NOTIFICATION_PROXY_TARGET || "http://localhost:8083",
          changeOrigin: true,
        },
        "^/customer/graphql(?:\\?|$)": {
          target: env.CUSTOMER_PROXY_TARGET || "http://localhost:8082",
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/customer\/graphql/, "/graphql"),
        },
        "^/api/policies(?:/|\\?|$)": {
          target: env.POLICY_PROXY_TARGET || "http://localhost:8080",
          changeOrigin: true,
        },
        "^/api/health(?:\\?|$)": {
          target: env.POLICY_PROXY_TARGET || "http://localhost:8080",
          changeOrigin: true,
        },
      },
    },
  };
});
