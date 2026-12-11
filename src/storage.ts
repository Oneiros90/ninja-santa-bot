import { cryptoRandomInt } from "./draw.js";
import { detectLanguage, isSupportedLanguage } from "./i18n.js";
import type {
  Language,
  Participant,
  SantaEvent,
  TelegramUser,
  WizardSession,
} from "./types.js";

export const EVENT_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days safety net
export const SESSION_TTL_SECONDS = 60 * 60; // 1 hour
export const USER_LANG_TTL_SECONDS = 60 * 60 * 24 * 365; // 1 year

const ID_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";

export function eventKey(eventId: string): string {
  return `event:${eventId}`;
}

export function participantPrefix(eventId: string): string {
  return `p:${eventId}:`;
}

export function participantKey(eventId: string, userId: number): string {
  return `p:${eventId}:${userId}`;
}

export function cardPrefix(eventId: string): string {
  return `card:${eventId}:`;
}

export function cardKey(eventId: string, inlineMessageId: string): string {
  return `card:${eventId}:${inlineMessageId}`;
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

async function listAllKeys<M = unknown>(
  kv: KVNamespace,
  prefix: string
): Promise<Array<{ name: string; metadata?: M }>> {
  const keys: Array<{ name: string; metadata?: M }> = [];
  let cursor: string | undefined;

  while (true) {
    const res = await kv.list<M>({ prefix, ...(cursor ? { cursor } : {}) });
    for (const key of res.keys) {
      keys.push({ name: key.name, metadata: key.metadata });
    }
    if (res.list_complete) break;
    cursor = res.cursor;
  }

  return keys;
}

export interface GetEventOptions {
  ensureParticipant?: Participant;
  excludeParticipantId?: number;
  ensureInlineMessageId?: string;
}

export async function getEvent(
  kv: KVNamespace,
  eventId: string,
  opts?: GetEventOptions
): Promise<SantaEvent | null> {
  const [raw, participantKeys, cardKeys] = await Promise.all([
    kv.get<SantaEvent>(eventKey(eventId), "json"),
    listAllKeys<Participant>(kv, participantPrefix(eventId)),
    listAllKeys(kv, cardPrefix(eventId)),
  ]);

  if (!raw) return null;

  const participantMap = new Map<number, Participant>();
  if (Array.isArray(raw.participants)) {
    for (const p of raw.participants) {
      participantMap.set(p.id, p);
    }
  }
  for (const entry of participantKeys) {
    if (entry.metadata) {
      participantMap.set(entry.metadata.id, entry.metadata);
    }
  }
  if (opts?.ensureParticipant) {
    const p = opts.ensureParticipant;
    if (!participantMap.has(p.id)) {
      participantMap.set(p.id, { ...p, joinedAt: p.joinedAt ?? Date.now() });
    }
  }
  if (opts?.excludeParticipantId !== undefined) {
    participantMap.delete(opts.excludeParticipantId);
  }

  const participants = Array.from(participantMap.values()).sort(
    (a, b) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0) || a.id - b.id
  );

  const cardSet = new Set<string>(
    Array.isArray(raw.inlineMessageIds) ? raw.inlineMessageIds : []
  );
  const cPrefix = cardPrefix(eventId);
  for (const entry of cardKeys) {
    cardSet.add(entry.name.slice(cPrefix.length));
  }
  if (opts?.ensureInlineMessageId) {
    cardSet.add(opts.ensureInlineMessageId);
  }

  return {
    ...raw,
    participants,
    inlineMessageIds: Array.from(cardSet),
  };
}

export async function saveEvent(kv: KVNamespace, event: SantaEvent): Promise<void> {
  const metadataOnly: SantaEvent = {
    ...event,
    participants: [],
    inlineMessageIds: [],
  };
  await kv.put(eventKey(event.id), JSON.stringify(metadataOnly), {
    expirationTtl: EVENT_TTL_SECONDS,
  });
}

export async function addParticipant(
  kv: KVNamespace,
  eventId: string,
  participant: Participant
): Promise<Participant> {
  const stored: Participant = {
    ...participant,
    joinedAt: participant.joinedAt ?? Date.now(),
  };
  await kv.put(participantKey(eventId, stored.id), "1", {
    expirationTtl: EVENT_TTL_SECONDS,
    metadata: stored,
  });
  return stored;
}

export async function removeParticipant(
  kv: KVNamespace,
  eventId: string,
  userId: number
): Promise<void> {
  await kv.delete(participantKey(eventId, userId));
}

export async function addInlineMessageId(
  kv: KVNamespace,
  eventId: string,
  inlineMessageId: string
): Promise<void> {
  await kv.put(cardKey(eventId, inlineMessageId), "1", {
    expirationTtl: EVENT_TTL_SECONDS,
  });
}

export async function deleteEvent(
  kv: KVNamespace,
  event: Pick<SantaEvent, "id" | "organizerId">
): Promise<void> {
  const [pKeys, cKeys] = await Promise.all([
    listAllKeys(kv, participantPrefix(event.id)),
    listAllKeys(kv, cardPrefix(event.id)),
  ]);

  await Promise.all([
    kv.delete(eventKey(event.id)),
    ...pKeys.map((k) => kv.delete(k.name)),
    ...cKeys.map((k) => kv.delete(k.name)),
  ]);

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
