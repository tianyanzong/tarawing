'use strict';
// Notices that the site has stopped answering and mails the admin. It runs in
// its own container, so it outlives the services it asks about.

// Rounds in a row that must fail: a deployment restarting is not an outage.
const FAILURES_BEFORE_ALERT = 3;

const canSend = (settings) => !!(settings?.adminNotifyEmail
  && settings.smtp?.enabled && settings.smtp.host && settings.smtp.fromEmail);

/**
 * `probe(url)` resolves to null or to what is wrong; `loadSettings` reads the
 * site settings; `send(smtp, to, {subject, body})` delivers one mail.
 */
function createWatcher({ urls, probe, loadSettings, send, log }) {
  let failures = 0;
  let alerted = false;
  // Kept from the last good read: the database may be what is down.
  let mail = null;

  async function refreshMail() {
    try {
      const settings = await loadSettings();
      mail = canSend(settings) ? { smtp: settings.smtp, to: settings.adminNotifyEmail } : null;
    } catch (err) {
      log.warn('Could not read the mail settings', { err });
    }
  }

  async function deliver(subject, lines) {
    if (!mail) {
      log.warn(`"${subject}" cannot be mailed: set SMTP and the notification address in Admin > Settings.`);
      return false;
    }
    try {
      await send(mail.smtp, mail.to, { subject, body: lines.join('\n') });
      return true;
    } catch (err) {
      log.error('Could not send the alert', { err });
      return false;
    }
  }

  async function tick() {
    await refreshMail();
    const problems = (await Promise.all(urls.map(async (url) => {
      const problem = await probe(url);
      return problem && `${url}: ${problem}`;
    }))).filter(Boolean);

    if (problems.length) {
      failures += 1;
      log.warn(`Site check failed (${failures}): ${problems.join('; ')}`);
      if (!alerted && failures >= FAILURES_BEFORE_ALERT) {
        alerted = await deliver('Tarawing is not answering', [
          `These checks failed ${failures} times in a row:`, '', ...problems,
        ]);
      }
      return;
    }
    failures = 0;
    // Stays set until the good news has gone out.
    if (alerted) alerted = !(await deliver('Tarawing is answering again', ['Every check passed.']));
  }

  return { tick };
}

module.exports = { createWatcher };
