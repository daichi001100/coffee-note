/* 産地キャラクター。コーヒー豆の体に、各国の衣装・帽子・小物をのせる。
   座標系は viewBox 0 0 120 150。体は y=54〜130、足元は y=146。 */
let _beanSeq = 0;

const BODY = 'M60 54C76 54 90 70 90 93C90 115 76 130 60 130C44 130 30 115 30 93C30 70 44 54 60 54Z';
const BODY_ROUND = 'M60 58C79 58 92 73 92 94C92 115 79 130 60 130C41 130 28 115 28 94C28 73 41 58 60 58Z';
const BODY_POINT = 'M60 44C74 58 90 72 90 94C90 114 74 126 60 138C46 126 30 114 30 94C30 72 46 58 60 44Z';
const BODY_BIG = 'M60 50C80 50 95 68 95 93C95 117 80 132 60 132C40 132 25 117 25 93C25 68 40 50 60 50Z';

const mix = (hex, amt) => { // amt>0 明るく、amt<0 暗く
  const n = parseInt(hex.slice(1), 16);
  const f = c => Math.max(0, Math.min(255, Math.round(amt > 0 ? c + (255 - c) * amt : c * (1 + amt))));
  const [r, g, b] = [f(n >> 16), f((n >> 8) & 255), f(n & 255)];
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
};
const star5 = (cx, cy, r, fill) => {
  let p = '';
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .42 : r;
    p += (i ? 'L' : 'M') + (cx + q * Math.cos(a)).toFixed(1) + ' ' + (cy + q * Math.sin(a)).toFixed(1);
  }
  return `<path d="${p}Z" fill="${fill}"/>`;
};
const flower = (x, y, r, c, core = '#F2C230') => {
  let s = '';
  for (let i = 0; i < 5; i++) {
    const a = i * 2 * Math.PI / 5 - Math.PI / 2;
    s += `<circle cx="${(x + r * .62 * Math.cos(a)).toFixed(1)}" cy="${(y + r * .62 * Math.sin(a)).toFixed(1)}" r="${(r * .52).toFixed(1)}" fill="${c}"/>`;
  }
  return s + `<circle cx="${x}" cy="${y}" r="${(r * .36).toFixed(1)}" fill="${core}"/>`;
};
const feather = (x, y, len, w, angle, c) =>
  `<ellipse cx="${x}" cy="${y - len / 2}" rx="${w}" ry="${len / 2}" fill="${c}" transform="rotate(${angle} ${x} ${y})"/>`;
const fan = (x, y, list) => list.map(f => feather(x, y, f[0], f[1], f[2], f[3])).join('');

const CHAR = {
  VN: { tone:'#7B4A28', arm:'#C8342B',
    hat:`<path d="M34 66L40 103M86 66L80 103" stroke="#E45A4E" stroke-width="1.4"/><path d="M60 13L105 62Q60 74 15 62Z" fill="#E7CD8E"/><path d="M60 13L46 67M60 13L74 67M60 13L30 64M60 13L90 64" stroke="#C4A25C" stroke-width="1"/><path d="M47 28Q60 33 73 28M35 42Q60 50 85 42M24 54Q60 64 96 54" fill="none" stroke="#C4A25C" stroke-width="1"/>`,
    outfit:`<rect x="20" y="102" width="80" height="34" fill="#C8342B"/>${star5(60,115,7.5,'#FFD84A')}`,
    prop:`<rect x="92" y="120" width="18" height="25" rx="2" fill="#3a2114" stroke="#e8dcc8" stroke-opacity=".5"/><rect x="92.6" y="135" width="16.8" height="9.4" rx="1.5" fill="#EFE3C8"/><rect x="89" y="116" width="24" height="3" rx="1.2" fill="#D3D6DA"/><rect x="93" y="104" width="16" height="12" rx="1" fill="#B9BDC3"/><rect x="94" y="100" width="14" height="4" rx="1.6" fill="#D3D6DA"/>` },
  ET: { tone:'#B97A46',
    hat:`<path d="M60 45C37 45 25 66 25 99C29 86 36 76 44 72C52 68 68 68 76 72C84 76 91 86 95 99C95 66 83 45 60 45Z" fill="#F7F1E3"/><path d="M25.5 97C29 85 36 75.5 44 71.5C52 67.5 68 67.5 76 71.5C84 75.5 91 85 94.5 97" fill="none" stroke="#2E8B57" stroke-width="1.6"/><path d="M26.5 92C30 82 37 73.5 45 69.5C53 66 67 66 75 69.5C83 73.5 90 82 93.5 92" fill="none" stroke="#E9B90D" stroke-width="1.6"/><path d="M28 87C32 79 38 71.5 46 67.5C54 64.5 66 64.5 74 67.5C82 71.5 88 79 92 87" fill="none" stroke="#D9342B" stroke-width="1.6"/>`,
    outfit:`<rect x="20" y="103" width="80" height="34" fill="#F7F1E3"/><rect x="20" y="111" width="80" height="2.4" fill="#2E8B57"/><rect x="20" y="113.4" width="80" height="2.4" fill="#E9B90D"/><rect x="20" y="115.8" width="80" height="2.4" fill="#D9342B"/>`,
    arm:'#EFE6D2',
    prop:`<path d="M93 146C85 138 88 125 98 123L98 108L103 108L103 123C113 125 116 138 108 146Z" fill="#6A4630" stroke="#D2AB84" stroke-width="1"/><path d="M92 131L84 119" stroke="#6A4630" stroke-width="3.4" stroke-linecap="round"/><path d="M92 131L84 119" stroke="#D2AB84" stroke-width=".8" stroke-linecap="round"/><path d="M104 112C115 113 116 127 110 130" fill="none" stroke="#D2AB84" stroke-width="1.6"/>` },
  KE: { tone:'#8E5730',
    hat:`<path d="M31 72Q60 56 89 72L88.5 65Q60 49 31.5 65Z" fill="#D9342B"/><path d="M34 68Q60 54 86 68" fill="none" stroke="#fff" stroke-width="1.6" stroke-dasharray="1.6 3.4" stroke-linecap="round"/><path d="M36 61Q60 50 84 61" fill="none" stroke="#2B6CB0" stroke-width="1.4" stroke-dasharray="1.6 3" stroke-linecap="round"/>`,
    outfit:`<rect x="20" y="108" width="80" height="28" fill="#C8232C"/><path d="M20 114H100M20 121H100M20 128H100M30 108V136M42 108V136M54 108V136M66 108V136M78 108V136M90 108V136" stroke="#3A0F12" stroke-width="1.5" opacity=".65"/><path d="M36 101Q60 123 84 101" fill="none" stroke="#F2C230" stroke-width="3.2"/><path d="M34 106Q60 128 86 106" fill="none" stroke="#fff" stroke-width="2.6"/><path d="M38 97Q60 117 82 97" fill="none" stroke="#2B6CB0" stroke-width="2.4"/>`,
    prop:`<path d="M103 146L102 124M102 130L92 119M102 128L112 118" stroke="#6B4423" stroke-width="2.6" stroke-linecap="round"/><ellipse cx="102" cy="114" rx="17" ry="6.5" fill="#8A9B42"/><ellipse cx="96" cy="111" rx="9" ry="4" fill="#A2B04F"/>` },
  TZ: { tone:'#A86C3C', body:BODY_ROUND,
    hat:`<path d="M60 11L28 68Q60 58 92 68Z" fill="#5C6E7E"/><path d="M60 11L47 34L53 30L60 37L67 30L73 34Z" fill="#fff"/><path d="M28 68Q60 58 92 68L90 72Q60 62 30 72Z" fill="#1EB53A"/>`,
    outfit:`<rect x="20" y="106" width="80" height="30" fill="#1EB53A"/><path d="M20 136L100 106V136Z" fill="#00A3DD"/><path d="M20 136L100 106" stroke="#FCD116" stroke-width="10"/><path d="M20 136L100 106" stroke="#111" stroke-width="6"/>`,
    prop:`<path d="M100 146L100 109" stroke="#E3B45E" stroke-width="7" stroke-linecap="round"/><circle cx="98.5" cy="118" r="1.7" fill="#9A6A2A"/><circle cx="101.5" cy="128" r="1.9" fill="#9A6A2A"/><circle cx="98.5" cy="138" r="1.8" fill="#9A6A2A"/><ellipse cx="104" cy="106" rx="8" ry="4.6" fill="#E3B45E"/><path d="M99 101.5L98 96M103 101L103.500 96" stroke="#9A6A2A" stroke-width="1.5" stroke-linecap="round"/><circle cx="105" cy="104.8" r="1" fill="#2a1a0c"/>` },
  UG: { tone:'#96592F',
    hat:`<g stroke="#F2C230" stroke-width="1.5" stroke-linecap="round"><path d="M60 58L60 28M60 58L52 30M60 58L68 30M60 58L44 34M60 58L76 34M60 58L38 40M60 58L82 40"/></g><g fill="#FFD84A"><circle cx="60" cy="27" r="1.8"/><circle cx="52" cy="29" r="1.8"/><circle cx="68" cy="29" r="1.8"/><circle cx="44" cy="33" r="1.8"/><circle cx="76" cy="33" r="1.8"/><circle cx="38" cy="39" r="1.8"/><circle cx="82" cy="39" r="1.8"/></g>`,
    outfit:`<rect x="20" y="104" width="80" height="6" fill="#111"/><rect x="20" y="110" width="80" height="6" fill="#FCDC04"/><rect x="20" y="116" width="80" height="6" fill="#D90000"/><rect x="20" y="122" width="80" height="6" fill="#111"/><rect x="20" y="128" width="80" height="8" fill="#FCDC04"/>`,
    prop:`<ellipse cx="102" cy="136" rx="14" ry="11" fill="#2B2B2F" stroke="#5F5F66"/><circle cx="102" cy="120" r="10.5" fill="#2B2B2F" stroke="#5F5F66"/><ellipse cx="102" cy="123" rx="6.8" ry="5.4" fill="#7A6E62"/><circle cx="98.5" cy="118" r="1.3" fill="#fff"/><circle cx="105.5" cy="118" r="1.3" fill="#fff"/><path d="M100 124.5Q102 126 104 124.5" fill="none" stroke="#2B2B2F" stroke-width="1"/>` },
  RW: { tone:'#A86C3C',
    hat:`<path d="M60 43C35 43 23 62 21 102L30 101L30 84C34 71 46 65 60 65C74 65 86 71 90 84L90 101L99 102C97 62 85 43 60 43Z" fill="#EFE6CF"/><path d="M24 96C26 76 32 60 44 52M28 99C28 82 34 66 48 56M92 99C92 82 86 66 72 56M96 96C94 76 88 60 76 52" fill="none" stroke="#C9BA96" stroke-width="1"/><path d="M36 65Q60 52 84 65L83 60Q60 47 37 60Z" fill="#D9342B"/><path d="M40 60Q60 50 80 60" fill="none" stroke="#FAD201" stroke-width="1.5" stroke-dasharray="2 3"/>`,
    outfit:`<rect x="20" y="104" width="80" height="32" fill="#F4EBDA"/><path d="M20 116L28 106L36 116L44 106L52 116L60 106L68 116L76 106L84 116L92 106L100 116V124H20Z" fill="#1E1A17"/><path d="M20 124L28 116L36 124L44 116L52 124L60 116L68 124L76 116L84 124L92 116L100 124Z" fill="#C8342B"/>`,
    prop:`<path d="M92 146L112 146L108 126L102 110L96 126Z" fill="#DCC48F"/><path d="M92.800 141H111.200M94.200 134H109.800M96 126H108" stroke="#7A4B23" stroke-width="1"/><path d="M95 134L98 126L101 134L104 126L107 134" fill="none" stroke="#7A2B20" stroke-width="1.2"/>` },
  RE: { tone:'#B97A46', body:BODY_POINT,
    hat:`<ellipse cx="55" cy="55" rx="27" ry="10" fill="#1F3C78" transform="rotate(-12 55 55)"/><path d="M42 45l-3-5" stroke="#1F3C78" stroke-width="3" stroke-linecap="round"/><path d="M33 60Q55 52 80 53" fill="none" stroke="#3A5AA0" stroke-width="1"/>`,
    outfit:`<rect x="20" y="102" width="80" height="40" fill="#F7F4EC"/><path d="M20 107H100M20 114H100M20 121H100M20 128H100M20 135H100" stroke="#1F3C78" stroke-width="3"/>`,
    arm:'#F0EBDD',
    prop:`<g transform="rotate(10 99 126)"><rect x="93" y="104" width="12" height="42" rx="6" fill="#D9A35B"/><path d="M95 112l8-3M95 121l8-3M95 130l8-3M95 139l8-3" stroke="#F4DDAE" stroke-width="1.8" stroke-linecap="round"/></g>` },
  YE: { tone:'#8E5730',
    hat:`<path d="M29 72C28 52 44 42 60 42C76 42 92 52 91 72C80 64 40 64 29 72Z" fill="#F4EEDF"/><path d="M33 60Q60 44 87 60M30 67Q60 50 90 67" fill="none" stroke="#C8342B" stroke-width="2.2"/><path d="M42 50L44 56M52 46L54 52M62 45L64 51M72 47L74 53M81 52L83 58" stroke="#C8342B" stroke-width="1.2"/><path d="M90 70Q98 80 94 96L88 92Q90 82 86 72Z" fill="#F4EEDF"/>`,
    outfit:`<rect x="20" y="102" width="80" height="34" fill="#F4EEDF"/><rect x="20" y="112" width="80" height="4.5" fill="#C9963F"/><circle cx="60" cy="114" r="4" fill="#E3B85C"/>`,
    arm:'#E7DFCB',
    prop:`<path d="M93 146L111 146L107 128L97 128Z" fill="#C9963F"/><path d="M96 128Q102 124 108 128" fill="none" stroke="#E3B85C" stroke-width="2"/><path d="M97 130L84 116" stroke="#E3B85C" stroke-width="2.6" stroke-linecap="round"/><path d="M100 118Q97 113 100 108M106 119Q103 114 106 109" fill="none" stroke="#E8DCC8" stroke-width="1.2" opacity=".7"/>` },
  IN: { tone:'#7F4C29',
    hat:`<path d="M27 73C25 52 42 39 60 39C78 39 95 52 93 73C82 64 38 64 27 73Z" fill="#E8862D"/><path d="M30 64Q50 44 88 56M28 70Q54 50 92 66M36 54Q56 40 80 46" fill="none" stroke="#BF6417" stroke-width="1.8"/><circle cx="60" cy="56" r="3.8" fill="#F2C230"/><circle cx="60" cy="56" r="2" fill="#D9342B"/><path d="M60 53C62 42 70 34 72 28C66 30 58 40 60 53Z" fill="#1F9E8F"/><circle cx="71" cy="30" r="2" fill="#2B5FB0"/>`,
    outfit:`<rect x="20" y="102" width="80" height="34" fill="#F7F3E8"/><rect x="20" y="118" width="80" height="18" fill="#138808"/><path d="M60 102V118" stroke="#E8862D" stroke-width="2.4"/><circle cx="60" cy="110" r="1.3" fill="#E8862D"/>`,
    arm:'#EDE7D8',
    prop:`<path d="M95 118L109 118L107 139L97 139Z" fill="#CDD1D6"/><ellipse cx="102" cy="118" rx="7" ry="2" fill="#E9DCC3"/><path d="M87 137Q102 152 117 137Z" fill="#AEB3B9"/><path d="M87 137H117" stroke="#E4E7EA" stroke-width="1.4"/>` },
  CN: { tone:'#A86C3C', panda:true, arm:'#B7221C',
    hat:`<circle cx="36" cy="52" r="9.5" fill="#1C1C1E" stroke="#55555C"/><circle cx="84" cy="52" r="9.5" fill="#1C1C1E" stroke="#55555C"/><path d="M60 45C40 45 28 58 27 80C35 67 47 63 60 63C73 63 85 67 93 80C92 58 80 45 60 45Z" fill="#F5F2EC"/>`,
    outfit:`<rect x="20" y="102" width="80" height="34" fill="#B7221C"/><rect x="43" y="100" width="34" height="6" rx="3" fill="#E3B85C"/><path d="M60 106V136" stroke="#E3B85C" stroke-width="1.6"/><path d="M54 113h12M54 121h12M54 129h12" stroke="#FFD84A" stroke-width="2" stroke-linecap="round"/>`,
    prop:`<path d="M100 146V100M110 146V116" stroke="#6FA23F" stroke-width="4.6" stroke-linecap="round"/><path d="M97.700 120h4.600M97.700 134h4.600M107.700 128h4.600M107.700 139h4.600" stroke="#3E6B22" stroke-width="1.4"/><path d="M100 106Q90 100 86 104Q92 108 100 108ZM110 122Q116 112 120 113Q116 122 110 124Z" fill="#8CC152"/>` },
  OK: { tone:'#B97A46', fangs:true, arm:'#1F9CA8',
    hat:`<g fill="#C9402E" stroke="#8C2519" stroke-width="1"><circle cx="30" cy="84" r="8.5"/><circle cx="29" cy="70" r="9"/><circle cx="36" cy="57" r="9.5"/><circle cx="48" cy="48" r="10"/><circle cx="60" cy="45" r="10"/><circle cx="72" cy="48" r="10"/><circle cx="84" cy="57" r="9.5"/><circle cx="91" cy="70" r="9"/><circle cx="90" cy="84" r="8.5"/></g><path d="M44 48a4 4 0 1 1 4 4M56 45a4 4 0 1 1 4 4M68 48a4 4 0 1 1 4 4M32 57a4 4 0 1 1 4 4M80 57a4 4 0 1 1 4 4" fill="none" stroke="#F08C6E" stroke-width="1.3"/>`,
    outfit:`<rect x="20" y="102" width="80" height="34" fill="#1F9CA8"/><path d="M47 102L60 113L73 102Z" fill="#F7F4EC"/>${flower(40,120,5,'#fff')}${flower(78,118,5,'#fff')}${flower(60,127,4,'#FFD3DF')}`,
    prop:`<rect x="100" y="94" width="4" height="36" fill="#2B1C14" stroke="#7A5A40" stroke-width=".6"/><rect x="92" y="126" width="20" height="20" rx="5" fill="#2B1C14" stroke="#B98F66"/><rect x="95" y="129" width="14" height="14" rx="3" fill="#E9DFC9"/><path d="M95 133h14M95 137h14M99 129v14M104 129v14" stroke="#7A5A40" stroke-width=".6"/><path d="M98 98h3M103 101h3M98 104h3" stroke="#D3C7AE" stroke-width="1.8" stroke-linecap="round"/>` },
  ID: { tone:'#6F4023',
    hat:`<path d="M35 67L37 45Q60 39 83 45L85 67Q60 57 35 67Z" fill="#17130F" stroke="#5B4C3E"/><path d="M37 49Q60 43 83 49" fill="none" stroke="#5B4C3E" stroke-width="1"/>`,
    outfit:`<rect x="20" y="104" width="80" height="32" fill="#6B3F1D"/><path d="M12 136C24 120 28 116 40 104M28 136C40 120 44 116 56 104M44 136C56 120 60 116 72 104M60 136C72 120 76 116 88 104M76 136C88 120 92 116 104 104" fill="none" stroke="#D6A465" stroke-width="2.6"/><path d="M20 136C32 120 36 116 48 104M36 136C48 120 52 116 64 104M52 136C64 120 68 116 80 104M68 136C80 120 84 116 96 104" fill="none" stroke="#2B1608" stroke-width="1.6"/>`,
    prop:`<path d="M112 138C122 130 118 116 108 114" fill="none" stroke="#8A7D6E" stroke-width="5.5" stroke-linecap="round"/><path d="M116 130l3-2M117 123l3-1M113 117l2-3" stroke="#2B2520" stroke-width="2"/><ellipse cx="102" cy="137" rx="15" ry="9" fill="#8A7D6E"/><circle cx="89" cy="130" r="7.5" fill="#8A7D6E"/><path d="M83 126Q89 123 95 127L94 131Q88 128 83 130Z" fill="#2B2520"/><circle cx="87" cy="128.5" r="1" fill="#fff"/><path d="M84 123l1-3M93 124l2-3" stroke="#8A7D6E" stroke-width="2.2" stroke-linecap="round"/>` },
  MP: { tone:'#A86C3C', arm:'#29B3B8',
    hat:`<path d="M34 68Q60 52 86 68" fill="none" stroke="#3E8E4F" stroke-width="4"/>${flower(36,66,6,'#FF8FB1')}${flower(48,60,6,'#fff')}${flower(60,58,6.5,'#FFB347')}${flower(72,60,6,'#fff')}${flower(84,66,6,'#FF8FB1')}`,
    outfit:`<rect x="20" y="104" width="80" height="32" fill="#29B3B8"/><path d="M20 114Q30 108 40 114T60 114T80 114T100 114M20 124Q30 118 40 124T60 124T80 124T100 124" fill="none" stroke="#E8FAFA" stroke-width="2"/>`,
    prop:`<path d="M95 146L109 146L107 121L97 121Z" fill="#9C9488"/><path d="M88 121Q102 106 116 121Z" fill="#BDB5A8"/><path d="M96 107h12v5a6 6 0 0 1-12 0Z" fill="#F7F1E3"/><ellipse cx="102" cy="107" rx="6" ry="1.6" fill="#C89766"/><path d="M108 108a3 3 0 0 1 0 5" fill="none" stroke="#F7F1E3" stroke-width="1.3"/>` },
  HI: { tone:'#96592F', arm:'#1E8E8A',
    hat:`${flower(38,62,8.5,'#E5344B','#FFD84A')}<path d="M44 68Q50 66 52 72" fill="none" stroke="#2E8B57" stroke-width="2"/>`,
    outfit:`<rect x="20" y="102" width="80" height="34" fill="#1E8E8A"/><path d="M28 120Q34 112 40 120Q34 128 28 120ZM70 128Q76 120 82 128Q76 136 70 128ZM52 132Q57 125 62 132Q57 138 52 132ZM84 112Q88 106 94 112Q88 118 84 112Z" fill="#BCEBDD"/>${flower(38,105,3.6,'#FF8FB1')}${flower(46,109,3.6,'#FFD84A')}${flower(54,111.5,3.6,'#fff')}${flower(62,112,3.6,'#FF8FB1')}${flower(70,110.5,3.6,'#FFD84A')}${flower(78,107,3.6,'#fff')}${flower(84,103,3.6,'#FF8FB1')}${flower(32,101,3.4,'#fff')}`,
    prop:`<path d="M100 147C90 130 92 104 102 90C112 104 114 130 104 147Z" fill="#F2C230"/><path d="M102 90C102 110 102 130 102 147" stroke="#D9342B" stroke-width="3"/>` },
  AU: { tone:'#A86C3C', arm:'#7F7343',
    hat:`<g stroke="#7A5A30" stroke-width="1"><path d="M28 66V76M42 68V79M78 68V79M92 66V76"/></g><g fill="#D8B889"><rect x="26" y="75" width="4" height="7" rx="1"/><rect x="40" y="78" width="4" height="7" rx="1"/><rect x="76" y="78" width="4" height="7" rx="1"/><rect x="90" y="75" width="4" height="7" rx="1"/></g><ellipse cx="60" cy="63" rx="40" ry="8.5" fill="#B98F56"/><path d="M39 61Q41 36 60 36Q79 36 81 61Z" fill="#C9A16A"/><path d="M39.300 56Q60 62 80.7 56L81 61Q60 67 39 61Z" fill="#4A2F18"/><path d="M52 38Q60 44 68 38" fill="none" stroke="#9A7646" stroke-width="1.2"/>`,
    outfit:`<rect x="20" y="102" width="80" height="34" fill="#7F7343"/><path d="M60 102V136" stroke="#4F4826" stroke-width="1.5"/><rect x="40" y="112" width="13" height="10" rx="1.5" fill="none" stroke="#4F4826" stroke-width="1.3"/><rect x="67" y="112" width="13" height="10" rx="1.5" fill="none" stroke="#4F4826" stroke-width="1.3"/>`,
    prop:`<ellipse cx="102" cy="137" rx="11.5" ry="9.5" fill="#9AA0A6"/><circle cx="91.5" cy="115" r="6.5" fill="#9AA0A6"/><circle cx="112.5" cy="115" r="6.5" fill="#9AA0A6"/><circle cx="91.5" cy="115" r="3.5" fill="#E9DCD6"/><circle cx="112.5" cy="115" r="3.5" fill="#E9DCD6"/><circle cx="102" cy="122" r="10.5" fill="#AAB0B6"/><ellipse cx="102" cy="124" rx="3" ry="4" fill="#1F1F22"/><circle cx="97" cy="120" r="1.3" fill="#1F1F22"/><circle cx="107" cy="120" r="1.3" fill="#1F1F22"/>` },
  MX: { tone:'#96592F', arm:'#C8342B',
    hat:`<ellipse cx="60" cy="66" rx="47" ry="11" fill="#D8B36A"/><ellipse cx="60" cy="66" rx="47" ry="11" fill="none" stroke="#C8342B" stroke-width="1.8" stroke-dasharray="3 3"/><path d="M43 64Q45 28 60 26Q75 28 77 64Z" fill="#E4C27E"/><path d="M43.800 54Q60 60 76.2 54L77 64Q60 70 43 64Z" fill="#C8342B"/><path d="M44 57Q60 63 76 57" fill="none" stroke="#2E8B57" stroke-width="2"/>`,
    outfit:`<g transform="rotate(-24 60 120)"><rect x="0" y="100" width="120" height="7" fill="#C8342B"/><rect x="0" y="107" width="120" height="7" fill="#F2C230"/><rect x="0" y="114" width="120" height="7" fill="#2E8B57"/><rect x="0" y="121" width="120" height="7" fill="#F7F1E3"/><rect x="0" y="128" width="120" height="7" fill="#C8342B"/><rect x="0" y="135" width="120" height="7" fill="#E5649B"/><rect x="0" y="142" width="120" height="7" fill="#2E8B57"/></g><path d="M20 100L100 100L100 80L60 106L20 96Z" fill="none"/>`,
    outfitTop:101,
    prop:`<rect x="97" y="100" width="10" height="46" rx="5" fill="#3F8F4A"/><path d="M97 124H91a4 4 0 0 1-4-4V110" fill="none" stroke="#3F8F4A" stroke-width="7" stroke-linecap="round"/><path d="M107 118H113a4 4 0 0 0 4-4V106" fill="none" stroke="#3F8F4A" stroke-width="7" stroke-linecap="round"/><path d="M100 106V142M104 106V142" stroke="#2C6B36" stroke-width=".8"/>` },
  GT: { tone:'#8E5730', arm:'#B3246E',
    hat:`<path d="M51 50C38 56 24 48 11 62" fill="none" stroke="#17875F" stroke-width="3.2" stroke-linecap="round"/><path d="M52 53C40 62 26 58 14 74" fill="none" stroke="#1FA37A" stroke-width="2.6" stroke-linecap="round"/><ellipse cx="60" cy="47" rx="11" ry="8.5" fill="#1FA37A"/><path d="M60 53Q66 55 70 49Q68 44 63 47Z" fill="#D9342B"/><circle cx="68" cy="39" r="6" fill="#1FA37A"/><path d="M65 34L68 28L71 34Z" fill="#17875F"/><path d="M73 39L78 40L73 42Z" fill="#F2C230"/><circle cx="69.5" cy="38" r="1.3" fill="#111"/>`,
    outfit:`<rect x="20" y="102" width="80" height="34" fill="#B3246E"/><rect x="20" y="109" width="80" height="4" fill="#F2C230"/><path d="M20 120L28 113L36 120L44 113L52 120L60 113L68 120L76 113L84 120L92 113L100 120" fill="#149A8F"/><rect x="20" y="120" width="80" height="4" fill="#2B4AA0"/><path d="M24 132l4-4 4 4-4 4ZM40 132l4-4 4 4-4 4ZM56 132l4-4 4 4-4 4ZM72 132l4-4 4 4-4 4ZM88 132l4-4 4 4-4 4Z" fill="#F7F1E3"/>`,
    prop:`<path d="M87 146H118V141H114V136H110V131H107V123H99V131H95V136H91V141H87Z" fill="#A1977F"/><path d="M99 127h8M95 133h16M91 138h24M87 143h31" stroke="#6F6754" stroke-width=".8"/><rect x="101" y="125" width="4" height="4" fill="#3A332B"/>` },
  SV: { tone:'#A86C3C', body:BODY_BIG, arm:'#0F47AF',
    hat:`<ellipse cx="60" cy="59" rx="38" ry="8.5" fill="#E3C882"/><path d="M40 57Q42 34 60 34Q78 34 80 57Z" fill="#EBD398"/><path d="M40.400 51Q60 57 79.6 51L80 57Q60 63 40 57Z" fill="#0F47AF"/><path d="M28 60Q60 70 92 60" fill="none" stroke="#C4A25C" stroke-width="1"/>`,
    outfit:`<rect x="16" y="104" width="88" height="14" fill="#F7F4EC"/><rect x="16" y="118" width="88" height="20" fill="#0F47AF"/><rect x="16" y="100" width="88" height="5" fill="#0F47AF"/>`,
    prop:`<ellipse cx="103" cy="143" rx="15" ry="3.6" fill="#EDE7DB"/><ellipse cx="103" cy="137" rx="11" ry="5.4" fill="#E8C37A"/><path d="M97 136l2 1M104 134l2 1M108 138l2 1M101 139l2 1" stroke="#8A5A28" stroke-width="1.4" stroke-linecap="round"/>` },
  HN: { tone:'#96592F', arm:'#0F7FB5',
    hat:`${fan(60,62,[[30,4.2,-52,'#2B6CB0'],[34,4.2,-34,'#F2C230'],[38,4.4,-16,'#D9342B'],[40,4.4,0,'#2B6CB0'],[38,4.4,16,'#D9342B'],[34,4.2,34,'#F2C230'],[30,4.2,52,'#2B6CB0']])}<path d="M33 69Q60 55 87 69L86 62Q60 49 34 62Z" fill="#E3B85C"/><path d="M38 62l3 3M48 57l3 3M58 55l3 3M68 57l3 3M78 61l3 3" stroke="#8A5A28" stroke-width="1.3"/>`,
    outfit:`<rect x="20" y="104" width="80" height="32" fill="#F7F4EC"/><rect x="20" y="104" width="80" height="9" fill="#0F7FB5"/><rect x="20" y="126" width="80" height="10" fill="#0F7FB5"/>${star5(60,119.5,3.2,'#0F7FB5')}${star5(50,116.5,2.7,'#0F7FB5')}${star5(70,116.5,2.7,'#0F7FB5')}${star5(50,122.5,2.7,'#0F7FB5')}${star5(70,122.5,2.7,'#0F7FB5')}`,
    prop:`<path d="M102 146V136M90 136H115" stroke="#8A6A45" stroke-width="2.6" stroke-linecap="round"/><path d="M103 128C106 136 106 142 104 150" stroke="#2B6CB0" stroke-width="3.4" stroke-linecap="round"/><ellipse cx="102" cy="122" rx="7.5" ry="12" fill="#D9342B"/><path d="M104 112Q111 120 106 132Q103 124 104 112Z" fill="#2B6CB0"/><path d="M105 116Q108 120 106 125" fill="none" stroke="#F2C230" stroke-width="2"/><circle cx="99" cy="108" r="6.5" fill="#D9342B"/><circle cx="97" cy="107" r="2.4" fill="#F7F1E3"/><circle cx="97" cy="107" r="1" fill="#111"/><path d="M93 107Q88 110 93 113Q95 112 94 109Z" fill="#E9DFC9"/>` },
  NI: { tone:'#A86C3C', arm:'#2C76C8',
    hat:`<circle cx="66" cy="20" r="6" fill="#CFC7BB" opacity=".9"/><circle cx="75" cy="13" r="7.5" fill="#DDD6CB" opacity=".9"/><circle cx="87" cy="9" r="6" fill="#EBE6DE" opacity=".8"/><path d="M36 68L49 28H71L84 68Q60 58 36 68Z" fill="#5E4C40"/><path d="M49 28L44 44L51 40L55 50L60 42L66 49L70 40L76 44L71 28Z" fill="#E8662D"/><ellipse cx="60" cy="28" rx="11" ry="3" fill="#F7B23A"/>`,
    outfit:`<rect x="20" y="104" width="80" height="32" fill="#F7F4EC"/><rect x="20" y="104" width="80" height="9" fill="#2C76C8"/><rect x="20" y="126" width="80" height="10" fill="#2C76C8"/><path d="M54 123L60 114L66 123Z" fill="#3E9E4A"/>`,
    prop:`<path d="M86 124H118" stroke="#6B4423" stroke-width="3" stroke-linecap="round"/><path d="M93 118C89 128 91 136 91 146" fill="none" stroke="#1F9CA8" stroke-width="1.6"/><path d="M91 142l-3 5h6Z" fill="#1F9CA8"/><ellipse cx="100" cy="114" rx="8" ry="9" fill="#2AB3B8"/><path d="M99 123Q106 120 106 110Q103 116 96 117Z" fill="#E8862D"/><circle cx="104" cy="106" r="5.5" fill="#2AB3B8"/><path d="M99 104Q104 101 110 105L108 108Q103 106 100 107Z" fill="#111"/><path d="M109 106L114 107L109 109Z" fill="#2B2B2B"/>` },
  CR: { tone:'#96592F', arm:'#002B7F',
    hat:`<ellipse cx="43" cy="57" rx="7" ry="3.5" fill="#F08C2E"/><ellipse cx="77" cy="57" rx="7" ry="3.5" fill="#F08C2E"/><ellipse cx="60" cy="49" rx="16" ry="10.5" fill="#5DBB46"/><path d="M47 52Q60 46 73 52" fill="none" stroke="#2B6CB0" stroke-width="2"/><circle cx="49" cy="40" r="6" fill="#D9342B" stroke="#4A9A38"/><circle cx="71" cy="40" r="6" fill="#D9342B" stroke="#4A9A38"/><ellipse cx="49" cy="40" rx="1.3" ry="3.4" fill="#111"/><ellipse cx="71" cy="40" rx="1.3" ry="3.4" fill="#111"/><path d="M53 47Q60 51 67 47" fill="none" stroke="#2F7524" stroke-width="1.3"/>`,
    outfit:`<rect x="20" y="104" width="80" height="6" fill="#002B7F"/><rect x="20" y="110" width="80" height="5" fill="#fff"/><rect x="20" y="115" width="80" height="10" fill="#CE1126"/><rect x="20" y="125" width="80" height="5" fill="#fff"/><rect x="20" y="130" width="80" height="6" fill="#002B7F"/>`,
    prop:`<circle cx="102" cy="130" r="15" fill="#CE1126" stroke="#F2C230" stroke-width="2"/><path d="M102 130L102 115A15 15 0 0 1 115 122.5ZM102 130L115 137.5A15 15 0 0 1 102 145ZM102 130L89 137.5A15 15 0 0 1 89 122.5Z" fill="#F2C230"/><path d="M102 115V145M89 122.5L115 137.5M115 122.5L89 137.5" stroke="#1F3C78" stroke-width="1.2"/><circle cx="102" cy="130" r="4" fill="#fff" stroke="#1F3C78"/>` },
  PA: { tone:'#B97A46', arm:'#F0EBDD',
    hat:`<ellipse cx="60" cy="61" rx="37" ry="8" fill="#F5EFDF"/><path d="M39 59Q41 36 60 36Q79 36 81 59Z" fill="#FBF7EC"/><path d="M50 37Q60 44 70 37" fill="none" stroke="#D5CDB8" stroke-width="1.3"/><path d="M39.400 52Q60 58 80.6 52L81 59Q60 65 39 59Z" fill="#1E1A17"/>${flower(75,57,5.5,'#fff','#E8C14A')}`,
    outfit:`<rect x="20" y="102" width="80" height="34" fill="#F7F4EC"/><path d="M44 104V136M52 104V136M68 104V136M76 104V136" stroke="#D5CDB8" stroke-width="1.2"/><path d="M60 102V136" stroke="#C8B99A" stroke-width="1.5"/><circle cx="60" cy="110" r="1.3" fill="#D21034"/><circle cx="60" cy="120" r="1.3" fill="#005AA7"/><circle cx="60" cy="130" r="1.3" fill="#D21034"/>`,
    prop:`<path d="M84 145Q90 141 96 145T108 145T120 145V149H84Z" fill="#2B7DA8"/><path d="M85 131L119 131L114 145L90 145Z" fill="#2B4A7A"/><rect x="90" y="122" width="7" height="8.5" fill="#D9342B"/><rect x="97.5" y="122" width="7" height="8.5" fill="#F2C230"/><rect x="90" y="113.5" width="7" height="8" fill="#1F9E8F"/><rect x="108" y="118" width="7" height="12.5" fill="#F4EFE3"/><rect x="110" y="120.5" width="3" height="2.5" fill="#1F3C78"/>` },
  JM: { tone:'#7F4C29', arm:'#0B8A4A',
    hat:`<path d="M26 72C14 42 42 26 60 26C78 26 106 42 94 72C82 62 38 62 26 72Z" fill="#0B8A4A"/><path d="M26 60Q60 38 94 60" fill="none" stroke="#FED100" stroke-width="5.5"/><path d="M34 44Q60 30 86 44" fill="none" stroke="#17130F" stroke-width="5.5"/><path d="M28 68Q60 52 92 68" fill="none" stroke="#17130F" stroke-width="4"/>`,
    outfit:`<rect x="20" y="102" width="80" height="34" fill="#0B8A4A"/><path d="M28 102L60 118L28 136ZM92 102L60 118L92 136Z" fill="#17130F"/><path d="M26 101L94 137M94 101L26 137" stroke="#FED100" stroke-width="5"/>`,
    prop:`<path d="M84 124L97 104L106 116L112 108L120 124Z" fill="#3F6EA8"/><path d="M91 124Q86 135 91 147H113Q118 135 113 124Z" fill="#9A6A3C"/><path d="M89 130H115M88 141H116" stroke="#32241A" stroke-width="2.2"/><path d="M97 124Q95 135 97 147M107 124Q109 135 107 147M102 124V147" stroke="#6F4A25" stroke-width=".9"/>` },
  CO: { tone:'#A86C3C', arm:'#7A5230',
    hat:`<ellipse cx="60" cy="62" rx="40" ry="9.5" fill="#EFE6CF"/><ellipse cx="60" cy="62" rx="33" ry="7" fill="none" stroke="#1E1A17" stroke-width="2.6" stroke-dasharray="4 2.5"/><path d="M42 60Q44 36 60 36Q76 36 78 60Z" fill="#EFE6CF"/><path d="M43 53L48 48L53 53L58 48L63 53L68 48L73 53L77 49" fill="none" stroke="#1E1A17" stroke-width="2"/><path d="M45 42Q60 37 75 42" fill="none" stroke="#1E1A17" stroke-width="1.8"/>`,
    outfit:`<path d="M60 96L100 124V136H20V124Z" fill="#7A5230"/><path d="M20 124L60 96L100 124" fill="none" stroke="#C9A16A" stroke-width="2"/><rect x="20" y="126" width="80" height="4" fill="#FCD116"/><rect x="20" y="130" width="80" height="3" fill="#003893"/><rect x="20" y="133" width="80" height="3" fill="#CE1126"/>`,
    prop:`<circle cx="96" cy="126" r="4.5" fill="#C8232C"/><circle cx="104" cy="124" r="4.5" fill="#D9342B"/><circle cx="110" cy="128" r="4.2" fill="#B7221C"/><circle cx="100" cy="129" r="4.2" fill="#E64A3B"/><path d="M90 130L115 130L111 146L94 146Z" fill="#B98F56"/><path d="M91.500 135H113.500M93 140H112M98 130L99 146M105 130L104 146" stroke="#7A5A30" stroke-width="1"/>` },
  EC: { tone:'#96592F', arm:'#FFDD00',
    hat:`<ellipse cx="60" cy="63" rx="36" ry="7.5" fill="#2F2925" stroke="#6B5F55"/><path d="M41 61Q43 38 60 38Q77 38 79 61Z" fill="#3A332D" stroke="#6B5F55"/><path d="M50 40Q60 46 70 40" fill="none" stroke="#6B5F55" stroke-width="1.2"/><path d="M41.300 55Q60 61 78.7 55L79 58Q60 64 41 58Z" fill="#FFDD00"/><path d="M41 58Q60 64 79 58L79 61Q60 67 41 61Z" fill="#034EA2"/>`,
    outfit:`<rect x="20" y="102" width="80" height="17" fill="#FFDD00"/><rect x="20" y="119" width="80" height="9" fill="#034EA2"/><rect x="20" y="128" width="80" height="8" fill="#ED1C24"/><text x="60" y="114.5" text-anchor="middle" font-size="9" font-family="-apple-system,Helvetica,Arial,sans-serif" font-weight="700" fill="#1E1A17">0°</text>`,
    prop:`<ellipse cx="88" cy="139" rx="6.5" ry="4.8" fill="#A0A65E"/><circle cx="86" cy="138" r="1" fill="#111"/><path d="M90 146Q90 122 104 122Q118 122 118 146Z" fill="#6B7A3A"/><path d="M104 122V146M96 128L90 146M112 128L118 146M93 136H115" stroke="#46521F" stroke-width="1.3"/><path d="M95 146v3M113 146v3" stroke="#A0A65E" stroke-width="3" stroke-linecap="round"/>` },
  PE: { tone:'#A86C3C', arm:'#C8232C',
    hat:`<circle cx="60" cy="31" r="4" fill="#F2C230"/><path d="M31 72C29 47 44 35 60 35C76 35 91 47 89 72C78 64 42 64 31 72Z" fill="#C8232C"/><path d="M31 72L29 94L39 69ZM89 72L91 94L81 69Z" fill="#C8232C"/><path d="M29 94V100M91 94V100" stroke="#F2C230" stroke-width="1.3"/><circle cx="29" cy="102" r="3" fill="#F2C230"/><circle cx="91" cy="102" r="3" fill="#F2C230"/><path d="M34 59L40 52L46 59L52 52L58 59L64 52L70 59L76 52L82 59L86 55" fill="none" stroke="#F7F1E3" stroke-width="2.2"/><path d="M40 46Q60 36 80 46" fill="none" stroke="#1F9E8F" stroke-width="3"/>`,
    outfit:`<path d="M60 97L100 122V136H20V122Z" fill="#C8232C"/><path d="M20 122L60 97L100 122" fill="none" stroke="#F2C230" stroke-width="2"/><rect x="20" y="124" width="80" height="4" fill="#F7F1E3"/><path d="M20 134L27 128L34 134L41 128L48 134L55 128L62 134L69 128L76 134L83 128L90 134L97 128L104 134" fill="#1F9E8F"/>`,
    prop:`<path d="M93 108V122" stroke="#F4EEDF" stroke-width="9" stroke-linecap="round"/><circle cx="92" cy="104" r="6.8" fill="#F4EEDF"/><path d="M87 99l-1-5M97 99l1-5" stroke="#F4EEDF" stroke-width="2.6" stroke-linecap="round"/><ellipse cx="90" cy="106" rx="2.8" ry="2" fill="#D7C8AE"/><circle cx="89.5" cy="102.5" r="1" fill="#17130F"/><circle cx="94.5" cy="102.5" r="1" fill="#17130F"/><circle cx="96" cy="130" r="8.5" fill="#F4EEDF"/><circle cx="106" cy="127" r="9" fill="#F4EEDF"/><circle cx="111" cy="133" r="7.5" fill="#F4EEDF"/><circle cx="101" cy="135" r="8.5" fill="#F4EEDF"/><path d="M95 141v6M108 140v7" stroke="#D7C8AE" stroke-width="3.4" stroke-linecap="round"/>` },
  BR: { tone:'#96592F', arm:'#FFDF00',
    hat:`${fan(60,62,[[36,4.4,-62,'#009C3B'],[42,4.6,-44,'#FFDF00'],[47,4.8,-26,'#009C3B'],[50,5,-9,'#002776'],[50,5,9,'#FFDF00'],[47,4.8,26,'#002776'],[42,4.6,44,'#009C3B'],[36,4.4,62,'#FFDF00']])}<path d="M33 70Q60 56 87 70L86 63Q60 50 34 63Z" fill="#E3B85C"/><circle cx="60" cy="60" r="3.4" fill="#002776"/><circle cx="46" cy="63" r="2" fill="#009C3B"/><circle cx="74" cy="63" r="2" fill="#009C3B"/>`,
    outfit:`<rect x="20" y="102" width="80" height="34" fill="#FFDF00"/><path d="M46 102Q60 114 74 102" fill="none" stroke="#009C3B" stroke-width="3.6"/><path d="M20 130H100" stroke="#009C3B" stroke-width="5"/>`,
    prop:`<circle cx="103" cy="136" r="10.5" fill="#F5F2EC" stroke="#8A8A8A" stroke-width=".6"/><path d="M103 130.5L108 134L106 140L100 140L98 134Z" fill="#1E1A17"/><path d="M103 130.5V126M108 134L113 132.5M106 140L109 144.5M100 140L97 144.5M98 134L93 132.5" stroke="#1E1A17" stroke-width="1"/>` },
  /* 一覧にない産地を自由入力したとき */
  __: { tone:'#A86C3C', arm:'#8A6A4F',
    hat:`<path d="M31 70C29 46 44 37 60 37C76 37 91 46 89 70Q60 58 31 70Z" fill="#E7D2AE"/><path d="M31 70Q60 58 89 70L89 64Q60 52 31 64Z" fill="#B59468"/><circle cx="60" cy="33" r="4.5" fill="#E7D2AE"/>`,
    outfit:`<rect x="20" y="102" width="80" height="34" fill="#8A6A4F"/><path d="M36 100Q60 116 84 100L84 106Q60 122 36 106Z" fill="#E7D2AE"/>`,
    prop:`<path d="M93 124H112L110 146H95Z" fill="#F4EEDF"/><rect x="91.5" y="120" width="22" height="4.5" rx="1.8" fill="#6B4A2C"/><rect x="94.5" y="130" width="16" height="9" fill="#B59468"/>` },
};

function charSVG(code, opts = {}) {
  const { pose = 'idle', crown = false, label = '' } = opts;
  const d = CHAR[code] || CHAR.__;
  const id = 'bn' + (++_beanSeq);
  const body = d.body || BODY;
  const tone = d.tone, dark = mix(tone, -.28), light = mix(tone, .22);
  const arm = d.arm || dark;
  const hand = tone;
  const up = pose === 'cheer' || pose === 'wave';
  const armL = up ? 'M34 92Q23 80 18 64' : 'M33 96Q24 104 22 115';
  const handL = up ? [18, 62] : [22, 117];
  const armR = pose === 'cheer' ? 'M86 92Q97 80 102 64' : pose === 'wave' ? 'M86 92Q97 84 104 70' : 'M87 96Q96 104 98 115';
  const handR = pose === 'cheer' ? [102, 62] : pose === 'wave' ? [105, 68] : [98, 117];
  const happy = pose !== 'idle' && pose !== 'sleep';
  const eyes = pose === 'sleep'
    ? `<path d="M45 85Q50 89 55 85M65 85Q70 89 75 85" fill="none" stroke="#24120A" stroke-width="2" stroke-linecap="round"/>`
    : `<ellipse cx="50" cy="84" rx="4.3" ry="5.2" fill="#24120A"/><ellipse cx="70" cy="84" rx="4.3" ry="5.2" fill="#24120A"/><circle cx="51.5" cy="82" r="${d.panda ? 2.2 : 1.6}" fill="#fff"/><circle cx="71.5" cy="82" r="${d.panda ? 2.2 : 1.6}" fill="#fff"/>`;
  const patch = d.panda ? `<ellipse cx="49.5" cy="84" rx="8" ry="9" fill="#1C1C1E" transform="rotate(14 49.5 84)"/><ellipse cx="70.5" cy="84" rx="8" ry="9" fill="#1C1C1E" transform="rotate(-14 70.5 84)"/>` : '';
  const mouth = pose === 'sleep'
    ? `<circle cx="60" cy="94.5" r="2" fill="#4A1B10"/>`
    : happy
      ? `<path d="M52.500 91.5Q60 94 67.5 91.5Q66.500 101 60 101Q53.500 101 52.5 91.5Z" fill="#4A1B10"/><path d="M55.500 97.5Q60 95.5 64.5 97.5Q63 100.5 60 100.5Q57 100.5 55.5 97.5Z" fill="#E8735A"/>`
      : `<path d="M54 92.5Q60 98 66 92.5" fill="none" stroke="#4A1B10" stroke-width="2" stroke-linecap="round"/>`;
  const fang = d.fangs ? `<path d="M54.500 92L56 95.5L57.500 92.3ZM62.500 92.3L64 95.5L65.500 92Z" fill="#fff"/>` : '';
  const crownSvg = crown ? `<g class="bn-crown"><path d="M44 ${crownY(code) + 12}L41 ${crownY(code)}L51 ${crownY(code) + 6}L60 ${crownY(code) - 4}L69 ${crownY(code) + 6}L79 ${crownY(code)}L76 ${crownY(code) + 12}Z" fill="#F2C94C" stroke="#B5852A" stroke-width="1"/><circle cx="60" cy="${crownY(code) - 4}" r="2" fill="#FFE9A8"/><circle cx="41" cy="${crownY(code)}" r="1.8" fill="#FFE9A8"/><circle cx="79" cy="${crownY(code)}" r="1.8" fill="#FFE9A8"/></g>` : '';
  const vb = crown ? '0 -22 120 172' : '0 0 120 150';
  return `<svg class="bean pose-${pose}" viewBox="${vb}" role="img"${label ? ` aria-label="${label}"` : ' aria-hidden="true"'}><defs><clipPath id="${id}"><path d="${body}"/></clipPath></defs><g class="bn-all"><g class="bn-legs"><path d="M50 ${body === BODY_POINT ? 130 : 126}L48 139M70 ${body === BODY_POINT ? 130 : 126}L72 139" stroke="${dark}" stroke-width="6.4" stroke-linecap="round"/><ellipse cx="46" cy="142" rx="7" ry="3.8" fill="#E9DCC6"/><ellipse cx="74" cy="142" rx="7" ry="3.8" fill="#E9DCC6"/></g><g class="bn-arm bn-arm-l"><path d="${armL}" fill="none" stroke="${arm}" stroke-width="6.8" stroke-linecap="round"/><circle cx="${handL[0]}" cy="${handL[1]}" r="4.3" fill="${hand}"/></g><g class="bn-arm bn-arm-r"><path d="${armR}" fill="none" stroke="${arm}" stroke-width="6.8" stroke-linecap="round"/><circle cx="${handR[0]}" cy="${handR[1]}" r="4.3" fill="${hand}"/></g><path d="${body}" fill="${tone}"/><path d="M60 56C57 62 58 66 60 70" fill="none" stroke="${dark}" stroke-width="1.8" stroke-linecap="round" opacity=".6"/><path d="M60 104C65 112 56 120 60 129" fill="none" stroke="${dark}" stroke-width="2" stroke-linecap="round" opacity=".6"/><g clip-path="url(#${id})">${d.outfit || ''}<path d="M38 68C33 76 32 88 34 100C37 88 40 78 46 70C44 66 41 65 38 68Z" fill="${light}" opacity=".35"/></g>${patch}${eyes}<ellipse cx="42.5" cy="92" rx="4.6" ry="2.8" fill="#F08A6B" opacity=".55"/><ellipse cx="77.5" cy="92" rx="4.6" ry="2.8" fill="#F08A6B" opacity=".55"/>${mouth}${fang}${d.hat || ''}${crownSvg}</g><g class="bn-prop">${d.prop || ''}</g></svg>`;
}
/* 王冠を置く高さ。帽子の高さに合わせて少し上に乗せる */
function crownY(code) {
  const y = {VN:0, TZ:-2, BR:-1, HN:8, UG:12, NI:-4, MX:12, JM:12, GT:16, CR:18, IN:12, PE:14, AU:22, CO:22, PA:22, SV:22, EC:24, RW:32, ET:32, CN:30, OK:24, YE:30, RE:30, MP:40, ID:26, HI:42, KE:40, __:18}[code];
  return y === undefined ? 30 : y;
}
