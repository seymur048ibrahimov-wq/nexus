'use strict';
// Təhlükəli fayl filtri. Yalnız icazəli növlər keçir, məzmunun başlığı uzantıya uyğun olmalıdır.
// Bu antivirus deyil: icazəli növün içindəki bütün hücumları tapa bilməz.
(function () {
  const ascii = (b, from, to) => String.fromCharCode(...b.subarray(from, to));
  const starts = (...sig) => (b) => sig.every((v, i) => b[i] === v);
  const zip = starts(0x50, 0x4b, 0x03, 0x04);
  const TYPES = {
    jpg: starts(0xff, 0xd8, 0xff), jpeg: starts(0xff, 0xd8, 0xff),
    png: starts(0x89, 0x50, 0x4e, 0x47), gif: starts(0x47, 0x49, 0x46, 0x38),
    webp: (b) => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP',
    pdf: (b) => ascii(b, 0, 5) === '%PDF-',
    mp4: (b) => ascii(b, 4, 8) === 'ftyp', mov: (b) => ascii(b, 4, 8) === 'ftyp',
    mp3: (b) => ascii(b, 0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0),
    txt: (b) => !b.includes(0),
    docx: zip, xlsx: zip, pptx: zip,
  };

  // Səhv varsa səbəbini qaytarır, təmizdirsə boş sətir
  function checkFile(name, bytes) {
    if (/[\u0000-\u001f\u202a-\u202e\u2066-\u2069\/\\]/.test(name)) return 'Fayl adında gizli simvol var';
    const ext = (/\.([a-z0-9]+)$/i.exec(name)?.[1] || '').toLowerCase();
    if (!Object.hasOwn(TYPES, ext)) return 'Bu fayl növü qadağandır. İcazəli: ' + Object.keys(TYPES).join(', ');
    if (!TYPES[ext](bytes)) return 'Faylın məzmunu uzantısına uyğun deyil';
    let text = '';
    for (let i = 0; i < bytes.length; i += 32768) text += ascii(bytes, i, i + 32768);
    if (text.includes('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR')) return 'Virus imzası tapıldı';
    if (ext === 'pdf' && /\/(JavaScript|JS|Launch|EmbeddedFile)\b/.test(text)) return 'PDF daxilində kod və ya gizli fayl var';
    if (['docx', 'xlsx', 'pptx'].includes(ext) && /vbaProject|activeX|oleObject/i.test(text)) return 'Sənəddə makro və ya gizli obyekt var';
    return '';
  }

  const hasLink = (s) => /(https?:|ftp:|www\.|\b[\p{L}\p{N}-]+\s?\.(com|net|org|ru|az|io|xyz|top|info|me|app|apk|exe|tk|onion|ly|gg|cc|site|online|link)\b)/iu
    .test(String(s).normalize('NFKC').replace(/\p{Cf}/gu, ''));

  const api = { checkFile, hasLink };
  if (typeof module !== 'undefined') module.exports = api; else window.SAFE = api;
})();
