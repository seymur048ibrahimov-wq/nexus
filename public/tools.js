'use strict';
// Hər istiqamətdə nə etmək olar: NEXUS alətləri, elan növləri, etibarlı keçidlər
const TOOL = { msgs: '💬 Şifrəli mesaj yaz', note: '✉️ Birdəfəlik mesaj yarat', safe: '🗄️ Seyfdə saxla', files: '📁 Fayl paylaş',
  check: '🛡️ Parol və link yoxla', tip: '🕵️ Anonim xəbər ver', official: '📞 Rəsmi müraciət nömrələri' };
const TOOLS = {};
for (const [tool, list] of Object.entries({
  msgs: [1, 2, 5, 8, 13, 29, 33, 99, 100], note: [4, 12, 14], files: [11, 60, 106], safe: [42, 59, 64, 66, 111],
  tip: [15, 114], check: [67, 70, 78, 79, 95], official: [32, 81, 113, 115, 118, 119, 120],
})) for (const n of list) TOOLS[n] = tool;

const KINDS = {};
const kind = (list, options, price) => { for (const n of list) KINDS[n] = { options, price }; };
kind([16, 17, 19, 20, 21, 24, 26, 27, 28], ['Satıram', 'Alıram'], true);
kind([18, 22, 23, 25, 112], ['Xidmət təklif edirəm', 'Xidmət axtarıram'], true);
kind([30, 31], ['Müsbət rəy', 'Mənfi rəy'], false);
kind([97, 98], ['İş təklif edirəm', 'İş axtarıram'], true);
kind([99, 100], ['Xidmət təklif edirəm', 'Mütəxəssis axtarıram'], true);
kind([117], ['Kömək lazımdır', 'Kömək edə bilərəm'], false);

const LINKS = {};
for (const [list, ...links] of [
  [[2], ['Signal', 'https://signal.org']], [[3, 4], ['Proton Mail', 'https://proton.me/mail']],
  [[9, 10, 101], ['Jitsi Meet', 'https://meet.jit.si']], [[35, 41], ['Bitcoin.org', 'https://bitcoin.org']], [[36, 40], ['Ethereum.org', 'https://ethereum.org']],
  [[50], ['arXiv', 'https://arxiv.org'], ['DOAJ', 'https://doaj.org']], [[51, 21], ['Project Gutenberg', 'https://www.gutenberg.org']],
  [[53], ['Internet Archive', 'https://archive.org']], [[54], ['World Bank Open Data', 'https://data.worldbank.org']],
  [[55], ['Stack Exchange', 'https://stackexchange.com']], [[57, 58, 103], ['Tor Project', 'https://www.torproject.org']],
  [[62, 45], ['DuckDuckGo', 'https://duckduckgo.com']], [[63], ['uBlock Origin', 'https://ublockorigin.com']], [[67], ['Bitwarden', 'https://bitwarden.com']],
  [[70, 71], ['CISA', 'https://www.cisa.gov']], [[72, 76, 82, 95], ['OWASP', 'https://owasp.org']], [[74], ['HackerOne', 'https://www.hackerone.com']],
  [[75, 104], ['GitHub', 'https://github.com']], [[77], ['VirusTotal', 'https://www.virustotal.com']], [[79], ['Have I Been Pwned', 'https://haveibeenpwned.com']],
  [[93], ['Khan Academy', 'https://www.khanacademy.org']], [[94], ['freeCodeCamp', 'https://www.freecodecamp.org']], [[96], ['Duolingo', 'https://www.duolingo.com']],
  [[116], ['BMT İnsan Hüquqları', 'https://www.ohchr.org']], [[117], ['Qızıl Xaç (ICRC)', 'https://www.icrc.org']], [[107], ['Let\'s Encrypt', 'https://letsencrypt.org']],
]) for (const n of list) LINKS[n] = [...(LINKS[n] || []), ...links];
