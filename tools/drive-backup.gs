// Omnisoft Gym — αντίγραφο της βάσης στο Google Drive (Google Apps Script, script.google.com)
// Κάθε πρωί κατεβάζει το πιο πρόσφατο νυχτερινό αντίγραφο από το Supabase και το βάζει στον φάκελο του Drive.
// Κρατά τα 30 πιο πρόσφατα αρχεία. Ρύθμιση: βάλτε το BACKUP_KEY και τρέξτε μία φορά τη setup().
// Το κλειδί: Supabase → SQL editor → select value from private.app_secrets where name = 'backup_key';
const BACKUP_URL = 'https://zxmjedbxvgunxkftkxjw.supabase.co/functions/v1/backup';
const BACKUP_KEY = 'ΒΑΛΤΕ_ΕΔΩ_ΤΟ_ΚΛΕΙΔΙ';
const FOLDER_ID = '1HmIZGtESD0y3xP6172pZqlHA1idrRreW';   // «Omnisoft Gym - Αντίγραφα βάσης»
const KEEP = 30;

function backupToDrive() {
  const r = UrlFetchApp.fetch(BACKUP_URL, { method: 'post', contentType: 'application/json', payload: '{}',
    headers: { 'x-backup-key': BACKUP_KEY }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('Αποτυχία λήψης: ' + r.getResponseCode() + ' ' + r.getContentText().slice(0, 200));
  const h = r.getAllHeaders();
  const name = h['x-file-name'] || h['X-File-Name'] || ('omnisoft-gym-' + Utilities.formatDate(new Date(), 'Europe/Athens', 'yyyy-MM-dd') + '.json.gz');
  const folder = DriveApp.getFolderById(FOLDER_ID);
  if (!folder.getFilesByName(name).hasNext()) folder.createFile(r.getBlob().setName(name));
  // Παλιά αρχεία: κρατάμε τα KEEP πιο πρόσφατα
  const files = []; const it = folder.getFiles(); while (it.hasNext()) files.push(it.next());
  files.filter(f => /^omnisoft-gym-\d{4}-\d{2}-\d{2}\.json\.gz$/.test(f.getName()))
    .sort((a, b) => b.getName().localeCompare(a.getName())).slice(KEEP).forEach(f => f.setTrashed(true));
}

// Τρέξτε τη μία φορά: φτιάχνει τον καθημερινό χρονοδιακόπτη (05:00–06:00) και κάνει την πρώτη λήψη
function setup() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'backupToDrive').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('backupToDrive').timeBased().everyDays(1).atHour(5).inTimezone('Europe/Athens').create();
  backupToDrive();
}
