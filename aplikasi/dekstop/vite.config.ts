import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, "../..", [
    "API_BASE_URL",
    "NEXT_PUBLIC_APP_URL",
    "SUPER_ADMIN_WHATSAPP",
    "NEXT_PUBLIC_SALES_WHATSAPP_NUMBER",
  ]);
  return {
    define: {
      __MENU_BASE__:JSON.stringify(env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/,"")||"https://pos.omzetara.biz.id"),
      "import.meta.env.VITE_OMZETARA_API_BASE_URL": JSON.stringify(
        env.API_BASE_URL?.replace(/\/+$/, "") || "https://api.omzetara.biz.id"
      ),
      __CONTACT__: JSON.stringify(
        env.SUPER_ADMIN_WHATSAPP || env.NEXT_PUBLIC_SALES_WHATSAPP_NUMBER || "",
      ),
    },
    css: { postcss: { plugins: [] } },
    resolve:{dedupe:["react","react-dom"]},
    plugins: [react()],
    clearScreen: false,
    server: {
      port: 1420,
      strictPort: true,
    },
    build: {
      outDir: "dist",
      emptyOutDir: true,
    },
  };
});
