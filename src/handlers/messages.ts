import { escapeHtml, t } from "../i18n.js";
import { deleteSession, getSession, getUserLanguage } from "../storage.js";
import { getBotUsername, sendMessage } from "../telegram.js";
import type { Env, InlineKeyboardMarkup, TelegramMessage } from "../types.js";
import { handleJoinDeepLink } from "./events.js";
import { homeKeyboard } from "./keyboards.js";
import { sendMyEvents, showHome, showLanguagePicker } from "./views.js";
import { handleWizardText, startWizard } from "./wizard.js";

function matchesCommand(text: string, cmd: string): boolean {
  return text === `/${cmd}` || text.startsWith(`/${cmd}@`);
}

export async function handlePrivateMessage(
  env: Env,
  message: TelegramMessage
): Promise<void> {
  const user = message.from;
  if (!user || user.is_bot) return;

  const text = (message.text ?? "").trim();
  const chatId = message.chat.id;
  const userLang = await getUserLanguage(env.SANTA_KV, user);

  if (text.startsWith("/start")) {
    const arg = text.slice("/start".length).trim();
    if (arg.startsWith("join_") && arg.length > 5) {
      await handleJoinDeepLink(env, user, chatId, arg.slice(5).trim());
      return;
    }
    await deleteSession(env.SANTA_KV, user.id);
    await showHome(env, chatId, userLang);
    return;
  }

  if (matchesCommand(text, "new")) {
    await startWizard(env, user, chatId);
    return;
  }

  if (matchesCommand(text, "events")) {
    await sendMyEvents(env, user, chatId);
    return;
  }

  if (matchesCommand(text, "language") || matchesCommand(text, "lang")) {
    await showLanguagePicker(env, chatId, userLang);
    return;
  }

  if (matchesCommand(text, "help")) {
    await sendMessage(env.TELEGRAM_BOT_TOKEN, chatId, t(userLang).helpText, homeKeyboard(userLang));
    return;
  }

  if (matchesCommand(text, "cancel")) {
    await deleteSession(env.SANTA_KV, user.id);
    await sendMessage(
      env.TELEGRAM_BOT_TOKEN,
      chatId,
      t(userLang).wizardCancelled,
      homeKeyboard(userLang)
    );
    return;
  }

  const session = await getSession(env.SANTA_KV, user.id);
  if (!session) {
    await showHome(env, chatId, userLang);
    return;
  }

  if (!text) return;
  await handleWizardText(env, user, chatId, text, session);
}

export async function handleGroupMessage(
  env: Env,
  message: TelegramMessage
): Promise<void> {
  if (!message.text || !message.text.trim().startsWith("/start")) return;

  const lang = await getUserLanguage(env.SANTA_KV, message.from);
  const botUsername = await getBotUsername(env).catch(() => "");
  const markup: InlineKeyboardMarkup | undefined = botUsername
    ? {
        inline_keyboard: [
          [{ text: t(lang).btnNewEvent, url: `https://t.me/${botUsername}?start=home` }],
        ],
      }
    : undefined;

  await sendMessage(
    env.TELEGRAM_BOT_TOKEN,
    message.chat.id,
    escapeHtml(t(lang).groupStartRedirect),
    markup
  );
}
