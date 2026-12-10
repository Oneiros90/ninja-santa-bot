import { LANGUAGE_LABELS, SUPPORTED_LANGUAGES, t } from "../i18n.js";
import type {
  InlineKeyboardMarkup,
  Language,
  Participant,
  SantaEvent,
  TelegramUser,
} from "../types.js";

export type EditTarget = { chatId: number; messageId: number };

export function toParticipant(user: TelegramUser): Participant {
  return {
    id: user.id,
    firstName: user.first_name,
    ...(user.last_name ? { lastName: user.last_name } : {}),
    ...(user.username ? { username: user.username } : {}),
  };
}

export function organizerDisplayName(user: TelegramUser): string {
  const fullName = user.last_name
    ? `${user.first_name} ${user.last_name}`
    : user.first_name;
  return user.username ? `${fullName} (@${user.username})` : fullName;
}

export function homeKeyboard(lang: Language): InlineKeyboardMarkup {
  const s = t(lang);
  return {
    inline_keyboard: [
      [{ text: s.btnNewEvent, callback_data: "new_event" }],
      [
        { text: s.btnMyEvents, callback_data: "my_events" },
        { text: s.btnLanguage, callback_data: "set_lang_menu" },
      ],
      [{ text: s.btnHelp, callback_data: "help" }],
    ],
  };
}

export function buildLanguageKeyboard(
  prefix: "set_lang" | "wiz_lang",
  currentLang: Language,
  footerBtn: { text: string; callback_data: string }
): InlineKeyboardMarkup {
  const rows: InlineKeyboardMarkup["inline_keyboard"] = [];
  for (let i = 0; i < SUPPORTED_LANGUAGES.length; i += 2) {
    const pair = SUPPORTED_LANGUAGES.slice(i, i + 2);
    rows.push(
      pair.map((code) => ({
        text:
          code === currentLang
            ? `✅ ${LANGUAGE_LABELS[code]}`
            : LANGUAGE_LABELS[code],
        callback_data: `${prefix}:${code}`,
      }))
    );
  }
  rows.push([footerBtn]);
  return { inline_keyboard: rows };
}

export function organizerPanelKeyboard(event: SantaEvent): InlineKeyboardMarkup {
  const s = t(event.language);
  return {
    inline_keyboard: [
      [{ text: s.btnShareInGroup, switch_inline_query: event.id }],
      [
        { text: s.btnInviteLink, callback_data: `show_link:${event.id}` },
        { text: s.btnRefresh, callback_data: `refresh_panel:${event.id}` },
      ],
      [{ text: s.btnStartDraw, callback_data: `confirm_draw:${event.id}` }],
      [{ text: s.btnCancelEvent, callback_data: `confirm_cancel:${event.id}` }],
    ],
  };
}

export function groupCardKeyboard(
  event: SantaEvent,
  botUsername: string
): InlineKeyboardMarkup {
  const s = t(event.language);
  return {
    inline_keyboard: [
      [
        {
          text: s.btnJoin,
          url: `https://t.me/${botUsername}?start=join_${event.id}`,
        },
      ],
      [{ text: s.btnRefreshCard, callback_data: `refresh_card:${event.id}` }],
    ],
  };
}

export function wizardCancelKeyboard(lang: Language): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{ text: t(lang).wizardCancelBtn, callback_data: "wiz_cancel" }],
    ],
  };
}
