// Smoothie mail relay: sends the site's password-reset emails from your Gmail.
// Setup: see README.md in this folder. Replace SECRET with your own long random value before deploying.
const SECRET = "PASTE-YOUR-LONG-RANDOM-SECRET-HERE";

function doPost(e) {
  let m;
  try { m = JSON.parse(e.postData.contents); } catch (err) { return reply("bad request"); }
  if (!m || m.secret !== SECRET || SECRET.indexOf("PASTE-") === 0) return reply("forbidden");
  // only the site's own emails: one recipient, Smoothie subject, sane sizes
  if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(m.to || "")) return reply("bad recipient");
  if (String(m.subject || "").indexOf("Smoothie") !== 0 || String(m.text || "").length > 5000) return reply("bad message");
  MailApp.sendEmail({ to: m.to, subject: m.subject, body: m.text, htmlBody: m.html, name: m.name || "Smoothie" });
  return reply("ok");
}

function reply(text) {
  return ContentService.createTextOutput(text).setMimeType(ContentService.MimeType.TEXT);
}
