import type { Language, Participant, SantaEvent } from "./types.js";

export function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export function detectLanguage(langCode?: string): Language {
  if (langCode && langCode.toLowerCase().startsWith("it")) {
    return "it";
  }
  return "en";
}

export function formatParticipantName(p: Participant): string {
  const fullName = p.lastName ? `${p.firstName} ${p.lastName}` : p.firstName;
  const safeName = escapeHtml(fullName);
  return p.username ? `${safeName} (@${escapeHtml(p.username)})` : safeName;
}

export function formatParticipantMention(p: Participant): string {
  const fullName = p.lastName ? `${p.firstName} ${p.lastName}` : p.firstName;
  const safeName = escapeHtml(fullName);
  const link = `<a href="tg://user?id=${p.id}">${safeName}</a>`;
  return p.username ? `${link} (@${escapeHtml(p.username)})` : link;
}

export interface Strings {
  welcomeText: string;
  helpText: string;
  groupStartRedirect: string;
  btnNewEvent: string;
  btnMyEvents: string;
  btnHelp: string;
  wizardLangPrompt: string;
  wizardTitlePrompt: string;
  btnDefaultTitle: string;
  wizardBudgetPrompt: string;
  btnNoBudget: string;
  budgetNoLimitLabel: string;
  wizardMaxPrompt: string;
  btnUnlimited: string;
  unlimitedLabel: string;
  invalidMaxError: string;
  wizardNotesPrompt: string;
  btnSkipNotes: string;
  wizardOrganizerJoinsPrompt: string;
  btnYesJoin: string;
  btnNoOrganizeOnly: string;
  wizardCancelBtn: string;
  wizardCancelled: string;
  wizardExpired: string;
  myEventsEmpty: string;
  myEventsHeader: string;
  eventNotFound: string;
  eventClosedOrMissing: string;
  notOrganizer: string;
  btnShareInGroup: string;
  btnInviteLink: string;
  btnRefresh: string;
  btnStartDraw: string;
  btnCancelEvent: string;
  btnJoin: string;
  btnLeave: string;
  btnRefreshCard: string;
  btnConfirmDraw: string;
  btnConfirmCancel: string;
  btnBack: string;
  drawConfirmTitle: (count: number) => string;
  drawNeedMin3: (count: number) => string;
  drawAlreadyInProgress: string;
  cancelConfirmText: string;
  eventCancelledText: (title: string) => string;
  joinedSuccess: (title: string, count: number) => string;
  alreadyJoined: (title: string) => string;
  eventFull: (title: string, max: number) => string;
  leftSuccess: (title: string) => string;
  notInEvent: string;
  inviteLinkMessage: (title: string, url: string) => string;
  inlineTitle: (title: string) => string;
  inlineDescription: (event: SantaEvent) => string;
  panelHeader: (event: SantaEvent) => string;
  groupCardOpen: (event: SantaEvent) => string;
  groupCardDrawn: (event: SantaEvent) => string;
  groupCardCancelled: (title: string) => string;
  privateAssignment: (event: SantaEvent, receiver: Participant) => string;
  drawSuccessSummary: (title: string, total: number, failedNames: string[]) => string;
  panelUpdatedToast: string;
  cardUpdatedToast: string;
}

const IT_STRINGS: Strings = {
  welcomeText:
    "🎅 <b>Benvenuto su Ninja Santa Bot!</b>\n\n" +
    "Organizza un Secret Santa tra amici direttamente su Telegram, senza siti esterni:\n" +
    "1️⃣ Crea l'evento impostando budget, limite partecipanti e note\n" +
    "2️⃣ Condividi la scheda nel gruppo (come un sondaggio!)\n" +
    "3️⃣ Gli amici cliccano <b>Partecipa</b> per iscriversi\n" +
    "4️⃣ Avvii l'estrazione: ognuno riceve il proprio abbinamento in privato\n\n" +
    "🛡️ <b>Zero cricche garantito:</b> l'algoritmo crea un unico ciclo chiuso (nessuna coppia reciproca A↔B, nessuna mini-cricca a 3 o più).\n" +
    "🧹 <b>Privacy totale:</b> appena completata l'estrazione, tutti i dati vengono cancellati automaticamente.",
  helpText:
    "ℹ️ <b>Comandi disponibili</b>\n\n" +
    "• /new — Crea un nuovo Secret Santa\n" +
    "• /events — Gestisci i tuoi eventi aperti\n" +
    "• /cancel — Annulla la creazione in corso\n" +
    "• /help — Mostra questo messaggio\n\n" +
    "💡 <i>Ricorda: per poter ricevere il messaggio privato con il nome estratto, ogni partecipante deve cliccare su «Partecipa» e premere Avvia nella chat con il bot.</i>",
  groupStartRedirect:
    "🎅 Per organizzare un Secret Santa o gestire il tuo evento, scrivimi in chat privata!",
  btnNewEvent: "🎄 Nuovo Secret Santa",
  btnMyEvents: "📋 I miei eventi",
  btnHelp: "ℹ️ Come funziona",
  wizardLangPrompt: "🌍 Scegli la lingua dell'evento (usata nella scheda del gruppo e nei messaggi di estrazione):",
  wizardTitlePrompt:
    "🏷️ Come si chiama questo Secret Santa?\n\nScrivi il nome (es. <i>Natale in Ufficio 2026</i>) oppure usa il nome predefinito:",
  btnDefaultTitle: "🎅 Secret Santa",
  wizardBudgetPrompt: "💶 Qual è il budget consigliato per il regalo?\n\nScegli un'opzione o scrivi un importo personalizzato:",
  btnNoBudget: "🎁 Nessun limite",
  budgetNoLimitLabel: "Nessun limite",
  wizardMaxPrompt:
    "👥 Quanti partecipanti al massimo possono unirsi?\n\n<i>Servono almeno 3 persone per evitare coppie reciproche o cricche.</i>\nScegli o scrivi un numero:",
  btnUnlimited: "♾️ Illimitati",
  unlimitedLabel: "Illimitati",
  invalidMaxError: "⚠️ Inserisci un numero intero valido maggiore o uguale a 3, oppure scegli un pulsante.",
  wizardNotesPrompt:
    "📝 Vuoi aggiungere regole o note extra? (es. luogo, data dello scambio, idee regalo)\n\nScrivile ora oppure premi Salta:",
  btnSkipNotes: "⏭️ Salta",
  wizardOrganizerJoinsPrompt: "🙋 Vuoi partecipare anche tu al sorteggio dei regali?",
  btnYesJoin: "✅ Sì, partecipo anch'io",
  btnNoOrganizeOnly: "👀 No, organizzo soltanto",
  wizardCancelBtn: "❌ Annulla creazione",
  wizardCancelled: "❌ Creazione evento annullata.",
  wizardExpired: "⌛ La sessione di creazione è scaduta. Premi /new per ricominciare.",
  myEventsEmpty: "📭 Non hai nessun Secret Santa aperto al momento.\nPremi /new per crearne uno!",
  myEventsHeader: "📋 <b>I tuoi Secret Santa aperti:</b>",
  eventNotFound: "⚠️ Questo evento non esiste più (potrebbe essere già stato estratto o annullato).",
  eventClosedOrMissing: "⚠️ Evento non più disponibile.",
  notOrganizer: "⛔ Solo l'organizzatore può eseguire questa azione.",
  btnShareInGroup: "📤 Condividi nel gruppo",
  btnInviteLink: "🔗 Link d'invito",
  btnRefresh: "🔄 Aggiorna",
  btnStartDraw: "🎲 Avvia estrazione!",
  btnCancelEvent: "🗑️ Annulla evento",
  btnJoin: "🎁 Partecipa",
  btnLeave: "🚪 Esci dall'evento",
  btnRefreshCard: "🔄 Aggiorna lista",
  btnConfirmDraw: "✅ Sì, estrai ora!",
  btnConfirmCancel: "🗑️ Sì, elimina evento",
  btnBack: "⬅️ Indietro",
  drawConfirmTitle: (count) =>
    `🎲 <b>Confermi l'estrazione?</b>\n\nPartecipanti attuali: <b>${count}</b>.\n` +
    "Ogni partecipante riceverà il proprio abbinamento in privato (zero coppie reciproche e zero cricche).\n" +
    "Subito dopo l'invio, tutti i dati dell'evento verranno eliminati.",
  drawNeedMin3: (count) =>
    `⚠️ Servono almeno <b>3 partecipanti</b> per garantire assenza di coppie reciproche e cricche (attualmente: ${count}).`,
  drawAlreadyInProgress: "⏳ Estrazione già in corso...",
  cancelConfirmText: "🗑️ Sei sicuro di voler annullare e cancellare definitivamente questo Secret Santa?",
  eventCancelledText: (title) => `🗑️ L'evento <b>${escapeHtml(title)}</b> è stato annullato e tutti i dati sono stati eliminati.`,
  joinedSuccess: (title, count) =>
    `🎉 <b>Sei dentro!</b>\n\nTi sei unito a <b>${escapeHtml(title)}</b>.\nPartecipanti attuali: <b>${count}</b>.\n\n` +
    "Quando l'organizzatore avvierà l'estrazione riceverai qui in privato il nome della persona a cui fare il regalo! 🤫",
  alreadyJoined: (title) =>
    `✅ Sei già iscritto a <b>${escapeHtml(title)}</b>!\nAttendi che l'organizzatore avvii l'estrazione.`,
  eventFull: (title, max) =>
    `😔 Mi dispiace, <b>${escapeHtml(title)}</b> ha già raggiunto il numero massimo di <b>${max}</b> partecipanti.`,
  leftSuccess: (title) => `🚪 Hai lasciato <b>${escapeHtml(title)}</b>.`,
  notInEvent: "Non risulti iscritto a questo evento.",
  inviteLinkMessage: (title, url) =>
    `🔗 <b>Link diretto per ${escapeHtml(title)}</b>\n\nPuoi inoltrare questo link ai tuoi amici o nel gruppo:\n${escapeHtml(url)}`,
  inlineTitle: (title) => `🎅 Condividi: ${title}`,
  inlineDescription: (event) =>
    `Budget: ${event.budget} • Partecipanti: ${event.participants.length}${event.maxParticipants ? `/${event.maxParticipants}` : ""}`,
  panelHeader: (event) => formatEventSummary(event, "it", true),
  groupCardOpen: (event) => formatEventSummary(event, "it", false),
  groupCardDrawn: (event) =>
    `🎅 <b>${escapeHtml(event.title)}</b> — <b>Estrazione completata!</b> 🎄\n\n` +
    `Tutti i <b>${event.participants.length}</b> partecipanti hanno ricevuto il proprio abbinamento in privato dal bot.\n` +
    `🧹 Tutti i dati dell'evento sono stati eliminati per la vostra privacy. Buon Secret Santa!`,
  groupCardCancelled: (title) =>
    `🗑️ <b>${escapeHtml(title)}</b> — Evento annullato dall'organizzatore.`,
  privateAssignment: (event, receiver) =>
    `🎅 <b>Secret Santa: ${escapeHtml(event.title)}</b>\n\n` +
    `🤫 Devi fare il regalo a:\n👉 <b>${formatParticipantMention(receiver)}</b>\n\n` +
    `💶 <b>Budget:</b> ${escapeHtml(event.budget)}\n` +
    (event.notes ? `📝 <b>Note:</b> ${escapeHtml(event.notes)}\n` : "") +
    `\nNon dirlo a nessuno! 🎁`,
  drawSuccessSummary: (title, total, failedNames) => {
    const base =
      `✅ <b>Estrazione completata per «${escapeHtml(title)}»!</b>\n\n` +
      `📩 Messaggi inviati: <b>${total - failedNames.length}/${total}</b>\n` +
      `🧹 Tutti i dati dell'evento sono stati cancellati dalla memoria.`;
    if (failedNames.length === 0) {
      return base;
    }
    return (
      base +
      `\n\n⚠️ <b>Attenzione:</b> non è stato possibile contattare in privato: ${failedNames.join(", ")} ` +
      `(probabilmente hanno bloccato il bot).`
    );
  },
  panelUpdatedToast: "Lista aggiornata!",
  cardUpdatedToast: "Scheda aggiornata!",
};

const EN_STRINGS: Strings = {
  welcomeText:
    "🎅 <b>Welcome to Ninja Santa Bot!</b>\n\n" +
    "Organize a Secret Santa with friends directly on Telegram, with zero websites:\n" +
    "1️⃣ Create an event (budget, participant limit, notes)\n" +
    "2️⃣ Share the card in your group chat (just like a poll!)\n" +
    "3️⃣ Friends tap <b>Join</b> to enter\n" +
    "4️⃣ Run the draw: everyone receives their match in a private DM\n\n" +
    "🛡️ <b>Zero cliques guaranteed:</b> the draw creates one single closed cycle (no A↔B mutual pairs, no 3-person mini-cliques).\n" +
    "🧹 <b>Total privacy:</b> as soon as the draw finishes, all event data is wiped automatically.",
  helpText:
    "ℹ️ <b>Available commands</b>\n\n" +
    "• /new — Create a new Secret Santa\n" +
    "• /events — Manage your open events\n" +
    "• /cancel — Cancel current setup\n" +
    "• /help — Show this message\n\n" +
    "💡 <i>Note: each participant must tap «Join» and press Start in a private chat with the bot so it can DM their match.</i>",
  groupStartRedirect:
    "🎅 To organize or manage a Secret Santa, please message me in a private chat!",
  btnNewEvent: "🎄 New Secret Santa",
  btnMyEvents: "📋 My Events",
  btnHelp: "ℹ️ How it works",
  wizardLangPrompt: "🌍 Choose the event language (used for the group card and draw messages):",
  wizardTitlePrompt:
    "🏷️ What should this Secret Santa be called?\n\nType a title (e.g. <i>Office Christmas 2026</i>) or use the default:",
  btnDefaultTitle: "🎅 Secret Santa",
  wizardBudgetPrompt: "💶 What is the gift budget?\n\nPick an option or type a custom amount:",
  btnNoBudget: "🎁 No limit",
  budgetNoLimitLabel: "No limit",
  wizardMaxPrompt:
    "👥 Maximum number of participants?\n\n<i>At least 3 people are required to avoid mutual pairs and cliques.</i>\nPick an option or type a number:",
  btnUnlimited: "♾️ Unlimited",
  unlimitedLabel: "Unlimited",
  invalidMaxError: "⚠️ Please enter a whole number >= 3, or tap one of the buttons.",
  wizardNotesPrompt:
    "📝 Any extra rules or notes? (e.g. exchange date, location, gift ideas)\n\nType them now or tap Skip:",
  btnSkipNotes: "⏭️ Skip",
  wizardOrganizerJoinsPrompt: "🙋 Do you want to join the Secret Santa draw yourself?",
  btnYesJoin: "✅ Yes, count me in",
  btnNoOrganizeOnly: "👀 No, I'm just organizing",
  wizardCancelBtn: "❌ Cancel setup",
  wizardCancelled: "❌ Event setup cancelled.",
  wizardExpired: "⌛ Setup session expired. Send /new to start again.",
  myEventsEmpty: "📭 You have no open Secret Santa events right now.\nSend /new to create one!",
  myEventsHeader: "📋 <b>Your open Secret Santa events:</b>",
  eventNotFound: "⚠️ This event no longer exists (it may have already been drawn or cancelled).",
  eventClosedOrMissing: "⚠️ Event no longer available.",
  notOrganizer: "⛔ Only the organizer can do that.",
  btnShareInGroup: "📤 Share in group",
  btnInviteLink: "🔗 Invite link",
  btnRefresh: "🔄 Refresh",
  btnStartDraw: "🎲 Draw names!",
  btnCancelEvent: "🗑️ Cancel event",
  btnJoin: "🎁 Join",
  btnLeave: "🚪 Leave event",
  btnRefreshCard: "🔄 Refresh list",
  btnConfirmDraw: "✅ Yes, draw now!",
  btnConfirmCancel: "🗑️ Yes, delete event",
  btnBack: "⬅️ Back",
  drawConfirmTitle: (count) =>
    `🎲 <b>Confirm the draw?</b>\n\nCurrent participants: <b>${count}</b>.\n` +
    "Every participant will receive their match via private DM (zero mutual pairs, zero cliques).\n" +
    "Right after sending, all event data will be permanently deleted.",
  drawNeedMin3: (count) =>
    `⚠️ At least <b>3 participants</b> are needed to guarantee no mutual pairs or cliques (currently: ${count}).`,
  drawAlreadyInProgress: "⏳ Draw already in progress...",
  cancelConfirmText: "🗑️ Are you sure you want to cancel and permanently delete this Secret Santa?",
  eventCancelledText: (title) => `🗑️ Event <b>${escapeHtml(title)}</b> was cancelled and all data has been wiped.`,
  joinedSuccess: (title, count) =>
    `🎉 <b>You're in!</b>\n\nYou joined <b>${escapeHtml(title)}</b>.\nCurrent participants: <b>${count}</b>.\n\n` +
    "Once the organizer runs the draw, you'll receive your Secret Santa match right here in private! 🤫",
  alreadyJoined: (title) =>
    `✅ You already joined <b>${escapeHtml(title)}</b>!\nWait for the organizer to run the draw.`,
  eventFull: (title, max) =>
    `😔 Sorry, <b>${escapeHtml(title)}</b> has already reached its cap of <b>${max}</b> participants.`,
  leftSuccess: (title) => `🚪 You left <b>${escapeHtml(title)}</b>.`,
  notInEvent: "You are not registered in this event.",
  inviteLinkMessage: (title, url) =>
    `🔗 <b>Direct invite link for ${escapeHtml(title)}</b>\n\nShare this link with your friends or group:\n${escapeHtml(url)}`,
  inlineTitle: (title) => `🎅 Share: ${title}`,
  inlineDescription: (event) =>
    `Budget: ${event.budget} • Participants: ${event.participants.length}${event.maxParticipants ? `/${event.maxParticipants}` : ""}`,
  panelHeader: (event) => formatEventSummary(event, "en", true),
  groupCardOpen: (event) => formatEventSummary(event, "en", false),
  groupCardDrawn: (event) =>
    `🎅 <b>${escapeHtml(event.title)}</b> — <b>Draw completed!</b> 🎄\n\n` +
    `All <b>${event.participants.length}</b> participants received their Secret Santa match in private.\n` +
    `🧹 All event data has been wiped for privacy. Happy Secret Santa!`,
  groupCardCancelled: (title) =>
    `🗑️ <b>${escapeHtml(title)}</b> — Event cancelled by the organizer.`,
  privateAssignment: (event, receiver) =>
    `🎅 <b>Secret Santa: ${escapeHtml(event.title)}</b>\n\n` +
    `🤫 You are buying a gift for:\n👉 <b>${formatParticipantMention(receiver)}</b>\n\n` +
    `💶 <b>Budget:</b> ${escapeHtml(event.budget)}\n` +
    (event.notes ? `📝 <b>Notes:</b> ${escapeHtml(event.notes)}\n` : "") +
    `\nKeep it a secret! 🎁`,
  drawSuccessSummary: (title, total, failedNames) => {
    const base =
      `✅ <b>Draw completed for «${escapeHtml(title)}»!</b>\n\n` +
      `📩 DMs delivered: <b>${total - failedNames.length}/${total}</b>\n` +
      `🧹 All event data has been wiped from storage.`;
    if (failedNames.length === 0) {
      return base;
    }
    return (
      base +
      `\n\n⚠️ <b>Warning:</b> could not DM: ${failedNames.join(", ")} (they likely blocked the bot).`
    );
  },
  panelUpdatedToast: "List refreshed!",
  cardUpdatedToast: "Card refreshed!",
};

function formatEventSummary(event: SantaEvent, lang: Language, isPanel: boolean): string {
  const isIt = lang === "it";
  const maxStr =
    event.maxParticipants !== null
      ? `${event.participants.length}/${event.maxParticipants}`
      : `${event.participants.length} (${isIt ? "illimitati" : "unlimited"})`;

  const lines: string[] = [
    `🎅 <b>${escapeHtml(event.title)}</b>`,
    "",
    `👤 ${isIt ? "Organizzatore" : "Organizer"}: ${escapeHtml(event.organizerName)}`,
    `💶 Budget: <b>${escapeHtml(event.budget)}</b>`,
    `👥 ${isIt ? "Partecipanti" : "Participants"}: <b>${maxStr}</b>`,
  ];

  if (event.notes) {
    lines.push(`📝 ${isIt ? "Note" : "Notes"}: ${escapeHtml(event.notes)}`);
  }

  lines.push("");
  if (event.participants.length === 0) {
    lines.push(
      isIt
        ? "<i>Nessun partecipante ancora iscritto.</i>"
        : "<i>No participants joined yet.</i>"
    );
  } else {
    lines.push(isIt ? "<b>Iscritti:</b>" : "<b>Joined:</b>");
    event.participants.forEach((p, idx) => {
      lines.push(`${idx + 1}. ${formatParticipantName(p)}`);
    });
  }

  lines.push("");
  if (isPanel) {
    lines.push(
      isIt
        ? "<i>Condividi questo evento nel tuo gruppo Telegram. Quando siete almeno in 3, premi «Avvia estrazione!».</i>"
        : "<i>Share this event in your Telegram group. Once at least 3 people have joined, tap «Draw names!».</i>"
    );
  } else {
    lines.push(
      isIt
        ? "<i>Premi «Partecipa» qui sotto e poi Avvia nella chat privata con il bot per entrare nel sorteggio!</i>"
        : "<i>Tap «Join» below and press Start in the private chat with the bot to enter the draw!</i>"
    );
  }

  return lines.join("\n");
}

export function t(lang: Language): Strings {
  return lang === "it" ? IT_STRINGS : EN_STRINGS;
}
