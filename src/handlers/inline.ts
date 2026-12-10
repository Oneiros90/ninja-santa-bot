import { t } from "../i18n.js";
import { getEvent, getOrganizerEventIds, saveEvent } from "../storage.js";
import { answerInlineQuery, getBotUsername } from "../telegram.js";
import type {
  Env,
  SantaEvent,
  TelegramChosenInlineResult,
  TelegramInlineQuery,
} from "../types.js";
import { groupCardKeyboard } from "./keyboards.js";

export async function handleInlineQuery(
  env: Env,
  iq: TelegramInlineQuery
): Promise<void> {
  const query = iq.query.trim();
  const candidates: SantaEvent[] = [];

  if (query.length > 0) {
    const ev = await getEvent(env.SANTA_KV, query);
    if (ev && ev.status === "open" && ev.organizerId === iq.from.id) {
      candidates.push(ev);
    }
  }

  if (candidates.length === 0) {
    const ids = await getOrganizerEventIds(env.SANTA_KV, iq.from.id);
    for (const id of ids) {
      const ev = await getEvent(env.SANTA_KV, id);
      if (
        ev &&
        ev.status === "open" &&
        (query.length === 0 ||
          ev.id.toLowerCase().includes(query.toLowerCase()) ||
          ev.title.toLowerCase().includes(query.toLowerCase()))
      ) {
        candidates.push(ev);
      }
    }
  }

  if (candidates.length === 0) {
    await answerInlineQuery(env.TELEGRAM_BOT_TOKEN, iq.id, []);
    return;
  }

  const botUsername = await getBotUsername(env);
  const results = candidates.slice(0, 10).map((ev) => {
    const s = t(ev.language);
    return {
      type: "article" as const,
      id: ev.id,
      title: s.inlineTitle(ev.title),
      description: s.inlineDescription(ev),
      input_message_content: {
        message_text: s.groupCardOpen(ev),
        parse_mode: "HTML" as const,
        disable_web_page_preview: true,
      },
      reply_markup: groupCardKeyboard(ev, botUsername),
    };
  });

  await answerInlineQuery(env.TELEGRAM_BOT_TOKEN, iq.id, results);
}

export async function handleChosenInlineResult(
  env: Env,
  chosen: TelegramChosenInlineResult
): Promise<void> {
  if (!chosen.inline_message_id) return;

  const event = await getEvent(env.SANTA_KV, chosen.result_id);
  if (!event || event.status !== "open") return;

  if (!event.inlineMessageIds.includes(chosen.inline_message_id)) {
    event.inlineMessageIds.push(chosen.inline_message_id);
    await saveEvent(env.SANTA_KV, event);
  }
}
