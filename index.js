let CONFIG = window.GA_HORIZON_CONFIG || {};
  const DEFAULT_EVENTS = CONFIG.fallbackEvents || [];
  let selectedSeason = null;
  let seasons = [];
  const FMT = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const monthNames = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' });
  let currentEvents = [];
  let usingOfflineData = false;

  function escapeHtml(value) {
    const div = document.createElement('div');
    div.textContent = value == null ? '' : String(value);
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

  async function hydrateRuntimeConfig() {
    try {
      const response = await fetch('/api/config', { cache: 'no-store' });
      if (!response.ok) return;

      const runtimeConfig = await response.json();
      if (!runtimeConfig || typeof runtimeConfig !== 'object') return;

      window.GA_HORIZON_CONFIG = {
        ...(window.GA_HORIZON_CONFIG || {}),
        ...runtimeConfig,
      };
      CONFIG = window.GA_HORIZON_CONFIG;
    } catch (error) {
      console.warn('Runtime config unavailable; using local fallback settings.', error);
    }
  }

  function getDetailUrl(storeName, type) {
    if (!storeName) return '';
    const base = type === 'regional' ? './regionals/' : './stores/';
    const params = new URLSearchParams(window.location.search);
    if (selectedSeason?.slug) params.set('season', selectedSeason.slug);
    else params.delete('season');
    return `${base}${encodeURIComponent(storeName)}/index.html${params.toString() ? `?${params.toString()}` : ''}`;
  }

  function normalizeEvent(event) {
    const dateValue = event.date && event.date !== 'TBD' ? event.date : null;
    const formattedDate = dateValue ? FMT.format(new Date(dateValue + 'T00:00:00')).replace(/ /g, ' ') : 'TBD';
    const storeName = event.store || 'Unnamed event';
    const type = event.type === 'regional' ? 'regional' : 'store';

    return {
      store: storeName,
      date: formattedDate,
      rawDate: event.date || null,
      address: event.address || 'Location to be confirmed',
      state: event.state || 'TBC',
      country: event.country || 'Malaysia',
      verified: !!event.verified,
      type: type,
      mapsUrl: event.mapsUrl ? safeHttpsUrl(event.mapsUrl) : 'https://maps.google.com',
      detailUrl: getDetailUrl(storeName, type),
      isTBD: !!event.isTBD || event.date === 'TBD'
    };
  }

  function mapRowToEvent(row) {
    const storeName = row.store_name || row.title || 'Unknown store';
    const venueAddress = row.address || row.venue_address || 'Location to be confirmed';
    const isRegional = row.event_type ? row.event_type === 'regional' : /regional/i.test(row.title || '');
    const type = isRegional ? 'regional' : 'store';

    return {
      store: storeName,
      date: row.date ? FMT.format(new Date(row.date + 'T00:00:00')).replace(/ /g, ' ') : 'TBD',
      rawDate: row.date || null,
      address: venueAddress,
      state: row.state || 'TBC',
      country: row.country || 'Malaysia',
      verified: !!row.is_verified,
      type: type,
      mapsUrl: row.google_maps_url ? safeHttpsUrl(row.google_maps_url) : 'https://maps.google.com',
      detailUrl: getDetailUrl(storeName, type),
      isTBD: !!row.date_tbd
    };
  }

  function getSupabaseClient() {
    if (!CONFIG.useSupabase || !CONFIG.supabaseUrl || CONFIG.supabaseUrl.includes('YOUR_PROJECT') || !window.supabase) return null;
    try {
      return window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey, { auth: { persistSession: false } });
    } catch (error) {
      console.error('Supabase client initialization failed:', error);
      usingOfflineData = true;
      return null;
    }
  }

  function newestActiveSeason(items) {
    return [...items]
      .filter(season => season.status === 'active')
      .sort((a, b) => String(b.start_date || '').localeCompare(String(a.start_date || '')))[0] || null;
  }

  async function loadSeasons() {
    const fallbackSeason = () => [{
      slug: CONFIG.seasonSlug || 'prd-2026',
      name: 'PRD Season 2026',
      status: 'active',
      guide_url: 'https://storage.googleapis.com/omnidex/seasons/PRD%20Season%20Guide.pdf',
      logo_url: 'PRD_Logo.png'
    }];
    const supabase = getSupabaseClient();
    if (!supabase) {
      usingOfflineData = true;
      return fallbackSeason();
    }
    try {
      const { data, error } = await supabase
        .from('seasons')
        .select('slug,name,start_date,end_date,status,guide_url,logo_url')
        .order('start_date', { ascending: false });
      if (error) throw error;
      return Array.isArray(data) ? data : fallbackSeason();
    } catch (error) {
      console.error('Supabase season load failed:', error);
      usingOfflineData = true;
      return fallbackSeason();
    }
  }

  function chooseSeason(items) {
    const requested = new URLSearchParams(window.location.search).get('season');
    const validRequested = requested && items.find(season => season.slug === requested);
    return validRequested || newestActiveSeason(items) || [...items].sort((a, b) => String(b.start_date || '').localeCompare(String(a.start_date || '')))[0] || null;
  }

  function renderSeasonBanner() {
    const badge = document.getElementById('seasonBadge');
    const status = document.getElementById('seasonStatus');
    const logo = document.getElementById('seasonLogo');
    const guide = document.getElementById('seasonGuide');
    const picker = document.getElementById('seasonPicker');
    const select = document.getElementById('seasonSelect');
    if (!selectedSeason) return;

    badge.textContent = selectedSeason.name || selectedSeason.slug;
    const isArchived = String(selectedSeason.status || '').toLowerCase() === 'archived';
    status.textContent = isArchived ? 'Archived season' : `${selectedSeason.status || 'unknown'} season`;
    status.classList.toggle('archived', isArchived);
    const localLogo = selectedSeason.slug === 'prd-2026' ? './PRD_Logo.png' : selectedSeason.slug === 'cbl-2026-2027' ? './CBL_Logo.png' : './favicon.jpg';
    const logoUrl = safeAssetUrl(selectedSeason.logo_url) || safeAssetUrl(localLogo);
    if (logoUrl) {
      logo.onerror = () => {
        logo.onerror = null;
        logo.src = safeAssetUrl(localLogo);
      };
      const ogImage = document.querySelector('meta[property="og:image"]');
      const twitterImage = document.querySelector('meta[name="twitter:image"]');
      if (ogImage) ogImage.content = logoUrl;
      if (twitterImage) twitterImage.content = logoUrl;
      logo.src = logoUrl;
      logo.alt = `${selectedSeason.name || selectedSeason.slug} logo`;
      logo.hidden = false;
    } else {
      logo.removeAttribute('src');
      logo.alt = '';
      logo.hidden = true;
    }
    if (selectedSeason.guide_url) {
      const guideUrl = safeHttpsUrl(selectedSeason.guide_url);
      if (guideUrl) {
        guide.href = guideUrl;
        guide.textContent = 'Season Guide';
        guide.hidden = false;
      } else {
        guide.hidden = true;
      }
    } else {
      guide.hidden = true;
    }

    if (seasons.length >= 2) {
      picker.hidden = false;
      select.replaceChildren();
      [...seasons]
        .sort((a, b) => String(b.start_date || '').localeCompare(String(a.start_date || '')))
        .forEach(season => {
          const option = document.createElement('option');
          option.value = String(season.slug || '');
          option.textContent = String(season.name || season.slug || '');
          option.selected = season.slug === selectedSeason.slug;
          select.append(option);
        });
    } else {
      picker.hidden = true;
    }
  }

  function formatDateForCard(event) {
    return event.isTBD ? 'TBD' : event.date;
  }

  function getMonthKey(event) {
    if (event.isTBD || !event.rawDate) return 'Dates to be announced';
    return monthNames.format(new Date(event.rawDate + 'T00:00:00'));
  }

  async function loadEvents() {
    const shouldUseSupabase = !!CONFIG.useSupabase && !!CONFIG.supabaseUrl && !CONFIG.supabaseUrl.includes('YOUR_PROJECT');

    if (!shouldUseSupabase || !window.supabase) {
      usingOfflineData = true;
      return (DEFAULT_EVENTS || []).map(normalizeEvent);
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      usingOfflineData = true;
      return (DEFAULT_EVENTS || []).map(normalizeEvent);
    }

    try {
      const { data, error } = await supabase
        .from('season_event_summary')
        .select('*')
        .eq('season_slug', selectedSeason?.slug || CONFIG.seasonSlug || 'prd-2026')
        .order('date', { ascending: true, nullsFirst: true });
      if (error) throw error;
      usingOfflineData = !Array.isArray(data);
      return Array.isArray(data) ? data.map(mapRowToEvent) : (DEFAULT_EVENTS || []).map(normalizeEvent);
    } catch (error) {
      console.error('Supabase event load failed:', error);
      usingOfflineData = true;
      return (DEFAULT_EVENTS || []).map(normalizeEvent);
    }
  }

  function normalizeState(value) {
    return String(value || 'TBC').trim();
  }

  function renderTally(events) {
    const all = events.length;
    const tbd = events.filter(e => e.isTBD || e.date === 'TBD').length;
    const venuePending = events.filter(e => !e.verified).length;
    document.getElementById('tally').innerHTML = `
      <div><div class="num">${all}</div><div class="lbl">Events in season</div></div>
      <div><div class="num">${tbd}</div><div class="lbl">Dates to be announced</div></div>
      <div><div class="num">${venuePending}</div><div class="lbl">Venue details pending</div></div>
    `;
    document.getElementById('offlineNotice').hidden = !usingOfflineData;
  }

  function renderEvents(events) {
    const content = document.getElementById('content');
    const monthGroups = new Map();
    if (!events.length) {
      content.innerHTML = `<div class="empty"><strong>No events found</strong>Try changing your search or filters to see more events.<br><button type="button" class="clear-filters" data-reset-filters>Reset filters</button></div>`;
      return;
    }
    [...events].sort((a, b) => {
      const aKey = a.isTBD || !a.rawDate ? Number.MAX_SAFE_INTEGER : new Date(a.rawDate + 'T00:00:00').getTime();
      const bKey = b.isTBD || !b.rawDate ? Number.MAX_SAFE_INTEGER : new Date(b.rawDate + 'T00:00:00').getTime();
      return aKey - bKey;
    }).forEach(event => {
      const month = getMonthKey(event);
      if (!monthGroups.has(month)) monthGroups.set(month, []);
      monthGroups.get(month).push(event);
    });
    content.innerHTML = [...monthGroups.entries()].map(([month, monthEvents]) => `
      <section class="month-group" aria-label="${escapeHtml(month)} events">
        <div class="month-divider"><h2 class="label">${escapeHtml(month)}</h2><div class="rule"></div><div class="count">${monthEvents.length} event${monthEvents.length > 1 ? 's' : ''}</div></div>
        <div class="grid">
          ${monthEvents.map(event => {
            const date = event.rawDate && !event.isTBD ? new Date(event.rawDate + 'T00:00:00') : null;
            const day = date ? String(date.getDate()).padStart(2, '0') : 'TBD';
            const monthLabel = date ? new Intl.DateTimeFormat('en-GB', { month: 'short' }).format(date) : 'DATE';
            const region = event.country && event.country !== 'Malaysia' ? `${event.country} · ` : '';
            const typeLabel = event.type === 'regional' ? 'Regional Championship' : 'Store Championship';
            return `
              <article class="card ${event.type === 'regional' ? 'regional' : ''}">
                <div class="card-top"><span class="type-label">${typeLabel}</span>${!event.verified ? '<span class="unverified-flag">Venue unconfirmed</span>' : ''}</div>
                <div class="date-block ${event.isTBD ? 'tbd' : ''}" aria-label="${date ? escapeHtml(FMT.format(date)) : 'Date to be announced'}"><span class="date-day">${day}</span><span class="date-month">${monthLabel}</span></div>
                <h3 class="store">${escapeHtml(event.store)}</h3>
                <div class="address" title="${escapeHtml(event.address)}">${escapeHtml(event.address)}</div>
                <div class="state-tag">${escapeHtml(region + (event.state || 'Region to be confirmed'))}</div>
                <div class="card-actions">${event.store ? `<a class="detail-link" href="${escapeHtml(getDetailUrl(event.store, event.type))}">View details</a>` : ''}${safeHttpsUrl(event.mapsUrl) ? `<a class="map-link" href="${escapeHtml(safeHttpsUrl(event.mapsUrl))}" target="_blank" rel="noopener noreferrer">Directions ↗</a>` : ''}</div>
              </article>`;
          }).join('')}
        </div>
      </section>`).join('');
  }

  const searchInput = document.getElementById('searchInput');
  const stateFilter = document.getElementById('stateFilter');
  const countryFilter = document.getElementById('countryFilter');
  const statusToggle = document.getElementById('statusToggle');
  const countLabel = document.getElementById('countLabel');
  const clearFilters = document.getElementById('clearFilters');

  function resetFilters() {
    searchInput.value = ''; stateFilter.value = 'all'; countryFilter.value = 'all';
    statusToggle.querySelectorAll('button').forEach(btn => { btn.classList.toggle('on', btn.dataset.mode === 'all'); btn.setAttribute('aria-pressed', String(btn.dataset.mode === 'all')); });
    statusToggle.querySelector('.advanced-filter').open = false;
    applyFilters(currentEvents);
  }

  function syncFilterParams() {
    const url = new URL(window.location.href);
    const values = { q: searchInput.value.trim(), state: stateFilter.value, country: countryFilter.value, mode: document.querySelector('#statusToggle button.on')?.dataset.mode || 'all' };
    Object.entries(values).forEach(([key, value]) => { if (!value || value === 'all') url.searchParams.delete(key); else url.searchParams.set(key, value); });
    window.history.replaceState({}, '', url);
  }

  function refreshStates(events) {
    const states = [...new Set(events.map(event => normalizeState(event.state)))].sort();
    stateFilter.replaceChildren(new Option('All regions', 'all'));
    states.forEach(state => stateFilter.add(new Option(state, state)));
    stateFilter.value = 'all';
  }

  function refreshCountries(events) {
    const countries = [...new Set(events.map(event => normalizeState(event.country || 'Malaysia')))].sort();
    countryFilter.replaceChildren(new Option('All countries', 'all'));
    countries.forEach(country => countryFilter.add(new Option(country, country)));
    countryFilter.value = 'all';
  }

  function isPastEvent(event) {
    // TBD-date events have nothing to compare against, so they never count as "past".
    if (event.isTBD || !event.rawDate) return false;
    const eventDate = new Date(event.rawDate + 'T00:00:00');
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return eventDate < today;
  }

  function applyFilters(events) {
    const term = searchInput.value.trim().toLowerCase();
    const selectedState = normalizeState(stateFilter.value);
    const selectedCountry = normalizeState(countryFilter.value);
    const mode = document.querySelector('#statusToggle button.on')?.dataset.mode || 'all';

    const filtered = events.filter(event => {
      const eventState = normalizeState(event.state);
      const matchesSearch = !term || (event.store || '').toLowerCase().includes(term);
      const matchesState = selectedState === 'all' || eventState === selectedState;
      const matchesCountry = selectedCountry === 'all' || normalizeState(event.country || 'Malaysia') === selectedCountry;
      const matchesMode = mode === 'all' ? true : mode === 'tbd' ? event.isTBD : !event.verified;
      const isVisible = selectedSeason?.status !== 'active' || !isPastEvent(event);

      return matchesSearch && matchesState && matchesCountry && matchesMode && isVisible;
    });

    syncFilterParams();
    renderTally(events);
    renderEvents(filtered);
    if (countLabel) countLabel.textContent = `${filtered.length} of ${events.length} events`;
  }

  async function init() {
    if (!searchInput || !stateFilter || !statusToggle || !countLabel) {
      console.error('GA Horizon UI missing required elements.');
      return;
    }

    await hydrateRuntimeConfig();
    seasons = await loadSeasons();
    selectedSeason = chooseSeason(seasons);
    renderSeasonBanner();

    const seasonSelect = document.getElementById('seasonSelect');
    seasonSelect.addEventListener('change', async () => {
      const next = seasons.find(season => season.slug === seasonSelect.value);
      if (!next) return;
      selectedSeason = next;
      const url = new URL(window.location.href);
      url.searchParams.set('season', next.slug);
      window.history.replaceState({}, '', url);
      renderSeasonBanner();
      currentEvents = await loadEvents();
      refreshStates(currentEvents);
      refreshCountries(currentEvents);
      resetFilters();
    });

    currentEvents = await loadEvents();

    refreshStates(currentEvents);
    refreshCountries(currentEvents);
    const params = new URLSearchParams(window.location.search);
    searchInput.value = params.get('q') || '';
    if ([...stateFilter.options].some(option => option.value === params.get('state'))) stateFilter.value = params.get('state') || 'all';
    if ([...countryFilter.options].some(option => option.value === params.get('country'))) countryFilter.value = params.get('country') || 'all';
    const initialMode = params.get('mode') || 'all';
    statusToggle.querySelectorAll('button').forEach(btn => { btn.classList.toggle('on', btn.dataset.mode === initialMode); btn.setAttribute('aria-pressed', String(btn.dataset.mode === initialMode)); });
    statusToggle.querySelector('.advanced-filter').open = initialMode === 'unverified';
    applyFilters(currentEvents);

    clearFilters.addEventListener('click', resetFilters);
    document.getElementById('content').addEventListener('click', event => { if (event.target.closest('[data-reset-filters]')) resetFilters(); });
    searchInput.addEventListener('input', () => applyFilters(currentEvents));
    stateFilter.addEventListener('change', () => applyFilters(currentEvents));
    countryFilter.addEventListener('change', () => applyFilters(currentEvents));
    statusToggle.addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      statusToggle.querySelectorAll('button').forEach(btn => { btn.classList.toggle('on', btn === button); btn.setAttribute('aria-pressed', String(btn === button)); });
      applyFilters(currentEvents);
    });
  }

  document.getElementById('content').innerHTML = '<div class="grid" aria-label="Loading events">' + Array.from({length:6}, () => '<div class="skeleton-card" aria-hidden="true"></div>').join('') + '</div>';
  init().catch(error => { console.error('GA Horizon failed to initialise:', error); document.getElementById('content').innerHTML = '<div class="empty"><strong>We could not load events</strong>Please refresh in a moment. Your filters have been kept.</div>'; });
