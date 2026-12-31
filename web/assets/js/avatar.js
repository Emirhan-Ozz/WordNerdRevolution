// Avatar çizimi. Her parça 120x120'lik tuvale çizilir; hangi parçaların açık olduğunu sunucu bilir (private.avatar_items).
(function () {
  const SKIN = { s1: '#fde0c8', s2: '#f5c9a8', s3: '#e3ab7c', s4: '#c98a58', s5: '#935f3f', s6: '#63402b', s7: '#f9d9c9', s8: '#ae7850',
                 s9: '#a6e3b8', s10: '#cdb6f5', s11: '#9ccff5' };
  // Tek renk doğal saç, birden çok renk geçişli saçtır.
  const HAIR = { h1: ['#2f2220'], h2: ['#6d4632'], h3: ['#a5552f'], h4: ['#e9bd62'], h5: ['#bfc3cf'], h6: ['#e0559a'],
                 h7: ['#ee7430'], h8: ['#4a7be0'], h9: ['#35b374'], h10: ['#f4efe6'],
                 h11: ['#f9b4d3'], h12: ['#33cfc8'], h13: ['#9467f2'],
                 h14: ['#26202c', '#26202c', '#e23b4e'], h15: ['#ffd45c', '#ff8a5c', '#e84f9a'], h16: ['#4fe0c0', '#3f9be8', '#5a55d6'],
                 h17: ['#ff5a5f', '#ffb13b', '#ffe14d', '#4fd17a', '#3f9be8', '#a05cf0'] };
  const BG = {
    b1: ['#a5e09c', '#4f9f58'], b2: ['#92e0ff', '#2a8fd0'], b3: ['#dcc3ff', '#8a5fd6'], b4: ['#ffd3a1', '#e4863c'],
    b5: ['#ffb0a8', '#d95360'], b6: ['#a9c8de', '#456f92'], b7: ['#fff3b5', '#eabb3c'], b8: ['#66707f', '#252b34'],
    sunset: ['#4a2b8a', '#e8557f', '#ffc56e'], ocean: ['#7ef0e8', '#2399bd', '#174172'],
    aurora: ['#0a1840', '#12506b', '#2f9a86'], candy: ['#ffd6ec', '#f59ad0', '#b98bff'],
    dots: ['#ffe04a', '#ffb800'], stripes: ['#ffb870', '#ea8432'], stars: ['#1b2154', '#3d3a86'],
    confetti: ['#fff8e2', '#ffd9e8'], bronze: ['#ffdcb8', '#cd7f32', '#7a4419'], silver: ['#ffffff', '#c3cad1', '#6f7a85'], gold: ['#fff4b8', '#f5c518', '#a87400'],
    sakura: ['#a9d0ff', '#ffd9e6'], city: ['#1a1450', '#8a3f8f'], forest: ['#e6f7c8', '#7fc7a4'], snow: ['#5a86cf', '#cfe3fb'],
    desert: ['#4a2f86', '#ff9a6a'], galaxy: ['#0c0a2c', '#3a1a78'], neon: ['#1a0838', '#6b1a8a'], library: ['#3a2015', '#6b3d22'],
  };
  const INK = '#2a2130', LIP = '#8f3d3a';

  const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const mix = (a, b, t) => { const p = hex(a), q = hex(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const dark = (c, t) => mix(c, '#1d1026', t);
  const light = (c, t) => mix(c, '#ffffff', t);
  const f1 = v => +v.toFixed(1);
  const each = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
  const P = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
  const S = (d, stroke, w, more = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
  const C = (x, y, r, fill, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;
  const E = (x, y, rx, ry, fill, more = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${more}/>`;
  const R = (x, y, w, h, rx, fill, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" ${more}/>`;
  /** Aynı parçayı yüzün iki yanına çizer. */
  const twin = s => s + `<g transform="matrix(-1 0 0 1 120 0)">${s}</g>`;
  const grad = (id, cols, dir = 'x2="0" y2="1"') => `<linearGradient id="${id}" x1="0" y1="0" ${dir}>${cols.map((c, i) => `<stop offset="${f1(i / Math.max(1, cols.length - 1) * 100)}%" stop-color="${c}"/>`).join('')}</linearGradient>`;
  const starPath = (x, y, r, k = .45, p = 5, a0 = -90) => 'M' + each(p * 2, i => { const a = (a0 + i * 180 / p) * Math.PI / 180, q = i % 2 ? r * k : r; return `${i ? 'L' : ''}${f1(x + Math.cos(a) * q)} ${f1(y + Math.sin(a) * q)}`; }) + 'Z';
  const text = (x, y, s, t, fill, more = '') => `<text x="${x}" y="${y}" text-anchor="middle" font-family="'Segoe UI',Arial,sans-serif" font-weight="900" font-size="${s}" fill="${fill}" ${more}>${t}</text>`;

  /* ---------------------------------------------------------------- NerdHouse skinleri */

  // Öteki Nerd oyunlarının parçaları HouseNerd'deki ortak/js/skin/<oyun>.js dosyalarından gelir ve buraya eklenir: ek[yuva][kimlik] = çizen işlev.
  const ek = { bg: {}, outfit: {}, hat: {}, glasses: {}, frame: {} };
  const ekli = (slot, id) => Object.hasOwn(ek[slot], id) && ek[slot][id];

  /* ---------------------------------------------------------------- kıyafet */

  const BODY = 'M13 126C14 106 26 97 45 92Q60 101 75 92C94 97 106 106 107 126Z';
  const ARMS = S('M31 126Q30 114 33 106M89 126Q90 114 87 106', '#000', 1.6, 'opacity=".2"');
  function outfit(id, u, skin) {
    const clip = `<clipPath id="${u}o"><path d="${BODY}"/></clipPath>`;
    const shade = P(BODY, `url(#${u}sh)`);
    const base = (c, inside = '', over = '') => clip + P(BODY, c) + `<g clip-path="url(#${u}o)">${inside}</g>` + shade + ARMS + over;
    if (ekli('outfit', id)) return ek.outfit[id](u, base);
    switch (id) {
      case 'hoodie': return P('M30 100Q28 78 46 76H74Q92 78 90 100Q76 92 60 96Q44 92 30 100Z', '#5b3fd6') + base('#7d5cf5', P('M40 112H80V126H40Z', '#6a49e4') + S('M46 112L41 122M74 112L79 122', '#5236c4', 1.6)) +
        P('M41 91Q60 111 79 91Q76 85 71 84Q60 96 49 84Q44 85 41 91Z', '#6a49e4') + S('M41 91Q60 111 79 91', '#4c31b8', 1.4) + S('M53 99L52 112M67 99L68 112', '#efeaff', 2) + C(52, 113, 1.6, '#efeaff') + C(68, 113, 1.6, '#efeaff');
      case 'leather': return base('#2f2c33', P('M49 90L60 104L71 90L76 126H44Z', '#f2efe9') + P('M49 90L60 126H38L41 100Z M71 90L60 126H82L79 100Z', '#2f2c33')) +
        P('M46 90L38 100L45 104L41 109L57 121L52 100ZM74 90L82 100L75 104L79 109L63 121L68 100Z', '#4b4751') + S('M46 90L38 100L45 104L41 109L57 121M74 90L82 100L75 104L79 109L63 121', '#17151b', 1.2) +
        S('M58 119V126M62 119V126', '#c9ccd4', 1.4) + twin(C(29, 106, 1.3, '#d9dde4') + C(25, 110, 1.3, '#d9dde4') + C(35, 121, 1.1, '#d9dde4'));
      case 'suit': return base('#2d3b57', P('M47 89L60 113L73 89L66 88H54Z', '#fff')) + P('M56 96L64 96L62.5 101L66 120L60 126L54 120L57.5 101Z', '#d93a4a') + S('M56 107L64 103M55 114L65 109', '#fff', 1.2, 'opacity=".55"') +
        P('M47 89L39 98L45 103L42 108L58 126L60 116ZM73 89L81 98L75 103L78 108L62 126L60 116Z', '#3d4e72') + S('M47 89L39 98L45 103L42 108L58 126M73 89L81 98L75 103L78 108L62 126', '#1a2437', 1.1) + P('M81 110L91 108L90 113L82 114Z', '#fff') + P('M83 109L86 104L88 108Z', '#fff');
      case 'cape': return P('M6 126Q10 90 40 86H80Q110 90 114 126Z', '#c9283c') + S('M20 104Q15 114 15 126M100 104Q105 114 105 126', '#8f1628', 2) + base('#2f6ee0', P('M44 90L60 100L76 90L84 98L60 110L36 98Z', '#2459bd')) +
        P('M34 97Q60 114 86 97L79 89Q60 101 41 89Z', '#e23b4e') + P('M60 104L71 109L68 118L60 123L52 118L49 109Z', '#ffd35c', 'stroke="#c98a12" stroke-width="1.2"') + text(60, 118.5, 10, 'W', '#c9283c') + twin(C(39, 95, 3, '#ffd35c', 'stroke="#c98a12"'));
      case 'medal': return base('#2f8fd6', P('M13 126C14 106 26 97 33 95L30 126ZM107 126C106 106 94 97 87 95L90 126Z', '#fff') + P('M20 126L27 98L30 97L24 126ZM100 126L93 98L90 97L96 126Z', '#e23b4e') + S('M60 100V126', '#1c5f96', 1.4)) + P('M44 91Q60 104 76 91L78 95Q60 110 42 95Z', '#1f6ea8') +
        P('M50 91L58 112H62L70 91L65 93L60 105L55 93Z', '#e23b4e') + S('M53 92L60 109L67 92', '#fff', 1) + C(60, 114, 7.5, '#ffcf3c', 'stroke="#c98a12" stroke-width="1.5"') + C(60, 114, 5, '#ffe28a') + text(60, 117.4, 9, '1', '#a86c00');
      case 'sweater': return base('#c94a52', S(each(9, i => `M${8 + i * 13} 107L${14.5 + i * 13} 102L${21 + i * 13} 107`), '#fff1df', 2) + S('M10 111H110M10 121H110', '#fff1df', 1.6, 'stroke-dasharray="2.5 3.5"') + each(9, i => P(starPath(14.5 + i * 13, 116, 2.6, .4, 6), '#ffd98a'))) +
        S('M46 90Q60 101 74 90', '#9e3038', 7) + S('M48 90L49 94M54 93L55 97M60 94.5V98.5M66 93L65 97M72 90L71 94', '#c94a52', 1.2);
      case 'stripes': return base('#fbf8f1', S('M10 103H110M10 110H110M10 117H110M10 124H110', '#2d4c9a', 3.2)) + S('M46 91Q60 102 74 91', '#2d4c9a', 3.4) + P('M46 93L60 105L74 93L70 90Q60 97 50 90Z', '#e23b4e') + P('M57 102L51 116L58 113L60 105L62 113L69 116L63 102Z', '#e23b4e') + C(60, 103, 3, '#b8243a');
      case 'jersey': return base('#25a565', P('M13 126C14 106 26 97 33 95L32 104L22 109L20 126ZM107 126C106 106 94 97 87 95L88 104L98 109L100 126Z', '#fff') + S('M43 94L42 126M77 94L78 126', '#ffd35c', 2)) + text(60, 121, 21, '5', '#fff', 'stroke="#12683c" stroke-width="2" paint-order="stroke"') + P('M46 90L60 103L74 90L69 89L60 97L51 89Z', '#ffd35c');
      case 'overalls': return base('#ffd35c', S('M10 100H110M10 107H110M10 114H110M10 121H110', '#fff3c8', 3) + P('M43 106H77V126H43ZM34 90L41 90L49 108H42ZM86 90L79 90L71 108H78Z', '#3f73c4') + S('M45 108H75V126M45 108V126', '#a9c8f5', 1, 'stroke-dasharray="2 2"') + R(52, 114, 16, 12, 2, '#2f5da8')) + C(45, 108, 2.6, '#ffd35c', 'stroke="#b8801a"') + C(75, 108, 2.6, '#ffd35c', 'stroke="#b8801a"') + S('M47 91Q60 101 73 91', '#e0a91f', 3);
      case 'varsity': return base('#c42f45', P('M13 126C14 106 26 97 36 94L33 126ZM107 126C106 106 94 97 84 94L87 126Z', '#fff6e4') + S('M60 100V126', '#8f1c2f', 1.6)) + S('M46 90Q60 102 74 90', '#fff6e4', 6) + S('M46 89Q60 101 74 89', '#c42f45', 1.6) + S('M46.5 92.5Q60 104.5 73.5 92.5', '#c42f45', 1.6) + text(47, 118, 14, 'W', '#ffd35c', 'stroke="#fff6e4" stroke-width="2" paint-order="stroke"') + each(3, i => C(60, 107 + i * 7, 1.6, '#fff6e4'));
      case 'kimono': return base('#4a56b8', each(9, i => { const x = [22, 34, 30, 44, 82, 92, 88, 98, 74][i], y = [112, 104, 121, 113, 105, 114, 122, 108, 114][i]; return each(5, k => { const a = k * 72 * Math.PI / 180; return C(f1(x + Math.cos(a) * 2.2), f1(y + Math.sin(a) * 2.2), 1.6, '#ffc3dc'); }) + C(x, y, 1.1, '#ffe14d'); })) + P('M74 90L45 126H34L64 98L71 88Z', '#fff') + P('M46 90L77 126H88L56 97L49 88Z', '#fff') + P('M78 92L50 126H42L70 95L74 90ZM42 92L70 126H78L50 95L46 90Z', '#e2607f') + P('M40 118H80V126H40Z', '#ffcf5c') + S('M40 118H80M40 122H80', '#d9883c', 1);
      case 'turtleneck': return base('#e8d6b8', S(each(7, i => `M${30 + i * 10} 102V126`), '#d3bc95', 1.3)) + P('M47 92Q46 82 48 79Q60 86 72 79Q74 82 73 92Q60 101 47 92Z', '#f3e5cc') + S('M52 83V94M57 85V96.5M63 85V96.5M68 83V94', '#d3bc95', 1.3) + S('M47 92Q60 101 73 92', '#c4a878', 1.3);
      case 'labcoat': return base('#fdfdff', P('M47 90L60 116L73 90Z', '#6fc3e8') + S('M60 116V126', '#c4cbd8', 1.4)) + P('M57 97H63L62 102L64 113L60 118L56 113L58 102Z', '#2f6ea8') + P('M47 89L37 100L44 104L42 109L60 120L55 104ZM73 89L83 100L76 104L78 109L60 120L65 104Z', '#fff') + S('M47 89L37 100L44 104L42 109L60 120M73 89L83 100L76 104L78 109L60 120', '#b4becd', 1.2) + R(76, 111, 13, 13, 2, '#f1f4f9', 'stroke="#b4becd"') + R(78, 106, 2.4, 9, 1, '#e23b4e') + R(81.5, 106, 2.4, 9, 1, '#2f6ee0') + R(30, 112, 12, 8, 1.5, '#fff', 'stroke="#2f6ea8" stroke-width="1"') + R(32, 114, 4, 4, 1, '#ffb870') + S('M38 115H40M38 117.5H40', '#2f6ea8', .9);
      case 'robe': return base('#5a3aa8', each(7, i => P(starPath([26, 38, 32, 84, 94, 89, 76][i], [110, 104, 121, 106, 113, 122, 118][i], [2.6, 1.8, 2, 2.6, 2, 2.4, 1.7][i]), '#ffd35c'))) + P('M46 89L54 126H66L74 89L68 88L60 104L52 88Z', '#3a2480') + S('M46 89L54 126M74 89L66 126', '#ffd35c', 2.2) + P('M33 97Q36 86 50 85L60 102L70 85Q84 86 87 97Q76 94 60 108Q44 94 33 97Z', '#7350cc') + S('M33 97Q44 94 60 108Q76 94 87 97', '#ffd35c', 1.8) + P('M60 103L65 109L60 116L55 109Z', '#4fe0d0', 'stroke="#ffd35c" stroke-width="1.4"');
      case 'armor': return base('#9aa8ba', P('M38 95L60 106L82 95L86 126H34Z', '#c9d3df') + P('M60 106L82 95L86 126H60Z', '#a9b6c6') + S('M60 106V126M40 114Q60 122 80 114', '#6d7b8f', 1.4)) + P('M12 126Q10 104 30 96Q42 98 42 108Q30 110 26 126Z', '#dde5ee') + P('M108 126Q110 104 90 96Q78 98 78 108Q90 110 94 126Z', '#b4c0cf') + S('M42 108Q30 110 26 126M78 108Q90 110 94 126', '#e0b04a', 2.2) + P('M44 94Q44 82 48 79Q60 87 72 79Q76 82 76 94Q60 104 44 94Z', '#dde5ee') + S('M44 94Q60 104 76 94', '#e0b04a', 2.4) + S('M46 87Q60 95 74 87', '#8393a8', 1.2) + twin(C(22, 112, 1.4, '#6d7b8f') + C(29, 103, 1.4, '#6d7b8f')) + P(starPath(60, 115, 5, .5, 4), '#ffd35c', 'stroke="#b8801a" stroke-width=".8"');
      case 'astronaut': return base('#f3f6fb', P('M13 126C14 106 26 97 33 95L30 126ZM107 126C106 106 94 97 87 95L90 126Z', '#dfe6f1') + S('M22 116L30 113M98 116L90 113', '#ff8a3c', 4) + R(46, 109, 28, 17, 3, '#cfd8e6') + R(49, 112, 9, 5, 1, '#4fe0d0') + C(64, 114.5, 2, '#e23b4e') + C(70, 114.5, 2, '#ffd35c') + S('M49 121H71', '#8a97ad', 1.4)) + E(60, 92, 23, 8, '#8a97ad') + E(60, 90.5, 21, 6.5, '#c4cfdf') + E(60, 89, 17.5, 5, '#5d6a82') + C(35, 110, 5, '#2f4fb0') + text(35, 112.5, 5.5, 'WN', '#fff');
      default: return base('#3f8fe0', '', S('M46 91Q60 102 74 91', '#2a6fb8', 4) + `<g transform="rotate(-4 60 114)">` + R(52, 106, 16, 16, 3.5, '#fff', 'opacity=".95"') + text(60, 118.5, 13, 'W', '#3f8fe0') + '</g>');
    }
  }

  /* ---------------------------------------------------------------- saç. h: dolgu, d: koyu tel, l: parlaklık */

  const strands = (d, k, w = 1.4) => S(d, k.d, w, 'opacity=".45"');
  const shine = (d, k, w = 2.6) => S(d, k.l, w, 'opacity=".55"');
  const balls = (list, k) => list.map(([x, y, r]) => C(x, y, r, k.h)).join('') + S(list.map(([x, y, r]) => `M${f1(x - r * .5)} ${f1(y + r * .1)}Q${f1(x - r * .3)} ${f1(y - r * .6)} ${f1(x + r * .4)} ${f1(y - r * .45)}`).join(''), k.l, 1.3, 'opacity=".45"') +
    S(list.map(([x, y, r]) => `M${f1(x + r * .5)} ${f1(y)}Q${f1(x + r * .4)} ${f1(y + r * .6)} ${f1(x - r * .2)} ${f1(y + r * .6)}`).join(''), k.d, 1.2, 'opacity=".35"');
  const band = (x, y, r = 0) => R(x - 5, y - 2.4, 10, 4.8, 2.4, '#ff6f91', `transform="rotate(${r} ${x} ${y})"`);

  function hairBack(id, k) {
    switch (id) {
      case 'long': return P('M28 52C25 26 40 16 60 16C80 16 95 26 92 52C92 72 97 84 101 98C92 106 82 103 77 97H43C38 103 28 106 19 98C23 84 28 72 28 52Z', k.h) + strands('M30 62Q28 82 25 97M35 66Q35 86 34 100M90 62Q92 82 95 97M85 66Q85 86 86 100', k);
      case 'wavy': return P('M29 50C26 26 40 16 60 16C80 16 94 26 91 50C98 58 90 66 97 74C103 82 94 88 98 98C90 106 82 98 77 99H43C38 98 30 106 22 98C26 88 17 82 23 74C30 66 22 58 29 50Z', k.h) + strands('M29 56Q24 64 29 72Q22 82 27 92M34 60Q31 68 35 76Q30 86 35 97M91 56Q96 64 91 72Q98 82 93 92M86 60Q89 68 85 76Q90 86 85 97', k) + shine('M25 76Q22 82 25 88M95 76Q98 82 95 88', k, 2);
      case 'bob': return P('M27 56C24 28 40 16 60 16C80 16 96 28 93 56C93 66 95 74 92 82C86 88 78 84 76 78H44C42 84 34 88 28 82C25 74 27 66 27 56Z', k.h) + strands('M31 66Q31 76 34 83M89 66Q89 76 86 83', k);
      case 'ponytail': return P('M78 26C98 22 108 42 103 62C100 78 94 88 86 96C89 82 88 72 84 62C82 50 78 40 78 26Z', k.h) + strands('M90 34Q101 48 94 76M86 38Q95 54 90 80', k) + shine('M95 36Q101 46 99 58', k);
      case 'braids': return P('M29 54C26 28 40 16 60 16C80 16 94 28 91 54L88 68H32Z', k.h);
      case 'afro': return P('M60 4C76 0 88 8 92 18C104 24 108 38 103 48C108 60 100 72 90 74H30C20 72 12 60 17 48C12 38 16 24 28 18C32 8 44 0 60 4Z', k.h) + S('M30 30q3-5 7-3M22 44q3-5 7-3M24 60q3-5 7-3M46 14q3-5 7-3M64 11q3-5 7-3M80 20q3-5 7-3M90 34q3-5 7-3M94 50q3-5 7-3M88 64q3-5 7-3', k.l, 1.6, 'opacity=".4"');
      case 'longcurly': return balls([[60, 30, 20], [38, 32, 13], [82, 32, 13], [28, 46, 11], [92, 46, 11], [24, 60, 10.5], [96, 60, 10.5], [23, 74, 10.5], [97, 74, 10.5], [27, 88, 10.5], [93, 88, 10.5], [35, 99, 9], [85, 99, 9]], k);
      case 'pigtails': return twin(P('M30 34C16 28 8 42 11 58C13 72 18 80 25 86C25 76 29 70 31 62C33 52 34 42 30 34Z', k.h) + strands('M22 38Q14 52 22 76M27 40Q21 54 26 72', k) + shine('M17 42Q13 50 15 60', k, 2));
      case 'dreads': return P('M27 58C22 28 40 14 60 14C80 14 98 28 93 58L90 66H30Z', k.h) + each(6, i => { const x = [22, 29, 36, 84, 91, 98][i], b = [88, 97, 92, 92, 97, 88][i]; return R(x - 3.8, 34, 7.6, b - 34, 3.8, k.h, `stroke="${k.d}" stroke-opacity=".35" stroke-width=".8"`) + S(each(6, q => `M${x - 2.5} ${46 + q * 8}q2.5 2 5 0`), k.d, 1.1, 'opacity=".45"') + R(x - 3.6, b - 12, 7.2, 3, 1, i % 2 ? '#ffcf5c' : '#4fd1c5'); });
      case 'mullet': return P('M31 50C30 40 34 34 40 32H80C86 34 90 40 89 50C90 66 96 80 98 96C88 104 80 96 76 98H44C40 96 32 104 22 96C24 80 30 66 31 50Z', k.h) + strands('M31 68Q30 84 28 96M37 72Q38 88 36 97M89 68Q90 84 92 96M83 72Q82 88 84 97', k);
      default: return '';
    }
  }

  const SLICK = 'M31 54C27 30 40 17 60 17C80 17 93 30 89 54C87 44 80 35 60 34.5C40 35 33 44 31 54Z';
  function hairFront(id, k) {
    switch (id) {
      case 'none': return S('M44 34Q50 29 58 29', '#fff', 3, 'opacity=".45"');
      case 'long': return P('M61 20C44 14 28 28 30 62C34 56 36 50 38 45C48 43 57 36 61 27C65 36 73 43 82 45C84 50 86 56 90 62C92 28 77 14 61 20Z', k.h) + strands('M59 23Q46 26 37 41M63 23Q75 26 83 41M54 23Q40 28 33 48', k) + shine('M40 29Q46 22 54 21.5M70 22Q77 24 81 30', k);
      case 'wavy': return P('M44 18C70 10 94 24 90 60C86 56 87 50 83 45C72 45 58 41 50 30C48 38 42 42 37 45C35 50 34 56 30 60C26 38 30 24 44 18Z', k.h) + strands('M50 27Q62 38 82 42M52 23Q70 28 86 44M46 24Q38 32 34 46', k) + shine('M56 20Q72 19 81 30M38 27Q41 23 45 21', k);
      case 'curly': return balls([[34, 46, 7.5], [86, 46, 7.5], [38, 34, 9], [82, 34, 9], [48, 25, 10], [72, 25, 10], [60, 22, 10.5], [50, 35, 7], [61, 34, 7.5], [72, 35, 7]], k);
      case 'bob': return P('M30 64C26 30 40 17 60 17C80 17 94 30 90 64C87 58 88 50 87 44Q74 39 60 41.5Q46 39 33 44C32 50 33 58 30 64Z', k.h) + strands('M46 40Q48 32 53 26M60 41Q60 32 60 25M74 40Q72 32 67 26M37 42Q38 34 44 28M83 42Q82 34 76 28', k) + shine('M39 31Q47 21 60 20.5Q73 21 81 31', k);
      case 'ponytail': return P(SLICK, k.h) + strands('M40 38Q52 24 78 28M34 46Q44 26 72 24M50 34.5Q64 28 82 34', k) + shine('M42 28Q51 20.5 63 21', k) + band(85, 30, 60);
      case 'mohawk': return P('M28 52V22H92V52C88 44 82 39 73 37H47C38 39 32 44 28 52Z', k.h, `opacity=".42" clip-path="url(#${k.q})"`) + P('M46 38C44 26 42 18 40 9L49 16L50 3L58 12L63 1L67 13L76 5L74 17L81 13C79 22 77 29 74 38Q60 32 46 38Z', k.h) + strands('M52 34Q51 22 51 12M60 33Q60 20 62 9M68 34Q70 22 73 13', k) + shine('M46 27Q45 21 44 16', k);
      case 'buzz': return P('M32.5 50C31 32 42 23 60 23C78 23 89 32 87.5 50C84 40 76 35 60 35C44 35 36 40 32.5 50Z', k.h, 'opacity=".88"') + S('M42 33h.1M48 29h.1M55 31h.1M62 28h.1M69 31h.1M75 29h.1M80 35h.1M38 38h.1M52 26h.1M66 26h.1', k.l, 1.4, 'opacity=".4"') + strands('M77 30L80 38', k, 1.8);
      case 'afro': return P('M31 56C29 46 32 40 37 38C40 32 48 32 51 34C56 30 64 30 69 34C72 32 80 32 83 38C88 40 91 46 89 56C95 30 80 16 60 16C40 16 25 30 31 56Z', k.h) + S('M42 27q3-5 7-3M58 22q3-5 7-3M73 27q3-5 7-3', k.l, 1.6, 'opacity=".4"');
      case 'longcurly': return balls([[33, 50, 6.5], [87, 50, 6.5], [38, 39, 8], [82, 39, 8], [49, 30, 9.5], [71, 30, 9.5], [60, 27, 9]], k);
      case 'bun': return C(60, 12, 10.5, k.h) + S('M53 12Q60 3 67 12Q62 19 57 14', k.d, 1.4, 'opacity=".45"') + shine('M54 7Q58 3.5 63 4', k, 2) + P(SLICK, k.h) + strands('M37 42Q46 28 57 22M83 42Q74 28 63 22M46 37Q52 28 59 22M74 37Q68 28 61 22', k) + shine('M41 28Q48 21 56 20.5', k) + band(60, 20.5);
      case 'braids': return P('M60 19C42 15 28 28 30 60C35 48 46 42 60 28C74 42 85 48 90 60C92 28 78 15 60 19Z', k.h) + strands('M60 19V28M56 23Q42 28 34 48M64 23Q78 28 86 48', k) + shine('M39 30Q45 22 53 21M67 21Q75 22 81 30', k) + twin(each(5, i => P(`M${26.5 - i * .8} ${62 + i * 8}q-8 4 0 9.5q8 -5.5 0 -9.5Z`, k.h, `stroke="${k.d}" stroke-opacity=".4" stroke-width="1"`) + P(`M${27.5 - i * .8} ${62 + i * 8}q8 4 0 9.5q-7 -5.5 0 -9.5Z`, k.h, `stroke="${k.d}" stroke-opacity=".4" stroke-width="1"`)) + band(23.5, 104) + P('M20 106Q18 113 21 117Q24 114 27 117Q29 112 27 106Z', k.h));
      case 'sidepart': return P('M30 55C26 34 32 20 48 17C74 11 95 26 90 55C88 48 87 44 84 40C70 41 56 37 47 29C46 36 41 40 37 42C34 46 32 50 30 55Z', k.h) + strands('M47 29Q60 26 82 38M47 25Q66 19 86 36M45 28Q38 32 34 44', k) + shine('M55 19.5Q71 18 81 28', k);
      case 'spiky': return P('M30 54L25 40L33 40L27 25L39 29L38 13L50 21L56 6L64 19L75 8L77 22L91 16L87 31L97 34L88 42L90 54C88 48 86 45 83 43L77 36L72 43L64 35L58 44L50 36L44 43L38 41C34 45 32 49 30 54Z', k.h) + strands('M41 34Q41 26 41 20M55 32Q56 20 57 13M70 32Q73 22 74 14M83 36Q86 28 88 21', k) + shine('M47 27L53 17M64 26L71 17', k);
      case 'pixie': return P('M30 58C25 32 38 16 59 16C82 16 94 32 90 54C89 48 88 45 86 43C82 44 79 42 77 39C66 46 48 48 38 44C38 50 36 55 33 60C31 60 30 59 30 58Z', k.h) + strands('M74 26Q64 40 42 43M80 32Q72 42 56 45M64 22Q50 32 37 42', k) + shine('M40 28Q48 20 60 20', k);
      case 'topknot': return P('M28 54V22H92V54C88 46 82 41 76 39H44C38 41 32 46 28 54Z', k.h, `opacity=".45" clip-path="url(#${k.q})"`) + C(60, 13, 8.5, k.h) + S('M55 13Q60 6 65 13', k.d, 1.3, 'opacity=".5"') + P('M40 39C38 24 48 17 60 17C72 17 82 24 80 39Q60 31 40 39Z', k.h) + strands('M46 36Q50 26 58 20M74 36Q70 26 62 20M60 33V21', k) + shine('M46 27Q50 21.5 56 20.5', k) + band(60, 20);
      case 'pigtails': return P('M30 58C26 30 40 17 60 17C80 17 94 30 90 58C87 52 88 47 86 43Q79 44 73 38Q66 45 58 38Q51 45 45 39Q40 44 34 43C32 47 33 52 30 58Z', k.h) + strands('M60 18V26M47 38Q48 30 53 24M73 38Q72 30 67 24M36 42Q38 32 45 25M84 42Q82 32 75 25', k) + shine('M40 29Q47 21 55 20.5', k) + twin(band(29, 35, -55));
      case 'spacebuns': return twin(C(35, 17, 10, k.h) + S('M29 17Q35 9 41 17Q37 23 32 19', k.d, 1.3, 'opacity=".45"') + shine('M30 12Q33 8.5 37 9', k, 2)) + P('M30 58C26 30 40 17 60 17C80 17 94 30 90 58C87 52 88 48 86 44Q74 40 60 41Q46 40 34 44C32 48 33 52 30 58Z', k.h) + strands('M60 18V28M46 40Q48 32 53 27M74 40Q72 32 67 27M37 43Q39 35 45 29M83 43Q81 35 75 29', k) + shine('M45 24Q52 20.5 58 20.5', k) + twin(band(41, 25.5, 45));
      case 'dreads': return each(8, i => { const a = -78 + i * 22.3, h = [44, 36, 29, 25, 25, 29, 36, 44][i]; return `<g transform="translate(60 19) rotate(${f1(-a * .92)}) ">` + R(-4.3, -3, 8.6, h, 4.3, k.h, `stroke="${k.d}" stroke-opacity=".4" stroke-width=".9"`) + S(each(Math.floor((h - 8) / 6), q => `M-3 ${5 + q * 6}q3 2 6 0`), k.d, 1.1, 'opacity=".4"') + '</g>'; }) + P('M36 34C40 20 48 15 60 15C72 15 80 20 84 34C76 24 70 21 60 21C50 21 44 24 36 34Z', k.h) + shine('M44 23Q51 17.5 59 17.5', k);
      case 'mullet': return P('M31 54C26 32 38 16 60 16C82 16 94 32 89 54C88 48 86 45 84 42L78 37L74 43L67 36L61 43L54 36L48 43L42 38L36 43C33 46 32 50 31 54Z', k.h) + strands('M46 36Q48 28 53 22M60 36V22M74 36Q72 28 67 22', k) + shine('M40 28Q48 20 60 20', k);
      default: return P('M30 55C26 32 38 16 61 16C85 16 94 32 90 55C88 49 87 45 85 41C78 41 72 38 68 33C61 40 49 43 38 41C35 45 32 49 30 55Z', k.h) + strands('M67 24Q58 36 40 38M72 24Q78 30 86 42M58 21Q46 28 37 39', k) + shine('M42 26Q51 19.5 62 20', k);
    }
  }

  /* ---------------------------------------------------------------- yüz */

  const eyeOpen = (x, o = {}) => { const { dx = .6, dy = 0, ry = 6.4, iris = '#5a3a2a', r = 4 } = o; return E(x, 56.5, 5.7, ry, '#fff') + C(x + dx, 57.2 + dy, r, iris) + C(x + dx, 57.2 + dy, r * .55, '#1c1420') + C(x + dx + 1.5, 55.5 + dy, 1.4, '#fff') + C(x + dx - 1.4, 59 + dy, .7, '#fff', 'opacity=".8"') + S(`M${x - 6} ${56 - ry * .42}Q${x} ${56 - ry * 1.12} ${x + 6} ${56 - ry * .42}`, INK, 1.9); };
  const arc = (x, up = 1) => S(`M${x - 5.5} ${57 + up * 1.5}Q${x} ${57 - up * 6} ${x + 5.5} ${57 + up * 1.5}`, INK, 2.5);
  const heart = (x, y, s) => `M${x} ${f1(y + s)}C${f1(x - s * 1.5)} ${f1(y - s * .1)} ${f1(x - s * .9)} ${f1(y - s * 1.1)} ${x} ${f1(y - s * .35)}C${f1(x + s * .9)} ${f1(y - s * 1.1)} ${f1(x + s * 1.5)} ${f1(y - s * .1)} ${x} ${f1(y + s)}Z`;
  const both = f => f(48) + f(72);

  function eyes(kind) {
    switch (kind) {
      case 'surprised': return both(x => eyeOpen(x, { ry: 7.4, dx: 0, r: 3.4 }));
      case 'calm': return both(x => arc(x, -.6) + S(`M${x - 5.5} 56.5l-1.8 1.6M${x + 5.5} 56.5l1.8 1.6`, INK, 1.4));
      case 'wink': return eyeOpen(48) + arc(72);
      case 'starry': return both(x => P(starPath(x, 56.5, 7.2, .5), '#ffcf3c', 'stroke="#d98a12" stroke-width="1.2" stroke-linejoin="round"') + C(x - 1.5, 54.5, 1.2, '#fff'));
      case 'love': return both(x => P(heart(x, 56, 6.4), '#ff4f7b', 'stroke="#c4244f" stroke-width="1"') + C(x - 2.5, 53.5, 1.3, '#fff'));
      case 'fire': return both(x => eyeOpen(x, { iris: '#ff7a1f' }) + P(`M${x + .6} 53Q${x + 3.4} 56 ${x + 2.6} 59Q${x + .6} 61.5 ${x - 1.4} 59Q${x - 2} 56.5 ${x + .6} 53Z`, '#ffd35c'));
      case 'laugh': return both(x => arc(x)) + twin(P('M39 60Q34 66 37 70Q41 70 41 64Z', '#7fd0ff', 'stroke="#3f9be0" stroke-width=".7"'));
      case 'tongue': case 'happy': case 'shy': return both(x => arc(x));
      case 'cool': return both(x => eyeOpen(x, { ry: 4.4, dy: -.4, r: 3.2, dx: 1.4 }) + P(`M${x - 6.5} 50.5H${x + 6.5}V55H${x - 6.5}Z`, 'var(--k)') + S(`M${x - 6} 55H${x + 6}`, INK, 2.1));
      case 'smirk': return both(x => eyeOpen(x, { ry: 5, dx: 2, r: 3.4 }));
      case 'sleepy': return both(x => S(`M${x - 5.5} 56Q${x} 60.5 ${x + 5.5} 56`, INK, 2.4) + S(`M${x - 3} 60l-1 2M${x} 61v2.2M${x + 3} 60l1 2`, INK, 1.2));
      case 'dizzy': return both(x => S(`M${x} 57q1.5 -1.5 2.5 .5q.5 2.8 -2.5 3q-4 -.5 -4 -4q.5 -5 5 -5q5 .8 5 6`, INK, 1.8));
      case 'angry': return both(x => eyeOpen(x, { ry: 5.2, dx: x < 60 ? 1.4 : -1.4, r: 3.2 }));
      case 'sad': return both(x => eyeOpen(x, { dy: 1.4 })) + P('M78 63Q82.5 69 80 72.5Q77 74 75.5 71Q75 67 78 63Z', '#7fd0ff', 'stroke="#3f9be0" stroke-width=".7"');
      default: return both(x => eyeOpen(x));
    }
  }

  const BROWS = { surprised: 'M41.5 43Q47.5 38.5 53.5 42', angry: 'M41 44.5Q47 45.5 54.5 50', fire: 'M41 45.5Q47 44.5 54 48.5', sad: 'M41 48Q47 46.5 53.5 43', laugh: 'M41.5 46Q47.5 41.5 53.5 44.5', happy: 'M41.5 46Q47.5 41.5 53.5 44.5', starry: 'M41.5 44.5Q47.5 40.5 53.5 43.5', love: 'M41.5 44.5Q47.5 40.5 53.5 43.5', sleepy: 'M41.5 47.5Q47.5 45.5 53.5 48', dizzy: 'M41.5 46Q47.5 44 53.5 47.5', cool: 'M41.5 47Q47.5 45 53.5 46.5' };
  function brows(kind, color) {
    const d = BROWS[kind] || 'M41.5 47Q47.5 43 53.5 46';
    if (kind === 'smirk' || kind === 'cool') return S('M41.5 47.5Q47.5 45.5 53.5 47.5M66.5 44Q72.5 39.5 78.5 43.5', color, 2.4);
    return twin(S(d, color, 2.4));
  }

  const openMouth = (w, h) => P(`M${60 - w} 69Q60 71.5 ${60 + w} 69Q${60 + w * .9} ${69 + h} 60 ${69 + h}Q${60 - w * .9} ${69 + h} ${60 - w} 69Z`, '#6d1f2c') + P(`M${60 - w * .82} 69.7Q60 71.9 ${60 + w * .82} 69.7L${60 + w * .74} 72.8Q60 74.6 ${60 - w * .74} 72.8Z`, '#fff') + P(`M${60 - w * .5} ${69 + h * .82}Q60 ${69 + h * .42} ${60 + w * .5} ${69 + h * .82}Q${60 + w * .2} ${69 + h} 60 ${69 + h}Q${60 - w * .2} ${69 + h} ${60 - w * .5} ${69 + h * .82}Z`, '#f57f92');
  function mouth(kind) {
    switch (kind) {
      case 'surprised': return E(60, 74, 4.2, 5.2, '#6d1f2c') + E(60, 77, 2.6, 1.8, '#f57f92');
      case 'calm': return S('M54 71.5Q60 75.5 66 71.5', LIP, 2.5);
      case 'grin': return P('M47.5 68Q60 71 72.5 68Q71 80.5 60 80.5Q49 80.5 47.5 68Z', '#fff', `stroke="${LIP}" stroke-width="1.8" stroke-linejoin="round"`) + S('M49.5 73.8Q60 76.5 70.5 73.8M55 70V79.5M60 70.5V80M65 70V79.5', '#c9b4b4', .9);
      case 'tongue': return S('M50 69.5Q60 77 70 69.5', LIP, 2.6) + P('M57 73.5Q57 83.5 62 83.5Q67 83 66 72.5Q61 75 57 73.5Z', '#f57f92', 'stroke="#d8566e" stroke-width="1"') + S('M61.5 75V80', '#d8566e', 1);
      case 'sleepy': return E(60, 73, 3.2, 3.6, '#6d1f2c') + text(95, 44, 13, 'z', '#5b7dff', 'stroke="#fff" stroke-width="2.5" paint-order="stroke"') + text(104, 33, 9, 'z', '#5b7dff', 'stroke="#fff" stroke-width="2" paint-order="stroke"');
      case 'shy': return S('M54.5 71.5Q57.5 74.5 60 71.5Q62.5 74.5 65.5 71.5', LIP, 2.3) + twin(E(40, 66, 6.5, 4, '#ff7f8f', 'opacity=".6"') + S('M36.5 67.5l2 -3M40 67.5l2 -3', '#d94f68', 1));
      case 'laugh': return openMouth(12.5, 14);
      case 'wink': case 'starry': case 'happy': case 'love': return openMouth(10.5, 11.5);
      case 'smirk': case 'cool': return S('M52 73Q61 76 69 69', LIP, 2.6) + S('M69 69l1.8 -1.6', LIP, 2);
      case 'fire': return P('M50 70.5Q60 73 70 68.5Q69 78 60.5 78Q52 78 50 70.5Z', '#fff', `stroke="${LIP}" stroke-width="1.8" stroke-linejoin="round"`) + S('M51.5 74Q60 76 69 73', '#c9b4b4', .9);
      case 'dizzy': return S('M50 73q2.5 -3.5 5 0t5 0t5 0t5 0', LIP, 2.4);
      case 'angry': return S('M51.5 75.5Q60 69 68.5 75.5', LIP, 2.7);
      case 'sad': return S('M52.5 76Q60 69.5 67.5 76', LIP, 2.6);
      default: return S('M49.5 69.5Q60 79 70.5 69.5', LIP, 2.7) + S('M48.3 68.8l1.8 1M71.7 68.8l-1.8 1', LIP, 1.6);
    }
  }

  /* ---------------------------------------------------------------- gözlük. Maske gözlerin altına, diğerleri üstüne çizilir */

  function mask(id) {
    return id === 'mask' ? P('M31 49Q46 45 60 51Q74 45 89 49Q91 62 82 66Q70 69 60 60Q50 69 38 66Q29 62 31 49Z', '#e23b4e') + S('M31 49Q46 45 60 51Q74 45 89 49', '#fff', 1.2, 'opacity=".5"') : '';
  }
  function glasses(id, u) {
    if (ekli('glasses', id)) return ek.glasses[id](u);
    switch (id) {
      case 'shades': return `<defs>${grad(u + 'gl', ['#4b5470', '#14161f'])}</defs>` + S('M32 52L40 52M88 52L80 52', '#14161f', 2.6) + twin(P('M37.5 49.5H57.5Q58.5 63 49 65Q39 65 37.5 49.5Z', `url(#${u}gl)`, 'stroke="#14161f" stroke-width="2" stroke-linejoin="round"') + P('M41 52H46L42.5 60Q40.5 57 41 52Z', '#fff', 'opacity=".4"')) + S('M57 51Q60 49 63 51', '#14161f', 2.6);
      case 'hearts': return S('M32 53L39 54M88 53L81 54M57 55Q60 53 63 55', '#c4244f', 2.2) + both(x => P(heart(x, 56.5, 9), '#ff4f8b', 'fill-opacity=".85" stroke="#c4244f" stroke-width="1.8"') + S(`M${x - 5} 54Q${x - 4.5} 51.5 ${x - 2.5} 51.5`, '#fff', 1.8, 'opacity=".85"'));
      case 'monocle': return C(72, 56.5, 9.5, '#fff', 'fill-opacity=".2" stroke="#e0a91f" stroke-width="2.6"') + C(72, 56.5, 8, 'none', 'stroke="#fff3b8" stroke-width=".9"') + S('M67 52L70 49.5M66.5 56L73 50', '#fff', 1.5, 'opacity=".8"') + S('M81 60Q90 72 85 94', '#e0a91f', 1.5, 'stroke-dasharray=".2 3"');
      case 'stars': return S('M32 53L38 55M88 53L82 55M57 56Q60 54 63 56', '#d98a12', 2.2) + both(x => P(starPath(x, 57, 11.5, .55), '#ffd640', 'fill-opacity=".72" stroke="#d98a12" stroke-width="2" stroke-linejoin="round"') + S(`M${x - 4} 55L${x - 1} 51`, '#fff', 1.6, 'opacity=".9"'));
      case 'round': return S('M32 53L39.5 55M88 53L80.5 55M56.5 55Q60 52.5 63.5 55', '#c98a12', 1.6) + both(x => C(x, 56.5, 8.6, '#ffe9b0', 'fill-opacity=".22" stroke="#d9a02a" stroke-width="1.9"') + S(`M${x - 4.5} 55Q${x - 4} 52 ${x - 1.5} 51`, '#fff', 1.4, 'opacity=".85"'));
      case '3d': return S('M32 52L38 52M88 52L82 52', '#f4f6fa', 3) + P('M35.5 47.5H84.5Q86 47.5 86 49.5L84.5 63.5Q84 65.5 82 65.5H66L62 60.5H58L54 65.5H38Q36 65.5 35.5 63.5L34 49.5Q34 47.5 35.5 47.5Z', '#fff', 'stroke="#c4cbd8" stroke-width="1"') + P('M38.5 51H56.5L55 62H40Z', '#ff4257', 'opacity=".82"') + P('M63.5 51H81.5L80 62H65Z', '#22b8ee', 'opacity=".82"') + S('M42 53.5L45 53.5M67 53.5L70 53.5', '#fff', 1.6, 'opacity=".8"');
      case 'vr': return `<defs>${grad(u + 'gl', ['#3fe0ff', '#7a5cff', '#ff5cc8'], 'x2="1" y2="0"')}</defs>` + S('M30 54H90', '#3a4152', 7) + R(33, 45.5, 54, 22, 9, '#f3f6fb', 'stroke="#aab4c6" stroke-width="1.2"') + R(37, 49, 46, 15, 6.5, '#171a28') + R(37, 49, 46, 15, 6.5, `url(#${u}gl)`, 'opacity=".55"') + S('M42 53.5Q48 50.5 56 51.5', '#fff', 2, 'opacity=".75"') + C(73, 58, 1.2, '#fff') + C(77, 55, .8, '#fff');
      case 'eyepatch': return S('M31 44L89 51', INK, 2.4) + P('M63 48.5L81 50.5Q83 64 73 66Q63 64 63 48.5Z', '#241d2b', 'stroke="#4b4356" stroke-width="1.2"') + C(72.5, 56, 2.9, '#f4efe6') + R(70.5, 57.5, 4, 2.6, .8, '#f4efe6') + C(71.4, 56, .8, INK) + C(73.6, 56, .8, INK);
      case 'mask': return S('M32 50Q46 46.5 60 52Q74 46.5 88 50', '#a01e30', 1, 'opacity=".6"');
      case 'glasses': return S('M32 52L39 53M88 52L81 53M57 54Q60 51.5 63 54', INK, 2.4) + twin(R(38.5, 48, 19, 16.5, 5.5, '#dff1ff', `fill-opacity=".22" stroke="${INK}" stroke-width="2.5"`) + S('M42.5 57L48 51', '#fff', 1.6, 'opacity=".8"'));
      default: return '';
    }
  }

  /* ---------------------------------------------------------------- şapka. COVER: saçın hangi yükseklikten altı görünür */

  const COVER = { cap: 36, beanie: 36, gradcap: 33, bandana: 36, wizard: 34, santa: 36, chef: 33, tophat: 33, pirate: 34, viking: 35, cowboy: 34, crown: 21, party: 19 };
  const GOLD = 'stroke="#b8791a" stroke-width="1.3" stroke-linejoin="round"';
  function hat(id, u) {
    if (ekli('hat', id)) return ek.hat[id](u);
    const g = (cols, dir) => `<defs>${grad(u + 'ht', cols, dir)}</defs>`, G = `url(#${u}ht)`;
    switch (id) {
      case 'cap': return g(['#5aa9f2', '#2f74c4']) + P('M28 43C27 22 41 11 60 11C79 11 93 22 92 43Q60 33 28 43Z', G) + S('M60 12V37M45 15Q38 24 38 39M75 15Q82 24 82 39', '#1f5796', 1.2, 'opacity=".5"') + C(60, 11.5, 2.6, '#1f5796') + R(52, 19, 16, 14, 3.5, '#fff') + text(60, 30.3, 12.5, 'W', '#2f74c4') + P('M26 43Q60 29 94 43Q99 50 91 50.5Q60 41 29 50.5Q21 50 26 43Z', '#1f5fae') + S('M30 46.5Q60 36 90 46.5', '#7cc0ff', 1.2, 'opacity=".7"');
      case 'beanie': return g(['#f06a5c', '#c93a44']) + C(60, 9.5, 7.5, '#fff') + S('M55 8q3-4 7-2M58 12q4 1 7-2', '#d5dbe6', 1.3) + P('M29 44C28 22 41 13 60 13C79 13 92 22 91 44Z', G) + S('M60 14V38M50 15Q45 24 45 38M70 15Q75 24 75 38M40 19Q35 28 35 38M80 19Q85 28 85 38', '#8f2230', 1.3, 'opacity=".4"') + R(26, 35, 68, 13, 6, '#fff1df') + S(each(11, i => `M${32 + i * 5.6} 38V45`), '#e0c9ac', 1.6);
      case 'headphones': return S('M28 56C26 26 40 12 60 12C80 12 94 26 92 56', '#2b2f3e', 6) + S('M34 32Q42 16.5 60 16', '#6b738c', 1.8) + twin(R(20, 45, 14, 24, 6.5, '#2b2f3e') + R(18.5, 48, 8, 18, 4, '#ff4fc0') + S('M22 52V60', '#ffc3ea', 1.6));
      case 'gradcap': return P('M34 41V28H86V41Q60 32 34 41Z', '#22263a') + P('M60 7L104 22L60 36L16 22Z', '#343b57') + P('M60 36L104 22L103 25L60 39.5L17 25L16 22Z', '#1b1f30') + S('M60 21.5Q82 23 93 27V41', '#ffcf3c', 2) + C(60, 21.5, 2.2, '#ffcf3c') + P('M90 40H96L97.5 52H88.5Z', '#ffcf3c') + S('M91.5 44V51M94.5 44V51', '#c98a12', 1);
      case 'crown': return g(['#fff0a0', '#ffcf3c', '#e09a1a']) + P('M33 33L30 11L45 21L60 4L75 21L90 11L87 33Q60 26 33 33Z', G, GOLD) + S('M34.5 29Q60 22 85.5 29', '#fff6c8', 1.4) + C(60, 5, 3, '#ff4f6b', GOLD) + C(30.5, 11.5, 2.6, '#4fb8ff', GOLD) + C(89.5, 11.5, 2.6, '#4fb8ff', GOLD) + P('M60 15L64 20L60 25L56 20Z', '#ff4f6b', 'stroke="#a81e3a" stroke-width=".8"') + C(45, 25, 2, '#4fd17a') + C(75, 25, 2, '#4fd17a');
      case 'party': return g(['#9a6bff', '#6a3fe0']) + P('M41 33L60 0L79 33Q60 27 41 33Z', G) + S('M53 12.5L67 13M49 19.5L73 24M44.5 27.5L62 28.5', '#ffd35c', 3) + C(52, 26, 1.8, '#ff6fa8') + C(66, 18, 1.8, '#4fe0d0') + C(60, 4, 5, '#ff6fa8') + S('M56 2l8 4M57 7l6-6', '#ffc3dc', 1.4) + S('M41 33Q60 27 79 33', '#fff', 2.6, 'stroke-dasharray=".1 4.5"');
      case 'headband': return P('M30 47Q60 28 90 47L89.5 38Q60 20 30.5 38Z', '#e23b4e') + S('M30.5 42.5Q60 24 89.5 42.5', '#fff', 2) + S('M30.5 45.5Q60 27 89.5 45.5', '#a01e30', .9, 'opacity=".6"');
      case 'bandana': return g(['#f2505c', '#c4283c']) + P('M89 41L105 33L101 44L108 54L90 47Z', '#a81e32') + P('M29 46C28 24 42 14 60 14C78 14 92 24 91 46Q60 32 29 46Z', G) + S('M31 42.5Q60 29 89 42.5', '#fff', 1.2, 'opacity=".7"') + [[44, 25], [60, 20], [76, 25], [51, 32], [69, 32], [37, 34], [83, 34]].map(([x, y]) => C(x, y, 2.2, '#fff', 'opacity=".9"') + C(x, y, .9, '#c4283c')).join('') + C(90, 44, 3.2, '#c4283c');
      case 'laurel': return twin(each(7, i => { const a = (200 + i * 11.5) * Math.PI / 180, x = f1(60 + Math.cos(a) * 32), y = f1(48 + Math.sin(a) * 31), r = -72 + i * 11.5; return `<g transform="translate(${x} ${y}) rotate(${r})">` + P('M0 0Q-1 -7 8 -8Q8 0 0 0Z', '#8ac24a', 'stroke="#4f8a2a" stroke-width=".8"') + P('M0 0Q1 6 9 4Q7 -2 0 0Z', '#5fa036', 'stroke="#3f7422" stroke-width=".8"') + '</g>'; })) + C(60, 17, 3, '#ffcf3c', GOLD);
      case 'wizard': return g(['#7a5ae0', '#3f2a94']) + P('M34 38C44 26 48 12 56 3Q64 -1 74 7Q68 7 69 11C71 22 78 30 86 38Q60 28 34 38Z', G) + P('M35 36Q60 27 85 36L83 30Q60 22 38 31Z', '#ffcf3c') + R(55, 24, 10, 8, 1.5, 'none', 'stroke="#c98a12" stroke-width="1.8"') + E(60, 39, 42, 7.5, '#4a33a6') + P('M18 39Q60 27 102 39Q90 34 60 33Q30 34 18 39Z', '#6a4dd0') + P(starPath(61, 15, 4.5), '#ffe14d') + P(starPath(51, 22, 2.2), '#ffe14d') + C(68, 21, 1.4, '#ffe14d');
      case 'bow': return `<g transform="rotate(14 78 24)">` + P('M78 24C70 12 58 10 58 16V32C58 38 70 36 78 24ZM78 24C86 12 98 10 98 16V32C98 38 86 36 78 24Z', '#ff6fa8') + S('M74 22Q66 17 62 18M74 26Q66 31 62 30M82 22Q90 17 94 18M82 26Q90 31 94 30', '#d93f80', 1.4) + R(73.5, 18.5, 9, 11, 3.5, '#ff92bf', 'stroke="#d93f80" stroke-width="1"') + '</g>';
      case 'flower': return `<g transform="translate(83 28)">` + P('M-4 4Q-16 8 -18 0Q-10 -5 -4 4ZM6 6Q12 16 20 12Q18 4 6 6Z', '#4fae5b') + each(5, i => `<g transform="rotate(${i * 72})">` + P('M0 0C-9 -5 -7 -15 0 -14C7 -15 9 -5 0 0Z', '#ff7f6b') + S('M0 -3V-9', '#d94a4a', 1.2) + '</g>') + C(0, 0, 3.4, '#ffd35c') + C(1, -1, 1.2, '#fff3b8') + '</g>';
      case 'catears': return S('M31 42C32 26 44 16.5 60 16.5C76 16.5 88 26 89 42', '#2b2433', 3.4) + twin(P('M31 31L27 5L50 17Q38 21 31 31Z', '#2b2433', 'stroke="#2b2433" stroke-width="2" stroke-linejoin="round"') + P('M33.5 25L31 11L43 17.5Q37 20 33.5 25Z', '#ff9ec4'));
      case 'bunny': return S('M31 42C32 26 44 16.5 60 16.5C76 16.5 88 26 89 42', '#fff', 3.4) + '<g transform="translate(8.5 5.5) scale(.86)">' + P('M40 21C28 8 32 -6 40 -4C49 -2 51 10 50 18Z', '#fff', 'stroke="#d9d3e0" stroke-width="1.2"') + P('M42.5 17C35 8 36 0 40 0C45 1 47 9 46.5 15.5Z', '#ffb3cf') + P('M70 18C70 4 78 -4 84 0C92 2 106 8 104 17C97 20 89 13 86 11C85 16 82 19 80 21Z', '#fff', 'stroke="#d9d3e0" stroke-width="1.2"') + P('M74 17C74 8 79 2 83 4C87 6 84 14 79 18.5Z', '#ffb3cf') + '</g>';
      case 'santa': return g(['#f2505c', '#c4283c']) + P('M30 42C30 18 48 6 68 8C86 10 98 24 100 40C92 34 88 28 84 27C88 32 90 37 90 42Z', G) + S('M66 12Q80 16 86 28M52 16Q44 24 42 34', '#8f1628', 1.4, 'opacity=".45"') + C(101, 43, 6.5, '#fff') + R(25, 35, 70, 13, 6.5, '#fff') + S('M33 41q3-3 6 0M46 39q3-3 6 0M60 41q3-3 6 0M74 39q3-3 6 0', '#d5dbe6', 1.4);
      case 'chef': return P('M36 34C22 30 24 13 38 14C40 3 56 0 62 6C72 -1 84 5 83 14C97 14 98 30 84 34Z', '#fff', 'stroke="#cfd6e2" stroke-width="1.2"') + S('M46 30Q43 22 46 15M60 30V13M74 30Q77 22 74 15', '#d5dbe6', 1.6) + P('M34 30Q60 22 86 30L87 43Q60 33 33 43Z', '#f4f6fa', 'stroke="#cfd6e2" stroke-width="1.2"');
      case 'tophat': return g(['#3b3f52', '#1a1c28'], 'x2="1" y2="0"') + P('M37 36L33 3Q60 -4 87 3L83 36Z', G) + E(60, 3, 27, 4, '#4b5068') + P('M36.3 30L35 21Q60 28 85 21L83.7 30Q60 38 36.3 30Z', '#d93a4a') + P('M20 37Q18 30 27 32Q60 43 93 32Q102 30 100 37Q96 45 60 46Q24 45 20 37Z', '#20222f') + S('M25 36Q60 47 95 36', '#565c78', 1.4) + S('M41 8Q42 14 43 19', '#7a81a0', 2.4, 'opacity=".6"');
      case 'pirate': return P('M22 41C14 26 24 14 36 18C44 4 76 4 84 18C96 14 106 26 98 41Q60 24 22 41Z', '#262230') + S('M24 39.5C18 27 26 18 36.5 21.5C46 8 74 8 83.5 21.5C94 18 102 27 96 39.5Q60 23 24 39.5Z', '#ffcf3c', 1.8) + C(60, 17.5, 5.6, '#f6f1e6') + R(56.5, 20.5, 7, 4.5, 1.4, '#f6f1e6') + C(57.8, 17.5, 1.5, '#262230') + C(62.2, 17.5, 1.5, '#262230') + S('M58.6 23V25M61.4 23V25', '#262230', .9);
      case 'viking': return g(['#e6edf5', '#93a2b5']) + twin(P('M33 30C18 30 10 18 14 3C19 13 26 18 37 19Z', '#fff3da', 'stroke="#d0b483" stroke-width="1.2"') + P('M31 34L30 19L38 18L38 32Z', '#c98a2a')) + P('M29 43C28 22 42 12 60 12C78 12 92 22 91 43Q60 33 29 43Z', G) + P('M56 12H64V36H56Z', '#e0a93a') + P('M28 45Q60 33 92 45L91 37Q60 26 29 37Z', '#e0a93a') + [35, 47, 60, 73, 85].map((x, i) => C(x, [39.5, 36, 34.5, 36, 39.5][i], 1.5, '#8a5f12')).join('') + S('M42 20Q47 16 52 15.5', '#fff', 2.2, 'opacity=".8"');
      case 'cowboy': return g(['#c98a55', '#8f5a30']) + P('M35 34C36 16 40 5 50 8Q60 13 70 8C80 5 84 16 85 34Z', G) + S('M60 11Q58 18 60 24', '#6b3f1e', 1.5, 'opacity=".6"') + P('M36 32L36.8 24Q60 32 83.2 24L84 32Q60 40 36 32Z', '#5b3218') + P(starPath(60, 31, 4), '#ffd35c') + P('M8 30C22 36 40 34 60 34C80 34 98 36 112 30C108 42 88 47 60 47C32 47 12 42 8 30Z', '#a86c3c') + S('M12 33C30 41 90 41 108 33', '#d9a06a', 1.4);
      case 'halo': return E(60, 9, 24, 6, 'none', 'stroke="#ffe27a" stroke-width="8" opacity=".35"') + E(60, 9, 24, 6, 'none', 'stroke="#ffcf3c" stroke-width="4"') + S('M40 6.5Q50 3 62 3', '#fff6d2', 1.6);
      default: return '';
    }
  }

  /* ---------------------------------------------------------------- arka plan */

  const tri = (x, y, h, w, c) => P(`M${x} ${y - h}L${x + w} ${y}H${x - w}Z`, c);
  const fir = (x, y, h, c) => tri(x, y - h * .5, h * .5, h * .2, c) + tri(x, y - h * .24, h * .5, h * .27, c) + tri(x, y, h * .5, h * .34, c);
  const dust = (n, seed, c, max = 1.4) => { let s = seed, r = () => (s = (s * 9301 + 49297) % 233280) / 233280; return each(n, () => C(f1(r() * 120), f1(r() * 120), f1(.4 + r() * max), c, `opacity="${f1(.4 + r() * .6)}"`)); };
  function scene(id) {
    switch (id) {
      case 'sunset': return C(86, 62, 34, '#fff3b8', 'opacity=".25"') + C(86, 62, 20, '#ffe48a') + R(0, 74, 120, 46, 0, '#7a3f9a') + P('M72 74H100L112 120H60Z', '#ffc56e', 'opacity=".5"') + S('M6 82H30M14 92H26M92 84H116M20 104H34M98 98H112', '#ffd9a0', 1.8, 'opacity=".6"') + S('M4 26H34M18 34H46M70 18H104', '#ff9ab0', 3, 'opacity=".5"');
      case 'ocean': return each(4, i => P(`M0 ${30 + i * 22}q15 -10 30 0t30 0t30 0t30 0V120H0Z`, ['#4fd0dc', '#2fa8c8', '#1f7eac', '#17568a'][i], 'opacity=".8"') + S(`M0 ${30 + i * 22}q15 -10 30 0t30 0t30 0t30 0`, '#e6fdff', 1.6, 'opacity=".6"')) + C(20, 14, 9, '#fff6c8', 'opacity=".9"');
      case 'aurora': return dust(26, 7, '#fff', 1) + S('M-6 52Q22 14 52 38T126 22', '#5cf0a8', 15, 'opacity=".45"') + S('M-6 56Q22 20 52 44T126 28', '#b4ffd0', 4, 'opacity=".7"') + S('M-6 74Q34 50 66 64T126 50', '#a57bff', 12, 'opacity=".45"') + P('M0 104L18 78L34 98L54 70L78 100L98 76L120 100V120H0Z', '#0a1c34');
      case 'candy': return each(6, i => P(`M60 60L${f1(60 + Math.cos(i * 1.047) * 110)} ${f1(60 + Math.sin(i * 1.047) * 110)}Q${f1(60 + Math.cos(i * 1.047 + .5) * 120)} ${f1(60 + Math.sin(i * 1.047 + .5) * 120)} ${f1(60 + Math.cos(i * 1.047 + .523) * 110)} ${f1(60 + Math.sin(i * 1.047 + .523) * 110)}Z`, '#fff', 'opacity=".5"'));
      case 'dots': return each(49, i => { const x = (i % 7) * 20 + (Math.floor(i / 7) % 2 ? 10 : 0), y = Math.floor(i / 7) * 20, d = Math.hypot(x - 60, y - 60) / 60; return C(x, y, f1(1 + d * 4.6), '#ff4f7b', 'opacity=".9"'); });
      case 'stripes': return each(12, i => P(`M60 66L${f1(60 + Math.cos(i * .5236) * 120)} ${f1(66 + Math.sin(i * .5236) * 120)}L${f1(60 + Math.cos(i * .5236 + .262) * 120)} ${f1(66 + Math.sin(i * .5236 + .262) * 120)}Z`, '#fff', 'opacity=".32"'));
      case 'stars': return dust(34, 3, '#fff', 1.1) + C(96, 24, 14, '#fff3c4') + C(102, 20, 12, '#262a63') + [[18, 22, 5], [106, 72, 4], [12, 74, 3.5], [46, 10, 3]].map(([x, y, r]) => P(starPath(x, y, r), '#ffe08a')).join('');
      case 'confetti': return each(34, i => { const x = (i * 7.7 * 13) % 118, y = Math.floor(i / 5) * 18 + (i * 29) % 15, c = ['#ff6fa8', '#3f8fe0', '#ffc52e', '#35b374', '#7d5cf5', '#ff7a3c'][i % 6]; return i % 3 ? R(x, y, 7, 3.4, 1.2, c, `transform="rotate(${(i * 37) % 180} ${x} ${y})"`) : C(x, y, 2.6, c); });
      case 'bronze': case 'silver': case 'gold': return each(16, i => P(`M60 60L${f1(60 + Math.cos(i * .3927) * 100)} ${f1(60 + Math.sin(i * .3927) * 100)}L${f1(60 + Math.cos(i * .3927 + .19) * 100)} ${f1(60 + Math.sin(i * .3927 + .19) * 100)}Z`, '#fff', 'opacity=".28"')) + [[18, 30, 5], [102, 34, 6], [14, 80, 4], [108, 82, 4]].map(([x, y, r]) => P(starPath(x, y, r, .2, 4), '#fff', 'opacity=".9"')).join('');
      case 'sakura': return P('M-4 96Q30 88 42 62Q48 52 58 56Q66 50 74 62Q88 88 124 96V120H-4Z', '#8f98d8') + P('M42 62Q48 52 58 56Q66 50 74 62L68 70L60 63L52 71Z', '#fff') + R(0, 94, 120, 26, 0, '#7fbf9a') + S('M-2 46Q14 40 26 22M10 40Q18 42 26 40', '#5a3440', 4) + S('M122 40Q108 36 98 20', '#5a3440', 4) + [[4, 30, 12], [18, 18, 13], [30, 30, 9], [28, 42, 7], [112, 26, 13], [98, 14, 11], [116, 42, 9], [4, 12, 11]].map(([x, y, r], i) => C(x, y, r, i % 2 ? '#ffb3d2' : '#ff9cc4')).join('') + [[40, 50], [88, 44], [20, 66], [104, 70]].map(([x, y]) => E(x, y, 2.6, 1.6, '#ff8fbb', `transform="rotate(30 ${x} ${y})"`)).join('');
      case 'city': return dust(18, 11, '#fff', .8) + C(94, 24, 12, '#fff3cf') + each(8, i => { const h = [44, 62, 38, 70, 48, 66, 40, 56][i]; return R(i * 15, 120 - h, 15.5, h, 0, i % 2 ? '#231c5c' : '#2f2670') + each(4, q => (i * q) % 3 ? R(i * 15 + 3, 124 - h + q * 9, 3, 4, 0, '#ffd77a') + R(i * 15 + 9, 124 - h + q * 9, 3, 4, 0, i % 2 ? '#7fe0ff' : '#ffb45c') : ''); });
      case 'forest': return C(88, 24, 13, '#fffbe0', 'opacity=".9"') + each(7, i => fir(i * 20, 100, 46 + (i % 3) * 8, '#8fcdb0')) + each(5, i => fir(8 + i * 27, 114, 62 - (i % 2) * 14, '#3f9678')) + fir(6, 124, 88, '#1f6652') + fir(114, 124, 92, '#1f6652') + R(0, 110, 120, 10, 0, '#17503f');
      case 'snow': return P('M-6 92L22 50L44 82L70 40L100 84L126 56V120H-6Z', '#7ea3d6') + P('M22 50L31 63L25 60L20 66L14 62ZM70 40L81 56L74 53L69 60L60 55Z', '#fff') + fir(10, 104, 40, '#2f6a8c') + fir(108, 104, 46, '#2f6a8c') + P('M0 100Q30 90 60 98T120 96V120H0Z', '#f4faff') + dust(34, 5, '#fff', 2);
      case 'desert': return dust(16, 13, '#fff', .8) + C(28, 26, 10, '#fff6d2') + C(33, 23, 9, '#553590') + tri(88, 86, 36, 30, '#f0a868') + P('M88 50L118 86H98Z', '#a8586a') + P('M0 84Q30 74 60 84T120 80V120H0Z', '#d9785a') + P('M0 98Q40 86 80 98T120 96V120H0Z', '#b04f56') + S('M16 104V76M16 92H8V82M16 88H24V78', '#2f8a62', 5);
      case 'galaxy': return `<g transform="rotate(-24 60 60)">` + E(60, 46, 70, 16, '#c43fa8', 'opacity=".35"') + E(60, 62, 66, 14, '#4f6bf0', 'opacity=".4"') + E(60, 54, 44, 7, '#ffb0e0', 'opacity=".35"') + '</g>' + dust(50, 17, '#fff', 1.2) + C(97, 30, 11, '#ffb870') + E(97, 30, 18, 4, 'none', 'stroke="#ffe0b0" stroke-width="2.2" transform="rotate(-18 97 30)"') + P('M86.5 28A11 11 0 0 1 107 25.5L97 30Z', '#ffb870') + C(18, 82, 6, '#5cd0f0') + P(starPath(20, 24, 5, .18, 4), '#fff');
      case 'neon': return C(60, 58, 42, '#ff8a5c') + P('M18 58A42 42 0 0 1 102 58Z', '#ffd35c', 'opacity=".55"') + each(5, i => R(10, 62 + i * 7, 100, 2 + i * .8, 0, '#6b1a8a')) + R(0, 94, 120, 26, 0, '#14062e') + S('M0 94H120M0 102H120M0 113H120M60 94V120M44 94L30 120M76 94L90 120M28 94L-6 120M92 94L126 120', '#3fe0ff', 1.3) + S('M0 94H120', '#ff5cdc', 2.4);
      case 'library': return each(5, r => { let s = r * 53 + 7, x = 0, o = ''; const y = 22 + r * 24; while (x < 120) { s = (s * 9301 + 49297) % 233280; const w = 5 + s % 5, h = 13 + s % 7; o += R(x, y - h, w, h, .6, ['#c9504a', '#3f86a8', '#e0a848', '#4fa37c', '#8f5aa8', '#4a66a8'][s % 6]) + S(`M${x + 1} ${y - h + 4}H${x + w - 1}`, '#ffe2a0', 1, 'opacity=".7"'); x += w + .8; } return o + R(0, y, 120, 3.4, 0, '#a8683c'); }) + R(0, 0, 120, 120, 0, '#2a1208', 'opacity=".28"');
      case 'b8': return dust(20, 21, '#fff', .8) + C(98, 18, 32, '#fff', 'opacity=".06"') + C(12, 104, 30, '#000', 'opacity=".12"');
      default: return C(100, 14, 34, '#fff', 'opacity=".2"') + C(100, 14, 20, '#fff', 'opacity=".16"') + C(10, 104, 30, '#000', 'opacity=".07"') + C(16, 28, 9, '#fff', 'opacity=".16"') + C(108, 78, 12, '#fff', 'opacity=".12"');
    }
  }
  const background = (id, u) => { if (ekli('bg', id)) return ek.bg[id](u); const key = BG[id] ? id : 'b1'; return `<defs>${grad(u + 'g', BG[key], ['city', 'desert', 'snow', 'forest', 'sakura', 'sunset', 'aurora', 'neon', 'ocean'].includes(key) ? undefined : 'x2="1" y2="1"')}</defs>` + R(0, 0, 120, 120, 0, `url(#${u}g)`) + scene(key); };

  /* ---------------------------------------------------------------- çerçeve: dıştaki 7 birimlik halka */

  const ring = (stroke, w = 7, r = 56.5, more = '') => `<circle cx="60" cy="60" r="${r}" fill="none" stroke="${stroke}" stroke-width="${w}" ${more}/>`;
  const around = (n, f, a0 = 0) => each(n, i => `<g transform="rotate(${f1(a0 + i * 360 / n)} 60 60)">${f(i)}</g>`);
  function frame(id, u) {
    if (ekli('frame', id)) return ek.frame[id](u);
    const metal = cols => `<defs>${grad(u + 'fr', cols, 'x2="1" y2="1"')}</defs>` + ring(`url(#${u}fr)`);
    switch (id) {
      case 'simple': return ring('var(--accent, #6aaa64)') + ring('#fff', 1.4, 52.6);
      case 'rainbow': return each(6, i => ring(['#ff5a5f', '#ffa53b', '#ffe14d', '#4fd17a', '#3f9be8', '#a05cf0'][i], 7, 56.5, `pathLength="6" stroke-dasharray="1.02 4.98" stroke-dashoffset="${-i}"`)) + ring('#fff', 1.4, 52.6);
      case 'candy': return ring('#fff') + ring('#ff5a7d', 7, 56.5, 'pathLength="32" stroke-dasharray="1 1"') + ring('#fff', 1.6, 52.6) + ring('#ffb3c9', 1, 59.4);
      case 'flowers': return ring('#4f9f58', 5) + around(24, i => P('M60 7Q55 3 57 -1Q63 1 60 7Z', i % 2 ? '#7cc46a' : '#5fae58')) + around(10, i => each(5, k => { const a = k * 72 * Math.PI / 180; return C(f1(60 + Math.cos(a) * 2.7), f1(4.8 + Math.sin(a) * 2.7), 2.2, ['#ff8fb8', '#fff', '#ffc94f'][i % 3]); }) + C(60, 4.8, 1.7, i % 3 === 2 ? '#e0662a' : '#ffcf3c'));
      case 'ice': return metal(['#ffffff', '#9fe0ff', '#4fa8e8', '#d8f6ff']) + around(14, i => P(`M55.5 7L60 ${i % 2 ? 15 : 12}L64.5 7Z`, i % 2 ? '#d8f6ff' : '#9fdcfb', 'stroke="#fff" stroke-width=".6"')) + around(7, () => P(starPath(60, 3.5, 3, .25, 6), '#fff'), 12);
      case 'pixel': return each(576, i => { const x = i % 24 * 5, y = Math.floor(i / 24) * 5, d = Math.hypot(x + 2.5 - 60, y + 2.5 - 60); return d < 52 || d > 62.5 ? '' : R(x, y, 5.1, 5.1, 0, (d < 55.5 ? ['#2f8f45', '#c98a12', '#b8264a', '#1f74b8'] : ['#5fd06a', '#ffd35c', '#ff5a7d', '#3fb8ff'])[Math.floor((Math.atan2(y - 57.5, x - 57.5) / Math.PI + 1) * 8) % 4]); });
      case 'stars': return ring('#2a2f78') + ring('#ffd35c', 1.2, 52.8) + around(12, i => P(starPath(60, 3.8, i % 2 ? 2.4 : 3.6), '#ffd95c'));
      case 'neon': return ring('#160a30', 7) + ring('#ff3fc4', 5, 57, 'opacity=".35"') + ring('#ff6bd6', 1.8, 57.4) + ring('#2fd8ff', 4, 54, 'opacity=".35"') + ring('#8af0ff', 1.6, 53.8, 'pathLength="8" stroke-dasharray=".8 .2"');
      case 'laurel': return ring('#ffcf3c', 1.8, 54) + [0, 1].map(m => `<g ${m ? 'transform="matrix(-1 0 0 1 120 0)"' : ''}>` + each(12, i => `<g transform="rotate(${-10 - i * 13.4} 60 60)">` + P('M60 114Q52 112 50 119Q57 122 60 114Z', '#ffd95c', 'stroke="#b8791a" stroke-width=".7"') + P('M60 113Q53 108 48 111Q52 116 60 113Z', '#f0b429', 'stroke="#b8791a" stroke-width=".7"') + '</g>') + '</g>').join('') + P(starPath(60, 113.5, 5.5), '#ffe48a', 'stroke="#b8791a" stroke-width=".8"');
      case 'flame': return ring('#c4281c', 5, 57.5) + around(18, i => P(`M53 5Q54 ${i % 2 ? 15 : 12} 60 ${i % 2 ? 18 : 14}Q58.5 11 63 9.5Q66.5 8 67 4Z`, '#ff7a1f')) + around(18, i => P(`M55.5 3Q56 9 60 ${i % 2 ? 12.5 : 10}Q60 7 64.5 3Z`, '#ffd35c'));
      case 'gold': return metal(['#fff6c0', '#ffcf3c', '#b8791a', '#ffe48a', '#c98a12']) + ring('#8a5a0c', .9, 52.9) + ring('#fff3b8', .8, 59.3) + ring('#8a5a0c', 1.6, 56.5, 'pathLength="72" stroke-dasharray=".4 .6" opacity=".55"') + around(4, () => C(60, 3.7, 3.6, '#e2324a', 'stroke="#fff0a0" stroke-width="1.2"') + C(59, 2.7, 1, '#fff', 'opacity=".8"'), 45);
      case 'diamond': return metal(['#ffffff', '#b8c6dc', '#7f8fae', '#eef3fb', '#a3b2cc']) + around(16, i => P('M56.8 3.5L58.3 1.3H61.7L63.2 3.5L60 7Z', i % 2 ? '#8fe9ff' : '#fff', 'stroke="#5f8fc9" stroke-width=".7" stroke-linejoin="round"') + S('M56.8 3.5H63.2', '#5f8fc9', .5)) + ring('#fff', 1, 52.9);
      default: return '';
    }
  }

  /* ---------------------------------------------------------------- birleştirme */

  let uid = 0;
  const FACE = 'M32.5 50C32.5 33 43 24 60 24C77 24 87.5 33 87.5 50C87.5 58 86 66 81 73C75 81 67 86 60 86C53 86 45 81 39 73C34 66 32.5 58 32.5 50Z';

  function svg(a, mood) {
    const u = 'av' + (++uid);
    const face = mood === 'happy' || mood === 'sad' ? mood : a.face;
    const skin = SKIN[a.skin] || SKIN.s2, deep = dark(skin, .24), cols = HAIR[a.hairColor] || HAIR.h1, base = cols[cols.length > 2 ? 1 : 0];
    const k = { h: `url(#${u}h)`, d: dark(base, .55), l: light(base, .55), q: u + 'q' };
    const hairGrad = cols.length > 1 ? cols : [light(base, .14), base, dark(base, .2)];
    const cut = ekli('hat', a.hat) ? ek.hat[a.hat].sac : COVER[a.hat];
    const clipHair = s => (cut && s ? `<g clip-path="url(#${u}c)">${s}</g>` : s);
    const framed = a.frame && a.frame !== 'none';
    return `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="avatar" style="--k:${skin}">
      <defs><clipPath id="${u}"><circle cx="60" cy="60" r="60"/></clipPath>${['mohawk', 'topknot'].includes(a.hair) ? `<clipPath id="${u}q"><path d="${FACE}"/></clipPath>` : ''}${cut ? `<clipPath id="${u}c"><rect y="${cut}" width="120" height="90"/></clipPath>` : ''}
        <linearGradient id="${u}h" gradientUnits="userSpaceOnUse" x1="${cols.length > 1 ? 34 : 50}" y1="14" x2="${cols.length > 1 ? 82 : 64}" y2="${cols.length > 1 ? 74 : 92}">${hairGrad.map((c, i) => `<stop offset="${f1(i / (hairGrad.length - 1) * 100)}%" stop-color="${c}"/>`).join('')}</linearGradient>
        ${grad(u + 'f', [light(skin, .16), skin, dark(skin, .1)], 'x2=".6" y2="1"')}
        <linearGradient id="${u}sh" x1="0" y1="0" x2="1" y2="1"><stop offset="35%" stop-color="#fff" stop-opacity=".1"/><stop offset="100%" stop-color="#0c0618" stop-opacity=".28"/></linearGradient></defs>
      <g clip-path="url(#${u})">${background(a.bg, u)}<g${framed ? ' transform="translate(7.2 9) scale(.88)"' : ''}>
        ${clipHair(hairBack(a.hair, k))}
        ${P('M50 74V90Q50 97 60 97Q70 97 70 90V74Z', skin)}${P('M50 82Q60 92 70 82V88Q60 97 50 88Z', deep, 'opacity=".55"')}
        ${outfit(a.outfit, u, skin)}
        ${twin(E(32, 58, 5, 6.5, skin) + S('M30 55.5Q33.5 56 32 61', deep, 1.4, 'opacity=".7"'))}
        ${P(FACE, `url(#${u}f)`)}
        ${a.hair === 'none' ? '' : P('M33 48C34 34 44 27 60 27C76 27 86 34 87 48C82 42 74 42 60 44C46 42 38 42 33 48Z', deep, 'opacity=".15"')}
        ${twin(E(41, 67, 5.6, 3.6, '#ff6f7d', 'opacity=".34"'))}
        ${mask(a.glasses)}${eyes(face)}${brows(face, dark(base, .3))}
        ${S('M58 64.5Q60.5 67 63 64.5', deep, 1.9)}${mouth(face)}
        ${clipHair(hairFront(a.hair, k))}
        ${glasses(a.glasses, u)}${hat(a.hat, u)}</g>${framed ? frame(a.frame, u) : ''}
      </g>
    </svg>`;
  }

  /** Tek parçanın örneği: arka plan manzarası ya da boş çerçeve. */
  function part(slot, id) {
    const u = 'av' + (++uid);
    return `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs><clipPath id="${u}"><circle cx="60" cy="60" r="60"/></clipPath></defs><g clip-path="url(#${u})">${slot === 'bg' ? background(id, u) : ''}</g></svg>`;
  }
  /** Ten ve saç rengi düğmesinin rengi */
  function swatch(slot, id) {
    if (slot === 'skin') return SKIN[id] || SKIN.s2;
    const c = HAIR[id] || HAIR.h1;
    return c.length > 1 ? `linear-gradient(135deg, ${c.join(', ')})` : `linear-gradient(135deg, ${light(c[0], .2)}, ${dark(c[0], .15)})`;
  }

  window.WN = window.WN || {};
  WN.avatarSVG = svg;
  WN.avatarPart = part;
  WN.avatarSwatch = swatch;
  WN.avatarEk = ek;
  WN.avatarArac = { P, S, C, E, R, twin, both, grad, starPath, heart, text, each, f1, dark, light, mix, dust, ring, around };

  /** Ayarı değişen her avatarı çizer. Kapalı düzenleyicideki örnekler açılana kadar boş kalır. */
  WN.renderAvatars = function (root = document) {
    root.querySelectorAll('.avatar[data-avatar]').forEach(el => {
      const key = el.dataset.avatar + (el.dataset.mood || '');
      if (el.__drawn === key || (el.classList.contains('thumb') && el.closest('[hidden]'))) return;
      el.__drawn = key;
      try {
        el.innerHTML = svg(JSON.parse(el.dataset.avatar), el.dataset.mood || '');
      } catch (e) { }
    });
  };

  WN.renderAvatars();
})();
