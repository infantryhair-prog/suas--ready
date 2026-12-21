// Feedback link in the header. Change FEEDBACK_TO to send feedback somewhere else.
window.FEEDBACK_TO = 'robert.t.robinson40.mil@army.mil';
window.APP_VERSION = 'v5';
window.APP_OWNER = 'CPT Travis Robinson';
document.addEventListener('DOMContentLoaded', () => {
  const links = document.querySelectorAll('.feedback-link');
  if (!links.length) return;
  const own = document.getElementById('appOwner');
  if (own) own.textContent = window.APP_OWNER;
  const p = (x) => String(x).padStart(2, '0');
  const d = new Date();
  const day = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  const body = [
    `${window.APP_OWNER} (app owner),`, '',
    'What happened or what would you change?', '', '',
    'Which screen (Readiness, Roster, Log flight, Pubs, Rules & data)?', '', '',
    '---',
    `App ${window.APP_VERSION} | ${day} | ${navigator.userAgent}`,
    'Please don\u2019t include full names or other PII.',
  ].join('\n');
  const href = `mailto:${window.FEEDBACK_TO}?subject=${encodeURIComponent('sUAS Ready feedback')}&body=${encodeURIComponent(body)}`;
  links.forEach((a) => { a.href = href; a.title = `Email feedback to ${window.APP_OWNER}, app owner`; });
});
