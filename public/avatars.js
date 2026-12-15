// Avatares desenhados em SVG na própria página (sem imagens externas).
// 5 variações com acessórios: pinguim com coroa de flores, urso polar com
// chupeta azul, caveira com coroa dourada, hambúrguer com corações e
// macaco com fone de ouvido.

const AVATARS = [
  { id: 'pinguim', name: 'Pinguim' },
  { id: 'urso', name: 'Urso polar' },
  { id: 'caveira', name: 'Caveira' },
  { id: 'hamburguer', name: 'Hambúrguer' },
  { id: 'macaco', name: 'Macaco' },
];

function avatarSVG(id) {
  switch (id) {
    case 'pinguim':
      return `<svg viewBox="0 0 100 100" role="img" aria-label="Pinguim com coroa de flores">
        <ellipse cx="50" cy="56" rx="34" ry="38" fill="#2f3b4c"/>
        <ellipse cx="50" cy="62" rx="23" ry="29" fill="#ffffff"/>
        <circle cx="39" cy="48" r="5" fill="#1b2430"/>
        <circle cx="61" cy="48" r="5" fill="#1b2430"/>
        <circle cx="40.5" cy="46.5" r="1.8" fill="#fff"/>
        <circle cx="62.5" cy="46.5" r="1.8" fill="#fff"/>
        <path d="M42 57 Q50 52 58 57 Q50 66 42 57Z" fill="#f59e0b"/>
        <ellipse cx="32" cy="82" rx="6" ry="4" fill="#f59e0b"/>
        <ellipse cx="68" cy="82" rx="6" ry="4" fill="#f59e0b"/>
        <g>
          <circle cx="28" cy="26" r="7" fill="#ff6b9d"/><circle cx="28" cy="26" r="3" fill="#ffd93d"/>
          <circle cx="41" cy="18" r="7" fill="#c084fc"/><circle cx="41" cy="18" r="3" fill="#fff"/>
          <circle cx="55" cy="16" r="7" fill="#ff6b9d"/><circle cx="55" cy="16" r="3" fill="#ffd93d"/>
          <circle cx="68" cy="20" r="7" fill="#4cc9f0"/><circle cx="68" cy="20" r="3" fill="#fff"/>
          <circle cx="76" cy="30" r="6" fill="#ffd93d"/><circle cx="76" cy="30" r="2.5" fill="#ff6b9d"/>
        </g>
      </svg>`;
    case 'urso':
      return `<svg viewBox="0 0 100 100" role="img" aria-label="Urso polar com chupeta azul">
        <circle cx="26" cy="28" r="13" fill="#f4f7fa"/>
        <circle cx="74" cy="28" r="13" fill="#f4f7fa"/>
        <circle cx="26" cy="28" r="6" fill="#dbe7f0"/>
        <circle cx="74" cy="28" r="6" fill="#dbe7f0"/>
        <circle cx="50" cy="54" r="36" fill="#fbfdff"/>
        <ellipse cx="50" cy="66" rx="17" ry="13" fill="#eef4f9"/>
        <circle cx="37" cy="48" r="4.5" fill="#24303d"/>
        <circle cx="63" cy="48" r="4.5" fill="#24303d"/>
        <ellipse cx="50" cy="59" rx="6" ry="4.5" fill="#24303d"/>
        <g>
          <circle cx="50" cy="74" r="9" fill="#38b6e3"/>
          <circle cx="50" cy="74" r="5.5" fill="#7fd4f2"/>
          <path d="M41 80 Q50 92 59 80" fill="none" stroke="#1d8fc2" stroke-width="4" stroke-linecap="round"/>
        </g>
      </svg>`;
    case 'caveira':
      return `<svg viewBox="0 0 100 100" role="img" aria-label="Caveira com coroa dourada">
        <path d="M24 52 a26 26 0 1 1 52 0 c0 10 -4 14 -8 17 v9 a4 4 0 0 1 -4 4 H36 a4 4 0 0 1 -4 -4 v-9 c-4 -3 -8 -7 -8 -17Z" fill="#f7f3e8"/>
        <circle cx="39" cy="54" r="8.5" fill="#0e7c86"/>
        <circle cx="61" cy="54" r="8.5" fill="#0e7c86"/>
        <circle cx="39" cy="54" r="4" fill="#083b40"/>
        <circle cx="61" cy="54" r="4" fill="#083b40"/>
        <path d="M50 62 l4 8 h-8Z" fill="#24303d"/>
        <g stroke="#cbbfa5" stroke-width="2">
          <line x1="41" y1="78" x2="41" y2="86"/><line x1="47" y1="78" x2="47" y2="86"/>
          <line x1="53" y1="78" x2="53" y2="86"/><line x1="59" y1="78" x2="59" y2="86"/>
        </g>
        <g>
          <path d="M28 30 L34 12 L44 24 L50 8 L56 24 L66 12 L72 30 Z" fill="#f6c453" stroke="#d99a16" stroke-width="2" stroke-linejoin="round"/>
          <circle cx="40" cy="25" r="3" fill="#e63946"/>
          <circle cx="50" cy="23" r="3.5" fill="#2a9d4a"/>
          <circle cx="60" cy="25" r="3" fill="#4361ee"/>
        </g>
      </svg>`;
    case 'hamburguer':
      return `<svg viewBox="0 0 100 100" role="img" aria-label="Hambúrguer com corações">
        <g fill="#ff4d6d">
          <path d="M26 22 c-4-6-14-2-12 5 c1 5 7 8 12 12 c5-4 11-7 12-12 c2-7-8-11-12-5Z"/>
          <path d="M52 14 c-3-5-11-2-10 4 c1 4 6 7 10 10 c4-3 9-6 10-10 c1-6-7-9-10-4Z"/>
          <path d="M76 24 c-3-5-11-2-10 4 c1 4 6 7 10 10 c4-3 9-6 10-10 c1-6-7-9-10-4Z"/>
        </g>
        <path d="M16 52 a34 20 0 0 1 68 0Z" fill="#f2b25c"/>
        <g fill="#fff3d6">
          <ellipse cx="34" cy="42" rx="3" ry="1.8"/><ellipse cx="50" cy="37" rx="3" ry="1.8"/>
          <ellipse cx="65" cy="43" rx="3" ry="1.8"/><ellipse cx="43" cy="47" rx="3" ry="1.8"/>
        </g>
        <path d="M14 54 q9 7 18 0 q9 7 18 0 q9 7 18 0 q9 7 18 0 l0 6 l-72 0Z" fill="#7bc950"/>
        <rect x="16" y="61" width="68" height="7" rx="3.5" fill="#e63946"/>
        <rect x="15" y="68" width="70" height="9" rx="4.5" fill="#8a4b2a"/>
        <path d="M16 77 h68 a6 10 0 0 1 -6 10 H22 a6 10 0 0 1 -6 -10Z" fill="#f2b25c"/>
        <circle cx="39" cy="50" r="3.4" fill="#24303d"/>
        <circle cx="61" cy="50" r="3.4" fill="#24303d"/>
      </svg>`;
    case 'macaco':
      return `<svg viewBox="0 0 100 100" role="img" aria-label="Macaco com fone de ouvido">
        <circle cx="18" cy="56" r="11" fill="#8a5a3b"/>
        <circle cx="82" cy="56" r="11" fill="#8a5a3b"/>
        <circle cx="50" cy="56" r="34" fill="#a06a42"/>
        <ellipse cx="50" cy="62" rx="24" ry="22" fill="#f2d5b8"/>
        <ellipse cx="50" cy="46" rx="20" ry="14" fill="#f2d5b8"/>
        <circle cx="41" cy="50" r="4.2" fill="#24303d"/>
        <circle cx="59" cy="50" r="4.2" fill="#24303d"/>
        <ellipse cx="50" cy="66" rx="12" ry="8" fill="#e8c39a"/>
        <circle cx="45" cy="63" r="1.8" fill="#8a5a3b"/>
        <circle cx="55" cy="63" r="1.8" fill="#8a5a3b"/>
        <path d="M42 71 Q50 77 58 71" fill="none" stroke="#8a5a3b" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M18 52 a34 34 0 0 1 64 0" fill="none" stroke="#24303d" stroke-width="6" stroke-linecap="round"/>
        <rect x="8" y="48" width="16" height="26" rx="7" fill="#00a6a6"/>
        <rect x="76" y="48" width="16" height="26" rx="7" fill="#00a6a6"/>
        <rect x="12" y="55" width="8" height="12" rx="4" fill="#007f7f"/>
        <rect x="80" y="55" width="8" height="12" rx="4" fill="#007f7f"/>
      </svg>`;
    default:
      return avatarSVG('pinguim');
  }
}
