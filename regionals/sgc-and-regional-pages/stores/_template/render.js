(function () {
  const rendererScript = document.currentScript;
  const SLUG = rendererScript?.dataset.storeSlug;
  const EVENT_TYPE = rendererScript?.dataset.eventType || 'store_championship';
  // Season comes from ?season=<slug> (set by the main page's links); falls back to the configured default.
  const SEASON = new URLSearchParams(location.search).get('season') || (window.GA_HORIZON_CONFIG || {}).seasonSlug || 'prd-2026';
  const app = document.getElementById('app');
  const FMT = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' });

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str == null ? '' : String(str);
    return div.innerHTML;
  }

  function safeHttpsUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    try {
      const url = new URL(value.trim(), window.location.href);
      return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
    } catch {
      return '';
    }
  }

  function safeAssetUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    const raw = value.trim();
    const externalUrl = safeHttpsUrl(raw);
    if (externalUrl) return externalUrl;
    if (/^[a-z][a-z\d+.-]*:/i.test(raw) || raw.startsWith('//')) return '';
    try {
      const url = new URL(raw, window.location.href);
      return url.origin === window.location.origin ? url.href : '';
    } catch {
      return '';
    }
  }

  function renderError(message) {
    app.innerHTML = `<div class="page"><div class="error">${escapeHtml(message)}</div></div>`;
  }

  function formatDate(row) {
    if (row.date_tbd || !row.date) return null;
    return FMT.format(new Date(row.date + 'T00:00:00'));
  }

  function prizeListHtml(prizeStructure) {
    if (!prizeStructure) {
      return `<p class="pending">Prize details will be announced by the store closer to the event. Check the <a href="https://storage.googleapis.com/omnidex/seasons/PRD%20Season%20Guide.pdf" target="_blank" rel="noopener noreferrer" style="color: var(--gold);">PRD Season Guide</a> for baseline structure.</p>`;
    }
    const lines = prizeStructure.split('\n').map(l => l.trim()).filter(Boolean);
    return `<ul>${lines.map(l => `<li>${escapeHtml(l)}</li>`).join('')}</ul>`;
  }

  function weeklyScheduleHtml(rows) {
    if (!rows || !rows.length) return '';
    const dayOrder = [1, 2, 3, 4, 5, 6, 0]; // Monday-first display
    const sorted = [...rows].sort((a, b) => dayOrder.indexOf(a.day_of_week) - dayOrder.indexOf(b.day_of_week));
    const items = sorted.map(r => {
      const time = r.end_time ? `${escapeHtml(r.start_time)} – ${escapeHtml(r.end_time)}` : escapeHtml(r.start_time);
      const note = r.notes ? ` <span class="pending">(${escapeHtml(r.notes)})</span>` : '';
      return `<li><strong>${escapeHtml(r.day_name)}:</strong> ${time}${note}</li>`;
    }).join('');
    return `
      <div class="card">
        <h2>Weekly locals</h2>
        <ul>${items}</ul>
      </div>
    `;
  }

  function render(row, weeklyRows) {
    const dateStr = formatDate(row);
    const posterUrl = safeAssetUrl(row.poster_url);
    const hasPoster = !!posterUrl;

    document.title = `${row.store_name} | Store Championship`;

    const metaLines = [
      `<div><strong>Store championship:</strong> PRD season at ${escapeHtml(row.store_name)}</div>`,
      `<div><strong>Date:</strong> ${dateStr ? escapeHtml(dateStr) : 'To be announced'}</div>`,
      `<div><strong>Venue:</strong> ${escapeHtml(row.address)}</div>`,
    ];
    if (row.format) metaLines.push(`<div><strong>Format:</strong> ${escapeHtml(row.format)}</div>`);
    if (row.registration_window) metaLines.push(`<div><strong>Registration:</strong> ${escapeHtml(row.registration_window)}</div>`);
    if (row.round1_time) metaLines.push(`<div><strong>Round 1:</strong> ${escapeHtml(row.round1_time)}</div>`);
    if (row.entry_fee) metaLines.push(`<div><strong>Entry:</strong> ${escapeHtml(row.entry_fee)}</div>`);

    const ctas = [];
    const registrationUrl = safeHttpsUrl(row.registration_url);
    const externalUrl = safeHttpsUrl(row.external_url);
    const mapsUrl = safeHttpsUrl(row.google_maps_url);
    if (registrationUrl) {
      ctas.push(`<a class="cta primary" href="${escapeHtml(registrationUrl)}" target="_blank" rel="noopener noreferrer">Register today</a>`);
    } else {
      ctas.push(`<span class="cta primary disabled">Registration opening soon</span>`);
    }
    if (externalUrl && externalUrl !== registrationUrl) {
      const label = /omni\.gatcg\.com/i.test(externalUrl) ? 'View on Omnidex' : /facebook\.com/i.test(externalUrl) ? 'Facebook post' : 'Event page';
      ctas.push(`<a class="cta secondary" href="${escapeHtml(externalUrl)}" target="_blank" rel="noopener noreferrer">${label}</a>`);
    }
    if (mapsUrl) ctas.push(`<a class="cta secondary" href="${escapeHtml(mapsUrl)}" target="_blank" rel="noopener noreferrer">Get directions</a>`);
    ctas.push(`<a class="cta secondary" href="../../index.html">Back to list</a>`);

    app.innerHTML = `
      <div class="page">
        <div class="header">
          <div>
            <p class="eyebrow">Grand Archive TCG</p>
            <div style="font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted);">${row.event_type === 'regional' ? 'Regional championship' : 'Store championship'}</div>
          </div>
          <a class="back" href="../../index.html">← Back to Horizon</a>
        </div>

        <div class="content">
          <div class="hero ${hasPoster ? '' : 'no-poster'}">
            ${hasPoster ? `<img class="poster" src="${escapeHtml(posterUrl)}" alt="${escapeHtml(row.store_name)} store championship poster" />` : ''}
            <div class="info">
              <span class="pill ${row.date_tbd ? 'tbd' : ''}">${escapeHtml(row.country || 'Malaysia')} · ${escapeHtml(row.state)}</span>
              <h1>${escapeHtml(row.store_name)}</h1>
              <div class="meta">${metaLines.join('')}</div>
              <div class="cta-row">${ctas.join('')}</div>
            </div>
          </div>

          <div class="two-up">
            <div class="card">
              <h2>Prize structure</h2>
              ${prizeListHtml(row.prize_structure)}
            </div>
            <div class="card">
              <h2>Highlights</h2>
              <p>${row.highlights ? escapeHtml(row.highlights) : `<span class="pending">More details coming as the store confirms — check back closer to the event, or see the season guide for general rules.</span>`}</p>
            </div>
            ${weeklyScheduleHtml(weeklyRows)}
          </div>
        </div>
      </div>
    `;
  }

  async function init() {
    if (!SLUG) {
      renderError('No store specified.');
      return;
    }
    if (!window.GA_HORIZON_CONFIG || !window.GA_HORIZON_CONFIG.supabaseUrl || !window.supabase) {
      renderError('Unable to load store data right now — please try again shortly.');
      return;
    }
    const cfg = window.GA_HORIZON_CONFIG;
    const supabase = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: false } });

    const { data, error } = await supabase
      .from('store_detail_summary')
      .select('*')
      .eq('season_slug', SEASON)
      .eq('store_slug', SLUG)
      .eq('event_type', EVENT_TYPE)
      .maybeSingle();

    if (error || !data) {
      renderError('Could not find this store championship. It may have been removed or renamed.');
      return;
    }

    const { data: weeklyRows } = await supabase
      .from('weekly_schedule_summary')
      .select('*')
      .eq('store_slug', SLUG);

    render(data, weeklyRows || []);
  }

  app.innerHTML = '<div class="page"><div class="loading">Loading store championship…</div></div>';
  init();
})();
