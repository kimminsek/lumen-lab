'use strict';
(() => {
  const $ = (selector) => document.querySelector(selector);
  const all = (selector) => [...document.querySelectorAll(selector)];
  const page = $('#page'),
    dialog = $('#overlay');
  const esc = (v) =>
    String(v ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  const lines = (s) => esc(s).replace(/\n/g, '<br>');
  const external = (v) => {
    try {
      return /^https:\/\//i.test(v) && new URL(v).protocol === 'https:' ? esc(v) : '';
    } catch {
      return '';
    }
  };
  const asset = (v) => (/^assets\/[\w./-]+$/i.test(v) && !v.includes('..') ? esc(v) : external(v));
  const src = (input) => admin.media(input) || asset(input) || 'assets/lattice.webp';
  const email = (v) => (/^[^@\s]+@[^@\s]+$/.test(v) ? `<a href="mailto:${esc(v)}">${esc(v)}</a>` : '');
  const iconPaths = {
    globe: '<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.4" ry="9.5"/><path d="M2.5 12h19"/>',
    menu: '<path d="M1 5.5h22m-22 6.5h22m-22 6.5h22"/>',
    close: '<path d="m5 5 14 14M19 5 5 19"/>',
    plus: '<path d="M4 12h16m-8-8v16"/>',
    prev: '<path d="m15.5 5-7 7 7 7"/>',
    next: '<path d="m8.5 5 7 7-7 7"/>',
    down: '<path d="m5 9 7 7 7-7"/>',
    pause: '<path d="M8 5v14M16 5v14" stroke-width="3.5"/>',
    play: '<path fill="currentColor" d="m7 4 12 8-12 8z"/>',
    search: '<circle cx="10" cy="10" r="7"/><path d="m15.3 15.3 6 6"/>',
    lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 5v2"/>',
    pin: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    mouse: '<rect x="5" y="1" width="14" height="22" rx="7"/><path d="M12 6v4"/>',
    edit: '<path d="M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4"/>',
  };
  const ic = (id, size = 20) =>
    `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${iconPaths[id]}</svg>`;
  let toastTimer;
  function toast(message) {
    const box = $('#toast');
    box.textContent = message;
    box.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (box.hidden = true), 4200);
  }
  function modal(html, label) {
    if (dialog.open) dialog.close();
    dialog.innerHTML = `<button type="button" class="close" aria-label="${t('Close', '닫기')}" data-close>${ic('close', 24)}</button>${html}`;
    dialog.setAttribute('aria-label', label);
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || e.target.closest('[data-close]')) dialog.close();
  });
  dialog.addEventListener('close', () => {
    if (!dialog.open) dialog.replaceChildren();
  });
  let lang = 'en';
  try {
    lang = localStorage.getItem('lumen-lang') === 'ko' ? 'ko' : 'en';
  } catch {}
  const t = (en, ko) => (lang === 'ko' ? ko : en);
  const val = (row, key) => (lang === 'ko' && row[key + 'Ko']) || row[key] || '';
  const title = (row) => esc(val(row, 'title'));
  const role = (r) =>
    t(
      r,
      {
        Professor: '교수',
        'Research Professor': '연구교수',
        'Postdoctoral Researcher': '박사후연구원',
        'Ph.D. Candidate': '박사과정',
        'M.S. Student': '석사과정',
        Researcher: '연구원',
        Staff: '행정직원',
        Alumni: '졸업생',
      }[r] || r,
    );
  const admin = window.createLabAdmin({
    $,
    all,
    ic,
    esc,
    toast,
    modal,
    dialog,
    render,
    src: (v) => src(v),
    base: window.LAB_CONTENT,
  });
  let db,
    site,
    part,
    sub,
    detail,
    nav,
    manualPause = false,
    slide = 0,
    autoTimer,
    filter = '',
    query = '',
    currentPage = 1;
  const sortedPubs = () => [...db.publications].sort((a, b) => b.year - a.year);
  const posts = (type) =>
    db.boards
      .filter((x) => x.category === type)
      .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.date.localeCompare(a.date));
  function navigation() {
    return {
      research: [t('Research', '연구 분야'), db.research.map((x) => [x.id, val(x, 'title')])],
      people: [
        t('People', '구성원'),
        [
          ['professor', t('Professor', '교수')],
          ['members', t('Members', '연구원')],
          ['alumni', t('Alumni', '졸업생')],
        ],
      ],
      publications: [
        t('Publications', '연구 성과'),
        [
          ['journals', t('Journals', '학술논문')],
          ['conferences', t('Conferences', '학술대회')],
          ['patents', t('Patents & Books', '특허 및 저서')],
        ],
      ],
      boards: [
        t('Boards', '게시판'),
        [
          ['news', t('News & Notices', '소식 및 공지')],
          ['gallery', t('Gallery', '갤러리')],
          ['vlog', t('Vlog', '브이로그')],
        ],
      ],
      contacts: [t('Contacts', '연락처'), []],
    };
  }
  const link = (path, label, css = '') => `<a href="#/${esc(path)}" class="${css}">${esc(label)}</a>`;
  function brand() {
    const name = site.name.trim(),
      split = name.lastIndexOf(' ');
    return `<a href="#/" class="brand" aria-label="${esc(name)} · ${t('Home', '홈')}"><img src="assets/lumen.svg" width="46" height="46" alt=""><span>${split < 1 ? esc(name) : esc(name.slice(0, split)) + ' <em>' + esc(name.slice(split + 1)) + '</em>'}</span></a>`;
  }
  function menus(expanded = false) {
    return (
      Object.entries(nav)
        .map(
          ([key, [name, items]]) => `<div class="navitem ${part === key ? 'active' : ''}">
  ${link(key, name)}
  ${items.length ? `<div class="submenu">${items.map(([k, v]) => link(key + '/' + k, v)).join('')}</div>` : ''}</div>`,
        )
        .join('') + (expanded ? link('admin', t('Admin', '관리자'), 'adminLink') : '')
    );
  }
  function header() {
    return `<header><div class="wrap bar">${brand()}<nav aria-label="${t('Main', '주 메뉴')}">${menus()}</nav>
 <div class="tools"><div class="lang"><button id="language" aria-expanded="false" aria-label="${t('Language', '언어 선택')}">${ic('globe', 19)} ${t('EN', 'KO')} ${ic('down', 13)}</button>
 <div id="languages" hidden><button data-lang="en" lang="en">English</button><button data-lang="ko" lang="ko">한국어</button></div></div>
 <button id="menu" aria-label="${t('All menus', '전체 메뉴')}" aria-expanded="false">${ic('menu', 26)}</button></div></div>
 <div id="fullmenu" hidden><div class="wrap">${menus(true)}</div></div></header>`;
  }
  function footer() {
    return `<footer><div class="wrap"><div class="footTop"><div>${brand()}<p>${esc(val(site, 'tag'))}</p></div>
 <div><p>${lines(val(site, 'address'))}</p><p>${email(site.email)} &nbsp; ${esc(site.phone)}</p></div></div>
 <div class="footBottom"><span>© ${new Date().getFullYear()} ${esc(site.name)}${site.sample ? t(' · Demo website with fictional research, people and AI-generated images.', ' · 가상 연구실과 연구 성과, AI 생성 이미지를 사용한 예시 사이트입니다.') : ''}</span>
 <a class="adminLink" href="#/admin">${ic('lock', 16)} ${t('Admin', '관리자')}</a></div></div></footer>`;
  }
  function heading(text, path) {
    return `<div class="sectionTitle"><h2>${esc(text)}<i>.</i></h2>${path ? `<a class="more" href="#/${path}">${t('View all', '전체 보기')}${ic('plus', 19)}</a>` : ''}</div>`;
  }
  function researchCards() {
    return `<div class="researchCards">${db.research
      .map(
        (a) => `<a class="topic" href="#/research/${esc(a.id)}">
  <img src="${src(a.image)}" alt=""><span>${title(a)}</span>${ic('plus', 21)}</a>`,
      )
      .join('')}</div>`;
  }
  const num = (i) => String(i).padStart(2, '0');
  const slides = () => [site, ...db.research.slice(0, 3)];
  function hero() {
    const count = slides().length;
    return `<section class="hero" aria-label="${t('Lab highlights', '연구실 소개')}">
 <div class="backdrop"></div>
 <div class="wrap heroBody"><div id="story"></div>
 <div class="heroBase">${
   count > 1
     ? `<div class="controls">
 <button data-step="-1" aria-label="${t('Previous slide', '이전 슬라이드')}">${ic('prev', 19)}</button>
 <button data-step="1" aria-label="${t('Next slide', '다음 슬라이드')}">${ic('next', 19)}</button>
 <span id="position"></span><div class="track">${slides()
   .map((_, i) => `<button data-to="${i}" aria-label="${t('Slide', '슬라이드')} ${i + 1}"></button>`)
   .join('')}</div><span>${num(count)}</span>
 <button id="motion"></button></div>`
     : '<div></div>'
 }
 <button class="scroll" id="explore">${ic('mouse', 21)} ${t('Scroll to explore', '아래로 스크롤')}</button></div></div></section>`;
  }
  function showSlide(i) {
    clearTimeout(autoTimer);
    if (!$('#story')) return;
    const list = slides();
    slide = (i + list.length) % list.length;
    const a = list[slide],
      home = !slide;
    const bg = $('.backdrop');
    bg.classList.toggle('alternate', !home);
    bg.innerHTML = `<img alt="" fetchpriority="high" src="${src(a.image)}">`;
    $('#story').innerHTML =
      `<div class="reveal"><div class="kicker">${esc(home ? val(site, 'eyebrow') : t('Our research', '연구 분야'))}</div>
 <h1>${lines(val(a, home ? 'headline' : 'title'))}<i>.</i></h1>
 <p>${lines(val(a, home ? 'intro' : 'summary'))}</p>${!home ? link('research/' + a.id, t('Explore this field', '연구 분야 살펴보기'), 'detailLink') : ''}</div>`;
    if (list.length > 1) {
      $('#position').textContent = num(slide + 1);
      all('[data-to]').forEach((b, k) => b.setAttribute('aria-current', k === slide ? 'true' : 'false'));
      schedule();
    }
  }
  function schedule() {
    clearTimeout(autoTimer);
    if (!$('#motion')) return;
    $('#motion').innerHTML = ic(manualPause ? 'play' : 'pause', 15);
    $('#motion').setAttribute(
      'aria-label',
      manualPause ? t('Play slides', '자동 재생') : t('Pause slides', '자동 재생 정지'),
    );
    if (!manualPause && !document.hidden) autoTimer = setTimeout(() => showSlide(slide + 1), 13000);
  }
  document.addEventListener('visibilitychange', schedule);
  function empty() {
    return `<p class="empty">${t('No results found.', '표시할 항목이 없습니다.')}</p>`;
  }
  function newsRows(list) {
    return (
      list
        .map(
          (x) =>
            `<a class="newsRow" href="#/boards/news/${esc(x.id)}"><time>${esc(x.date.replaceAll('-', '.'))}</time><span>${x.pinned ? `<b>${t('Notice', '공지')}</b>` : ''}${title(x)}</span>${ic('plus', 20)}</a>`,
        )
        .join('') || empty()
    );
  }
  function pubRows(list) {
    return (
      list
        .map(
          (x) =>
            `<button class="pub" data-study="${esc(x.id)}"><span class="journal">${esc(x.venue)} <time>· ${esc(x.year)}</time></span><strong>${title(x)}</strong><span>${esc(x.authors)}</span>${ic('plus', 21)}</button>`,
        )
        .join('') || empty()
    );
  }
  function homePage() {
    return (
      hero() +
      `<section class="wrap block" id="areas">${heading(t('Research Areas', '연구 분야'), 'research')}${researchCards()}</section>
 <div class="soft"><section class="wrap block homeNews">${heading(t('News & Notices', '소식 및 공지'), 'boards/news')}<div>${newsRows(posts('news').slice(0, 4))}</div></section></div>
 <section class="wrap block">${heading(t('Latest Publications', '최신 논문'), 'publications/journals')}<div class="pubGrid">${pubRows(
   sortedPubs()
     .filter((x) => x.category === 'journals')
     .slice(0, 3),
 )}</div></section>`
    );
  }

  function research() {
    const a = db.research.find((x) => x.id === sub);
    if (!a)
      return (
        heading(t('Research Areas', '연구 분야')) +
        researchCards() +
        `<div class="summaries">${db.research.map((x) => `<section><h3>${link('research/' + x.id, val(x, 'title'))}</h3><p>${esc(val(x, 'summary'))}</p></section>`).join('')}</div>`
      );
    const related = sortedPubs().filter((p) => p.area === a.id);
    return `<div class="split"><div><h2>${title(a)}</h2><p class="lead">${esc(val(a, 'summary'))}</p><p>${lines(val(a, 'body'))}</p></div>
 <img alt="${title(a)}" src="${src(a.image)}"></div>${related.length ? `<div class="related">${heading(t('Related Publications', '관련 연구 성과'), 'publications')}${pubRows(related)}</div>` : ''}`;
  }
  const peopleList = () =>
    db.people.filter((x) =>
      sub === 'professor'
        ? x.role === 'Professor'
        : sub === 'alumni'
          ? x.role === 'Alumni'
          : !['Professor', 'Alumni'].includes(x.role),
    );
  function bio(x) {
    return `<section class="split bio"><img alt="${title(x)}" src="${src(x.image)}"><div><div class="kicker">${esc(role(x.role))}</div>
 <h2>${title(x)}</h2><p class="lead">${esc(val(x, 'summary'))}</p>
 <p>${lines(val(x, 'body'))}</p>${email(x.email)}</div></section>`;
  }
  function cards(list, isPeople = false) {
    return `<div class="cards ${isPeople ? 'members' : ''}">${list
      .map((x) => {
        const action = isPeople ? `button data-profile="${esc(x.id)}"` : `a href="#/boards/${sub}/${esc(x.id)}"`;
        return `<${action} class="item"><div class="picture"><img alt="" src="${src(x.image)}" loading="lazy">${sub === 'vlog' ? ic('play', 42) : ''}</div>
 <span class="accent">${esc(isPeople ? role(x.role) : x.date)}</span><h3>${title(x)}</h3>
 ${isPeople ? `<p>${esc(val(x, 'summary'))}</p>` : ''}</${isPeople ? 'button' : 'a'}>`;
      })
      .join('')}</div>`;
  }
  function collection() {
    const people = part === 'people',
      pubs = part === 'publications';
    if (people && sub === 'professor') return peopleList().map(bio).join('') || empty();
    const name = nav[part][1].find(([k]) => k === sub)[1];
    const list = people ? peopleList() : pubs ? sortedPubs().filter((x) => x.category === sub) : posts(sub);
    const key = people ? 'role' : pubs ? 'year' : '';
    const options = key ? [...new Set(list.map((x) => x[key]))] : [];
    const filters =
      options.length > 1
        ? `<div class="filters">${['', ...options].map((opt) => `<button data-filter="${esc(opt)}">${opt ? esc(people ? role(opt) : opt) : t('All', '전체')}</button>`).join('')}</div>`
        : '';
    function results() {
      const q = query.trim().toLowerCase();
      const found = list.filter(
        (x) =>
          (!filter || x[key] === filter) &&
          [
            'title',
            'titleKo',
            'authors',
            'venue',
            'body',
            'bodyKo',
            'summary',
            'summaryKo',
            'date',
            'year',
            'role',
          ].some((k) =>
            String(x[k] || '')
              .toLowerCase()
              .includes(q),
          ),
      );
      const size = people ? 12 : pubs ? 5 : sub === 'news' ? 8 : 9,
        pages = Math.ceil(found.length / size);
      const set = found.slice((currentPage - 1) * size, currentPage * size);
      const rows = !found.length
        ? empty()
        : people
          ? cards(set, true)
          : pubs
            ? pubRows(set)
            : sub === 'news'
              ? newsRows(set)
              : cards(set);
      all('[data-filter]').forEach((btn) =>
        btn.setAttribute('aria-pressed', String(btn.dataset.filter === filter)),
      );
      $('#list').innerHTML =
        rows +
        (pages > 1
          ? `<div class="pagination">${Array.from({ length: pages }, (_, i) => `<button data-page="${i + 1}" aria-current="${i + 1 === currentPage}">${i + 1}</button>`).join('')}</div>`
          : '');
    }
    queueMicrotask(() => {
      const search = $('#search');
      if (!search) return;
      search.value = query;
      search.oninput = () => {
        query = search.value;
        currentPage = 1;
        results();
      };
      $('.collection').onclick = (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.hasAttribute('data-filter')) {
          filter = b.dataset.filter;
          currentPage = 1;
          results();
        }
        if (b.dataset.page) {
          currentPage = +b.dataset.page;
          results();
          $('.collection').scrollIntoView({ block: 'start' });
        }
      };
      results();
    });
    return `<div class="collection"><div class="listhead"><h2>${esc(name)}</h2>
 <label class="search">${ic('search')}<input type="search" id="search" aria-label="${t('Search', '검색')}" placeholder="${t('Search', '검색어를 입력하세요')}"></label>
 </div>${filters}<div id="list" aria-live="polite"></div></div>`;
  }
  function youtube(v) {
    try {
      const url = new URL(v);
      const id =
        url.hostname === 'youtu.be'
          ? url.pathname.slice(1)
          : ['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname)
            ? url.searchParams.get('v') || url.pathname.split('/').pop()
            : '';
      return /^[a-zA-Z0-9_-]{11}$/.test(id || '') ? id : '';
    } catch {
      return '';
    }
  }
  function article() {
    const row = posts(sub).find((x) => x.id === detail);
    if (!row) return empty() + link('boards/' + sub, t('Back to list', '목록으로'), 'btn');
    let media = row.image ? `<img alt="" src="${src(row.image)}">` : '';
    const video = youtube(row.url),
      path = asset(row.url);
    let url = external(row.url);
    if (sub === 'vlog' && video) {
      media = `<iframe allowfullscreen title="${title(row)}" src="https://www.youtube-nocookie.com/embed/${video}"></iframe>`;
      url = '';
    } else if (sub === 'vlog' && path && /\.(mp4|webm)(\?|$)/i.test(path)) {
      media = `<video controls playsinline preload="metadata" poster="${src(row.image)}" src="${path}"></video>`;
      url = '';
    }
    return `<article><time>${esc(row.date)}</time><h2>${title(row)}</h2>${media}<p>${lines(val(row, 'body'))}</p>
 ${url ? `<a class="detailLink" href="${url}" target="_blank" rel="noopener">${t('Open link', '관련 링크')}</a>` : ''}
 <div>${link('boards/' + sub, t('Back to list', '목록으로'), 'btn')}</div></article>`;
  }
  function contacts() {
    const q = encodeURIComponent(site.map || site.address);
    return `<div class="split contact"><div><h2>${esc(site.name)}</h2><p class="lead">${esc(val(site, 'division'))}</p>
 <p>${lines(val(site, 'address'))}</p><p>${email(site.email)}<br>${esc(site.phone)}</p>
 <p>${lines(val(site, 'visit'))}</p>
 <a class="btn" href="https://www.google.com/maps/search/?api=1&amp;query=${q}" target="_blank" rel="noopener">${ic('pin')} ${t('Open in Google Maps', 'Google 지도에서 보기')}</a></div>
 <div class="map"><iframe title="${t('Location', '연구실 위치')}" loading="lazy" src="https://www.google.com/maps?q=${q}&amp;hl=${lang}&amp;z=14&amp;output=embed"></iframe>${site.sample ? `<small>${t('Sample location · Yuseong-gu, Daejeon', '예시 위치 · 대전광역시 유성구')}</small>` : ''}</div></div>`;
  }
  function section() {
    const [name, items] = nav[part];
    if (!items.some(([k]) => k === sub)) sub = part === 'research' ? '' : items[0]?.[0] || '';
    const pages = part === 'research' ? [['', t('Overview', '전체')], ...items] : items;
    const body =
      part === 'research'
        ? research()
        : part === 'contacts'
          ? contacts()
          : part === 'boards' && detail
            ? article()
            : collection();
    return `<section class="inner"><div class="wrap"><p>${esc(site.name)}</p><h1>${esc(name)}<i>.</i></h1></div></section>${pages.length ? `<div class="subbar"><div class="wrap">${pages.map(([id, v]) => link(part + (id ? '/' + id : ''), v, id === sub ? 'selected' : '')).join('')}</div></div>` : ''}
 <section class="wrap block content">${site.sample ? `<p class="sample">${t('Sample site · All profiles, posts, and research records are fictional.', '예시 사이트입니다. 모든 인물과 게시물, 연구 성과는 가상입니다.')}</p>` : ''}${body}</section>`;
  }
  const seenNotices = new Set();
  function noticePopup() {
    const post = posts('news').find((x) => x.popup);
    if (!post) return;
    const key = 'notice:' + location.pathname + ':' + post.id + ':' + post.date;
    if (seenNotices.has(key)) return;
    try {
      if (Number(localStorage.getItem(key)) > Date.now()) return;
    } catch {}
    seenNotices.add(key);
    const summary = val(post, 'body');
    modal(
      `<div class="paper"><div class="accent">${t('Notice', '공지')} · ${esc(post.date)}</div><h2>${title(post)}</h2>
 <p>${lines(summary.slice(0, 260))}${summary.length > 260 ? '…' : ''}</p>
 <div class="actions"><button id="muteNotice" data-close>${t('Hide for 24 hours', '24시간 동안 보지 않기')}</button>
 ${link('boards/news/' + post.id, t('Read more', '자세히 보기'), 'btn')}</div></div>`,
      val(post, 'title'),
    );
    $('#muteNotice').onclick = () => {
      try {
        localStorage.setItem(key, String(Date.now() + 86400000));
      } catch {}
    };
  }
  function render(reset = true) {
    clearTimeout(autoTimer);
    if (dialog.open) dialog.close();
    db = admin.data();
    site = db.site;
    nav = navigation();
    if (reset) {
      filter = '';
      query = '';
      currentPage = 1;
      slide = 0;
    }
    [part, sub, detail] = location.hash.replace(/^#\/?/, '').split('/');
    if (!Object.hasOwn(nav, part) && part !== 'admin') part = '';
    document.documentElement.lang = part === 'admin' ? 'ko' : lang;
    document.body.classList.toggle('admin', part === 'admin');
    document.title =
      (part === 'admin' ? '관리자' : part ? nav[part][0] : site.name) +
      ' · ' +
      (part ? site.name : val(site, 'tag'));
    $('#skip').textContent = t('Skip to content', '본문 바로가기');
    if (part === 'admin') {
      admin.render(page);
    } else {
      page.innerHTML =
        admin.previewBar() +
        header() +
        `<main id="main" tabindex="-1">${part ? section() : homePage()}</main>` +
        footer();
      if (!part) {
        manualPause = matchMedia('(prefers-reduced-motion: reduce)').matches;
        showSlide(slide);
        noticePopup();
        let start;
        $('.hero').ontouchstart = (e) => {
          start = e.changedTouches[0].clientX;
        };
        $('.hero').ontouchend = (e) => {
          const delta = e.changedTouches[0].clientX - start;
          if (Math.abs(delta) > 65) {
            manualPause = true;
            showSlide(slide + (delta < 0 ? 1 : -1));
          }
        };
      }
      $('.subbar .selected')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
    if (reset) window.scrollTo(0, 0);
  }
  function toggle(id, show) {
    const menu = id === 'menu' ? '#fullmenu' : '#languages';
    if (!$(menu)) return;
    $(menu).hidden = !show;
    $('#' + id).setAttribute('aria-expanded', String(show));
    if (id === 'menu') $('header').classList.toggle('expanded', show);
  }
  document.addEventListener('click', (event) => {
    const el = event.target.closest('a,button');
    const d = el?.dataset;
    if (!event.target.closest('.lang')) toggle('language', false);
    if (el?.id !== 'menu') toggle('menu', false);
    if (!el) return;
    if (el.id === 'skip') {
      event.preventDefault();
      ($('#main') || $('main'))?.focus();
      return;
    }
    if (el.tagName === 'A' && el.hash === location.hash && el.origin === location.origin) window.scrollTo(0, 0);
    if (el.id === 'language') toggle('language', $('#languages').hidden);
    if (el.id === 'menu') toggle('menu', $('#fullmenu').hidden);
    if (d.lang) {
      lang = d.lang;
      try {
        localStorage.setItem('lumen-lang', lang);
      } catch {}
      render(false);
    }
    if (d.step || d.to) {
      manualPause = true;
      showSlide(d.step ? slide + Number(d.step) : Number(d.to));
    }
    if (el.id === 'motion') {
      manualPause = !manualPause;
      schedule();
    }
    if (el.id === 'explore')
      $('#areas').scrollIntoView({
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
    if (d.profile) {
      const x = db.people.find((i) => i.id === d.profile);
      modal(bio(x), val(x, 'title'));
    }
    if (d.study) {
      const x = db.publications.find((i) => i.id === d.study),
        url = external(x.url);
      modal(
        `<div class="paper"><div class="accent">${esc(x.venue)} · ${esc(x.year)}</div><h2>${title(x)}</h2><p>${esc(x.authors)}</p><p>${lines(val(x, 'body'))}</p>
  ${url ? `<a class="btn" href="${url}" target="_blank" rel="noopener">${t('View publication', '원문 보기')}</a>` : ''}
  ${site.sample ? `<p class="sample">${t('Fictional publication for demonstration.', '가상의 연구 성과입니다.')}</p>` : ''}</div>`,
        val(x, 'title'),
      );
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      toggle('menu', false);
      toggle('language', false);
    }
  });
  window.addEventListener('hashchange', () => render());
  render();
})();
