import type { NextConfig } from "next";
import os from "node:os";

function getLocalNetworkOrigins(): string[] {
  const origins = new Set<string>([
    "localhost",
    "127.0.0.1",
    "0.0.0.0",
    // LAN / Hotspot IPv4 ranges & generic IPv4
    "192.168.*.*",
    "10.*.*.*",
    "172.*.*.*",
    "100.*.*.*",
    "*.*.*.*",
    // mDNS & local router domains
    "*.local",
    "**.local",
    "*.lan",
    "*.home",
    "*.internal",
    // Hosted previews & Share-Network tunnels
    "*.run.app",
    "**.run.app",
    "*.trycloudflare.com",
    "**.trycloudflare.com",
    "*.ngrok-free.app",
    "*.ngrok-free.dev",
    "*.ngrok.io",
    "*.loca.lt",
    "*.localtunnel.me",
  ]);

  try {
    const host = os.hostname().trim();
    if (host) {
      origins.add(host);
      origins.add(`${host}.local`);
    }
    const nets = os.networkInterfaces();
    for (const entries of Object.values(nets)) {
      if (!entries) continue;
      for (const entry of entries) {
        if (entry.address) {
          origins.add(entry.address);
        }
      }
    }
  } catch {
    // Ignore OS network inspection issues
  }

  return Array.from(origins);
}

const workspaceRoot = process.cwd();

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: workspaceRoot,
  allowedDevOrigins: getLocalNetworkOrigins(),
  experimental: {
    // Prevent Next.js 16 dev HMR WebSocket debug-channel stream errors
    // ("Cannot write to a closing writable stream" / duplicate close calls).
    reactDebugChannel: false,
  },
  turbopack: {
    root: workspaceRoot,
    resolveAlias: {
      "@gurilai/shared-types": "./packages/shared-types/src/index.ts",
      "@gurilai/character-core": "./packages/character-core/src/index.ts",
      "@gurilai/character-face": "./packages/character-face/src/index.ts",
      "@gurilai/character-animation": "./packages/character-animation/src/index.ts",
      "@gurilai/character-assets": "./packages/character-assets/src/index.ts",
      "@gurilai/character-renderer": "./packages/character-renderer/src/index.ts",
      "@gurilai/character-ai/server": "./packages/character-ai/src/OpenAIServerProvider.ts",
      "@gurilai/character-ai": "./packages/character-ai/src/index.ts",
      "@gurilai/character-react": "./packages/character-react/src/index.ts",
    },
  },
};

export default nextConfig;

