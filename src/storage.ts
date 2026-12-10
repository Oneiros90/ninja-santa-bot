import { cryptoRandomInt } from "./draw.js";
import { detectLanguage, isSupportedLanguage } from "./i18n.js";
import type { Language, SantaEvent, TelegramUser, WizardSession } from "./types.js";

export const EVENT_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days safety net
export const SESSION_TTL_SECONDS = 60 * 60; // 1 hour
export const USER_LANG_TTL_SECONDS = 60 * 60 * 24 * 365; // 1 year

const ID_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";

export function eventKey(eventId: string): string {
  return `event:${eventId}`;
}

export function sessionKey(userId: number): string {
  return `session:${userId}`;
}

export function organizerEventsKey(userId: number): string {
  return `org_events:${userId}`;
}

export function userLanguageKey(userId: number): string {
  return `user_lang:${userId}`;
}

export function generateEventId(length = 8): string {
  let result = "";
  for (let i = 0; i < length; i++) {
    result += ID_ALPHABET[cryptoRandomInt(ID_ALPHABET.length)];
  }
  return result;
}

export async function getEvent(
  kv: KVNamespace,
  eventId: string
): Promise<SantaEvent | null> {
  return kv.get<SantaEvent>(eventKey(eventId), "json");
}

export async function saveEvent(kv: KVNamespace, event: SantaEvent): Promise<void> {
  await kv.put(eventKey(event.id), JSON.stringify(event), {
    expirationTtl: EVENT_TTL_SECONDS,
  });
}

export async function deleteEvent(
  kv: KVNamespace,
  event: Pick<SantaEvent, "id" | "organizerId">
): Promise<void> {
  await kv.delete(eventKey(event.id));

  const existingIds = await getOrganizerEventIds(kv, event.organizerId);
  const remaining = existingIds.filter((id) => id !== event.id);
  if (remaining.length === 0) {
    await kv.delete(organizerEventsKey(event.organizerId));
  } else {
    await kv.put(organizerEventsKey(event.organizerId), JSON.stringify(remaining), {
      expirationTtl: EVENT_TTL_SECONDS,
    });
  }
}

export async function getSession(
  kv: KVNamespace,
  userId: number
): Promise<WizardSession | null> {
  return kv.get<WizardSession>(sessionKey(userId), "json");
}

export async function saveSession(
  kv: KVNamespace,
  userId: number,
  session: WizardSession
): Promise<void> {
  await kv.put(sessionKey(userId), JSON.stringify(session), {
    expirationTtl: SESSION_TTL_SECONDS,
  });
}

export async function deleteSession(kv: KVNamespace, userId: number): Promise<void> {
  await kv.delete(sessionKey(userId));
}

export async function getOrganizerEventIds(
  kv: KVNamespace,
  userId: number
): Promise<string[]> {
  const ids = await kv.get<string[]>(organizerEventsKey(userId), "json");
  return Array.isArray(ids) ? ids : [];
}

export async function addOrganizerEvent(
  kv: KVNamespace,
  userId: number,
  eventId: string
): Promise<void> {
  const ids = await getOrganizerEventIds(kv, userId);
  if (!ids.includes(eventId)) {
    ids.push(eventId);
    await kv.put(organizerEventsKey(userId), JSON.stringify(ids), {
      expirationTtl: EVENT_TTL_SECONDS,
    });
  }
}

export async function getUserLanguage(
  kv: KVNamespace,
  user?: Pick<TelegramUser, "id" | "language_code">
): Promise<Language> {
  if (user) {
    const saved = await kv.get(userLanguageKey(user.id));
    if (saved && isSupportedLanguage(saved)) {
      return saved;
    }
  }
  return detectLanguage(user?.language_code);
}

export async function setUserLanguage(
  kv: KVNamespace,
  userId: number,
  lang: Language
): Promise<void> {
  await kv.put(userLanguageKey(userId), lang, {
    expirationTtl: USER_LANG_TTL_SECONDS,
  });
}
