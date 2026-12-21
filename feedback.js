// Feedback link in the header. Change FEEDBACK_TO to send feedback somewhere else.
window.FEEDBACK_TO = 'robert.t.robinson40.mil@army.mil';
window.APP_VERSION = 'v5';
document.addEventListener('DOMContentLoaded', () => {
  const a = document.getElementById('feedback');
  if (!a) return;
  const p = (x) => String(x).padStart(2, '0');
  const d = new Date();
  const day = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  const body = [
    'What happened or what would you change?', '', '',
    'Which screen (Readiness, Roster, Log flight, Pubs, Rules & data)?', '', '',
    '---',
    `App ${window.APP_VERSION} | ${day} | ${navigator.userAgent}`,
    'Please don\u2019t include full names or other PII.',
  ].join('\n');
  a.href = `mailto:${window.FEEDBACK_TO}?subject=${encodeURIComponent('sUAS Ready feedback')}&body=${encodeURIComponent(body)}`;
});
