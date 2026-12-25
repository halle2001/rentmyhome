// The sections a new home starts with, in Swedish and English, and an icon for each kind of section.
// Text that needs the host's own details is left empty (with a hint), so an unedited section stays hidden from guests.
// Rows marked secret (codes, passwords) are only shown to a guest close to and during their stay.

export const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const ICONS = {
  arrival: svg('<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
  entry: svg('<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M15 8l2 2"/>'),
  wifi: svg('<path d="M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0"/><circle cx="12" cy="19" r="1" fill="currentColor"/>'),
  tv: svg('<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>'),
  kitchen: svg('<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 21V3c-2 1.5-3 4-3 7h3"/>'),
  heating: svg('<path d="M12 3a3 3 0 0 0-3 3v8a4 4 0 1 0 6 0V6a3 3 0 0 0-3-3z"/><path d="M12 10v7"/>'),
  laundry: svg('<rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="13" r="4.5"/><path d="M7.5 6.5h.01M10.5 6.5h.01"/>'),
  waste: svg('<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/><path d="M10 11v6M14 11v6"/>'),
  rules: svg('<path d="M6 3h9l3 3v15H6z"/><path d="M9 10h6M9 14h6M9 18h4"/>'),
  checkout: svg('<path d="M14 4h5v16h-5"/><path d="M10 8l-4 4 4 4M6 12h10"/>'),
  emergency: svg('<path d="M12 3l9 16H3z"/><path d="M12 10v4M12 17h.01"/>'),
  local: svg('<path d="M3 21h18M5 21V10l7-5 7 5v11"/><path d="M10 21v-5h4v5"/>'),
  custom: svg('<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>')
};
export const KINDS = Object.keys(ICONS);
export const icon = kind => ICONS[kind] || ICONS.custom;

const row = (label, secret = false) => ({ label, value: "", secret });

/** kind → { title, hint, body, items } per language. */
export const TEMPLATES = {
  sv: [
    { kind: "arrival", title: "Ankomst och parkering", hint: "Hur hittar man hit, vilken dörr, var parkerar man? Ta gärna med busshållplats eller tåg.", items: [row("Parkering")] },
    { kind: "entry", title: "Nycklar och entré", hint: "Var nyckeln finns och hur man kommer in. Koder läggs som hemliga rader nedan.", items: [row("Nyckelbox finns"), row("Kod till nyckelbox", true), row("Portkod", true)] },
    { kind: "wifi", title: "Internet och wifi", hint: "Var routern står och hur man startar om den om något krånglar.", items: [row("Nätverk"), row("Lösenord", true)] },
    { kind: "tv", title: "TV och streaming", hint: "1. Slå på TV:n med …\n2. Välj ingång …\n3. Netflix / SVT Play finns under …", items: [] },
    { kind: "kitchen", title: "Kök och apparater", hint: "Diskmaskin, kaffebryggare, spis, ugn: vad är bra att veta?", items: [] },
    { kind: "heating", title: "Ventilation och värme", hint: "Hur man styr ventilationen (panel, fläkt, köksfläkt), höjer och sänker värmen, kamin, AC.", items: [] },
    { kind: "laundry", title: "Tvätt", hint: "Tvättmaskin, torktumlare eller tvättstuga, tvättmedel.", items: [] },
    { kind: "waste", title: "Sopor och återvinning", hint: "Var soptunnor och återvinning finns och vad som går vart.", items: [] },
    { kind: "rules", title: "Husregler", body: "- Ingen rökning inomhus\n- Inga fester\n- Tyst efter kl. 22\n- Säg till om något går sönder, det är lugnt", items: [] },
    { kind: "checkout", title: "Innan ni åker", body: "1. Diska eller starta diskmaskinen\n2. Ta ut soporna\n3. Stäng fönster och sänk värmen\n4. Släck lampor och lås dörren\n5. Lägg tillbaka nyckeln i nyckelboxen", items: [] },
    { kind: "emergency", title: "Nödläge och kontakter", hint: "Var säkringar, huvudkran och brandsläckare finns.", items: [{ label: "Nödnummer", value: "112", secret: false }, row("Värd"), row("Närmaste vårdcentral"), row("Säkringsskåp finns")] },
    { kind: "local", title: "Tips i närheten", hint: "Några ord om området. Lägg restauranger, bad, affärer och annat som egna tips ovan.", items: [] }
  ],
  en: [
    { kind: "arrival", title: "Arrival and parking", hint: "How to find the place, which door, where to park? Add the nearest bus stop or station.", items: [row("Parking")] },
    { kind: "entry", title: "Keys and entrance", hint: "Where the key is and how to get in. Put codes in the secret rows below.", items: [row("Key box location"), row("Key box code", true), row("Door code", true)] },
    { kind: "wifi", title: "Internet and Wi-Fi", hint: "Where the router is and how to restart it if something stops working.", items: [row("Network"), row("Password", true)] },
    { kind: "tv", title: "TV and streaming", hint: "1. Turn the TV on with …\n2. Choose input …\n3. Netflix / YouTube are under …", items: [] },
    { kind: "kitchen", title: "Kitchen and appliances", hint: "Dishwasher, coffee maker, hob, oven: what is good to know?", items: [] },
    { kind: "heating", title: "Ventilation and heating", hint: "How to control the ventilation (panel, fans, cooker hood), turn the heating up and down, stove, air conditioning.", items: [] },
    { kind: "laundry", title: "Laundry", hint: "Washing machine, dryer or laundry room, detergent.", items: [] },
    { kind: "waste", title: "Rubbish and recycling", hint: "Where the bins and recycling are, and what goes where.", items: [] },
    { kind: "rules", title: "House rules", body: "- No smoking indoors\n- No parties\n- Quiet after 10 pm\n- Tell us if something breaks, it's fine", items: [] },
    { kind: "checkout", title: "Before you leave", body: "1. Wash up or start the dishwasher\n2. Take out the rubbish\n3. Close the windows and turn the heating down\n4. Switch off the lights and lock the door\n5. Put the key back in the key box", items: [] },
    { kind: "emergency", title: "Emergency and contacts", hint: "Where the fuse box, water main and fire extinguisher are.", items: [{ label: "Emergency number", value: "112", secret: false }, row("Host"), row("Nearest doctor"), row("Fuse box location")] },
    { kind: "local", title: "Local tips", hint: "A few words about the area. Add restaurants, beaches, shops and more as tips above.", items: [] }
  ]
};

/** Sections for a new home, ready to save. */
export const starterSections = lang => (TEMPLATES[lang] || TEMPLATES.en).map((s, i) => ({
  kind: s.kind, title: s.title, body: s.body || "", items: s.items.map(x => ({ ...x })), position: i
}));
/** The writing hint for a section kind (shown as placeholder in the editor). */
export const hintFor = (kind, lang) => (TEMPLATES[lang] || TEMPLATES.en).find(s => s.kind === kind)?.hint || "";
