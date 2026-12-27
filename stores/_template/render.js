(function () {
  const SLUG = window.GA_STORE_SLUG;
  const EVENT_TYPE = window.GA_EVENT_TYPE || 'store_championship';
  const app = document.getElementById('app');
  let seasonSlug = 'prd-2026';
  const FMT = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' });
  function escapeHtml(value) { const div=document.createElement('div'); div.textContent=value==null?'':String(value); return div.innerHTML; }
  function renderError(message) { app.innerHTML=`<div class="page"><div class="error">${escapeHtml(message)}</div></div>`; }
  function formatDate(row) { if(row.date_tbd||!row.date)return null; return FMT.format(new Date(row.date+'T00:00:00')); }
  function listPrizeLines(value) {
    if(!value)return [];
    const tiers=[];
    let current=null;
    String(value).split(/\r?\n/).map(line=>line.trim()).filter(Boolean).forEach(line=>{
      const match=line.match(/^(entry(?:\s+prize)?|participation(?:\s+prize)?|everyone|top\s+\d+|\d+(?:st|nd|rd|th)(?:\s+(?:and|to)\s+\d+(?:st|nd|rd|th))?(?:\s+onwards)?)\s*[:：-]?\s*(.*)$/i);
      if(match){
        current={tier:match[1],detail:match[2].replace(/:$/,'').trim(),rewards:[]};
        tiers.push(current);
      }else if(/^note:/i.test(line)){
        current={tier:'Note',detail:line.replace(/^note:\s*/i,''),rewards:[]};
        tiers.push(current);
      }else{
        if(!current){current={tier:'Rewards',detail:'',rewards:[]};tiers.push(current);}
        current.rewards.push(line);
      }
    });
    return tiers;
  }
  function prizeListHtml(value) {
    const lines=listPrizeLines(value);
    if(!lines.length)return '<p class="pending">Prize details will be announced by the organiser. Check the season guide for baseline structure.</p>';
    return `<ol class="tier-list">${lines.map(item=>`<li><strong>${escapeHtml(item.tier)}</strong>${item.detail?`<span> · ${escapeHtml(item.detail)}</span>`:''}${item.rewards.length?`<ul>${item.rewards.map(reward=>`<li>${escapeHtml(reward)}</li>`).join('')}</ul>`:''}</li>`).join('')}</ol>`;
  }
  function calendarHref(row) {
    if(!row.date||row.date_tbd)return '';
    const compact=String(row.date).replace(/-/g,'');
    const endDate=new Date(`${row.date}T00:00:00`); endDate.setDate(endDate.getDate()+1);
    const endCompact=[endDate.getFullYear(),String(endDate.getMonth()+1).padStart(2,'0'),String(endDate.getDate()).padStart(2,'0')].join('');
    const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
    const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Grand Horizon//Event Calendar//EN','BEGIN:VEVENT',`UID:${encodeURIComponent(row.store_slug||row.store_name)}-${compact}@grand-horizon`,`DTSTAMP:${stamp}`,`DTSTART;VALUE=DATE:${compact}`,`DTEND;VALUE=DATE:${endCompact}`,`SUMMARY:${String(row.store_name||'Grand Archive Event').replace(/[\n,;]/g,' ')}`,`LOCATION:${String(row.address||'').replace(/[\n,;]/g,' ')}`,'END:VEVENT','END:VCALENDAR'];
    return `data:text/calendar;charset=utf-8,${encodeURIComponent(lines.join('\r\n'))}`;
  }
  function setMeta(selector,content){const el=document.querySelector(selector);if(el)el.setAttribute('content',content);}
  function render(row) {
    const dateStr=formatDate(row), hasPoster=!!row.poster_url;
    const eventType=row.event_type==='regional'?'Regional Championship':'Store Championship';
    const seasonName=row.season_name||row.season_slug||'Season';
    const params=new URLSearchParams(window.location.search); params.set('season',seasonSlug);
    const backUrl=`../../index.html?${params.toString()}`;
    document.title=`${row.store_name} | ${eventType} | Grand Horizon`;
    setMeta('meta[property="og:title"]',document.title);
    setMeta('meta[property="og:description"]',`${eventType} · ${seasonName} · ${row.store_name}`);
    setMeta('meta[name="twitter:title"]',document.title);
    if(row.season_logo_url){const imageUrl=new URL(row.season_logo_url,window.location.href).href;setMeta('meta[property="og:image"]',imageUrl);setMeta('meta[name="twitter:image"]',imageUrl);}
    const metaLines=[`<div><strong>Season:</strong> ${escapeHtml(seasonName)}</div>`,`<div><strong>Date:</strong> ${dateStr?escapeHtml(dateStr):'Date to be announced'}</div>`,`<div><strong>Venue:</strong> ${escapeHtml(row.address||'To be confirmed')}</div>`];
    if(row.format)metaLines.push(`<div><strong>Format:</strong> ${escapeHtml(row.format)}</div>`);
    if(row.registration_window)metaLines.push(`<div><strong>Registration:</strong> ${escapeHtml(row.registration_window)}</div>`);
    if(row.round1_time)metaLines.push(`<div><strong>Round 1:</strong> ${escapeHtml(row.round1_time)}</div>`);
    if(row.entry_fee)metaLines.push(`<div><strong>Entry:</strong> ${escapeHtml(row.entry_fee)}</div>`);
    const ctas=[];
    if(row.registration_url)ctas.push(`<a class="cta primary" href="${escapeHtml(row.registration_url)}" target="_blank" rel="noopener noreferrer">Register</a>`);
    else ctas.push('<span class="cta primary disabled" aria-disabled="true">Registration opening soon</span>');
    if(row.external_url)ctas.push(`<a class="cta secondary" href="${escapeHtml(row.external_url)}" target="_blank" rel="noopener noreferrer">View on Omnidex</a>`);
    if(row.google_maps_url)ctas.push(`<a class="cta secondary" href="${escapeHtml(row.google_maps_url)}" target="_blank" rel="noopener noreferrer">Directions</a>`);
    const ics=calendarHref(row); if(ics)ctas.push(`<a class="cta secondary" href="${ics}" download="${escapeHtml((row.store_slug||'grand-horizon-event'))}.ics">Add to calendar</a>`);
    app.innerHTML=`<div class="page">
      <header class="header"><div><p class="eyebrow">Grand Archive TCG</p><div class="header-type">${eventType}</div></div><a class="back" href="${backUrl}">← Back to list</a></header>
      <main class="content"><div class="hero ${hasPoster?'':'no-poster'}">
        ${hasPoster?`<button class="poster-button" type="button" aria-label="Enlarge event poster"><img class="poster" src="${escapeHtml(row.poster_url)}" alt="${escapeHtml(row.store_name)} ${eventType.toLowerCase()} poster" loading="lazy" decoding="async" width="600" height="800"></button>`:''}
        <section class="info"><span class="pill ${row.date_tbd?'tbd':''}">${escapeHtml(row.country||'Malaysia')} · ${escapeHtml(row.state||'Region to be confirmed')}</span><h1>${escapeHtml(row.store_name)}</h1><p class="season-name">${escapeHtml(seasonName)}</p><div class="meta">${metaLines.join('')}</div><div class="cta-row">${ctas.join('')}</div></section>
      </div><div class="two-up"><section class="card"><h2>Prize structure</h2>${prizeListHtml(row.prize_structure)}</section><section class="card"><h2>Highlights</h2><p>${row.highlights?escapeHtml(row.highlights):'<span class="pending">More details will be shared by the organiser closer to the event.</span>'}</p></section></div></main>
      <footer>Grand Archive TCG and their logos are trademarks of Weebs of the Shore LLC.</footer>
    </div>
    ${hasPoster?'<dialog class="poster-dialog" aria-label="Event poster enlarged"><button class="poster-close" type="button" aria-label="Close enlarged poster">Close</button><img alt="Enlarged event poster"></dialog>':''}`;
    if(hasPoster){
      const dialog=app.querySelector('.poster-dialog'), source=app.querySelector('.poster'), zoom=dialog.querySelector('img');
      zoom.src=source.src; zoom.alt=source.alt;
      app.querySelector('.poster-button').addEventListener('click',()=>dialog.showModal());
      dialog.querySelector('.poster-close').addEventListener('click',()=>dialog.close());
      dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
    }
  }
  async function init(){
    if(!SLUG){renderError('No store specified.');return;}
    if(!window.GA_HORIZON_CONFIG||!window.GA_HORIZON_CONFIG.supabaseUrl||!window.supabase){renderError('Event details are temporarily unavailable. Please return to the event list and try again.');return;}
    const cfg=window.GA_HORIZON_CONFIG; seasonSlug=new URLSearchParams(window.location.search).get('season')||cfg.seasonSlug||'prd-2026';
    const supabase=window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey,{auth:{persistSession:false}});
    const {data,error}=await supabase.from('store_detail_summary').select('*').eq('season_slug',seasonSlug).eq('store_slug',SLUG).eq('event_type',EVENT_TYPE).maybeSingle();
    if(error||!data){console.error('Event detail load failed:',error);renderError('Could not find this event. It may have been removed or renamed.');return;}
    let seasonData=null;
    try { const result=await supabase.from('seasons').select('name,guide_url,logo_url').eq('slug',seasonSlug).maybeSingle(); seasonData=result.data||null; } catch (seasonError) { console.warn('Season metadata unavailable:',seasonError); }
    render({...data,season_name:seasonData?.name||data.season_name||seasonSlug,season_guide_url:seasonData?.guide_url||'',season_logo_url:seasonData?.logo_url||''});
  }
  app.innerHTML='<div class="page"><div class="loading" role="status">Loading event details…</div></div>';
  init().catch(error=>{console.error(error);renderError('Unable to load event details right now. Please try again shortly.');});
})();
