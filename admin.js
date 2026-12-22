'use strict';
window.createLabAdmin = ({ $, all, ic, esc, toast, modal, dialog, render, src, base }) => {
  const git = window.labGit;
  const labels = {
    site: '기본 정보',
    research: '연구 분야',
    people: '구성원',
    publications: '연구 성과',
    boards: '게시판',
  };
  const roles = {
    Professor: '교수',
    'Research Professor': '연구교수',
    'Postdoctoral Researcher': '박사후연구원',
    'Ph.D. Candidate': '박사과정',
    'M.S. Student': '석사과정',
    Researcher: '연구원',
    Staff: '행정직원',
    Alumni: '졸업생',
  };
  const boards = { news: '소식 및 공지', gallery: '갤러리', vlog: '브이로그' };
  const pubs = { journals: '학술논문', conferences: '학술대회', patents: '특허 및 저서' };
  const storage = 'lumen-lab-demo:' + location.pathname;
  let user = null,
    draft = null,
    group = 'site',
    dirty = false,
    saving = false,
    uploads = new Map(),
    staged = new Map(),
    lastPublished = '';
  let snapshot = base;
  const demo = () => !!draft && !user;
  const clone = (data) => JSON.parse(JSON.stringify(data));
  const pack = () => JSON.stringify({ format: 'lumen-1', data: draft, images: [...uploads] });
  const owner = () => (user ? esc(user.name) : '체험 모드');
  try {
    const saved = JSON.parse(sessionStorage.getItem(storage));
    if (saved?.format === 'lumen-1') {
      draft = saved.data;
      uploads = new Map(saved.images);
      dirty = true;
    }
  } catch {}
  function saveDraft() {
    dirty = true;
    for (const key of uploads.keys())
      if (![draft.site, ...draft.people, ...draft.research, ...draft.boards].some((x) => x.image === key))
        uploads.delete(key);
    let msg = '초안에 저장했습니다. 미리보기에서 확인할 수 있습니다.';
    if (demo()) {
      try {
        sessionStorage.setItem(storage, pack());
        msg = '체험용 초안을 이 탭에 저장했습니다.';
      } catch {
        msg = '용량을 초과했습니다. 탭을 닫기 전에 초안을 백업하세요.';
      }
    }
    if (dialog.open) dialog.close();
    render(false);
    toast(msg);
  }
  function download() {
    const url = URL.createObjectURL(new Blob([pack()], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'lumen-lab-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  function confirmDialog(title, body, cta, callback) {
    modal(
      `<div class="confirm"><h2>${esc(title)}</h2><p>${esc(body)}</p><div class="actions"><button class="btn outline" data-close>취소</button><button class="btn" id="yes">${esc(cta)}</button></div></div>`,
      title,
    );
    $('#yes').onclick = () => {
      dialog.close();
      callback();
    };
  }
  async function importDraft(file) {
    if (!file) return;
    try {
      if (file.size > 20000000) throw new Error();
      const saved = JSON.parse(await file.text());
      if (saved.format !== 'lumen-1' || !saved.data.site?.name || !Array.isArray(saved.images)) throw new Error();
      for (const k of Object.keys(labels).slice(1)) {
        const rows = saved.data[k];
        if (
          !Array.isArray(rows) ||
          new Set(rows.map((x) => x.id)).size !== rows.length ||
          rows.some(
            (x) => !x.title || !/^[a-z0-9-]+$/.test(x.id) || (k === 'boards' && !/^\d{4}-\d\d-\d\d$/.test(x.date)),
          )
        )
          throw new Error();
      }
      if (
        saved.images.some(
          ([k, v]) =>
            !/^assets\/uploads\/[a-z0-9-]+\.webp$/.test(k) || !/^data:image\/webp;base64,[\w/+]+=*$/.test(v),
        )
      )
        throw new Error();
      confirmDialog(
        '백업을 불러올까요?',
        '현재 편집 중인 초안을 백업 내용으로 바꿉니다. 공개 사이트에는 즉시 반영되지 않습니다.',
        '불러오기',
        () => {
          draft = saved.data;
          uploads = new Map(saved.images);
          saveDraft();
        },
      );
    } catch {
      toast('이 사이트에서 내려받은 20MB 이하 JSON 백업을 선택하세요.');
    }
  }
  function leave() {
    const clear = () => {
      user = null;
      draft = null;
      dirty = false;
      uploads.clear();
      group = 'site';
      lastPublished = '';
      try {
        sessionStorage.removeItem(storage);
      } catch {}
      render(false);
    };
    if (dirty)
      confirmDialog(
        '편집을 종료할까요?',
        '게시하지 않은 초안은 사라집니다. 필요한 경우 취소 후 먼저 백업하세요.',
        '종료하기',
        clear,
      );
    else clear();
  }
  window.addEventListener('beforeunload', (e) => {
    if ((user && dirty) || saving) {
      e.preventDefault();
      e.returnValue = true;
    }
  });
  window.addEventListener('pagehide', () => {
    if (user) {
      user = null;
      draft = null;
      uploads.clear();
      dirty = false;
    }
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) render(false);
  });
  function login(page) {
    page.innerHTML = `<main class="signin" id="main" tabindex="-1"><div class="signBox">
      <a href="#/" class="signBrand"><img src="assets/lumen.svg" width="39" height="39" alt="">${esc(snapshot.site.name)}</a>
      <h1>관리자 로그인</h1>
      ${
        git.safeHost
          ? `<p>${esc(git.repository)} 전용 GitHub 토큰으로 로그인하세요. 토큰은 새로고침하거나 로그아웃하면 사라집니다.</p>
      <form id="login" autocomplete="off"><label>GitHub Fine-grained 토큰<input type="password" name="credential" autocomplete="off" required placeholder="github_pat_…"></label>
      <p role="alert" id="loginError"></p><button class="btn">로그인</button></form>
      <details><summary>처음 로그인하시나요?</summary><p><a class="detailLink" href="${esc(git.tokenUrl)}" target="_blank" rel="noopener">GitHub에서 토큰 만들기</a>를 열고 Only select repositories에서 ${esc(git.repository)}만 선택하세요. Contents 권한을 Read and write로 설정하고 발급한 토큰을 이 화면에서만 사용하세요. 비밀번호나 토큰을 채팅에 공유하지 마세요.</p></details>`
          : `<p>로컬 미리보기입니다. 실제 게시용 로그인은 배포된 GitHub Pages에서 열립니다.</p>`
      }
      <div class="try"><button class="outline btn" id="try">토큰 없이 편집 체험</button>
      <small>체험 내용은 이 탭에서만 보입니다. 백업을 내려받아 나중에 관리자 화면에서 불러올 수 있습니다.</small></div>
      <a class="return" href="#/">홈페이지로 돌아가기</a></div></main>`;
    $('#try').onclick = () => {
      draft = clone(snapshot);
      render(false);
    };
    if (!$('#login')) return;
    $('#login').onsubmit = async (e) => {
      e.preventDefault();
      const form = e.currentTarget,
        field = form.elements.credential;
      const button = form.querySelector('button');
      button.disabled = true;
      $('#try').disabled = true;
      button.textContent = '권한 확인 중…';
      const pending = git.login(field.value.trim());
      field.value = '';
      try {
        const session = await pending;
        if (!form.isConnected) return;
        user = session;
        draft = clone(user.data);
        snapshot = user.data;
        dirty = false;
        render(false);
      } catch (error) {
        if (!form.isConnected) return;
        $('#loginError').textContent = error.message;
        button.disabled = false;
        $('#try').disabled = false;
        button.textContent = '로그인';
      }
    };
  }
  function fields() {
    const both = (key, label, type = 'text', required = false) => [
      [key, label + ' · 기본', type, required],
      [key + 'Ko', label + ' · 한국어', type],
    ];
    const title = both('title', group === 'people' ? '이름' : '제목', 'text', true);
    const body = both('body', '본문', 'textarea');
    const picture = ['image', '이미지', 'image'];
    if (group === 'site')
      return [
        ['name', '연구실 이름', 'text', true],
        ['sample', '예시 사이트 안내 표시', 'checkbox'],
        ...both('tag', '연구실 전체 명칭'),
        ...both('eyebrow', '메인 상단 문구'),
        ...both('headline', '메인 제목', 'textarea', true),
        ...both('intro', '메인 소개', 'textarea'),
        picture,
        ...both('division', '학과 / 소속'),
        ...both('address', '주소', 'textarea'),
        ['map', '지도 검색 주소'],
        ['email', '이메일', 'email'],
        ['phone', '전화번호'],
        ...both('visit', '방문 안내', 'textarea'),
      ];
    if (group === 'people')
      return [
        ...title,
        ['role', '구분', roles, true],
        ['email', '이메일', 'email'],
        ...both('summary', '연구 분야 / 졸업 정보'),
        ...both('body', '약력', 'textarea'),
        picture,
      ];
    if (group === 'research') return [...title, ...both('summary', '연구 요약', 'textarea'), ...body, picture];
    if (group === 'publications')
      return [
        ['category', '종류', pubs, true],
        ['year', '발표 연도', 'number', true],
        ...title,
        ['authors', '저자', 'text', true],
        ['venue', '학술지 / 학회 / 출원 정보', 'text', true],
        [
          'area',
          '관련 분야',
          { '': '선택 안 함', ...Object.fromEntries(draft.research.map((x) => [x.id, x.titleKo || x.title])) },
        ],
        ['url', 'DOI 주소 또는 원문 링크 (https://)', 'url'],
        ...both('body', '초록', 'textarea'),
      ];
    return [
      ['category', '종류', boards, true],
      ['date', '게시 날짜', 'date', true],
      ...title,
      ...body,
      ['url', '관련 링크 또는 영상 주소 (YouTube / MP4 / WebM)'],
      ['pinned', '목록 상단에 고정', 'checkbox'],
      ['popup', '홈 팝업으로 표시 (소식 및 공지 한 건)', 'checkbox'],
      picture,
    ];
  }

  function fieldHtml([key, label, type = 'text', required = false], row) {
    const value = row[key] ?? '',
      attr = `name="${key}" ${required ? 'required' : ''}`;
    const name = esc(label) + (required ? ' *' : '');
    let input = '';
    if (type === 'checkbox')
      return `<label class="tick"><input type="checkbox" ${attr} ${value ? 'checked' : ''}> ${name}</label>`;
    if (type === 'image')
      return `<div class="upload wide"><img id="photo" src="${src(value)}" alt="선택 이미지" ${!value ? 'hidden' : ''}><div><label>${name} 경로 또는 HTTPS 주소<input ${attr} value="${esc(value)}" placeholder="https://"></label>
      <label class="file">사진 선택<input id="file" type="file" accept="image/png,image/jpeg,image/webp"></label><small>JPG, PNG, WebP · 최대 12MB</small></div></div>`;
    if (typeof type === 'object')
      input = `<select ${attr}>${Object.entries(type)
        .map(([k, v]) => `<option value="${esc(k)}" ${k === value ? 'selected' : ''}>${esc(v)}</option>`)
        .join('')}</select>`;
    else if (type === 'textarea')
      input = `<textarea ${attr} rows="${key.startsWith('body') ? 6 : 3}" maxlength="30000">${esc(value)}</textarea>`;
    else
      input = `<input type="${type}" ${attr} value="${esc(value)}" ${type === 'number' ? 'min="1800" max="2200"' : 'maxlength="2500"'}>`;
    return `<label>${name}${input}</label>`;
  }
  async function photo(file) {
    if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 12 * 1024 * 1024)
      throw new Error();
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 1800 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    img.close();
    const encoded = canvas.toDataURL('image/webp', 0.87);
    if (!encoded.startsWith('data:image/webp;')) throw new Error();
    return encoded;
  }
  function edit(index) {
    const site = group === 'site',
      isNew = !site && index < 0;
    const row = site
      ? draft.site
      : isNew
        ? {
            id: crypto.randomUUID(),
            year: String(new Date().getFullYear()),
            date: new Date().toISOString().slice(0, 10),
          }
        : draft[group][index];
    const defs = fields(),
      name = labels[group] + (isNew ? ' 추가' : ' 수정');
    modal(
      `<form id="edit" class="form"><h2>${name}</h2><p>별표는 필수 항목입니다. 한국어란이 비어 있으면 기본 문구가 표시됩니다.</p>
    <div class="formgrid">${defs.map((def) => fieldHtml(def, row)).join('')}</div><p id="editError" role="alert"></p>
    <div class="actions"><button type="button" class="btn outline" data-close>취소</button><button id="save" class="btn">초안 저장</button></div></form>`,
      name,
    );
    const form = $('#edit'),
      error = $('#editError'),
      save = $('#save');
    let chosen = null;
    if ($('#file')) {
      const input = form.elements.image,
        preview = $('#photo');
      input.oninput = () => {
        preview.hidden = true;
      };
      input.onchange = () => {
        preview.src = src(input.value.trim());
        preview.hidden = !input.value.trim();
      };
      $('#file').onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        save.disabled = true;
        error.textContent = '사진 처리 중…';
        try {
          const url = await photo(file),
            path = 'assets/uploads/' + crypto.randomUUID() + '.webp';
          chosen = [path, url];
          input.value = path;
          preview.src = url;
          preview.hidden = false;
          error.textContent = '';
        } catch {
          error.textContent = '12MB 이하 JPG, PNG, WebP 파일을 선택하세요.';
        }
        save.disabled = false;
      };
    }
    form.onsubmit = (e) => {
      e.preventDefault();
      const result = site ? {} : { id: row.id };
      for (const [key, label, type, required] of defs) {
        const el = form.elements.namedItem(key);
        result[key] = type === 'checkbox' ? el.checked : el.value.trim();
        if (required && !result[key]) {
          error.textContent = label + ' 항목을 입력하세요.';
          el.focus();
          return;
        }
      }
      const validUrl = (v) => {
        try {
          return /^https:\/\//i.test(v) && new URL(v).protocol === 'https:';
        } catch {
          return false;
        }
      };
      if (result.url && !validUrl(result.url) && !/^assets\/[\w/-]+\.(mp4|webm)$/.test(result.url)) {
        error.textContent = '링크는 https://로 시작하는 전체 주소를 입력하세요.';
        return;
      }
      if (result.category === 'vlog' && !result.url) {
        error.textContent = '브이로그의 영상 주소가 필요합니다.';
        return;
      }
      if (
        result.image &&
        !validUrl(result.image) &&
        !/^assets\/[\w/-]+\.(?:jpg|jpeg|png|webp)$/i.test(result.image)
      ) {
        error.textContent = '사진을 선택하거나 올바른 이미지 주소를 입력하세요.';
        return;
      }
      if (chosen && chosen[0] === result.image) uploads.set(...chosen);
      if (group === 'boards' && result.popup) {
        if (result.category !== 'news') {
          error.textContent = '홈 팝업은 소식 및 공지에서만 사용할 수 있습니다.';
          return;
        }
        for (const post of draft.boards) post.popup = false;
      }
      if (site) draft.site = result;
      else if (isNew) draft[group].unshift(result);
      else draft[group][index] = result;
      saveDraft();
    };
  }
  function remove(index) {
    const item = draft[group][index];
    confirmDialog(
      '초안에서 삭제할까요?',
      (item.titleKo || item.title) + (group === 'research' ? ' · 연결된 연구 성과는 남아 있습니다.' : ''),
      '삭제',
      () => {
        draft[group].splice(index, 1);
        if (group === 'research') for (const p of draft.publications) if (p.area === item.id) p.area = '';
        saveDraft();
      },
    );
  }
  async function publish() {
    if (!user || saving || !dirty) return;
    saving = true;
    render(false);
    try {
      lastPublished = await user.publish(draft, uploads);
      snapshot = clone(draft);
      dirty = false;
      for (const [k, v] of uploads) staged.set(k, v);
      uploads.clear();
      toast('GitHub에 저장했습니다. Pages 배포가 끝난 후 공개 화면에 반영됩니다.');
    } catch (error) {
      modal(
        `<div class="confirm"><h2>게시를 완료하지 못했습니다</h2><p>${esc(error.message)}</p><button id="rescue" class="btn">초안 백업</button></div>`,
        '게시 오류',
      );
      $('#rescue').onclick = download;
    } finally {
      saving = false;
      if (!dialog.open && location.hash === '#/admin') render(false);
      else if (dialog.open) dialog.addEventListener('close', () => render(false), { once: true });
    }
  }

  function rowHtml(row, i) {
    const meta =
      group === 'people'
        ? roles[row.role]
        : group === 'publications'
          ? pubs[row.category] + ' · ' + row.year
          : group === 'boards'
            ? boards[row.category] + ' · ' + row.date
            : row.title;
    return `<div class="record" data-index="${i}">${row.image ? `<img src="${src(row.image)}" alt="">` : ''}<div><small>${esc(meta)}</small><strong>${esc(row.titleKo || row.title)}</strong></div><div class="rowtools">
    ${['research', 'people'].includes(group) ? `<button aria-label="위로 이동" data-move="-1" ${i === 0 ? 'disabled' : ''}>${ic('prev', 16)}</button><button aria-label="아래로 이동" data-move="1" ${i === draft[group].length - 1 ? 'disabled' : ''}>${ic('next', 16)}</button>` : ''}
    <button data-edit>수정</button><button data-remove>삭제</button></div></div>`;
  }
  function panel(page) {
    if (!draft) return login(page);
    const site = group === 'site';
    const info = site
      ? `<div class="overview"><img src="${src(draft.site.image)}" alt=""><h3>${esc(draft.site.name)}</h3><p>${esc(draft.site.headline)}</p><p>${esc(draft.site.addressKo || draft.site.address)}<br>${esc(draft.site.email)}</p></div>`
      : draft[group].map(rowHtml).join('') || '<p class="empty">등록된 항목이 없습니다.</p>';
    page.innerHTML = `<main id="main" class="workspace" tabindex="-1" ${saving ? 'inert' : ''}><div class="wrap">
      <div class="adminhead"><a href="#/" class="signBrand"><img width="37" height="37" src="assets/lumen.svg" alt="">${esc(draft.site.name)}</a><span>${owner()}</span><button class="return" id="leave">${demo() ? '체험 종료' : '로그아웃'}</button></div>
      <div class="adminhead intro"><h1>홈페이지 관리</h1><a class="btn outline" href="#/">미리보기</a>${demo() ? '' : `<button id="publish" class="btn" ${dirty && !saving ? '' : 'disabled'}>${saving ? '게시 중…' : 'GitHub에 게시'}</button>`}</div>
      <p class="note">${demo() ? '이 탭에서만 편집할 수 있습니다. 종료 전 초안을 백업하면 실제 로그인 후 불러올 수 있습니다.' : dirty ? '미게시 초안이 있습니다. 새로고침 전에 백업하거나 게시하세요.' : lastPublished ? `GitHub에 저장했습니다. <a href="https://github.com/${git.repository}/actions" target="_blank" rel="noopener">배포 상태 확인</a>` : 'GitHub에서 최신 자료를 불러왔습니다. 수정 후 미리보기에서 확인하고 게시하세요.'}</p>
      <div class="adminpanel"><aside>${Object.entries(labels)
        .map(
          ([key, v]) =>
            `<button data-group="${key}" aria-pressed="${key === group}">${v} ${key !== 'site' ? `<small>${draft[key].length}</small>` : ''}</button>`,
        )
        .join('')}</aside>
      <section><div class="adminhead"><h2>${labels[group]}</h2><button class="btn" data-edit>${ic(site ? 'edit' : 'plus', 17)} ${site ? '기본 정보 수정' : '새 항목 추가'}</button></div>${info}</section></div>
      <div class="backup"><button id="backup">초안 백업</button><label class="file">백업 불러오기<input id="restore" type="file" accept=".json,application/json"></label></div>
      </div></main>`;
    $('#leave').onclick = leave;
    $('#backup').onclick = download;
    $('#restore').onchange = (e) => {
      importDraft(e.target.files[0]);
      e.target.value = '';
    };
    if ($('#publish'))
      $('#publish').onclick = () =>
        confirmDialog(
          '변경 사항을 게시할까요?',
          git.repository +
            '의 main 브랜치에 저장됩니다. 글과 사진은 저장소 기록에 남고 배포가 끝나면 누구나 볼 수 있습니다.',
          '게시하기',
          publish,
        );
    $('.adminpanel').onclick = (e) => {
      const b = e.target.closest('button');
      if (!b || saving) return;
      const i = Number(b.closest('[data-index]')?.dataset.index ?? -1);
      if (b.dataset.group) {
        group = b.dataset.group;
        render(false);
      } else if (b.hasAttribute('data-edit')) edit(i);
      else if (b.hasAttribute('data-remove')) remove(i);
      else if (b.dataset.move) {
        const array = draft[group],
          j = i + Number(b.dataset.move);
        [array[i], array[j]] = [array[j], array[i]];
        saveDraft();
      }
    };
  }
  return {
    data: () => draft || snapshot,
    render: panel,
    media: (path) => uploads.get(path) || staged.get(path),
    previewBar: () =>
      draft
        ? `<div class="previewBar">${demo() ? '체험 미리보기 · 이 탭에만 표시됩니다.' : '관리자 미리보기'} <a href="#/admin">편집으로 돌아가기</a></div>`
        : '',
  };
};
