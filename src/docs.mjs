import { SITE } from './config.mjs';

export function documents(site = SITE) {
  const brief = `# ${site.name}\n\n${site.description}\n\nΗ κοινή ημερήσια προσπάθεια ανανεώνεται τα μεσάνυχτα στη ζώνη Europe/Athens. Η πιλοτική επτάδα επαναλαμβάνεται.\n`;
  const pricing = `# ${site.name} · Πρόσβαση\n\nΤο τοπικό παιχνίδι και η εξάσκηση είναι δωρεάν.\n`;
  const models = `# ${site.name} · Κανόνες\n\nΟ διακομιστής ελέγχει τις απαντήσεις σε ανεξάρτητη ελληνική τράπεζα με δηλωμένες εναλλακτικές γραφές. Οι συντάκτες έχουν ορίσει τους πόντους κάθε απάντησης. Το παιχνίδι λειτουργεί χωρίς μοντέλα τεχνητής νοημοσύνης.\n`;
  return { '/llms.txt': brief, '/pricing.md': pricing, '/models.md': models, '/llms-full.txt': [brief, pricing, models].join('\n') };
}
