const CONFIG = window.GA_HORIZON_CONFIG || {};
  const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday-first
  let ALL_ROWS = [];

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str == null ? '' : String(str);
    return div.innerHTML;
  }

  function detailUrl(storeName) {
    return `./stores/${encodeURIComponent(String(storeName || ''))}/index.html`;
  }

  function render(rows) {
    const content = document.getElementById('content');
    if (!rows.length) {
      content.innerHTML = `<div class="empty">No weekly schedules added yet.<br>Check back soon, or see each store's championship page for one-off events.</div>`;
      return;
    }

    const groups = new Map();
    rows.forEach(r => {
      if (!groups.has(r.day_of_week)) groups.set(r.day_of_week, []);
      groups.get(r.day_of_week).push(r);
    });

    const dayNames = { 0: 'Sunday', 1: 'Monday', 2: 'Tuesday', 3: 'Wednesday', 4: 'Thursday', 5: 'Friday', 6: 'Saturday' };

    content.innerHTML = DAY_ORDER.filter(d => groups.has(d)).map(day => {
      const slots = groups.get(day).sort((a, b) => (a.start_time || '').localeCompare(b.start_time || ''));
      return `
        <div class="day-divider">
          <span class="label">${dayNames[day]}</span>
          <span class="rule"></span>
        </div>
        <div class="slot-list">
          ${slots.map(r => `
            <a class="slot" href="${escapeHtml(detailUrl(r.store_name))}">
              <div>
                <span class="slot-store">${escapeHtml(r.store_name)}</span>
                <span class="slot-state">${escapeHtml(r.state)}</span>
                ${r.notes ? `<div class="slot-note">${escapeHtml(r.notes)}</div>` : ''}
              </div>
              <span class="slot-time">${escapeHtml(r.start_time)}${r.end_time ? ' – ' + escapeHtml(r.end_time) : ''}</span>
            </a>
          `).join('')}
        </div>
      `;
    }).join('');
  }

  function applyFilters() {
    const term = document.getElementById('searchInput').value.trim().toLowerCase();
    const state = document.getElementById('stateFilter').value;
    const filtered = ALL_ROWS.filter(r =>
      (!term || String(r.store_name || '').toLowerCase().includes(term)) &&
      (state === 'all' || r.state === state)
    );
    render(filtered);
  }

  async function init() {
    if (!CONFIG.supabaseUrl || !window.supabase) {
      render([]);
      return;
    }
    const supabase = window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey, { auth: { persistSession: false } });
    const { data, error } = await supabase.from('weekly_schedule_summary').select('*');

    ALL_ROWS = (!error && Array.isArray(data)) ? data : [];

    const states = [...new Set(ALL_ROWS.map(r => r.state))].sort();
    const stateFilter = document.getElementById('stateFilter');
    stateFilter.replaceChildren(new Option('All regions', 'all'));
    states.forEach(state => stateFilter.add(new Option(state, state)));

    document.getElementById('searchInput').addEventListener('input', applyFilters);
    stateFilter.addEventListener('change', applyFilters);

    render(ALL_ROWS);
  }

  init();
