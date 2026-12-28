// Nerdy, the mascot: a small SVG puppet. The pose is worked out for every frame, so animations flow into each other,
// the eyes follow the pointer and every theme dresses him differently.
(function () {
  const root = document.documentElement;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const sin = Math.sin, cos = Math.cos, PI = Math.PI;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const any = list => list[Math.floor(Math.random() * list.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const n1 = v => Math.round(v * 100) / 100;

  /* ---------- Clothes: one set per theme, drawn in the coordinates of the body (x 36-124, y 36-122) ---------- */

  const star = (x, y, r, fill, extra = '') => {
    let d = '';
    for (let i = 0; i < 10; i++) { const q = i % 2 ? r * .45 : r, a = -PI / 2 + i * PI / 5; d += (i ? 'L' : 'M') + n1(x + cos(a) * q) + ' ' + n1(y + sin(a) * q); }
    return `<path d="${d}Z" fill="${fill}" stroke="${fill}" stroke-width="${n1(r * .22)}" stroke-linejoin="round" ${extra}/>`;
  };
  const dot = (x, y, r, fill, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
  const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
  const line = (d, color, w, extra = '') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
  const box = (x, y, w, h, r, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${extra}/>`;
  const bow = (a, b) => path('M80 117C73 108 65 107 63 110C61 114 61 121 63 125C65 128 73 126 80 118C87 126 95 128 97 125C99 121 99 114 97 110C95 107 87 108 80 117Z', a)
    + line('M66 113L74 117L66 122M94 113L86 117L94 122', b, 1.6, 'opacity=".6"') + box(75.5, 112, 9, 11, 3.5, b);
  const fur = (y, x1, x2, r, fill = '#fff') => { let s = ''; for (let x = x1; x <= x2; x += r * 1.25) s += dot(n1(x), n1(y - 4 * cos((x - 80) / 44) + 4), r, fill); return s; };
  // Türk bayrağı: ölçüler kanundaki oranlarla (en 1, boy 1,5; ay ve yıldız G'ye göre)
  const flag = G => { const u = G; return `<g class="nd-flag">${path(`M0 0C${u * .4} ${-u * .12} ${u * .8} ${u * .12} ${u * 1.5} 0V${u}C${u * .8} ${u * 1.12} ${u * .4} ${u * .88} 0 ${u}Z`, '#e30a17')}
    <path fill-rule="evenodd" fill="#fff" d="M${n1(u * .5 + u * .2)} ${n1(u * .338)}A${u * .25} ${u * .25} 0 1 0 ${n1(u * .5 + u * .2)} ${n1(u * .662)}A${u * .2} ${u * .2} 0 1 1 ${n1(u * .5 + u * .2)} ${n1(u * .338)}Z"/>
    <g transform="rotate(-90 ${n1(u * .82)} ${u * .5})">${star(n1(u * .82), u * .5, n1(u * .115), '#fff')}</g>${path(`M0 0C${u * .4} ${-u * .12} ${u * .8} ${u * .12} ${u * 1.5} 0V${u}C${u * .8} ${u * 1.12} ${u * .4} ${u * .88} 0 ${u}Z`, '#000', 'opacity=".08"')}</g>`; };

  const OUTFITS = {
    // Güneşli gün: pervaneli şapka ve papyon
    classic: { hat: path('M50 42C50 22 62 13 80 13C98 13 110 22 110 42Z', '#ffcf3d') + path('M50 42C50 22 62 13 80 13C70 20 66 30 66 42Z', '#f0533f') + path('M110 42C110 22 98 13 80 13C90 20 94 30 94 42Z', '#3f8df0')
        + path('M47 43Q80 34 113 43Q114 48 111 49Q80 41 49 49Q46 48 47 43Z', '#2b56b8') + line('M58 28Q62 20 70 17', '#fff', 3, 'opacity=".5"') + line('M80 13V6', '#6b7480', 2.6)
        + `<g class="nd-prop">${path('M80 6C72 -1 60 0 58 5C62 10 73 10 80 6Z', '#f0533f')}${path('M80 6C88 -1 100 0 102 5C98 10 87 10 80 6Z', '#3f8df0')}</g>` + dot(80, 6, 2.8, '#ffcf3d'), wear: bow('#f0533f', '#c22f22') },
    // Gece: uyku şapkası ve pijama yakası
    'classic-dark': { shoe: ['#5d79d8', '#dfe7ff'], hat: path('M49 41C49 16 70 0 97 4C119 7 132 22 131 42C123 31 114 27 107 29C109 33 110 37 110 41Z', '#3f59b8') + path('M97 4C119 7 132 22 131 42C123 31 114 27 107 29C104 18 101 10 97 4Z', '#2f4596')
        + star(68, 26, 4, '#ffe08a') + star(87, 16, 3, '#ffe08a') + star(94, 30, 2.6, '#ffe08a') + star(114, 17, 2.4, '#ffe08a') + box(45, 35, 70, 12, 6, '#eef2ff') + box(45, 41, 70, 6, 3, '#c9d3f5') + dot(131, 46, 7.5, '#eef2ff') + dot(129, 44, 3, '#fff'),
      wear: path('M52 119C58 111 70 110 80 118C90 110 102 111 108 119L100 128C92 126 86 124 80 119C74 124 68 126 60 128Z', '#eef2ff') + line('M80 119L62 127M80 119L98 127', '#c0cbf0', 1.4) + dot(80, 122, 2.2, '#ffe08a') },
    // Deniz: ördek mavisi şort yok, can simidi ve şnorkel var
    aqua: { back: `<ellipse cx="80" cy="110" rx="50" ry="17" fill="none" stroke="#fff" stroke-width="15"/>`, wear: line('M37 72H123', '#0c4a6e', 5) + line('M30 110A50 17 0 0 0 130 110', '#fff', 15) + line('M30 110A50 17 0 0 0 130 110', '#ff6b4a', 15, 'stroke-dasharray="20 19" stroke-dashoffset="-6" style="stroke-linecap:butt"') + line('M32 106A50 16 0 0 0 128 106', '#fff', 2.4, 'opacity=".55"'),
      hat: line('M122 96C131 94 133 86 133 74V26', '#ffb524', 6.5) + line('M133 38V20', '#ff5a4a', 6.500) + line('M131 72V44', '#fff', 1.6, 'opacity=".6"')
        + `<g transform="rotate(-14 58 34)">${star(58, 33, 13, '#ff8a5c')}${dot(58, 33, 2, '#ffd2a8')}${dot(58, 26, 1.4, '#ffd2a8')}${dot(64, 31, 1.4, '#ffd2a8')}${dot(52, 31, 1.4, '#ffd2a8')}</g>`, shoe: ['#ffb524', '#ff8a2e'] },
    // Neon şehir: ışıklı kulaklık, parlayan çerçeve
    neon: { frame: '#19e7ff', lens: '#ff4fdd', shoe: ['#2a1d55', '#19e7ff'], glove: ['#f2ecff', '#b7a4ff'], wear: `<g class="nd-glow">${path('M84 106L70 121H79L75 133L91 117H82Z', '#fff04d', 'stroke="#ff9f1c" stroke-width="1.2" stroke-linejoin="round"')}</g>`,
      hat: line('M37 66C35 6 125 6 123 66', '#1d1440', 9) + line('M37 62C36 9 124 9 123 62', '#19e7ff', 2.4, 'class="nd-glow"') + box(26, 55, 15, 31, 7, '#1d1440') + box(119, 55, 15, 31, 7, '#1d1440') + `<g class="nd-glow">${box(29, 60, 5, 21, 2.5, '#ff4fdd')}${box(126, 60, 5, 21, 2.5, '#ff4fdd')}</g>` },
    // Karlı dağlar: dağcı beresi, atkı, kazma
    granite: { glove: ['#ffd166', '#e09b2d'], shoe: ['#7a4a2c', '#e8d9c3'], hat: path('M48 43C45 19 61 10 80 10C99 10 115 19 112 43Z', '#ef6c3f') + line('M60 38C58 26 62 18 68 14M72 38V13M88 38V13M100 38C102 26 98 18 92 14', '#c94e26', 2.2, 'opacity=".75"') + box(44, 35, 72, 13, 6, '#c94e26') + line('M54 38V45M63 37V46M72 37V46M81 37V46M90 37V46M99 37V46M107 38V45', '#ef6c3f', 2) + dot(80, 8, 9, '#fff') + dot(77, 5, 4, '#fff') + dot(83, 11, 4, '#dfe8ee'),
      wear: path('M37 105Q80 122 123 105Q127 112 124 119Q80 136 36 119Q33 112 37 105Z', '#2f9c98') + line('M50 111L48 121M64 115L63 125M80 117V127M96 115L97 125M110 111L112 121', '#e9f7f5', 3) + path('M98 118L114 114L119 141L103 143Z', '#2f9c98') + line('M102 129L116 127M104 136L117.500 134', '#e9f7f5', 2.6),
      hold: line('M0 12V-36', '#9a6b3f', 4) + path('M-20 -32C-10 -43 12 -43 17 -34L10 -33C4 -37 -8 -37 -20 -32Z', '#c4d0d8', 'stroke="#7f909c" stroke-width="1"') },
    // Çöl: kovboy
    chill: { shoe: ['#8a4f2a', '#d9a066'], hat: path('M22 38C36 52 124 52 138 38C140 32 130 31 122 36C112 41 48 41 38 36C30 31 20 32 22 38Z', '#8c5a30') + path('M50 42C48 22 55 7 66 9C73 10 75 15 80 15C85 15 87 10 94 9C105 7 112 22 110 42Q80 48 50 42Z', '#a96f3e') + path('M50 42Q49 36 50 32Q80 40 110 32Q111 36 110 42Q80 48 50 42Z', '#5e3417') + star(80, 40, 6, '#ffd35c') + line('M58 24C58 17 61 13 66 13', '#d79a62', 3, 'opacity=".8"'),
      wear: path('M42 108Q80 122 118 108Q118 114 112 117L84 137Q80 140 76 137L48 117Q42 114 42 108Z', '#d8433c') + [[60, 117], [72, 121], [88, 121], [100, 117], [80, 129], [70, 128], [90, 128]].map(p => dot(p[0], p[1], 1.7, '#fff')).join('') + line('M44 110Q80 123 116 110', '#a32a26', 2) },
    // Yakut mağarası: taç, pelerin, asa
    ruby: { shoe: ['#ffd35c', '#c98a12'], back: path('M42 58C22 84 12 118 18 144Q80 156 142 144C148 118 138 84 118 58Z', '#8d0f2b') + path('M42 58C22 84 12 118 18 144Q26 146 34 147C30 118 36 84 50 62Z', '#b81a3c') + line('M18 144Q80 156 142 144', '#fff', 6),
      wear: path('M38 103Q80 119 122 103Q128 111 124 118Q80 135 36 118Q32 111 38 103Z', '#fff') + [[46, 112], [58, 118], [102, 118], [114, 112], [68, 113], [92, 113]].map(p => path(`M${p[0]} ${p[1] - 3}q2.200 4 0 6q-2.200 -2 0 -6Z`, '#2b2430')).join('') + dot(80, 121, 7, '#ffd35c') + path('M80 116L85 120L80 127L75 120Z', '#e0123f') + path('M80 116L85 120H75Z', '#ff7a95'),
      hat: path('M49 40L44 13L60 25L69 5L80 21L91 5L100 25L116 13L111 40Q80 47 49 40Z', '#ffcf3d', 'stroke="#d99a1c" stroke-width="1.6" stroke-linejoin="round"') + path('M49 40Q48 35 48 32Q80 40 112 32Q112 35 111 40Q80 47 49 40Z', '#f0ac1f') + dot(44, 12, 3.6, '#ff3d64') + dot(69, 4, 3.6, '#fff') + dot(91, 4, 3.6, '#fff') + dot(116, 12, 3.6, '#ff3d64') + path('M80 24L87 31L80 41L73 31Z', '#e0123f') + path('M80 24L87 31H73Z', '#ff7a95') + dot(60, 37, 2.6, '#ff3d64') + dot(100, 37, 2.6, '#ff3d64'),
      hold: line('M0 14V-30', '#ffcf3d', 4) + path('M0 -54L10 -44L0 -30L-10 -44Z', '#e0123f') + path('M0 -54L10 -44H-10Z', '#ff7a95') + line('M-7 -30H7', '#d99a1c', 4) },
    // Orman: tüylü şapka, yaprak yaka, ok kılıfı
    forest: { glove: ['#e6c79c', '#b98a55'], shoe: ['#7a4d2a', '#3f8a4f'], back: `<g transform="rotate(20 118 44)">${line('M110 40V6M118 42V2M126 40V8', '#b98a55', 2.6)}${path('M106 10L110 0L114 10V18H106ZM114 6L118 -4L122 6V14H114ZM122 12L126 2L130 12V20H122Z', '#f2efe6')}${box(104, 30, 28, 44, 7, '#7a4d2a')}</g>`,
      hat: path('M32 43C46 26 68 5 104 14C118 18 126 30 134 41C108 40 60 46 32 43Z', '#2f8f4e') + path('M32 43C58 33 106 32 134 41C116 53 52 56 32 43Z', '#1f6b38') + line('M106 32C114 14 124 0 140 -8', '#e2483d', 1.6) + path('M107 31C108 12 122 -8 143 -10C142 8 128 22 107 31Z', '#e2483d') + line('M110 28C118 12 128 0 140 -7', '#fff', 1.4, 'opacity=".6"') + line('M54 32C64 22 78 15 92 16', '#7fd08a', 3, 'opacity=".6"'),
      wear: ['#2f8f4e', '#57b35f', '#2f8f4e', '#57b35f', '#2f8f4e', '#57b35f', '#2f8f4e'].map((c, i) => `<g transform="translate(${44 + i * 12} ${n1(112 + 7 * sin((i + .5) / 7 * PI))}) rotate(${n1((3 - i) * 9)})">${path('M0 -6C7 -2 8 8 0 17C-8 8 -7 -2 0 -6Z', c)}${line('M0 -3V12', '#1f6b38', 1.200)}</g>`).join('') + dot(80, 116, 4.5, '#b5793f') + path('M75 114Q80 108 85 114Z', '#6d4423') },
    // 80'ler: saç bandı, kabarık saç, renkli gözlük
    retro: { frame: '#ffffff', lens: 'retro', shoe: ['#fff', '#ff4fa3'], glove: ['#fff', '#d8ccff'], hat: path('M40 45C28 28 42 12 56 18C56 2 78 -4 86 8C98 -2 118 4 114 18C130 14 134 34 120 45Z', '#ffb02e') + path('M40 45C28 28 42 12 56 18C48 24 50 36 56 45ZM86 8C80 18 82 34 88 45H104C96 32 96 14 86 8Z', '#ff8a2e') + box(35, 36, 90, 12, 5, '#ff4fa3') + box(35, 40, 90, 4, 0, '#2bf0e0') + line('M52 14Q56 9 62 9M94 6Q100 3 105 6', '#fff', 2.6, 'opacity=".7"'),
      wear: line('M52 110Q80 134 108 110', '#ffd35c', 2.6, 'stroke-dasharray="1 4.200"') + box(68, 118, 24, 15, 2.5, '#2b1d55') + box(70, 120, 20, 7, 1.5, '#ff4fa3') + dot(76, 129.5, 2, '#fff') + dot(84, 129.500, 2, '#fff') },
    // Hazine: altın işlemeli korsan şapkası, madalyon
    gold: { shoe: ['#3a2a18', '#ffcf3d'], hat: path('M26 42C28 20 52 2 80 2C108 2 132 20 134 42C120 33 102 31 80 31C58 31 40 33 26 42Z', '#33261a', 'stroke="#ffcf3d" stroke-width="3" stroke-linejoin="round"') + path('M36 42Q80 26 124 42Q126 48 122 49Q80 37 38 49Q34 48 36 42Z', '#1f1710') + dot(80, 18, 9.5, '#ffcf3d', 'stroke="#d99a1c" stroke-width="1.600"') + star(80, 18, 5.500, '#fff2b0') + path('M112 14C122 2 136 0 146 6C138 10 128 14 116 20Z', '#fff') + path('M112 14C122 6 134 4 146 6C136 8 126 12 116 20Z', '#e6dcc8'),
      wear: line('M46 104Q80 142 114 104', '#ffcf3d', 4.5, 'stroke-dasharray=".1 6.200"') + dot(80, 124, 10, '#ffcf3d', 'stroke="#d99a1c" stroke-width="1.800"') + star(80, 124, 6, '#fff2b0'),
      hold: `<g class="nd-coin">${dot(0, -16, 12, '#ffcf3d', 'stroke="#d99a1c" stroke-width="2.200"')}${star(0, -16, 7, '#fff2b0')}</g>` },
    // Yıldız tozu: büyücü
    stardust: { shoe: ['#5b2aa0', '#ffe08a'], back: path('M44 60C24 86 18 118 22 143Q80 152 138 143C142 118 136 86 116 60Z', '#3d1878') + [[34, 120], [128, 126], [40, 138], [120, 104]].map((p, i) => star(p[0], p[1], 3 + i % 2, '#ffe08a')).join(''),
      hat: path('M46 42C58 24 62 8 86 -14C92 -20 104 -18 106 -10C100 -12 96 -10 95 -5C98 14 104 28 114 42Z', '#6b2fc0') + path('M95 -5C98 14 104 28 114 42H92C94 24 92 8 95 -5Z', '#4b1d92') + star(74, 26, 5, '#ffe08a') + star(90, 12, 3.600, '#fff') + star(96, 31, 3.4, '#7df0d0') + path('M24 42C40 32 120 32 136 42C124 53 36 53 24 42Z', '#7d3bd8') + path('M46 41C46 35 47 33 50 30Q80 40 109 31Q113 35 114 41Q80 49 46 41Z', '#ffcf3d'),
      wear: path('M52 108Q80 122 108 108L104 122Q80 132 56 122Z', '#7d3bd8') + star(80, 118, 8, '#ffe08a'), hold: line('M0 14V-26', '#8a5a34', 4) + `<g class="nd-glow">${star(0, -36, 11, '#ffe08a')}</g>` },
    // 29 Ekim: ay yıldızlı bant, kokart, elde bayrak
    ekim29: { shoe: ['#fff', '#d9182c'], hat: path('M35 41Q80 28 125 41V51Q80 38 35 51Z', '#fff') + line('M36 42Q80 29 124 42M36 50Q80 37 124 50', '#e30a17', 2) + `<g class="nd-tail">${path('M122 42L142 34L138 45Z', '#fff', 'stroke="#e30a17" stroke-width="1.200"')}${path('M122 46L140 54L131 58Z', '#fff', 'stroke="#e30a17" stroke-width="1.200"')}</g>` + dot(123, 45, 4.5, '#e30a17')
        + `<path fill="#e30a17" fill-rule="evenodd" d="M80.500 35.600A5.400 5.400 0 1 0 80.500 43.600A4.300 4.300 0 1 1 80.500 35.600Z"/>` + `<g transform="rotate(-90 84.500 39.600)">${star(84.5, 39.6, 2.600, '#e30a17')}</g>`,
      wear: path('M74 118L66 138L73 135L77 141L82 121ZM86 118L94 138L87 135L83 141L78 121Z', '#c40d18') + dot(80, 117, 11, '#e30a17') + dot(80, 117, 7.800, '#fff') + dot(80, 117, 5, '#e30a17') + star(80, 117, 2.6, '#fff'), hold: line('M0 16V-52', '#e8c06a', 3) + dot(0, -53, 2.8, '#ffd35c') + `<g transform="translate(0 -50) scale(-1 1)">${flag(26)}</g>` },
    // 23 Nisan: kâğıt şapka, balonlar
    nisan23: { shoe: ['#3f8df0', '#ffcf3d'], hat: path('M44 38L80 -2L116 38Z', '#fffaf0', 'stroke="#e6dcc8" stroke-width="1.500" stroke-linejoin="round"') + path('M80 -2L116 38H86Z', '#efe5d2') + path('M34 46L42 30Q80 38 118 30L126 46Q80 38 34 46Z', '#fff', 'stroke="#e6dcc8" stroke-width="1.500" stroke-linejoin="round"') + line('M66 24H76M62 29H74M88 22L94 28', '#c9bfa9', 1.800) + line('M52 38.500L58 39.500M64 40H72M88 40H96M102 39.500L108 38.500', '#c9bfa9', 1.800) + line('M80 -2V-14', '#8a5a34', 2) + path('M80 -15L95 -10L80 -5Z', '#e30a17'),
      wear: bow('#3f8df0', '#ffcf3d') + dot(68, 114, 1.6, '#fff') + dot(68, 121, 1.600, '#fff') + dot(92, 114, 1.600, '#fff') + dot(92, 121, 1.600, '#fff'),
      hold: `<g class="nd-float">${line('M0 4Q-4 -20 -14 -40M0 4Q2 -20 4 -52M0 4Q8 -16 18 -38', '#fff', 1.200)}${[[-15, -52, '#e5263a'], [4, -66, '#ffcf3d'], [21, -50, '#3f8df0']].map(b => `<ellipse cx="${b[0]}" cy="${b[1]}" rx="11" ry="13.500" fill="${b[2]}"/><path d="M${b[0] - 2.5} ${b[1] + 16}L${b[0]} ${b[1] + 12}L${b[0] + 2.5} ${b[1] + 16}Z" fill="${b[2]}"/><ellipse cx="${b[0] - 4}" cy="${b[1] - 5}" rx="2.500" ry="4" fill="#fff" opacity=".65"/>`).join('')}</g>` },
    // Noel Baba
    xmas: { glove: ['#3fae60', '#22783d'], shoe: ['#2a2326', '#fff'], back: path('M42 60C18 60 2 84 6 112C8 128 24 134 44 130Z', '#9c6a3a') + path('M42 60C30 62 20 76 20 100C20 116 28 128 44 130Z', '#b98350') + path('M18 66C14 56 24 50 30 54C36 48 46 52 44 62Z', '#b98350') + line('M19 66Q32 58 44 64', '#ffd35c', 3) + box(10, 44, 16, 16, 2, '#3f8df0', 'transform="rotate(-16 18 52)"') + line('M16 45L20 59M10.500 55L25.500 50', '#ffe08a', 2.500),
      wear: `<g data-clip>${box(34, 113, 92, 11, 0, '#231c1f')}</g>` + box(70, 111, 20, 15, 4, '#ffcf3d') + box(74.5, 115, 11, 7, 2, '#231c1f'),
      beard: path('M43 88C38 100 44 113 54 114C57 121 68 123 73 119C77 124 83 124 87 119C92 123 103 121 106 114C116 113 122 100 117 88C112 97 104 95 98 93C90 89 86 91 80 94C74 91 70 89 62 93C56 95 48 97 43 88Z', '#fff') + line('M50 100Q53 107 59 108M66 112Q70 116 74 114M110 100Q107 107 101 108M94 112Q90 116 86 114', '#d5dee8', 2),
      stache: path('M80 92C74 87 63 88 57 95C64 101 75 100 80 95C85 100 96 101 103 95C97 88 86 87 80 92Z', '#fff', 'stroke="#d5dee8" stroke-width="1.200"'),
      hat: path('M49 38C50 10 76 -10 104 -2C124 4 135 22 133 44C125 32 116 27 108 28C110 32 111 35 111 38Z', '#e0283a') + path('M104 -2C124 4 135 22 133 44C125 32 116 27 108 28C108 16 108 6 104 -2Z', '#b3152a') + line('M62 22C67 12 77 5 88 4', '#ff8a8f', 3.500, 'opacity=".7"') + fur(38, 47, 114, 7.500) + fur(41, 52, 110, 5, '#e6edf4') + dot(133, 47, 8.5, '#fff') + dot(130, 44, 4, '#fff') + dot(135, 51, 4.500, '#e6edf4'),
      hold: line('M0 14V-24C0 -38 -18 -38 -18 -26', '#fff', 6.500) + line('M0 14V-24C0 -38 -18 -38 -18 -26', '#e0283a', 6.500, 'stroke-dasharray="5 5" style="stroke-linecap:butt"') },
  };

  /* ---------- The puppet ---------- */

  let serial = 0;
  const HIDE_HOLD = ['read', 'juggle', 'flick', 'cover', 'clap', 'love', 'laugh', 'think', 'sleep', 'surprise', 'panic', 'peek', 'no'];

  function draw(theme) {
    const o = OUTFITS[theme] || OUTFITS.classic, u = 'nd' + ++serial;
    const frame = o.frame || '#22262e', [glove, gloveDark] = o.glove || ['#ffffff', '#cfdae6'], [shoe, sole] = o.shoe || ['#e5484d', '#ffffff'];
    const lens = o.lens === 'retro' ? `url(#${u}l)` : o.lens;
    const mix = (c, p, to) => `color-mix(in srgb, var(--nerdy-${c}) ${p}%, ${to})`;
    const eye = (x, side) => `<g transform="translate(${x} 76)">
      <circle r="17.500" fill="#fff"/><circle r="17.500" fill="url(#${u}w)"/>
      <g class="nd-e nd-open"><g clip-path="url(#${u}e)"><g data-p="iris${side}"><circle r="10.500" style="fill:${mix('a', 62, '#101c28')}"/><circle r="10.500" fill="url(#${u}i)"/><circle r="6.200" fill="#0d1117"/><circle cx="-3.600" cy="-4" r="3.300" fill="#fff"/><circle cx="3.600" cy="3.600" r="1.700" fill="#fff" opacity=".9"/></g>
        <path data-p="lid${side}" d="M-20 -20H20V0Q0 7 -20 0Z" style="fill:${mix('b', 88, '#fff')};stroke:${mix('a', 60, '#000')}" stroke-width="1.400"/><path data-p="low${side}" d="M-20 20H20V0Q0 -9 -20 0Z" style="fill:${mix('b', 92, '#000')}"/></g></g>
      <path class="nd-e nd-happy" d="M-10.500 4Q0 -11 10.500 4" fill="none" stroke="#22262e" stroke-width="4.200" stroke-linecap="round"/>
      <path class="nd-e nd-shut" d="M-10.500 -2Q0 8 10.500 -2" fill="none" stroke="#22262e" stroke-width="4" stroke-linecap="round"/>
      <path class="nd-e nd-heart" d="M0 11C-14 1 -11 -9 -5 -9C-2 -9 0 -7 0 -4C0 -7 2 -9 5 -9C11 -9 14 1 0 11Z" fill="#ff3b63"/>
      <path class="nd-e nd-x" d="M-7 -7L7 7M7 -7L-7 7" fill="none" stroke="#22262e" stroke-width="4.200" stroke-linecap="round"/>
      ${lens ? `<circle r="17" fill="${lens}" opacity="${o.lens === 'retro' ? .5 : .2}"/>` : ''}
      <path d="M-11 -6A13 13 0 0 1 -2 -13" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".85"/>
      <circle r="18" fill="none" stroke="${frame}" stroke-width="4.600"/><path d="M-13.500 -11.600A18 18 0 0 1 3 -17.700" fill="none" stroke="#fff" stroke-width="1.300" stroke-linecap="round" opacity=".5"/></g>`;
    const arm = side => `<g data-p="arm${side}"><path d="M0 0V18" class="nd-limb"/><g data-p="fore${side}" transform="translate(0 18)"><path d="M0 0V13" class="nd-limb"/>
      ${side === 'R' && o.hold ? `<g data-p="hold" class="nd-hold">${o.hold}</g>` : ''}
      <rect x="-6.500" y="10.500" width="13" height="6.500" rx="3.200" fill="${gloveDark}"/><ellipse cx="8" cy="20" rx="3.300" ry="5" transform="rotate(-32 8 20)" fill="${glove}" stroke="${gloveDark}" stroke-width="1"/>
      <path d="M-8 20C-8 14 8 14 8 20C8.500 24 8 29 5.500 30.500C4 31.500 2.600 31 1.800 30C.8 31.600 -1.200 31.600 -2.200 30C-3.200 31 -5 31 -6 29.500C-7.800 27 -8.300 23.500 -8 20Z" fill="${glove}" stroke="${gloveDark}" stroke-width="1.200"/><path d="M-2.400 26V29.500M2 26V29.500" stroke="${gloveDark}" stroke-width="1.200" stroke-linecap="round"/></g></g>`;
    const foot = side => `<g data-p="foot${side}"><path d="M-8.500 -4C-8 -9 5 -9.500 6.500 -5L8 5H-13C-14.500 0 -12 -3 -8.500 -4Z" fill="${shoe}"/><path d="M-13.300 2C-13.500 .5 -13 -1 -12 -2C-9 -1.500 -7 0 -6.500 2.500Z" fill="#fff" opacity=".85"/><rect x="-14" y="2.800" width="23" height="4.400" rx="2.200" fill="${sole}"/><path d="M-5 -5.500L-1.500 -3.500M-2.500 -7L.5 -5" stroke="#fff" stroke-width="1.500" stroke-linecap="round" opacity=".9"/></g>`;
    return { u, html: `<svg class="nd" viewBox="0 0 160 154" focusable="false"><defs>
      <linearGradient id="${u}b" x1=".2" y1="0" x2=".75" y2="1"><stop offset="0" style="stop-color:${mix('b', 70, '#fff')}"/><stop offset=".4" style="stop-color:var(--nerdy-b)"/><stop offset="1" style="stop-color:var(--nerdy-a)"/></linearGradient>
      <linearGradient id="${u}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${mix('a', 80, '#000')}"/><stop offset="1" style="stop-color:${mix('a', 55, '#000')}"/></linearGradient>
      <radialGradient id="${u}r" cx=".5" cy="1.050" r=".55"><stop offset="0" stop-color="#fff" stop-opacity=".34"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
      <radialGradient id="${u}w" cx=".5" cy=".62" r=".6"><stop offset=".6" stop-color="#b9cbe0" stop-opacity="0"/><stop offset="1" stop-color="#8ea6c4" stop-opacity=".55"/></radialGradient>
      <radialGradient id="${u}i" cx=".5" cy=".95" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".32"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
      ${o.lens === 'retro' ? `<linearGradient id="${u}l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff2f9a"/><stop offset="1" stop-color="#ffb02e"/></linearGradient>` : ''}
      <clipPath id="${u}e"><circle r="16"/></clipPath><clipPath id="${u}m"><path data-p="mclip"/></clipPath><clipPath id="${u}c"><rect x="36" y="36" width="88" height="92" rx="26"/></clipPath></defs>
      <ellipse data-p="shadow" cx="80" cy="149" rx="36" ry="4.500" fill="#000" opacity=".2"/>
      <g data-p="root"><g data-p="back">${o.back || ''}</g>
        <path data-p="legL" class="nd-limb"/><path data-p="legR" class="nd-limb"/>${foot('L')}${foot('R')}
        <g data-p="body"><rect x="36" y="42" width="88" height="86" rx="27" fill="url(#${u}s)"/><rect x="36" y="36" width="88" height="86" rx="26" fill="url(#${u}b)"/><rect x="36" y="36" width="88" height="86" rx="26" fill="url(#${u}r)"/>
          <rect x="38.400" y="38.400" width="83.200" height="81.200" rx="23.800" fill="none" stroke="#fff" stroke-width="1.800" opacity=".3"/><path d="M45 60C45.500 51 51 45.500 60 45" fill="none" stroke="#fff" stroke-width="4.500" stroke-linecap="round" opacity=".6"/><circle cx="67.500" cy="45.200" r="2.200" fill="#fff" opacity=".6"/>
          ${(o.wear || '').replace('<g data-clip>', `<g clip-path="url(#${u}c)">`)}
          <g data-p="face"><ellipse cx="49" cy="100" rx="7.500" ry="5" fill="#ff5f86" opacity=".42"/><ellipse cx="111" cy="100" rx="7.500" ry="5" fill="#ff5f86" opacity=".42"/>${o.beard || ''}
            <path data-p="mouth" stroke="#3a1420" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/><g clip-path="url(#${u}m)"><ellipse data-p="tongue" rx="8" ry="6" fill="#ff7d92"/><rect data-p="teeth" x="73.500" width="13" rx="2" fill="#fff"/><path data-p="gap" stroke="#c9d3df" stroke-width="1"/></g>${o.stache || ''}
            ${eye(61, 'L')}${eye(99, 'R')}<path d="M78.500 73Q80 70.500 81.500 73" fill="none" stroke="${frame}" stroke-width="4.600" stroke-linecap="round"/><path d="M43 72L37 69M117 72L123 69" stroke="${frame}" stroke-width="4" stroke-linecap="round"/>
            <path data-p="browL" class="nd-brow" d="M-9 1Q0 -5 9 1"/><path data-p="browR" class="nd-brow" d="M-9 1Q0 -5 9 1"/></g>
          <g data-p="hat">${o.hat || ''}</g><g data-p="prop"></g>${arm('L')}${arm('R')}</g>
      </g><g data-p="fx"></g></svg>` };
  }

  /* ---------- Poses. Hands and feet are given as places on the drawing; the elbows follow from them. ---------- */

  const REST = { x: 0, y: 0, r: 0, sx: 1, turn: 1, bx: 0, by: 0, br: 0, sq: 0, lhx: 25, lhy: 117, rhx: 135, rhy: 117, lfx: 0, lfy: 0, lfr: 0, rfx: 0, rfy: 0, rfr: 0,
    hx: 0, hy: 0, lx: 0, ly: 0, track: 1, lid: 0, low: 0, bl: 0, bra: 0, ba: 0, mw: 11, mc: 8, mo: 0, big: 1 };
  const KEYS = Object.keys(REST);
  const bump = (t, a, b, e = .25) => clamp(Math.min((t - a) / e, (b - t) / e), 0, 1) ** 2 * (3 - 2 * clamp(Math.min((t - a) / e, (b - t) / e), 0, 1));
  const blendTo = (base, extra, w) => { const o = Object.assign({}, base); for (const k in extra) o[k] = typeof extra[k] === 'number' ? (base[k] ?? REST[k]) + (extra[k] - (base[k] ?? REST[k])) * w : w > .5 ? extra[k] : base[k]; return o; };
  const arc = (t, p) => { const u = (t % p) / p; return 4 * u * (1 - u); };
  const breathe = t => ({ by: sin(t * 2.3) * 1.1, sq: sin(t * 2.3) * .012, lhy: 117 + sin(t * 2.3 - .6) * 1.5, rhy: 117 + sin(t * 2.3 - .6) * 1.5 });

  // t: saniye. Her biri REST'ten farklı olan değerleri döndürür.
  const POSES = {
    still: t => breathe(t),
    idle(t) {
      const p = breathe(t), n = Math.floor(t / 6) % 5, u = t % 6;
      if (n === 0) return blendTo(p, { rhx: 121, rhy: 80, br: 2, ly: -2, bra: -3, bl: -3, hy: -1 + sin(u * 9) * .8 }, bump(u, 3, 4.6)); // gözlüğünü düzeltir
      if (n === 1) return blendTo(p, { track: 0, lx: sin((u - 2) * 2.4) * 5, hx: sin((u - 2) * 2.4) * 4, bl: -3, bra: -3 }, bump(u, 2, 5)); // sağa sola bakar
      if (n === 2) return blendTo(p, { r: sin(u * 5) * 4, lhx: 18, lhy: 108 + sin(u * 5) * 6, rhx: 142, rhy: 108 - sin(u * 5) * 6, mw: 13, mo: 4 }, bump(u, 2.5, 5)); // sallanır
      if (n === 3) return blendTo(p, { rfr: -18 * Math.abs(sin(u * 8)), rfy: 0, lhx: 32, lhy: 111, rhx: 128, rhy: 111, bra: -4, mc: 5, mw: 8 }, bump(u, 2.5, 4.8)); // ayağını tıklatır
      return blendTo(p, { lhx: 22, lhy: 54, rhx: 138, rhy: 54, by: -4, sq: -.05, eyes: 'shut', mw: 8, mc: -7, mo: 17, bl: -4, bra: -4 }, bump(u, 2.6, 4.6, .4)); // esner
    },
    wave: t => ({ ...breathe(t), rhx: 145 + sin(t * 9) * 8, rhy: 55 + Math.abs(cos(t * 9)) * 2, br: -3 + sin(t * 4.5) * 1.5, mw: 13, mo: 9, bl: -3, bra: -4 }),
    think: t => ({ ...breathe(t), rhx: 101, rhy: 118 + sin(t * 3) * 1, lhx: 33, lhy: 112, br: 3 + sin(t * 1.3) * 1.5, track: 0, lx: -3 + sin(t * .9) * 3.5, ly: -5, hx: -2, bl: -6, bra: 1, ba: -4, mw: 7, mc: 1 + sin(t * 2), lfr: Math.max(0, sin(t * 7)) * 16 }),
    hop(t) { const u = clamp(t / .75, 0, 1), up = u < .22 ? 0 : u > .8 ? 0 : (v => 4 * v * (1 - v))((u - .22) / .58), sq = u < .22 ? sin(u / .22 * PI / 2) * .14 : u > .8 ? sin((1 - u) / .2 * PI / 2) * .12 : -.07 * up;
      return { y: -34 * up, sq, by: sq > 0 ? sq * 40 : 0, lhx: 25 - 6 * up, lhy: 117 - 62 * up, rhx: 135 + 6 * up, rhy: 117 - 62 * up, lfy: 4 * up, rfy: 4 * up, lfr: -20 * up, rfr: -20 * up, mw: 13, mo: 10 * up, eyes: up > .3 ? 'happy' : 'open', bl: -3, bra: -3 }; },
    cheer(t) { const h = arc(t, .56), side = Math.floor(t / .56) % 2 ? 1 : -1; return { y: -26 * h, sq: h < .25 ? .08 * (1 - h * 4) : -.04, r: side * 5 * h, lhx: 16 + sin(t * 20) * 3, lhy: 50, rhx: 144 + sin(t * 20) * 3, rhy: 50, lfr: -22 * h, rfr: -22 * h, lfx: -4 * h, rfx: 4 * h, mw: 15, mc: 6, mo: 16, eyes: 'happy', bl: -4, bra: -4 }; },
    sad: t => ({ by: 3 + sin(t * 1.5) * 1.2, sq: .03, hy: 3, lhx: 29, lhy: 126, rhx: 131, rhy: 126, track: 0, lx: sin(t * .7) * 2, ly: 5, lid: .32, ba: 16, bl: 1, bra: 1, mw: 10, mc: -7, r: sin(t * 1.5) * 1.2, lfr: 8, rfr: 8 }),
    read: t => { const line = (t * .55) % 1, turn = bump(t % 5, 4.3, 4.95, .2), up = bump(t % 11, 9.2, 10.8); return blendTo({ by: sin(t * 2) * .8, lhx: 55, lhy: 121, rhx: 105 - 34 * turn, rhy: 121 - 14 * turn, track: 0, lx: -4 + line * 8, ly: 5, hy: 2, lid: .12, mw: 8, mc: 5, bl: -1, bra: -1 }, { track: 1, ly: 0, hy: 0, lid: 0, mw: 13, mo: 5, bl: -4, bra: -4 }, up); },
    dance(t) { const b = t * PI * 2 * .95, s = sin(b), flip = sin(b / 4) > 0; return { x: s * 9, r: s * 7, by: Math.abs(cos(b)) * -3 + 2, sq: Math.abs(s) * .05, lhx: flip ? 14 + s * 5 : 40, lhy: flip ? 58 : 118 + s * 6, rhx: flip ? 120 : 146 + s * 5, rhy: flip ? 118 - s * 6 : 58, lfy: s > 0 ? -7 * s : 0, rfy: s < 0 ? 7 * s : 0, lfr: s > 0 ? -14 * s : 0, rfr: s < 0 ? 14 * s : 0, mw: 14, mo: 9, eyes: 'happy', bl: -3, bra: -3, hx: s * 3 }; },
    sleep: t => ({ by: 7 + sin(t * 1.4) * 1.6, sq: .03 + sin(t * 1.4) * .02, br: 5, hy: 3, lfx: -6, rfx: 6, lhx: 28, lhy: 126, rhx: 130, rhy: 126, eyes: 'shut', bl: 2, bra: 2, mw: 5 + sin(t * 1.4), mc: -3, mo: 7 + sin(t * 1.4) * 2, track: 0 }),
    walk(t) { const f = t * 8.5; return { by: -Math.abs(sin(f)) * 3, br: 2, r: sin(f) * 2.5, hx: 6, lx: 4, track: .25, lfx: -cos(f) * 10, lfy: -Math.max(0, sin(f)) * 7, lfr: sin(f) * -12, rfx: cos(f) * 10, rfy: -Math.max(0, -sin(f)) * 7, rfr: sin(f) * 12, lhx: 30 + cos(f) * 12, lhy: 115, rhx: 130 + cos(f) * 12, rhy: 115, mw: 11, mc: 8, faceFeet: 1 }; },
    surprise: t => { const h = t < .4 ? arc(t, .4) : 0; return { y: -20 * h, lhx: 40, lhy: 104 + sin(t * 24), rhx: 120, rhy: 104 + sin(t * 24), mw: 6, mc: -8, mo: 17, bl: -8, bra: -8, big: 1.12, sq: -.04, track: 1 }; },
    laugh: t => ({ by: Math.abs(sin(t * 11)) * -3, br: sin(t * 5.5) * 3, lhx: 52, lhy: 120, rhx: 108, rhy: 120, mw: 15, mc: 5, mo: 17, eyes: 'happy', hy: -2, sq: sin(t * 22) * .03, bl: -3, bra: -3 }),
    love: t => ({ r: sin(t * 3) * 5, by: sin(t * 6) * 1.2, lhx: 71, lhy: 121, rhx: 89, rhy: 121, eyes: 'heart', mw: 13, mc: 9, mo: 5, big: 1 + Math.max(0, sin(t * 6)) * .1, bl: -4, bra: -4 }),
    spin(t) { const u = clamp(t / .9, 0, 1), e = u * u * (3 - 2 * u); return { turn: cos(e * PI * 4), y: -20 * sin(u * PI), lhx: 12, lhy: 88, rhx: 148, rhy: 88, lfr: -14, rfr: -14, mw: 13, mo: 8, bl: -3, bra: -3 }; },
    flick(t) { const u = t % 1.5, c = u < .15 ? u / .15 : u > 1.3 ? (1.5 - u) / .2 : 0; return { ...breathe(t), rhx: 134, rhy: 96 + 14 * c, track: 0, lx: 4, ly: 2 - 8 * arc(t, 1.5), hx: 2, hy: -arc(t, 1.5), bl: -3, bra: -3, mw: 11, mo: 3 }; },
    juggle(t) { const f = t * PI * 2 / .9; return { by: Math.abs(sin(f)) * -1.5, lhx: 32 + 7 * cos(f), lhy: 104 + 7 * sin(f), rhx: 128 + 7 * cos(f + PI), rhy: 104 + 7 * sin(f + PI), track: 0, lx: 4 * sin(f), ly: -5.5, hx: 1.500 * sin(f), hy: -1, mw: 9, mc: 6, mo: 5, bl: -4, bra: -4 }; },
    no(t) { const w = Math.max(0, 1 - t / 1.1); return { hx: sin(t * 19) * 8 * w, br: sin(t * 19) * 2.5 * w, lx: sin(t * 19) * 3 * w, track: 0, ba: -12, bl: 3, bra: 3, mw: 8, mc: -5, lhx: 30, lhy: 111, rhx: 130, rhy: 111, lid: .12 }; },
    point: t => ({ ...breathe(t), lhx: 6 + sin(t * 6) * 3, lhy: 84, br: -3, hx: -4, lx: -4, track: .3, mw: 13, mo: 7, bl: -3, bra: -3 }),
    clap(t) { const c = Math.abs(sin(t * 11)); return { by: c * -2, lhx: 66 - 10 * c, lhy: 114, rhx: 94 + 10 * c, rhy: 114, mw: 14, mo: 9, eyes: 'happy', bl: -3, bra: -3, r: sin(t * 5.5) * 2 }; },
    cover: t => ({ by: sin(t * 2.3), sq: .02, hy: 1, lhx: 59, lhy: 71, rhx: 101, rhy: 71, eyes: 'shut', mw: 7, mc: 4, track: 0, br: sin(t * 1.4) * 1.5 }),
    spy: t => ({ by: sin(t * 2.3), lhx: 59, lhy: 71, rhx: 118, rhy: 100, mw: 8, mc: 5, mo: 3, bl: 0, bra: -7, track: 0, lx: -2, ly: 4, br: 3 }), // tek gözle bakar
    panic: t => ({ x: sin(t * 26) * 1.500, by: Math.abs(sin(t * 13)) * -3, lhx: 42, lhy: 60, rhx: 118, rhy: 60, mw: 12, mc: -7, mo: 13, ba: 14, bl: -4, bra: -4, big: 1.080, track: 0, lx: sin(t * 7) * 5, lfy: -Math.max(0, sin(t * 26)) * 5, rfy: -Math.max(0, -sin(t * 26)) * 5 }),
    dizzy: t => ({ r: sin(t * 3) * 8, x: sin(t * 3) * 4, lhx: 20, lhy: 104 + sin(t * 4) * 7, rhx: 140, rhy: 104 - sin(t * 4) * 7, eyes: 'x', mw: 10, mc: sin(t * 5) * 4, mo: 4, track: 0 }),
    peek: t => ({ by: sin(t * 2.3) * .8, lhx: 50, lhy: 101, rhx: 110, rhy: 101, bl: -3 - Math.max(0, sin(t * 1.700)) * 3, bra: -3 - Math.max(0, sin(t * 1.700)) * 3, mw: 9, mo: 3 }), // kart kenarına tutunur
  };
  const ONCE = { hop: .75, spin: .9, no: 1.1 }; // tek seferlik hareketler, saniye

  /* ---------- Small extras around him ---------- */

  const TILES = { tr: 'ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ', en: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' };
  const tile = i => `<g class="nd-tile"><rect x="-9" y="-9" width="18" height="18" rx="4.500" style="fill:var(--${['correct', 'present', 'correct'][i % 3]})"/><rect x="-9" y="5" width="18" height="4" rx="2" fill="#000" opacity=".16"/><text y="5.500" text-anchor="middle" font-size="15" font-weight="800" style="fill:var(--on-${['correct', 'present', 'correct'][i % 3]})">${any([...(TILES[root.lang] || TILES.tr)])}</text></g>`;
  const bits = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
  const HEART = 'M0 7C-9 1 -7 -6 -3 -6C-1 -6 0 -4 0 -3C0 -4 1 -6 3 -6C7 -6 9 1 0 7Z';
  const FX = {
    sleep: bits(3, i => `<text class="nd-z" x="${118 + i * 5}" y="${34 - i * 4}" font-size="${13 + i * 4}" style="animation-delay:${i * .8}s">z</text>`),
    love: bits(5, i => `<path class="nd-heart-up" d="${HEART}" fill="${['#ff3b63', '#ff7d9c'][i % 2]}" transform="translate(${20 + i * 30} ${44 - (i % 2) * 18})" style="animation-delay:${i * .32}s"/>`),
    dance: bits(4, i => `<path class="nd-note" d="M0 0V-13L9 -15V-3M0 0A3.500 2.800 0 1 1 -1 -2M9 -3A3.500 2.800 0 1 1 8 -5" style="animation-delay:${i * .4}s" transform="translate(${[8, 146, 24, 132][i]} ${[52, 40, 22, 14][i]})"/>`),
    cheer: bits(12, i => `<rect class="nd-conf" x="${80 + 74 * cos(i * PI / 6) | 0}" y="${46 + 44 * sin(i * PI / 6) | 0}" width="6" height="9" rx="1.500" fill="${['#ff5a5f', '#ffcf3d', '#3f8df0', '#4cc46a', '#b36bff'][i % 5]}" style="animation-delay:${(i * 37 % 12) * .09}s"/>`),
    think: `${dot(24, 40, 3, '#fff', 'class="nd-dot"')}${dot(16, 30, 4.500, '#fff', 'class="nd-dot" style="animation-delay:.2s"')}<g class="nd-dot" style="animation-delay:.4s"><path d="M-14 6C-26 6 -26 -10 -14 -11C-10 -22 8 -22 11 -11C22 -11 22 6 10 6Z" fill="#fff" transform="translate(16 8)"/><text x="14" y="12" text-anchor="middle" font-size="17" font-weight="850" fill="#33414f">?</text></g>`,
    sad: `<path class="nd-tear" d="M0 -6C4 0 5 3 5 5A5 5 0 0 1 -5 5C-5 3 -4 0 0 -6Z" fill="#5cc4ff" transform="translate(116 98)"/>`,
    surprise: `<g class="nd-bang"><rect x="132" y="2" width="7" height="22" rx="3.500" fill="#ff9f1c"/><circle cx="135.500" cy="32" r="4" fill="#ff9f1c"/><rect x="146" y="8" width="6" height="18" rx="3" fill="#ffcf3d"/><circle cx="149" cy="33" r="3.500" fill="#ffcf3d"/></g>`,
    panic: bits(4, i => `<path class="nd-sweat" d="M0 -6C4 0 5 3 5 5A5 5 0 0 1 -5 5C-5 3 -4 0 0 -6Z" fill="#7fd4ff" transform="translate(${[22, 138, 12, 148][i]} ${[44, 40, 62, 60][i]})" style="animation-delay:${i * .18}s"/>`),
    dizzy: `<g class="nd-orbit">${star(0, 0, 6, '#ffcf3d', 'transform="translate(46 24)"')}${star(0, 0, 5, '#ff9f1c', 'transform="translate(80 14)"')}${star(0, 0, 6, '#ffcf3d', 'transform="translate(114 24)"')}</g>`,
    juggle: bits(3, tile), flick: tile(0),
  };
  const BOOK = `<g class="nd-book"><path d="M38 100C52 95 70 96 80 103C90 96 108 95 122 100V133C108 128 90 129 80 136C70 129 52 128 38 133Z" fill="#7a3f22"/><path d="M42 98C54 93 71 94 80 101V131C71 124 54 124 42 128Z" fill="#fffaf0"/><path d="M118 98C106 93 89 94 80 101V131C89 124 106 124 118 128Z" fill="#f4ead6"/><path d="M48 104Q60 100 73 105M48 110Q60 106 73 111M48 116Q60 112 73 117M112 104Q100 100 87 105M112 110Q100 106 87 111M112 116Q100 112 87 117" fill="none" stroke="#c9b998" stroke-width="1.800" stroke-linecap="round"/><path class="nd-page" d="M80 101C89 94 106 93 118 98V128C106 124 89 124 80 131Z" fill="#fffdf7"/></g>`;

  function extras(me) {
    const { p, anim } = me, t = me.t;
    if (anim === 'flick') { const s = p.fx.firstElementChild; s.setAttribute('transform', `translate(134 ${n1(88 - 82 * arc(t, 1.5))}) rotate(${n1(t % 1.5 / 1.5 * 360)})`); }
    if (anim === 'juggle') [...p.fx.children].forEach((el, i) => {
      const T = 1.35, u = ((t / T + i / 3) % 1), way = Math.floor(t / T + i / 3) % 2 ? 1 : -1;
      el.setAttribute('transform', `translate(${n1(80 + way * (u - .5) * -92)} ${n1(94 - 112 * 4 * u * (1 - u) * .9)}) rotate(${n1(way * u * 360)})`);
    });
  }

  /* ---------- Turning a pose into the drawing ---------- */

  const deg = 180 / PI, L1 = 18, L2 = 22;
  function reach(dx, dy) {
    const d = clamp(Math.hypot(dx, dy), 6, L1 + L2 - .3), dir = Math.atan2(-dx, dy);
    const a = dir + Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
    const ex = -sin(dir) * d + sin(a) * L1, ey = cos(dir) * d - cos(a) * L1;
    let b = Math.atan2(-ex, ey) - a;
    while (b > PI) b -= 2 * PI;
    while (b < -PI) b += 2 * PI;
    return [a * deg, b * deg];
  }
  // Değişmeyen değer yeniden yazılmaz; yazılsaydı tarayıcı resmi boşuna yeniden çizerdi.
  const set = (el, value, name = 'transform') => { const had = el.nd || (el.nd = {}); if (had[name] !== value) { had[name] = value; el.setAttribute(name, value); } };

  function apply(me, o) {
    const p = me.p, turn = Math.abs(o.turn) < .12 ? .12 : Math.abs(o.turn), back = o.turn < 0;
    set(p.root, `translate(${n1(80 + o.x)} ${n1(146 + o.y)}) rotate(${n1(o.r)}) scale(${n1(turn * me.dir)} 1) translate(-80 -146)`);
    const body = `translate(${n1(80 + o.bx)} ${n1(124 + o.by)}) rotate(${n1(o.br)}) scale(${n1((1 + o.sq) * 1000) / 1000} ${n1((1 - o.sq) * 1000) / 1000}) translate(-80 -124)`;
    set(p.body, body);
    set(p.back, body);
    p.back.style.display = '';
    p.face.style.display = back ? 'none' : '';
    set(p.shadow, n1(36 * (1 + o.y / 90)), 'rx');
    set(p.shadow, n1(clamp(.2 + o.y / 260, .05, .2)), 'opacity');
    ['L', 'R'].forEach(s => {
      const k = s === 'L' ? 'l' : 'r', m = s === 'L' ? 1 : -1, hx = s === 'L' ? 64 : 96;
      const fx = hx + o[k + 'fx'], fy = 139 + o[k + 'fy'];
      set(p['leg' + s], `M${n1(hx + o.bx)} ${n1(120 + o.by)}Q${n1((hx + fx) / 2 - m * 2)} ${n1((120 + o.by + fy) / 2)} ${n1(fx)} ${n1(fy - 4)}`, 'd');
      set(p['foot' + s], `translate(${n1(fx)} ${n1(fy)}) scale(${o.faceFeet ? -1 : m} 1) rotate(${n1(-o[k + 'fr'])})`);
      const sx = s === 'L' ? 39 : 121, [a, b] = reach((o[k + 'hx'] - sx) * m, o[k + 'hy'] - 94);
      set(p['arm' + s], `translate(${sx} 94) scale(${m} 1) rotate(${n1(a)})`);
      set(p['fore' + s], `translate(0 18) rotate(${n1(b)})`);
      if (s === 'R' && p.hold) set(p.hold, `translate(0 22) rotate(${n1(-a - b - 8)})`);
      set(p['iris' + s], `translate(${n1(clamp(o.lx, -6, 6))} ${n1(clamp(o.ly, -6, 6))}) scale(${n1(o.big)})`);
      const lid = clamp(Math.max(o.lid, me.blink), 0, 1);
      set(p['lid' + s], `translate(0 ${n1(-22 + lid * 35)})`);
      set(p['low' + s], `translate(0 ${n1(20 - o.low * 14)})`);
      set(p['brow' + s], `translate(${s === 'L' ? 61 : 99} ${n1(53.5 + (s === 'L' ? o.bl : o.bra))}) rotate(${n1((s === 'L' ? -1 : 1) * o.ba)})`);
    });
    set(p.face, `translate(${n1(o.hx)} ${n1(o.hy)})`);
    set(p.hat, `rotate(${n1(me.hat)} 80 44)`);
    const w = o.mw, y = 104, top = o.mc, low = top + o.mo * 1.55, d = `M${n1(80 - w)} ${y}Q80 ${n1(y + top)} ${n1(80 + w)} ${y}Q80 ${n1(y + low)} ${n1(80 - w)} ${y}Z`;
    set(p.mouth, d, 'd');
    set(p.mouth, o.mo > 1 ? '#7a1f35' : 'none', 'fill');
    set(p.mclip, d, 'd');
    const mid = y + top / 2, open = o.mo * .78;
    set(p.teeth, n1(mid - 2), 'y');
    set(p.teeth, n1(open > 2.5 ? Math.min(8, open * .42 + 2) : 0), 'height');
    set(p.gap, open > 4 ? `M80 ${n1(mid - 1)}v${n1(Math.min(6, open * .4 + 1))}` : '', 'd');
    set(p.tongue, `translate(80 ${n1(mid + open + 1)})`);
    if (me.eyes !== o.eyes) { me.eyes = o.eyes; me.svg.dataset.eyes = o.eyes || 'open'; }
  }

  /* ---------- The stage: one loop for everybody on screen ---------- */

  const actors = new Map();
  const pointer = { x: null, y: null };
  addEventListener('pointermove', e => { pointer.x = e.clientX; pointer.y = e.clientY; }, { passive: true });
  addEventListener('pointerdown', e => { pointer.x = e.clientX; pointer.y = e.clientY; }, { passive: true });

  function build(el, me) {
    const { html } = draw((el.closest('[data-theme]') || root).dataset.theme);
    const holder = document.createElement('div');
    holder.innerHTML = html;
    const svg = holder.firstElementChild;
    if (me.svg) me.svg.replaceWith(svg); else el.prepend(svg);
    me.svg = svg;
    me.p = {};
    svg.querySelectorAll('[data-p]').forEach(n => { me.p[n.dataset.p] = n; });
    me.eyes = undefined;
    me.fxOf = undefined;
    dress(me);
    apply(me, me.now);
  }
  function dress(me) {
    if (me.fxOf === me.anim) return;
    me.fxOf = me.anim;
    me.p.fx.innerHTML = FX[me.anim] || '';
    me.p.prop.innerHTML = me.anim === 'read' ? BOOK : '';
    me.svg.classList.toggle('nd-empty', HIDE_HOLD.includes(me.anim));
  }

  // Telefon ısınmasın: hareket eden Nerdy saniyede 30, duran 15 kare çizilir; sayfa dinlenirken (html.dinlen) duran hiç çizilmez.
  const phone = window.matchMedia('(pointer: coarse)'), QUIET = ['idle', 'read', 'think', 'sleep', 'peek', 'cover', 'spy', 'sad'];
  let running = false, before = 0, gap = 0;
  const next = () => (gap > 40 ? setTimeout(() => requestAnimationFrame(frame), gap - 14) : requestAnimationFrame(frame));
  function frame(now) {
    if (now - before < gap - 6) { next(); return; }
    const dt = Math.min(.05, (now - before) / 1000), rest = phone.matches && root.classList.contains('dinlen');
    let lively = false;
    before = now;
    running = false;
    actors.forEach((me, el) => {
      if (!el.isConnected) { actors.delete(el); view.unobserve(el); return; }
      if (!me.seen) return;
      const quick = !QUIET.includes(me.anim) || now - me.start < 400;
      if (rest && !quick && !me.until && me.blink < .05) return;
      running = true;
      lively = lively || quick;
      step(el, me, now, dt);
    });
    gap = !phone.matches ? 0 : lively ? 33 : 66;
    if (running) next();
  }
  function wake() { if (!running && !calm.matches) { running = true; before = performance.now(); requestAnimationFrame(frame); } }

  function step(el, me, now, dt) {
    me.t = (now - me.start) / 1000;
    if (me.until && now > me.until) { me.until = 0; begin(me, me.base); }
    else if (ONCE[me.anim] && me.t >= ONCE[me.anim]) begin(me, me.then || me.base);
    const goal = Object.assign({}, REST, POSES[me.anim](me.t));
    // Gözler imleci izler; imleç hareketsizse hafifçe gezinir.
    if (goal.track && pointer.x !== null) {
      if (now > me.boxAt) { const r = el.getBoundingClientRect(); me.cx = r.left + r.width / 2; me.cy = r.top + r.height * .5; me.boxAt = now + 250; }
      const dx = pointer.x - me.cx, dy = pointer.y - me.cy, far = Math.hypot(dx, dy) || 1, pull = Math.min(1, far / 160) * goal.track;
      goal.lx += dx / far * 5.5 * pull * me.dir;
      goal.ly += dy / far * 5 * pull;
      goal.hx += dx / far * 3 * pull * me.dir;
      goal.hy += dy / far * 2 * pull;
    }
    // Göz kırpma
    if (now > me.blinkAt) { me.blinkAt = now + (Math.random() < .18 ? 260 : rnd(1800, 5200)); me.blinkFrom = now; }
    const b = (now - me.blinkFrom) / 170;
    me.blink = b < 1 ? sin(b * PI) : 0;
    // Bir hareketten diğerine geçiş ve gecikmeli takip: kollar, yüz ve şapka biraz sonra gelir.
    const mixIn = clamp((now - me.start) / 260, 0, 1), ease = 1 - (1 - mixIn) ** 3, o = me.now;
    KEYS.forEach(k => { const soft = k === 'turn' ? 1 : mixIn < 1 ? ease : k === 'lx' || k === 'ly' || k === 'hx' || k === 'hy' ? 1 - Math.exp(-dt * 13) : 1; o[k] += (goal[k] - o[k]) * soft; });
    if (mixIn < 1) KEYS.forEach(k => { if (k !== 'turn') o[k] = me.from[k] + (goal[k] - me.from[k]) * ease; });
    o.eyes = goal.eyes;
    o.faceFeet = goal.faceFeet;
    const tilt = o.r + o.br, push = (me.lastTilt - tilt) * 1.5 + (me.lastX - o.x) * 1.2 + (o.y - me.lastY) * .5;
    me.lastTilt = tilt; me.lastX = o.x; me.lastY = o.y;
    me.hatV = (me.hatV + push * 3.2 - me.hat * dt * 190) * Math.exp(-dt * 6.5);
    me.hat = clamp(me.hat + me.hatV * dt * 9, -13, 13);
    apply(me, o);
    extras(me);
  }

  function begin(me, anim) {
    me.anim = anim;
    me.start = performance.now();
    me.from = Object.assign({}, me.now);
    me.t = 0;
    me.el.dataset.anim = anim;
    if (!me.svg) return;
    dress(me);
    if (calm.matches) { me.now = Object.assign({}, REST, POSES[anim](ONCE[anim] ? 0 : .5)); apply(me, me.now); me.t = .5; extras(me); }
  }

  const view = new IntersectionObserver(list => {
    list.forEach(({ target: el, isIntersecting }) => {
      const me = actors.get(el);
      if (!me) return;
      me.seen = isIntersecting;
      if (isIntersecting && !me.svg) { build(el, me); el.classList.add('ready'); begin(me, me.anim); }
    });
    wake();
  }, { rootMargin: '40px' });

  /** Plays an animation. One-time ones (hop, spin, no) go on with `then`. */
  WN.nerdy = function (el, anim, then) {
    if (!el || !POSES[anim]) return;
    let me = actors.get(el);
    if (!me) {
      me = { el, anim, base: anim, dir: 1, seen: false, now: Object.assign({}, REST), from: Object.assign({}, REST), start: performance.now(), t: 0, hat: 0, hatV: 0, lastTilt: 0, lastX: 0, lastY: 0, blink: 0, blinkAt: performance.now() + rnd(600, 3000), blinkFrom: 0, boxAt: 0, until: 0 };
      actors.set(el, me);
      view.observe(el);
      return;
    }
    if (then) me.then = me.base = then;
    if (ONCE[anim]) me.then = then || me.base; else me.base = anim;
    me.until = 0;
    if (me.anim === anim && !ONCE[anim]) return;
    begin(me, anim);
    wake();
  };
  /** A short reaction; afterwards he goes back to what he was doing. */
  WN.nerdyReact = function (el, anim, ms = 2200) {
    const me = actors.get(el);
    if (!me || !me.svg || !POSES[anim]) return;
    begin(me, anim);
    me.until = ONCE[anim] ? 0 : performance.now() + ms;
    me.then = me.base;
    if (calm.matches) setTimeout(() => begin(me, me.base), ms);
    wake();
  };
  WN.nerdyFace = (el, dir) => { const me = actors.get(el); if (me) me.dir = dir; };
  WN.nerdyLook = (x, y) => { pointer.x = x; pointer.y = y; };
  WN.nerdyKnown = el => actors.has(el);
  WN.nerdyWake = wake;
  WN.nerdyMoves = Object.keys(POSES);

  /** Speech bubble over a Nerdy. */
  WN.nerdySay = function (el, text, ms = 3600) {
    const home = el.closest('.nd-ledge') || el; // kart arkasındakinin balonu kesilmesin diye rafa konur
    let say = home.querySelector('.say');
    if (!say) { say = document.createElement('span'); say.className = 'say'; home.append(say); }
    clearTimeout(say.timer);
    say.textContent = text;
    void say.offsetWidth;
    say.classList.add('show');
    say.timer = setTimeout(() => say.classList.remove('show'), ms);
  };

  // Tema değişince kendi etrafında döner ve yeni kıyafetiyle çıkar.
  document.addEventListener('wn:themechange', () => {
    actors.forEach((me, el) => {
      if (!me.svg) return;
      if (calm.matches || !me.seen) { build(el, me); return; }
      const base = me.base;
      begin(me, 'spin');
      me.then = me.base = base;
      setTimeout(() => build(el, me), 320);
    });
    wake();
  });
  calm.addEventListener('change', () => { actors.forEach(me => begin(me, me.base)); wake(); });
})();
