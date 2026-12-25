// Swedish and English interface texts, and date formats. A test checks both languages have every key.
import { lsGet, lsSet } from "./util.js";

export const T = {
  en: {
    appTitle: "Rent My Home",
    appIntro: "Everything your guests need to know, in one place on their phone: keys, Wi-Fi, TV, rules and check-out.",
    guestTitle: "I'm a guest", guestIntro: "Log in with the guest code from your host. It works from booking until the day after you leave.", guestCode: "Guest code", open: "Open",
    hostTitle: "I'm renting out my home", hostIntro: "Sign in to write the guide for your home and send it to each guest.",
    signIn: "Sign in", back: "Back", signInIntro: "No password: we email you a code.", email: "Email",
    sendCode: "Email me a code", sendAgain: "Send a new code", codeSent: e => `We sent a code to ${e}. You can also open the link in the email on this device.`,
    codeFromMail: "Code from the email", or: "or", google: "Continue with Google",
    yourHomes: "Your homes", homesIntro: "Pick a home to edit its guide and send it to guests.", addHome: "Add a home",
    account: "Account", signOut: "Sign out", deleteAccount: "Delete my data", deleteDemo: "Delete everything on this device",
    deleteAccountNote: "Removes your homes, guides and stays (homes you share with a co-host pass to them). Guest links to removed homes stop working. To also remove your login, write to us.",
    deleteDemoNote: "Removes the homes saved on this device.",
    demoNote: "<b>Demo mode.</b> Homes are saved only on this device, and guest links only open here. Connect Neon (see docs/neon-setup.md) to send guides to guests.",
    privacy: "Privacy",
    privacyText: "<p><b>Hosts:</b> we store your email address (for signing in) and what you write in your guides and stays: guest names, dates and messages. Only you can see and change it.</p><p><b>Guests:</b> you do not need an account; your guest code is your access. The guide for your stay is saved on your phone so it works without a connection. Codes and passwords are shown only shortly before and during your stay.</p><p>Data is stored with Neon in the EU (Frankfurt). Deleting your data removes it at once. We use no tracking or ads.</p>",
    privacyContact: "Questions about your data:", loadErr: "Could not load. Try again.", retry: "Try again", notFound: "Not found.",
    newHomeIntro: "You get a starter guide with the usual sections (keys, Wi-Fi, TV, rules, check-out …). Fill in what fits; empty sections are hidden from guests.",
    homeName: "Name of the home", homeNameEx: "e.g. Cabin by the lake", address: "Address", guideLang: "Language of the starter guide", createHome: "Create home",
    tab_guide: "Guide", tab_stays: "Guests", tab_hosts: "Hosts", tab_details: "Details",
    guideHelp: "Tap a section to write it. Empty sections are hidden from guests.",
    emptyHidden: "Empty, hidden", rows: n => n === 1 ? "1 row" : `${n} rows`, moveUp: "Move up", moveDown: "Move down",
    addSection: "Add section", preview: "Preview",
    st_upcoming: "Upcoming", st_current: "Staying now", st_past: "Past", nights: n => n === 1 ? "1 night" : `${n} nights`,
    share: "Send", copyLink: "Copy link", edit: "Edit",
    staysHelp: n => `Add a stay for each booking and send the guest their link. Codes and passwords show ${n === 0 ? "on the day of arrival" : n === 1 ? "from the day before arrival" : `from ${n} days before arrival`} until check-out.`,
    addStay: "Add a guest stay", editStay: "Edit stay", noStays: "No upcoming stays.", pastStays: n => `Past stays (${n})`,
    welcome: "Welcome text", welcomeEx: "A few words to all guests: welcome, the house, what you like about the area …",
    checkinTime: "Check-in from", checkoutTime: "Check-out by", hostName: "Host name", hostPhone: "Host phone",
    unlockDays: "Show codes and passwords", unlockOpt: n => n === 0 ? "On the day of arrival" : n === 1 ? "From the day before arrival" : `From ${n} days before arrival`,
    timezone: "Time zone", save: "Save", deleteHome: "Delete home", saved: "Saved", deleted: "Deleted",
    icon: "Icon", title: "Title", text: "Text", textEx: "Write what guests need to know.",
    textHelp: "Start lines with “- ” for a list or “1. ” for steps. **Bold** text, web addresses become links.",
    rowsTitle: "Rows", rowsHelp: "Short facts guests can copy, e.g. Wi-Fi password. Rows marked secret show only close to and during a stay.",
    addRow: "Add row", label: "Label", value: "Value", secret: "Secret", removeRow: "Remove row", deleteSection: "Delete section",
    guestName: "Guest name", arrive: "Arrival", depart: "Departure", personalMsg: "Personal message (optional)",
    personalMsgEx: "Hi! Looking forward to having you …", deleteStay: "Delete stay", datesErr: "Departure must be on or after arrival.",
    previewNote: "Preview: this is what guests see. Here every row is shown; a guest sees secret rows only close to and during their stay.",
    badCode: "That is not a guest code. It has 10 letters and digits, like ABCDE-12345.",
    codeNotFound: "No guide was found for that code. Check it with your host.",
    hello: n => `Welcome, ${n}!`, checkin: "Check-in", checkout: "Check-out", from: x => `from ${x}`, by: x => `by ${x}`,
    shownFrom: d => `shown from ${d}`, copy: "Copy", copied: "Copied",
    lockedNote: d => `Door codes and passwords are shown from ${d}`, lockedAfter: () => "Your stay has ended, so codes and passwords are no longer shown.",
    savedCopy: d => `Saved copy from ${d}. Updating …`, contents: "Contents", emptyGuide: "The host has not written the guide yet.",
    yourHost: "Your host", call: "Call", sms: "Text", otherCode: "Other code",
    tapAgain: "Tap again to delete", shareText: (g, h, c) => `Hi ${g}! Here is the guide to ${h}: keys, Wi-Fi and everything else for your stay. Guest code: ${c}`,
    copiedShare: "Message and link copied. Paste it to your guest.", copiedLink: "Link copied",
    newStayToast: c => `Guest code ${c}. Tap Send to share it.`,
    offlineMsg: "No connection. Saved guides still work.", offlineErr: "No connection. Try again when you are online.", saveErr: "Something went wrong. Try again.",
    loading: "Loading …", home: "Home",
    installTitle: "Put it on your home screen", installText: "Then it opens like an app, also without a connection.",
    iosSteps: ["Tap Share in Safari", "Choose Add to Home Screen"], otherSteps: ["Open the browser menu", "Choose Install app or Add to Home screen"],
    installBtn: "Install", notNow: "Not now",
    needsCloud: "This needs the Neon database (it is not available in demo mode).",
    hostsHelp: "Everyone here can edit the guide and the guest stays. You can invite as many co-hosts as you like.",
    inviteHost: "Invite a co-host", inviteReady: "Invite link", inviteReadyHelp: "Send the link to one person. They open it and sign in with their own email. It is valid for 7 days and works once.", leaveHome: "Stop hosting this home", thisDevice: "This device", you: "you",
    roleOwner: "Owner", roleHost: "Host", remove: "Remove",
    inviteText: h => `You're invited to help host ${h} in Rent My Home. Open the link and sign in:`, inviteCopied: "Invite link copied. Send it to your co-host.",
    inviteGone: "This invite is no longer valid. Ask for a new link.", invitedSignIn: "You have been invited to help host this home. Sign in (or create an account) to accept.",
    invitedTitle: "Invitation to host", invitedAccept: "You have been invited to help host this home.", acceptInvite: "Accept and become host", joined: "You are now a host", left: "You no longer host this home",
    placesTitle: "Your tips", placesHelp: "What would you recommend? Tap a category to add a place. Only the name is required.",
    placeName: "Name", placeCat: "Category", placeNote: "Description", placeDistance: "Distance", placeDistanceEx: "e.g. 10 min walk", placeAddress: "Address or map link", placeHours: "Opening hours", placeHoursEx: "e.g. Tue–Sun 5–10 pm",
    placePhone: "Phone", placeWeb: "Website", placeBooking: "Booking link", removePlace: "Remove tip", newPlace: "New tip",
    placeNoName: "Give every tip a name.", placeBadUrl: n => `The web address for ${n} does not look right.`, placeMax: n => `At most ${n} tips.`, places: n => n === 1 ? "1 tip" : `${n} tips`,
    bookTable: "Book a table", book: "Book", map: "Map", website: "Website", allPlaces: "All", placeFilter: "Show category",
    cat_restaurant: "Restaurants", cat_cafe: "Cafés and bakeries", cat_bar: "Bars and nightlife", cat_grocery: "Groceries", cat_shopping: "Shops", cat_beach: "Beaches and swimming", cat_nature: "Walks and nature",
    cat_activity: "Activities and sport", cat_kids: "For children", cat_sights: "Sights and culture", cat_transport: "Transport and charging", cat_health: "Pharmacy and care", cat_other: "Other",
    note_restaurant: "What is good here? Do you need to book?", note_cafe: "What should guests try?", note_bar: "What is it like, and when is it best?", note_grocery: "What do they have? Late opening, parcels, alcohol?", note_shopping: "What can you find here?",
    note_beach: "Sand or rocks, jetty, toilets, parking, good for children?", note_nature: "How long is the walk, where does it start, does a pushchair work?", note_activity: "What can you do, what does it cost, need to book?", note_kids: "What ages does it suit?",
    note_sights: "What is worth seeing?", note_transport: "Which line, where to, how do you buy a ticket or start charging?", note_health: "When should you go here?", note_other: "What do guests need to know?",
    mediaTitle: "Photos and video", mediaHelp: "E.g. the remote control, the key box or the ventilation panel. Photos are made smaller; videos up to 50 MB.",
    addMedia: "Add photo or video", removeMedia: "Remove", mediaMax: n => `At most ${n} per section.`,
    mediaTooBig: "That video is larger than 50 MB. Try a shorter clip.", mediaBadType: "Only photos and videos can be added.",
    uploading: (i, n) => `Uploading ${i} of ${n} …`,
    accessUntil: d => `access until ${d}`, accessEnded: "Your stay is over and this guest login has ended. Thank you for staying!",
  },
  sv: {
    appTitle: "Rent My Home",
    appIntro: "Allt dina gäster behöver veta, samlat i telefonen: nycklar, wifi, TV, regler och utcheckning.",
    guestTitle: "Jag är gäst", guestIntro: "Logga in med gästkoden från din värd. Den gäller från bokningen till dagen efter avresan.", guestCode: "Gästkod", open: "Öppna",
    hostTitle: "Jag hyr ut mitt boende", hostIntro: "Logga in för att skriva guiden till ditt boende och skicka den till varje gäst.",
    signIn: "Logga in", back: "Tillbaka", signInIntro: "Inget lösenord: vi mejlar en kod.", email: "Mejl",
    sendCode: "Mejla mig en kod", sendAgain: "Skicka en ny kod", codeSent: e => `Vi har skickat en kod till ${e}. Du kan också öppna länken i mejlet på den här enheten.`,
    codeFromMail: "Kod från mejlet", or: "eller", google: "Fortsätt med Google",
    yourHomes: "Dina boenden", homesIntro: "Välj ett boende för att ändra guiden och skicka den till gäster.", addHome: "Lägg till boende",
    account: "Konto", signOut: "Logga ut", deleteAccount: "Radera mina uppgifter", deleteDemo: "Radera allt på den här enheten",
    deleteAccountNote: "Tar bort dina boenden, guider och vistelser (boenden du delar med en medvärd går över till den). Gästlänkar till borttagna boenden slutar fungera. Vill du även ta bort inloggningen, skriv till oss.",
    deleteDemoNote: "Tar bort boendena som sparats på den här enheten.",
    demoNote: "<b>Demoläge.</b> Boenden sparas bara på den här enheten och gästlänkar öppnas bara här. Koppla Neon (se docs/neon-setup.md) för att skicka guider till gäster.",
    privacy: "Integritet",
    privacyText: "<p><b>Värdar:</b> vi sparar din mejladress (för inloggning) och det du skriver i guider och vistelser: gästnamn, datum och meddelanden. Bara du kan se och ändra det.</p><p><b>Gäster:</b> du behöver inget konto. Guiden för din vistelse sparas i telefonen så att den fungerar utan uppkoppling. Koder och lösenord visas bara strax före och under vistelsen.</p><p>Data lagras hos Neon i EU (Frankfurt). Raderar du dina uppgifter försvinner de direkt. Ingen spårning, ingen reklam.</p>",
    privacyContact: "Frågor om dina uppgifter:", loadErr: "Kunde inte ladda. Försök igen.", retry: "Försök igen", notFound: "Hittades inte.",
    newHomeIntro: "Du får en färdig startguide med de vanliga delarna (nycklar, wifi, TV, regler, utcheckning …). Fyll i det som passar; tomma delar döljs för gäster.",
    homeName: "Boendets namn", homeNameEx: "t.ex. Stugan vid sjön", address: "Adress", guideLang: "Språk för startguiden", createHome: "Skapa boende",
    tab_guide: "Guide", tab_stays: "Gäster", tab_hosts: "Värdar", tab_details: "Uppgifter",
    guideHelp: "Tryck på en del för att skriva den. Tomma delar döljs för gäster.",
    emptyHidden: "Tom, dold", rows: n => n === 1 ? "1 rad" : `${n} rader`, moveUp: "Flytta upp", moveDown: "Flytta ned",
    addSection: "Lägg till del", preview: "Förhandsvisa",
    st_upcoming: "Kommande", st_current: "Bor här nu", st_past: "Tidigare", nights: n => n === 1 ? "1 natt" : `${n} nätter`,
    share: "Skicka", copyLink: "Kopiera länk", edit: "Ändra",
    staysHelp: n => `Lägg till en vistelse för varje bokning och skicka länken till gästen. Koder och lösenord visas ${n === 0 ? "från ankomstdagen" : n === 1 ? "från dagen före ankomst" : `från ${n} dagar före ankomst`} till utcheckning.`,
    addStay: "Lägg till gästvistelse", editStay: "Ändra vistelse", noStays: "Inga kommande vistelser.", pastStays: n => `Tidigare vistelser (${n})`,
    welcome: "Välkomsttext", welcomeEx: "Några ord till alla gäster: välkommen, om huset, vad du gillar med området …",
    checkinTime: "Incheckning från", checkoutTime: "Utcheckning senast", hostName: "Värdens namn", hostPhone: "Värdens telefon",
    unlockDays: "Visa koder och lösenord", unlockOpt: n => n === 0 ? "Från ankomstdagen" : n === 1 ? "Från dagen före ankomst" : `Från ${n} dagar före ankomst`,
    timezone: "Tidszon", save: "Spara", deleteHome: "Radera boende", saved: "Sparat", deleted: "Raderat",
    icon: "Ikon", title: "Rubrik", text: "Text", textEx: "Skriv det gästerna behöver veta.",
    textHelp: "Börja rader med ”- ” för en lista eller ”1. ” för steg. **Fet** text, webbadresser blir länkar.",
    rowsTitle: "Rader", rowsHelp: "Korta uppgifter som gäster kan kopiera, t.ex. wifi-lösenord. Rader markerade hemliga visas bara strax före och under en vistelse.",
    addRow: "Lägg till rad", label: "Benämning", value: "Värde", secret: "Hemlig", removeRow: "Ta bort rad", deleteSection: "Radera del",
    guestName: "Gästens namn", arrive: "Ankomst", depart: "Avresa", personalMsg: "Personligt meddelande (valfritt)",
    personalMsgEx: "Hej! Vi ser fram emot att ha er här …", deleteStay: "Radera vistelse", datesErr: "Avresan måste vara samma dag eller efter ankomsten.",
    previewNote: "Förhandsvisning: så här ser gästerna guiden. Här visas alla rader; en gäst ser hemliga rader bara strax före och under sin vistelse.",
    badCode: "Det är ingen gästkod. Den har 10 bokstäver och siffror, som ABCDE-12345.",
    codeNotFound: "Ingen guide hittades för koden. Kolla den med din värd.",
    hello: n => `Välkommen, ${n}!`, checkin: "Incheckning", checkout: "Utcheckning", from: x => `från ${x}`, by: x => `senast ${x}`,
    shownFrom: d => `visas från ${d}`, copy: "Kopiera", copied: "Kopierat",
    lockedNote: d => `Portkoder och lösenord visas från ${d}`, lockedAfter: () => "Vistelsen är slut, så koder och lösenord visas inte längre.",
    savedCopy: d => `Sparad kopia från ${d}. Uppdaterar …`, contents: "Innehåll", emptyGuide: "Värden har inte skrivit guiden än.",
    yourHost: "Din värd", call: "Ring", sms: "SMS", otherCode: "Annan kod",
    tapAgain: "Tryck igen för att radera", shareText: (g, h, c) => `Hej ${g}! Här är guiden till ${h}: nycklar, wifi och allt annat för er vistelse. Gästkod: ${c}`,
    copiedShare: "Meddelande och länk kopierade. Klistra in till gästen.", copiedLink: "Länken kopierad",
    newStayToast: c => `Gästkod ${c}. Tryck Skicka för att dela den.`,
    offlineMsg: "Ingen uppkoppling. Sparade guider fungerar ändå.", offlineErr: "Ingen uppkoppling. Försök igen när du är online.", saveErr: "Något gick fel. Försök igen.",
    loading: "Laddar …", home: "Hem",
    installTitle: "Lägg den på hemskärmen", installText: "Då öppnas den som en app, även utan uppkoppling.",
    iosSteps: ["Tryck på Dela i Safari", "Välj Lägg till på hemskärmen"], otherSteps: ["Öppna webbläsarens meny", "Välj Installera app eller Lägg till på startskärmen"],
    installBtn: "Installera", notNow: "Inte nu",
    needsCloud: "Det här kräver Neon-databasen (finns inte i demoläget).",
    hostsHelp: "Alla här kan ändra guiden och gästvistelserna. Du kan bjuda in så många medvärdar du vill.",
    inviteHost: "Bjud in medvärd", inviteReady: "Inbjudningslänk", inviteReadyHelp: "Skicka länken till en person. Personen öppnar den och loggar in med sin egen e-post. Länken gäller i 7 dagar och kan användas en gång.", leaveHome: "Sluta vara värd för boendet", thisDevice: "Den här enheten", you: "du",
    roleOwner: "Ägare", roleHost: "Värd", remove: "Ta bort",
    inviteText: h => `Du är inbjuden att vara värd för ${h} i Rent My Home. Öppna länken och logga in:`, inviteCopied: "Inbjudningslänken kopierad. Skicka den till din medvärd.",
    inviteGone: "Inbjudan gäller inte längre. Be om en ny länk.", invitedSignIn: "Du har blivit inbjuden att vara värd för boendet. Logga in (eller skapa konto) för att tacka ja.",
    invitedTitle: "Inbjudan att vara värd", invitedAccept: "Du har blivit inbjuden att vara värd för boendet.", acceptInvite: "Tacka ja och bli värd", joined: "Nu är du värd", left: "Du är inte längre värd för boendet",
    placesTitle: "Dina tips", placesHelp: "Vad vill du rekommendera? Tryck på en kategori för att lägga till ett ställe. Bara namnet måste fyllas i.",
    placeName: "Namn", placeCat: "Kategori", placeNote: "Beskrivning", placeDistance: "Avstånd", placeDistanceEx: "t.ex. 10 min promenad", placeAddress: "Adress eller kartlänk", placeHours: "Öppettider", placeHoursEx: "t.ex. tis–sön 17–22",
    placePhone: "Telefon", placeWeb: "Webbplats", placeBooking: "Bokningslänk", removePlace: "Ta bort tips", newPlace: "Nytt tips",
    placeNoName: "Ge varje tips ett namn.", placeBadUrl: n => `Webbadressen för ${n} ser inte rätt ut.`, placeMax: n => `Högst ${n} tips.`, places: n => `${n} tips`,
    bookTable: "Boka bord", book: "Boka", map: "Karta", website: "Webbplats", allPlaces: "Alla", placeFilter: "Visa kategori",
    cat_restaurant: "Restauranger", cat_cafe: "Kaféer och bagerier", cat_bar: "Barer och uteliv", cat_grocery: "Mataffärer", cat_shopping: "Affärer", cat_beach: "Badstränder och bad", cat_nature: "Strövområden och natur",
    cat_activity: "Aktiviteter och sport", cat_kids: "För barnen", cat_sights: "Sevärdheter och kultur", cat_transport: "Resor och laddning", cat_health: "Apotek och vård", cat_other: "Övrigt",
    note_restaurant: "Vad är gott här? Behöver man boka?", note_cafe: "Vad ska gästerna prova?", note_bar: "Hur är stämningen och när är det bäst?", note_grocery: "Vad finns här? Sent öppet, paket, Systembolag intill?", note_shopping: "Vad kan man hitta här?",
    note_beach: "Sand eller klippor, brygga, toalett, parkering, barnvänligt?", note_nature: "Hur lång är rundan, var börjar den, går det med barnvagn?", note_activity: "Vad kan man göra, vad kostar det, behöver man boka?", note_kids: "Vilka åldrar passar det?",
    note_sights: "Vad är värt att se?", note_transport: "Vilken linje, vart, hur köper man biljett eller startar laddningen?", note_health: "När ska man vända sig hit?", note_other: "Vad behöver gästerna veta?",
    mediaTitle: "Foton och video", mediaHelp: "T.ex. fjärrkontrollen, nyckelboxen eller ventilationspanelen. Foton görs mindre; video upp till 50 MB.",
    addMedia: "Lägg till foto eller video", removeMedia: "Ta bort", mediaMax: n => `Högst ${n} per del.`,
    mediaTooBig: "Videon är större än 50 MB. Prova ett kortare klipp.", mediaBadType: "Bara foton och video kan läggas till.",
    uploading: (i, n) => `Laddar upp ${i} av ${n} …`,
    accessUntil: d => `åtkomst till ${d}`, accessEnded: "Vistelsen är slut och gästinloggningen har upphört. Tack för besöket!",
  }
};

let cur = lsGet("rmh-lang", null) || (/^(sv|nb|nn|no|da)\b/i.test(navigator.language || "") ? "sv" : "en");
const listeners = [];
export const lang = () => cur;
export function setLang(l) { cur = l; lsSet("rmh-lang", l); applyStatic(); listeners.forEach(f => f()); }
export const onLangChange = f => listeners.push(f);
export function t(key, ...args) {
  const v = T[cur][key] ?? T.en[key] ?? key;
  return typeof v === "function" ? v(...args) : v;
}
const locale = () => cur === "sv" ? "sv-SE" : "en-GB";
const asDate = iso => new Date(iso + "T12:00:00Z");
/** "20 Dec" / "20 dec." with the weekday: "Sat 20 Dec". */
export const fmtDate = iso => iso ? new Intl.DateTimeFormat(locale(), { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(asDate(iso)) : "";
export function fmtRange(a, b) {
  if (!a || !b) return "";
  const f = o => new Intl.DateTimeFormat(locale(), { ...o, timeZone: "UTC" });
  return a.slice(0, 7) === b.slice(0, 7)
    ? `${f({ day: "numeric" }).format(asDate(a))}–${f({ day: "numeric", month: "short" }).format(asDate(b))}`
    : `${f({ day: "numeric", month: "short" }).format(asDate(a))} – ${f({ day: "numeric", month: "short" }).format(asDate(b))}`;
}
/** Static texts in index.html: data-i18n (text) and data-i18n-aria (aria-label). */
export function applyStatic() {
  if (typeof document === "undefined") return;
  document.documentElement.lang = cur;
  document.querySelectorAll("[data-i18n]").forEach(el => el.textContent = t(el.dataset.i18n));
  document.querySelectorAll("[data-i18n-aria]").forEach(el => el.setAttribute("aria-label", t(el.dataset.i18nAria)));
  document.querySelectorAll(".lang button").forEach(b => b.setAttribute("aria-pressed", String(b.lang === cur)));
}
