import { invoke } from "@tauri-apps/api/core";

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface TokenStore {
  load(): Promise<TokenPair | null>;
  save(pair: TokenPair): Promise<void>;
  clear(): Promise<void>;
}

const SERVICE = "id.omzetara.desktop";
const ACCESS_KEY = "access_token";
const REFRESH_KEY = "refresh_token";

export function memoryTokenStore(): TokenStore {
  let pair: TokenPair | null = null;
  return {
    async load() {
      return pair;
    },
    async save(next) {
      pair = next;
    },
    async clear() {
      pair = null;
    },
  };
}

export function tauriTokenStore(): TokenStore {
  return {
    async load() {
      try {
        const [accessToken, refreshToken] = await Promise.all([
          invoke<string | null>("secret_get", { service: SERVICE, key: ACCESS_KEY }),
          invoke<string | null>("secret_get", { service: SERVICE, key: REFRESH_KEY }),
        ]);
        if (!accessToken || !refreshToken) return null;
        return { accessToken, refreshToken };
      } catch {
        return null;
      }
    },
    async save(pair) {
      await invoke("secret_set", { service: SERVICE, key: ACCESS_KEY, value: pair.accessToken });
      await invoke("secret_set", { service: SERVICE, key: REFRESH_KEY, value: pair.refreshToken });
    },
    async clear() {
      await Promise.all([
        invoke("secret_delete", { service: SERVICE, key: ACCESS_KEY }),
        invoke("secret_delete", { service: SERVICE, key: REFRESH_KEY }),
      ]).catch(() => undefined);
    },
  };
}

export function createTokenStore(): TokenStore {
  const isTauri =
    typeof window !== "undefined" &&
    Boolean((window as unknown as Record<string, unknown>).__TAURI_INTERNALS__);
  return isTauri ? tauriTokenStore() : memoryTokenStore();
}