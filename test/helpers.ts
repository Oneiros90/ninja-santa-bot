import { vi } from "vitest";
import worker from "../src/index.js";
import { resetCachedBotUsername } from "../src/telegram.js";
import type { Env, TelegramUpdate, TelegramUser } from "../src/types.js";

interface MockEntry {
  value: string;
  metadata?: unknown;
}

export class MockKV {
  store = new Map<string, MockEntry>();

  async get(key: string, type?: string): Promise<unknown> {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (type === "json") return JSON.parse(entry.value);
    return entry.value;
  }

  async put(
    key: string,
    value: string,
    options?: { metadata?: unknown }
  ): Promise<void> {
    this.store.set(key, { value, metadata: options?.metadata });
  }

  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }

  async list<M = unknown>(options?: {
    prefix?: string;
    cursor?: string;
  }): Promise<{
    keys: Array<{ name: string; metadata?: M }>;
    list_complete: boolean;
    cursor?: string;
  }> {
    const prefix = options?.prefix ?? "";
    const keys: Array<{ name: string; metadata?: M }> = [];
    for (const [name, entry] of this.store.entries()) {
      if (name.startsWith(prefix)) {
        keys.push({ name, metadata: entry.metadata as M | undefined });
      }
    }
    return { keys, list_complete: true };
  }
}

export interface RecordedApiCall {
  method: string;
  payload: Record<string, unknown>;
}

export function makeEnv(kv: MockKV, secret?: string): Env {
  return {
    SANTA_KV: kv as unknown as KVNamespace,
    TELEGRAM_BOT_TOKEN: "123456:TEST_TOKEN",
    TELEGRAM_WEBHOOK_SECRET: secret,
  };
}

export function makeUser(id: number, firstName: string, username?: string): TelegramUser {
  return {
    id,
    first_name: firstName,
    username,
    language_code: "it",
  };
}

export function createTestHarness() {
  const kv = new MockKV();
  const apiCalls: RecordedApiCall[] = [];
  const blockedUserIds = new Set<number>();
  let nextMessageId = 100;
  resetCachedBotUsername();

  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = url.split("/").pop() ?? "";
      const payload = init?.body
        ? (JSON.parse(init.body as string) as Record<string, unknown>)
        : {};
      apiCalls.push({ method, payload });

      if (method === "getMe") {
        return Response.json({
          ok: true,
          result: {
            id: 999,
            is_bot: true,
            first_name: "NinjaSanta",
            username: "ninja_santa_test_bot",
          },
        });
      }

      if (method === "sendMessage") {
        const chatId = Number(payload.chat_id);
        if (blockedUserIds.has(chatId)) {
          return Response.json({
            ok: false,
            error_code: 403,
            description: "Forbidden: bot was blocked by the user",
          });
        }
        return Response.json({
          ok: true,
          result: { message_id: nextMessageId++ },
        });
      }

      return Response.json({ ok: true, result: true });
    })
  );

  return { kv, apiCalls, blockedUserIds };
}

let updateSeq = 1;

export async function sendUpdate(
  env: Env,
  update: Omit<TelegramUpdate, "update_id">,
  secretHeader?: string
): Promise<Response> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (secretHeader !== undefined) {
    headers["X-Telegram-Bot-Api-Secret-Token"] = secretHeader;
  }

  const req = new Request("https://worker.example/webhook", {
    method: "POST",
    headers,
    body: JSON.stringify({ update_id: updateSeq++, ...update }),
  });

  return worker.fetch(req, env, {} as ExecutionContext);
}
