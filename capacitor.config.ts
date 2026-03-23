import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.babycare.app",
  appName: "베이비 케어",
  webDir: "build",
  bundledWebRuntime: false,
  server: {
    androidScheme: "https"
  }
};

export default config;
