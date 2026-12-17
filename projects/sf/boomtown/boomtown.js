/* Map and site list, both driven by data.json. To change the district outline,
   edit the "proposed" feature in geo.json: pins, list and counts follow it. */
(async () => {
  const [sites, geo] = await Promise.all(['data.json', 'geo.json'].map(u => fetch(u).then(r => r.json())));
  const ring = geo.features.find(f => f.properties.id === 'proposed').geometry.coordinates[0];
  const inside = (x, y) => {
    let c = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  };
  sites.sort((a, b) => a.year - b.year);
  sites.forEach(s => { s.in = inside(s.lng, s.lat); });

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const map = L.map('map', { scrollWheelZoom: false });
  if (innerWidth <= 800) map.zoomControl.setPosition('bottomright');
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(map);

  const layer = (id, style) => L.geoJSON(geo, {
    filter: f => f.properties.id === id, style,
    onEachFeature: (f, l) => l.bindTooltip(f.properties.name, { sticky: true })
  });
  const proposed = layer('proposed', { color: '#d9431f', weight: 3, dashArray: '7 5', fillOpacity: .16 }).addTo(map);
  const historic = layer('historic', { color: '#14213d', weight: 2, fillOpacity: .1 });
  const cultural = layer('cultural', { color: '#6b4fa0', weight: 1.5, fillOpacity: .2 });
  L.control.layers(null, {
    'Proposed boundary': proposed,
    'Landmark historic districts': historic,
    'Existing cultural districts': cultural
  }, { collapsed: innerWidth < 800, position: 'bottomleft' }).addTo(map);
  const home = () => map.fitBounds(proposed.getBounds(), { padding: [24, 24] });
  home();

  const list = document.getElementById('sites');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let open = null;

  function select(s, fromMap) {
    if (open) { open.btn.setAttribute('aria-expanded', 'false'); open.det.hidden = true; open.mark.getElement()?.firstChild.classList.remove('on'); }
    if (open === s && !fromMap) { open = null; map.closePopup(); return; }
    open = s;
    s.btn.setAttribute('aria-expanded', 'true');
    s.det.hidden = false;
    s.mark.getElement()?.firstChild.classList.add('on');
    if (fromMap) {
      if (innerWidth > 800) list.scrollTo({ top: s.li.offsetTop - list.offsetTop, behavior: still ? 'auto' : 'smooth' });
    } else {
      map.setView([s.lat, s.lng], Math.max(map.getZoom(), 16), { animate: !still });
      s.mark.openPopup();
    }
  }

  sites.forEach(s => {
    s.li = document.createElement('li');
    s.li.className = 'site';
    const links = `<div class="src">${s.sources.map(([t, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`).join('')}</div>`;
    s.li.innerHTML = `<button type="button" aria-expanded="false"><span class="yr">${esc(s.year)}</span>
      <span><span class="nm">${esc(s.name)}</span><span class="ad">${esc(s.addr)}${s.in ? '' : ' (outside the boundary)'}${s.context ? ' (context)' : ''}</span></span></button>
      <div class="detail" hidden><p>${esc(s.summary)}</p>${s.note ? `<p class="cav">${esc(s.note)}</p>` : ''}
      ${links}</div>`;
    s.btn = s.li.querySelector('button');
    s.det = s.li.querySelector('.detail');
    list.append(s.li);
    s.mark = L.marker([s.lat, s.lng], {
      title: s.name, alt: s.name,
      icon: L.divIcon({ className: '', iconSize: [20, 20], html: `<div class="pin${s.in ? ' in' : ''}" style="width:20px;height:20px"></div>` })
    }).bindPopup(`<b>${esc(s.name)}</b>${esc(s.when)}<br>${esc(s.addr)}${s.approx ? '<br>Pin is approximate' : ''}${innerWidth <= 800 ? `<p>${esc(s.summary)}</p>${s.note ? `<p>${esc(s.note)}</p>` : ''}${links}` : ''}`, { maxWidth: 270, maxHeight: 300 });
    s.mark.on('click', () => select(s, true));
    s.btn.onclick = () => select(s, false);
  });

  const tests = {
    all: () => true, in: s => s.in,
    a: s => s.year < 1900, b: s => s.year >= 1900 && s.year < 1960,
    c: s => s.year >= 1960 && s.year < 1990, d: s => s.year >= 1990
  };
  const buttons = [...document.querySelectorAll('.filters button')];
  const pins = L.layerGroup().addTo(map);
  function filter(k, move) {
    buttons.forEach(b => b.setAttribute('aria-pressed', b.dataset.f === k));
    pins.clearLayers();
    const shown = sites.filter(s => { const ok = tests[k](s); s.li.hidden = !ok; if (ok) pins.addLayer(s.mark); return ok; });
    const ctx = shown.filter(s => s.context).length;
    document.getElementById('count').textContent = `Showing ${shown.length} places, ${shown.filter(s => s.in).length} inside the boundary${ctx ? `, including ${ctx} shown only for context` : ''}.`;
    if (move) k === 'in' ? home() : map.fitBounds(shown.map(s => [s.lat, s.lng]), { padding: [36, 36], maxZoom: 16 });
  }
  buttons.forEach(b => { b.onclick = () => filter(b.dataset.f, true); });
  filter('all');
})().catch(e => {
  console.error(e);
  document.getElementById('count').textContent = 'The map could not load. Please refresh the page.';
});

const strip = document.getElementById('strip');
strip.onchange = () => document.getElementById('banner-row').classList.toggle('show-strip', strip.checked);
