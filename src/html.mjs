import { SITE } from './config.mjs';

function head(title = SITE.title) {
  return `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
    <meta name="theme-color" content="#050a14"><title>${title}</title>
    <meta name="description" content="${SITE.description}"><link rel="icon" href="/assets/favicon.png"><link rel="stylesheet" href="/style.css">`;
}
const credit = `<footer class="original-footer"><p>Βασισμένο στο <a href="${SITE.repository}">OpenKrillion</a> · © 2026 OpenKrillion contributors · MIT</p></footer>`;
const settings = [
  ['lowPower','Εξοικονόμηση ενέργειας','Λιγότερη κίνηση στο φόντο.'],
  ['colorblind','Εντονότερη αντίθεση','Πιο φωτεινό κείμενο και διακριτά χρώματα βαθμίδων.'],
  ['corrections','Επιβεβαίωση ονόματος','Όταν γράφεις εναλλακτική ονομασία, έλεγξε την προτεινόμενη απάντηση πριν βαθμολογηθεί.'],
  ['clearRejected','Καθαρισμός απάντησης','Άδειασε το πεδίο μετά από άκυρη απάντηση.'],
];
export function homePage(env = {}) {
  return `<!doctype html><html lang="el"><head>${head()}</head><body data-phase="intro"><main id="game" aria-label="Abyssos · Ημερήσιο παιχνίδι γνώσεων"><canvas id="ocean" aria-label="Θάλασσα με κινούμενα γραφικά"></canvas><div class="vignette" aria-hidden="true"></div><div class="danger-glow" aria-hidden="true"></div><div class="crt" aria-hidden="true"></div><div class="flash" aria-hidden="true"></div>
  <button id="menu-btn" class="square menu-btn" aria-label="Άνοιγμα μενού" aria-haspopup="dialog">☰</button>
  <div class="utility"><button class="square" id="mute-btn" aria-label="Σίγαση" aria-pressed="false">◀Ⅰ</button><button class="square" id="settings-btn" aria-label="Ρυθμίσεις" aria-haspopup="dialog">⚙</button><button class="square" id="wardrobe-btn" aria-label="Επιλογή συντρόφου" aria-haspopup="dialog"><svg viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M6 2h2v2h4V2h2v2h2v2h2v4h-4v8H6v-8H2V6h2V4h2z"/></svg></button></div>
  <header class="hero" id="hero"><h1 aria-label="Abyssos"><span class="hero-word">${[...'ABYSSOS'].map((letter,i) => `<span style="--letter:${i}">${letter}</span>`).join('')}</span></h1><p class="tagline">Η ημερήσια κατάδυση</p><p class="subline">7 ερωτήσεις · 25 δευτερόλεπτα ανά γύρο</p></header>
  <section class="hud" aria-label="Πρόοδος κατάδυσης"><div class="hud-pod pixel-frame"><span>ΒΑΘΟΣ</span><strong id="depth">0m</strong></div><div class="round-progress"><div id="round-dots">${Array.from({length:7},(_,i)=>`<i data-round="${i}"></i>`).join('')}</div><span id="round-label">ΕΠΙΦΑΝΕΙΑ</span></div><div class="hud-pod pixel-frame"><span>ΠΟΝΤΟΙ</span><strong id="score">0</strong></div></section>
  <button id="mascot" class="mascot" aria-label="Χαιρέτησε τον σύντροφό σου" title="Σύντροφος"><img src="/assets/krill.svg" width="56" height="56" alt="Κριλ"><span>μπλουπ!</span></button>
  <section id="prompt-card" class="prompt-card pixel-frame" aria-live="polite" hidden><p class="eyebrow" id="prompt-number">ΓΥΡΟΣ 1 ΑΠΟ 7</p><h2 id="prompt-text"></h2><p class="hint" id="prompt-rule"></p></section>
  <section id="landing" class="landing pixel-frame" aria-live="polite" hidden><img id="land-icon" class="land-icon" src="/assets/plankton.svg" alt="" width="88" height="88"><p class="eyebrow" id="land-tier"></p><h2 id="land-answer"></h2><p id="land-points"></p><p id="land-quip"></p></section>
  <div id="falling-answer" class="falling-answer" hidden></div><div id="tier-ladder" class="tier-ladder" aria-hidden="true" hidden></div>
  <div class="intro" id="intro"><details class="how-to"><summary>Πώς παίζεται</summary><ul><li>Γράψε μία απάντηση σε κάθε ερώτηση.</li><li>Κάθε πόντος σε κατεβάζει 10 μέτρα.</li><li>Η πιλοτική επτάδα επαναλαμβάνεται κάθε μέρα, με νέα προσπάθεια τα μεσάνυχτα ώρα Ελλάδας.</li></ul></details>
    <button id="start-btn" class="begin-btn">▼ Κατάδυση ▼</button>
    <div class="intro-meta"><span id="day-number">Ημέρα …</span><nav><button id="logbook-btn">Ιστορικό</button><button id="guide-btn">Οδηγός</button><button id="practice-btn">Εξάσκηση</button></nav></div>
    <p id="boot-error" class="error" hidden></p></div>
  <div id="answer-dock" class="answer-dock" hidden><div class="answer-status" role="status" id="answer-status"></div><form id="answer-form" autocomplete="off"><div class="timer" aria-label="Δευτερόλεπτα που απομένουν"><span id="timer-number">25</span><svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="25"/><circle class="timer-ring" cx="30" cy="30" r="25"/></svg></div><div class="input-wrap"><label class="sr-only" for="answer">Η απάντησή σου</label><input id="answer" name="answer" placeholder="Απάντηση…" maxlength="256" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="send"><div class="time-bar"></div></div><button id="submit-btn" type="submit">Υποβολή</button></form></div><p class="preview-label pixel-frame" id="preview-label" hidden></p>
  <div class="next-wrap" id="next-wrap" hidden><button class="next-btn" id="next-btn">Συνέχεια ▼</button></div>
  <section class="results" id="results" aria-label="Αποτελέσματα" hidden tabindex="-1"></section>
  <noscript><div class="noscript">Ενεργοποίησε τη JavaScript για να παίξεις.</div></noscript></main>
  <dialog id="menu-dialog" class="panel"><button class="close" data-close aria-label="Κλείσιμο μενού">×</button><h2>Μενού</h2>
    <nav class="menu-nav"><button data-action="daily">Ημερήσια κατάδυση</button><button data-action="practice">Εξάσκηση</button><button data-action="logbook">Ιστορικό</button><button data-action="guide">Οδηγός</button><button data-action="settings">Ρυθμίσεις</button><a href="/about">Σχετικά με το Abyssos</a><a href="/privacy">Απόρρητο</a></nav></dialog>
  <dialog id="settings-dialog" class="panel"><button class="close" data-close aria-label="Κλείσιμο ρυθμίσεων">×</button><h2>Ρυθμίσεις</h2>
    ${settings.map(([key,title,help]) => `<label class="setting"><span><strong>${title}</strong><small>${help}</small></span><input type="checkbox" data-setting="${key}"><span class="toggle" aria-hidden="true"></span></label>`).join('')}
    <p><a href="/privacy">Απόρρητο</a> · <a href="/about">Σχετικά</a></p></dialog>
  <dialog id="wardrobe-dialog" class="panel"><button class="close" data-close aria-label="Κλείσιμο">×</button><h2>Σύντροφος κατάδυσης</h2><div id="buddy-list" class="buddy-list"></div><p class="muted">Οι συνεχόμενες ημέρες παιχνιδιού ξεκλειδώνουν συντρόφους.</p></dialog>
  <dialog id="logbook-dialog" class="panel"><button class="close" data-close aria-label="Κλείσιμο">×</button><h2>Οι βουτιές μου</h2><div id="logbook-content"></div><button id="export-history" class="quiet">Εξαγωγή ιστορικού ↓</button></dialog>
  <details id="guide" class="guide-panel"><summary class="guide-toggle">Οδηγός</summary><div class="guide-sheet"><button class="close" id="close-guide" aria-label="Κλείσιμο οδηγού">×</button><article class="guide-content">
    <h2>Πώς παίζεται το Abyssos</h2><p>Διάβασε την ερώτηση και τον κανόνα της. Μετά την προεπισκόπηση έχεις 25 δευτερόλεπτα για να γράψεις μία απάντηση. Πάτησε Enter ή «Υποβολή». Αν η απάντηση δεν αναγνωριστεί, μπορείς να ξαναδοκιμάσεις όσο τρέχει ο χρόνος.</p>
    <h3>Πόντοι και βάθος</h3><p>Κάθε αποδεκτή απάντηση δίνει 10, 15, 30, 60, 85 ή 100 πόντους. Οι βαθμίδες είναι επιλογές των συντακτών για την πιλοτική έκδοση. Κάθε πόντος αντιστοιχεί σε 10 μέτρα βάθους. Μετά τον έβδομο γύρο πάτησε «Αποτελέσματα» και άνοιξε κάθε ερώτηση για να δεις τις απαντήσεις και τις πηγές της.</p>
    <h3>Ημερήσια προσπάθεια και εξάσκηση</h3><p>Όλοι παίζουν την ίδια επτάδα. Η ημερήσια προσπάθεια ανανεώνεται τα μεσάνυχτα στην Αθήνα. Στην πιλοτική έκδοση η επτάδα παραμένει η ίδια και στην εξάσκηση.</p>${credit}</article></div></details>
  <script type="module" src="/app.mjs"></script><script id="runtime-config" type="application/json">${JSON.stringify({local:env.LOCAL_DEVELOPMENT === 'true'})}</script></body></html>`;
}
export function infoPage(path) {
  const privacy = path === '/privacy';
  const title = privacy ? 'Απόρρητο' : 'Σχετικά με το Abyssos';
  return `<!doctype html><html lang="el"><head>${head(title)}</head><body class="info-page"><main><a href="/">← Επιστροφή στο παιχνίδι</a><h1>${title}</h1>
    <p>${privacy ? 'Οι προτιμήσεις και το ιστορικό αποθηκεύονται στο πρόγραμμα περιήγησης. Το τοπικό παιχνίδι χρησιμοποιεί ένα τυχαίο αναγνωριστικό cookie για να συνεχίζεις τη βουτιά σου. Η τοπική βάση κρατά τις απαντήσεις, τους πόντους και τους χρόνους των γύρων, καθώς και τυχόν αξιολογήσεις ή προτάσεις σου.' : 'Το Abyssos είναι ένα ελληνικό παιχνίδι γνώσεων επτά γύρων. Ο κώδικας και τα γραφικά προέρχονται από το έργο OpenKrillion με άδεια MIT. Οι ερωτήσεις και οι πιλοτικές βαθμίδες δημιουργήθηκαν για το Abyssos.'}</p>${credit}</main></body></html>`;
}
