# Mail relay (password-reset emails from your Gmail)

Free hosts block most email services from Iran and often block SMTP ports, so Smoothie sends its reset emails
through a tiny Google Apps Script that runs on your own Google account. Gmail allows about 100 emails a day this way.

1. Open https://script.google.com (a VPN may be needed from Iran) and choose **New project**.
2. Replace the editor's contents with `Code.gs` from this folder.
3. Make a long random secret, for example in PowerShell:
   `-join ((48..57)+(65..90)+(97..122) | Get-Random -Count 40 | % {[char]$_})`
   Put it in place of `PASTE-YOUR-LONG-RANDOM-SECRET-HERE`, and save.
4. **Deploy → New deployment → Select type: Web app.** Execute as: **Me**. Who has access: **Anyone**.
   Click Deploy and allow the permissions Google asks for (sending email as you).
5. Copy the **Web app URL** (it ends in `/exec`).
6. Add two secrets to the Hugging Face Space (Settings → Variables and secrets), plus the site's address:
   - `MAIL_RELAY_URL` = the Web app URL
   - `MAIL_RELAY_SECRET` = the same secret as in the script
   - `PUBLIC_BASE_URL` = `https://baharjbz-smoothie.hf.space`

"Anyone" can reach the URL, but the script does nothing without the secret, and it only sends single emails whose
subject starts with "Smoothie". If you change the script later, use **Deploy → Manage deployments → Edit → New
version** so the URL stays the same.
