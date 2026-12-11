export type Language =
  | "en"
  | "it"
  | "es"
  | "fr"
  | "de"
  | "pt"
  | "nl"
  | "pl"
  | "ru"
  | "uk"
  | "tr"
  | "ja";

export interface Env {
  SANTA_KV: KVNamespace;
  TELEGRAM_BOT_TOKEN: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
  BOT_USERNAME?: string;
}

export interface Participant {
  id: number;
  firstName: string;
  lastName?: string;
  username?: string;
  joinedAt?: number;
}

export interface SantaEvent {
  id: string;
  title: string;
  organizerId: number;
  organizerName: string;
  organizerChatId: number;
  organizerPanelMessageId?: number;
  language: Language;
  budget: string;
  maxParticipants: number | null;
  notes: string | null;
  participants: Participant[];
  inlineMessageIds: string[];
  status: "open" | "drawing";
  createdAt: number;
}

export type WizardStep =
  | "lang"
  | "title"
  | "budget"
  | "max_participants"
  | "notes"
  | "organizer_joins";

export interface WizardSession {
  step: WizardStep;
  uiLanguage: Language;
  draft: {
    language?: Language;
    title?: string;
    budget?: string;
    maxParticipants?: number | null;
    notes?: string | null;
  };
}

export interface TelegramUser {
  id: number;
  is_bot?: boolean;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
}

export interface TelegramChat {
  id: number;
  type: "private" | "group" | "supergroup" | "channel";
  title?: string;
}

export interface TelegramMessage {
  message_id: number;
  from?: TelegramUser;
  chat: TelegramChat;
  text?: string;
}

export interface TelegramCallbackQuery {
  id: string;
  from: TelegramUser;
  message?: TelegramMessage;
  inline_message_id?: string;
  data?: string;
}

export interface TelegramInlineQuery {
  id: string;
  from: TelegramUser;
  query: string;
  offset?: string;
}

export interface TelegramChosenInlineResult {
  result_id: string;
  from: TelegramUser;
  inline_message_id?: string;
  query: string;
}

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  callback_query?: TelegramCallbackQuery;
  inline_query?: TelegramInlineQuery;
  chosen_inline_result?: TelegramChosenInlineResult;
}

export interface InlineKeyboardButton {
  text: string;
  callback_data?: string;
  url?: string;
  switch_inline_query?: string;
  switch_inline_query_current_chat?: string;
}

export interface InlineKeyboardMarkup {
  inline_keyboard: InlineKeyboardButton[][];
}
