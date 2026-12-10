import { t } from "../i18n.js";
import { getEvent, getOrganizerEventIds, getUserLanguage } from "../storage.js";
import { editMessageText, getBotUsername, sendMessage } from "../telegram.js";
import type {
  Env,
  InlineKeyboardMarkup,
  Language,
  SantaEvent,
  TelegramUser,
} from "../types.js";
import {
  buildLanguageKeyboard,
  type EditTarget,
  groupCardKeyboard,
  homeKeyboard,
  organizerPanelKeyboard,
} from "./keyboards.js";

export async function renderMessage(
  token: string,
  chatId: number,
  text: string,
  replyMarkup?: InlineKeyboardMarkup,
  editTarget?: EditTarget
): Promise<void> {
  if (editTarget) {
    await editMessageText(token, editTarget, text, replyMarkup);
  } else {
    await sendMessage(token, chatId, text, replyMarkup);
  }
}

export async function showHome(
  env: Env,
  chatId: number,
  lang: Language,
  editTarget?: EditTarget
): Promise<void> {
  await renderMessage(
    env.TELEGRAM_BOT_TOKEN,
    chatId,
    t(lang).welcomeText,
    homeKeyboard(lang),
    editTarget
  );
}

export async function showLanguagePicker(
  env: Env,
  chatId: number,
  lang: Language,
  editTarget?: EditTarget
): Promise<void> {
  const s = t(lang);
  await renderMessage(
    env.TELEGRAM_BOT_TOKEN,
    chatId,
    s.languagePickerPrompt,
    buildLanguageKeyboard("set_lang", lang, {
      text: s.btnBack,
      callback_data: "home",
    }),
    editTarget
  );
}

export async function syncAllEventViews(
  env: Env,
  event: SantaEvent
): Promise<void> {
  const s = t(event.language);

  if (event.organizerPanelMessageId) {
    await editMessageText(
      env.TELEGRAM_BOT_TOKEN,
      { chatId: event.organizerChatId, messageId: event.organizerPanelMessageId },
      s.panelHeader(event),
      organizerPanelKeyboard(event)
    );
  }

  if (event.inlineMessageIds.length > 0) {
    const botUsername = await getBotUsername(env);
    const cardText = s.groupCardOpen(event);
    const cardMarkup = groupCardKeyboard(event, botUsername);
    await Promise.all(
      event.inlineMessageIds.map((inlineMessageId) =>
        editMessageText(
          env.TELEGRAM_BOT_TOKEN,
          { inlineMessageId },
          cardText,
          cardMarkup
        )
      )
    );
  }
}

export async function sendMyEvents(
  env: Env,
  user: TelegramUser,
  chatId: number,
  editTarget?: EditTarget
): Promise<void> {
  const lang = await getUserLanguage(env.SANTA_KV, user);
  const s = t(lang);
  const ids = await getOrganizerEventIds(env.SANTA_KV, user.id);

  const events: SantaEvent[] = [];
  for (const id of ids) {
    const ev = await getEvent(env.SANTA_KV, id);
    if (ev && ev.status === "open") {
      events.push(ev);
    }
  }

  if (events.length === 0) {
    const kb: InlineKeyboardMarkup = {
      inline_keyboard: [[{ text: s.btnNewEvent, callback_data: "new_event" }]],
    };
    await renderMessage(env.TELEGRAM_BOT_TOKEN, chatId, s.myEventsEmpty, kb, editTarget);
    return;
  }

  const keyboard: InlineKeyboardMarkup = {
    inline_keyboard: events.map((ev) => [
      {
        text: `🎅 ${ev.title} (${ev.participants.length}${ev.maxParticipants ? `/${ev.maxParticipants}` : ""})`,
        callback_data: `open_panel:${ev.id}`,
      },
    ]),
  };
  await renderMessage(env.TELEGRAM_BOT_TOKEN, chatId, s.myEventsHeader, keyboard, editTarget);
}
