import type { Env, InlineKeyboardMarkup, TelegramUser } from "./types.js";

export interface TelegramApiResponse<T> {
  ok: boolean;
  result?: T;
  description?: string;
  error_code?: number;
}

let cachedBotUsername: string | null = null;

export function resetCachedBotUsername(): void {
  cachedBotUsername = null;
}

export async function callTelegramApi<T = unknown>(
  token: string,
  method: string,
  payload?: Record<string, unknown>
): Promise<TelegramApiResponse<T>> {
  const url = `https://api.telegram.org/bot${token}/${method}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload ? JSON.stringify(payload) : undefined,
  });

  const data = (await response.json()) as TelegramApiResponse<T>;
  if (
    !data.ok &&
    (!data.description ||
      !data.description.toLowerCase().includes("message is not modified"))
  ) {
    console.error(
      `Telegram API error (${method}): ${data.error_code ?? ""} ${data.description ?? "unknown"}`
    );
  }
  return data;
}

export async function getBotUsername(env: Env): Promise<string> {
  if (env.BOT_USERNAME && env.BOT_USERNAME.trim().length > 0) {
    return env.BOT_USERNAME.replace(/^@/, "").trim();
  }
  if (cachedBotUsername) {
    return cachedBotUsername;
  }

  const res = await callTelegramApi<TelegramUser>(env.TELEGRAM_BOT_TOKEN, "getMe");
  if (!res.ok || !res.result?.username) {
    throw new Error(
      `Failed to fetch bot username from getMe: ${res.description ?? "unknown error"}`
    );
  }
  cachedBotUsername = res.result.username;
  return cachedBotUsername;
}

export async function sendMessage(
  token: string,
  chatId: number,
  text: string,
  replyMarkup?: InlineKeyboardMarkup
): Promise<TelegramApiResponse<{ message_id: number }>> {
  return callTelegramApi<{ message_id: number }>(token, "sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
  });
}

export async function editMessageText(
  token: string,
  target:
    | { chatId: number; messageId: number }
    | { inlineMessageId: string },
  text: string,
  replyMarkup?: InlineKeyboardMarkup
): Promise<TelegramApiResponse<unknown>> {
  const targetFields =
    "inlineMessageId" in target
      ? { inline_message_id: target.inlineMessageId }
      : { chat_id: target.chatId, message_id: target.messageId };

  const res = await callTelegramApi(token, "editMessageText", {
    ...targetFields,
    text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
  });

  if (
    !res.ok &&
    res.description &&
    res.description.toLowerCase().includes("message is not modified")
  ) {
    return { ok: true };
  }

  return res;
}

export async function answerCallbackQuery(
  token: string,
  callbackQueryId: string,
  text?: string,
  showAlert = false,
  url?: string
): Promise<TelegramApiResponse<boolean>> {
  return callTelegramApi<boolean>(token, "answerCallbackQuery", {
    callback_query_id: callbackQueryId,
    ...(text ? { text } : {}),
    ...(showAlert ? { show_alert: true } : {}),
    ...(url ? { url } : {}),
  });
}

export async function answerInlineQuery(
  token: string,
  inlineQueryId: string,
  results: Array<{
    type: "article";
    id: string;
    title: string;
    description?: string;
    input_message_content: {
      message_text: string;
      parse_mode: "HTML";
      disable_web_page_preview?: boolean;
    };
    reply_markup?: InlineKeyboardMarkup;
  }>
): Promise<TelegramApiResponse<boolean>> {
  return callTelegramApi<boolean>(token, "answerInlineQuery", {
    inline_query_id: inlineQueryId,
    results,
    cache_time: 0,
    is_personal: true,
  });
}
