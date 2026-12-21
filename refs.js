// Army sUAS publications list for the "Pubs" tab. Edit this file to add or update references.
// Checked against public sources in Dec 2026. Many current Army pubs need a CAC on armypubs.army.mil.
window.REFS_CHECKED = 'Dec 2026';
window.REFS = [
  { group: 'Qualification and currency', items: [
    { pub: 'AR 95-23', title: 'Unmanned Aircraft System Flight Regulations', ed: '2006 with 2010 RAR (public copy). Check APD for a newer edition.', use: 'BUQ, mission qualification, currency, master trainers',
      links: [['APD regulations list', 'https://armypubs.army.mil/ProductMaps/PubForm/AR.aspx'], ['Public copy (2010)', 'https://irp.fas.org/doddir/army/ar95-23.pdf']] },
    { pub: 'TC 3-04.62', title: 'Small UAS Aircrew Training Program', ed: '19 Aug 2013. May be outdated.', use: 'ATP, readiness levels, task lists, 30/150-day flight requirements',
      links: [['APD training circulars', 'https://armypubs.army.mil/ProductMaps/PubForm/TC.aspx'], ['Public copy (2013)', 'https://downloads.regulations.gov/FAA-2015-4378-4810/attachment_1.pdf']] },
    { pub: 'TC 3-04.61', title: 'UAS Commander\u2019s Guide and Aircrew Training Manual', ed: 'Edition not confirmed', use: 'How UAS tasks, evaluations and readiness levels are structured',
      links: [['APD training circulars', 'https://armypubs.army.mil/ProductMaps/PubForm/TC.aspx'], ['Public copy', 'https://asktop.net/wp/download/5/tc3_04x61.pdf']] },
    { pub: 'TC 3-04.11', title: 'Commander\u2019s Aviation Training and Standardization Program', ed: 'Change 1, Jan 2019', use: 'Standardization, evaluations, training records',
      links: [['APD training circulars', 'https://armypubs.army.mil/ProductMaps/PubForm/TC.aspx']] },
    { pub: 'AR 95-1', title: 'Flight Regulations', ed: '22 Mar 2018 (flagged for revision)', use: 'Parent aviation regulation over AR 95-23',
      links: [['APD regulations list', 'https://armypubs.army.mil/ProductMaps/PubForm/AR.aspx']] },
  ] },
  { group: 'Employment, airspace and C-UAS', items: [
    { pub: 'CALL 26-1166', title: 'Commanders\u2019 sUAS Integration Blueprint', ed: '13 Nov 2026 (full text needs a CAC)', use: 'Certification paths and readiness metrics',
      links: [['Army.mil summary', 'https://www.army.mil/article/296746/commanders_suas_integration_blueprint']] },
    { pub: 'CALL 25-14', title: 'sUAS Airspace Management and Control handbook', ed: '12 Sep 2025', use: 'Airspace and mission coordination at brigade and below',
      links: [['Army.mil summary', 'https://www.army.mil/article/288375']] },
    { pub: 'ATP 3-01.81', title: 'Counter-UAS Operations', ed: 'May 2025 (under revision)', use: 'C-UAS Soldier tasks for unit training',
      links: [['APD ATP list', 'https://armypubs.army.mil/ProductMaps/PubForm/ATP.aspx'], ['May 2025 release note', 'https://soldiersystems.net/2025/05/30/us-army-publishes-atp-3-01-81-counter-unmanned-aircraft-system-c-uas-operations/']] },
    { pub: 'ATP 3-90.51', title: 'Tactical Employment of Small UAS', ed: 'Forthcoming (MCoE)', use: 'Likely future source for sUAS gunnery and employment tasks',
      links: [['Army.mil article', 'https://www.army.mil/article/291361']] },
    { pub: 'FM 3-52', title: 'Airspace Control', ed: 'Check APD for current edition', use: 'Airspace control for sUAS ops',
      links: [['APD field manuals', 'https://armypubs.army.mil/ProductMaps/PubForm/FM.aspx'], ['Public copy', 'https://irp.fas.org/doddir/army/fm3-52.pdf']] },
  ] },
  { group: 'Policy and national airspace', items: [
    { pub: 'SecDef memo', title: 'Unleashing U.S. Military Drone Dominance', ed: '10 Jul 2025', use: 'Group 1\u20132 as consumables; fewer training restrictions',
      links: [['Breaking Defense summary', 'https://breakingdefense.com/2025/07/pentagons-drone-policy-changes-expected-to-help-soldiers-fly-through-red-tape/']] },
    { pub: 'CJCSI 3255.01', title: 'Joint UAS Minimum Training Standards', ed: '2012; revision ordered Jul 2025 to drop Group 1\u20132', use: 'Origin of BUQ levels', links: [] },
    { pub: '14 CFR Part 107', title: 'FAA Small UAS rule', ed: 'Current', use: 'Civil airspace limits at home station',
      links: [['eCFR', 'https://www.ecfr.gov/current/title-14/chapter-I/subchapter-F/part-107']] },
  ] },
  { group: 'Courses', items: [
    { pub: 'UALC', title: 'Unmanned Advanced Lethality Course, USAACE', ed: '2026 update', use: 'Advanced sUAS and kinetic engagement training',
      links: [['Army.mil article', 'https://www.army.mil/article/294174']] },
  ] },
];

window.viewRefs = function (esc) {
  return `
  <h2>Army sUAS pubs</h2>
  <p class="note">Always check the current edition on <a href="https://armypubs.army.mil" target="_blank" rel="noopener">armypubs.army.mil</a> (Army Publishing Directorate). Many current pubs need a CAC. Public copies below may be older editions. List checked ${esc(window.REFS_CHECKED)}.</p>
  ${window.REFS.map((g) => `
    <h3>${esc(g.group)}</h3>
    <div class="panel" style="padding:4px 14px">${g.items.map((r) => `
      <div class="item" style="cursor:default;display:block">
        <b>${esc(r.pub)}</b> <span>${esc(r.title)}</span>
        <div class="small mute">${esc(r.ed)}</div>
        <div class="small">${esc(r.use)}</div>
        ${r.links.length ? `<div class="small" style="margin-top:4px;display:flex;flex-wrap:wrap;gap:4px 14px">${r.links.map(([l, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener" style="color:var(--acc);font-weight:600">${esc(l)}</a>`).join('')}</div>` : '<div class="small mute">No public copy found. Ask your S3.</div>'}
      </div>`).join('')}</div>`).join('')}
  <p class="small mute">Platform manuals for the RQ-28B, RQ-28C and C100 are held by the unit. No public TM numbers were found.</p>`;
};
