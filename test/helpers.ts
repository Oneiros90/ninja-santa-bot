import { vi } from "vitest";
import worker from "../src/index.js";
import { resetCachedBotUsername } from "../src/telegram.js";
import type { Env, TelegramUpdate, TelegramUser } from "../src/types.js";

export class MockKV {
  store = new Map<string, string>();

  async get(key: string, type?: string): Promise<unknown> {
    const raw = this.store.get(key);
    if (raw === undefined) return null;
    if (type === "json") return JSON.parse(raw);
    return raw;
  }

  async put(key: string, value: string): Promise<void> {
    this.store.set(key, value);
  }

  async delete(key: string): Promise<void> {
    this.store.delete(key);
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
