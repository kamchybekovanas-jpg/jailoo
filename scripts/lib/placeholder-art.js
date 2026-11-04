// Placeholder landscape illustrations (clearly labelled, never presented as photos — §6).
// Deterministic per seed string so re-seeding produces the same images.

function rng(seed) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PALETTES = [
  { sky: ['#9FC3CF', '#E9E1CF'], ridges: ['#7C8E99', '#5D707D', '#3F525F', '#26343E'], lake: '#1F6F78', meadow: '#7E8C5A' },
  { sky: ['#C9B79C', '#F1E6D2'], ridges: ['#A08F7D', '#7F6F62', '#5A4F48', '#33302E'], lake: '#2B7C84', meadow: '#8C8A55' },
  { sky: ['#AFC6D8', '#F5F1E8'], ridges: ['#8FA1AE', '#6A7F8D', '#4A5D6B', '#18222B'], lake: '#1F6F78', meadow: '#6F8459' },
  { sky: ['#D7B98E', '#F3E3C4'], ridges: ['#B39472', '#8C7055', '#634F3D', '#3A2E25'], lake: '#356F7A', meadow: '#9A8B52' },
];

function ridge(r, w, h, base, amp, steps) {
  let d = `M0 ${h} L0 ${base}`;
  let y = base;
  for (let i = 1; i <= steps; i++) {
    const x = (w / steps) * i;
    y = base - amp * (0.3 + r() * 0.7) * (i % 2 ? 1 : 0.55);
    d += ` L${x.toFixed(0)} ${y.toFixed(0)}`;
  }
  return `${d} L${w} ${h} Z`;
}

export function landscapeSvg(seed, { width = 1600, height = 1067, lake = true, label = 'Placeholder illustration' } = {}) {
  const r = rng(seed);
  const p = PALETTES[Math.floor(r() * PALETTES.length)];
  const layers = p.ridges
    .map((c, i) => {
      const base = height * (0.42 + i * 0.12);
      const amp = height * (0.32 - i * 0.05);
      const snow = i === 0 ? `<path d="${ridge(rng(seed + 's'), width, height, base, amp, 9)}" fill="#F5F1E8" opacity=".35"/>` : '';
      return `${snow}<path d="${ridge(r, width, height, base, amp, 7 + i * 2)}" fill="${c}"/>`;
    })
    .join('');
  const lakeEl = lake ? `<ellipse cx="${width * (0.3 + r() * 0.4)}" cy="${height * 0.86}" rx="${width * 0.28}" ry="${height * 0.05}" fill="${p.lake}" opacity=".9"/>` : '';
  const sun = `<circle cx="${width * (0.15 + r() * 0.7)}" cy="${height * 0.2}" r="${height * 0.06}" fill="#F5F1E8" opacity=".75"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.sky[0]}"/><stop offset="1" stop-color="${p.sky[1]}"/></linearGradient></defs>
  <rect width="${width}" height="${height}" fill="url(#g)"/>${sun}${layers}
  <rect y="${height * 0.9}" width="${width}" height="${height * 0.1}" fill="${p.meadow}"/>${lakeEl}
  <text x="${width - 24}" y="${height - 24}" text-anchor="end" font-family="sans-serif" font-size="${Math.round(height * 0.022)}" fill="#F5F1E8" opacity=".85">${label}</text>
</svg>`;
}
