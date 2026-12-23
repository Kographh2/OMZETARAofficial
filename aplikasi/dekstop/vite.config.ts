import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, "../..", [
    "SUPER_ADMIN_WHATSAPP",
    "NEXT_PUBLIC_SALES_WHATSAPP_NUMBER",
  ]);
  return {
    define: {
      __CONTACT__: JSON.stringify(
        env.SUPER_ADMIN_WHATSAPP || env.NEXT_PUBLIC_SALES_WHATSAPP_NUMBER || "",
      ),
    },
    css: { postcss: { plugins: [] } },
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
