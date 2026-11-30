import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import {
  resolveSupabaseConfig,
  type SupabaseConfigStatus,
  type SupabaseEnvInput,
} from "@/features/supabase/config";
import type { Database } from "@/features/supabase/database.types";

export type TypedSupabaseClient = SupabaseClient<Database>;

export interface SupabaseDiagnostics {
  config: SupabaseConfigStatus;
  connected: boolean;
  schemaReady: boolean;
  latencyMs: number | null;
  error: string | null;
}

let cachedClient: TypedSupabaseClient | null = null;
let cachedConfigKey = "";

export function getSupabaseConfig(): SupabaseConfigStatus {
  return resolveSupabaseConfig();
}

export function createSupabaseBrowserClient(
  overrideEnv?: SupabaseEnvInput,
): TypedSupabaseClient | null {
  const config = overrideEnv ? resolveSupabaseConfig(overrideEnv) : resolveSupabaseConfig();
  if (config.mode !== "supabase" || !config.url || !config.key) {
    return null;
  }

  const key = `${config.url}::${config.key}`;
  if (!overrideEnv && cachedClient && cachedConfigKey === key) {
    return cachedClient;
  }

  const isBrowser = typeof window !== "undefined";
  const client = createClient<Database>(config.url, config.key, {
    auth: {
      persistSession: isBrowser,
      autoRefreshToken: isBrowser,
      detectSessionInUrl: isBrowser,
      flowType: "pkce",
      storageKey: "vocabup:supabase:auth",
    },
  });

  if (!overrideEnv) {
    cachedClient = client;
    cachedConfigKey = key;
  }

  return client;
}

export function resetSupabaseClientForTests(): void {
  cachedClient = null;
  cachedConfigKey = "";
}

export async function diagnoseSupabaseConnection(
  clientOverride?: TypedSupabaseClient | null,
): Promise<SupabaseDiagnostics> {
  const config = getSupabaseConfig();
  if (config.mode !== "supabase") {
    return {
      config,
      connected: false,
      schemaReady: false,
      latencyMs: null,
      error: config.error,
    };
  }

  const client = clientOverride ?? createSupabaseBrowserClient();
  if (!client) {
    return {
      config,
      connected: false,
      schemaReady: false,
      latencyMs: null,
      error: "Không thể khởi tạo Supabase client.",
    };
  }

  const started = Date.now();
  try {
    const { error: sessionError } = await client.auth.getSession();
    if (sessionError) {
      return {
        config,
        connected: false,
        schemaReady: false,
        latencyMs: Date.now() - started,
        error: `Lỗi kết nối Supabase Auth: ${sessionError.message}`,
      };
    }

    const { error: schemaError } = await client
      .from("achievements")
      .select("id", { head: true, count: "exact" });

    const latencyMs = Date.now() - started;

    if (schemaError) {
      return {
        config,
        connected: true,
        schemaReady: false,
        latencyMs,
        error:
          `Đã kết nối Supabase nhưng schema chưa sẵn sàng (${schemaError.message}). Hãy chạy file supabase/setup.sql trong SQL Editor.`,
      };
    }

    return {
      config,
      connected: true,
      schemaReady: true,
      latencyMs,
      error: null,
    };
  } catch (err) {
    return {
      config,
      connected: false,
      schemaReady: false,
      latencyMs: Date.now() - started,
      error:
        err instanceof Error
          ? `Không thể kết nối tới Supabase: ${err.message}`
          : "Không thể kết nối tới Supabase.",
    };
  }
}
