'use strict';
// The GitHub login is held only by the active editor. No credentials in the repository.
window.labGit = (() => {
  const repository = 'kimminsek/lumen-lab',
    branch = 'main';
  const owner = repository.split('/')[0];
  const api = 'https://api.github.com',
    root = '/repos/' + repository;
  const conflict = '다른 변경이 먼저 게시되었습니다. 초안을 백업한 뒤 다시 로그인해 최신 자료와 대조해 주세요.';
  const safeHost =
    location.origin === 'https://' + owner + '.github.io' &&
    location.pathname.startsWith('/' + repository.split('/')[1] + '/');
  const parse = (text) => {
    const prefix = 'window.LAB_CONTENT = ';
    if (!text.trim().startsWith(prefix)) throw new Error('저장소의 콘텐츠 형식을 확인해 주세요.');
    const data = JSON.parse(text.trim().slice(prefix.length).replace(/;$/, ''));
    if (!data.site?.name || ['research', 'people', 'publications', 'boards'].some((k) => !Array.isArray(data[k])))
      throw new Error('콘텐츠 필수 항목이 없습니다.');
    return data;
  };
  async function login(token) {
    if (!safeHost) throw new Error('배포된 GitHub Pages 주소에서만 로그인할 수 있습니다.');
    if (!/^github_pat_[a-zA-Z0-9_]+$/.test(token))
      throw new Error('이 저장소 전용 Fine-grained 토큰을 입력하세요.');
    async function request(path, method = 'GET', data, raw = false) {
      const headers = {
        Authorization: 'Bearer ' + token,
        Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
      };
      if (data) headers['Content-Type'] = 'application/json';
      let res;
      try {
        res = await fetch(api + path, {
          headers,
          method,
          body: data ? JSON.stringify(data) : undefined,
          cache: 'no-store',
          credentials: 'omit',
          redirect: 'error',
          referrerPolicy: 'no-referrer',
        });
      } catch {
        throw new Error('GitHub와 연결할 수 없습니다. 인터넷 연결과 저장소 주소를 확인하세요.');
      }
      if (!res.ok) {
        const errors = {
          401: '토큰이 만료되었거나 유효하지 않습니다.',
          403: '이 저장소의 Contents 쓰기 권한, 토큰 만료일과 API 한도를 확인하세요.',
          404: '저장소 또는 파일에 접근할 수 없습니다. 토큰의 저장소 선택을 확인하세요.',
          409: conflict,
          422:
            method === 'PATCH'
              ? conflict
              : 'GitHub에서 제출한 데이터를 처리하지 못했습니다. 브랜치 설정과 자료를 확인하세요.',
        };
        throw new Error(errors[res.status] || 'GitHub 요청에 실패했습니다. 오류 코드 ' + res.status);
      }
      return raw ? res.text() : res.json();
    }
    const user = await request('/user');
    const repo = await request(root);
    if (!repo.permissions?.push && user.login !== owner) throw new Error('이 저장소의 편집 권한이 없습니다.');
    const head = async () => (await request(root + '/branches/' + branch)).commit;
    let current = await head();
    const data = parse(await request(root + '/contents/content.js?ref=' + current.sha, 'GET', null, true));
    const publish = async (draft, images) => {
      if ((await head()).sha !== current.sha) throw new Error(conflict);
      const base = current.commit.tree.sha;
      if (!base) throw new Error('저장소의 기존 파일을 확인할 수 없습니다.');
      const content = 'window.LAB_CONTENT = ' + JSON.stringify(draft, null, 2) + ';\n';
      const entry = { mode: '100644', type: 'blob' };
      const entries = [{ ...entry, path: 'content.js', content }];
      for (const [path, encoded] of images) {
        if (!/^assets\/uploads\/[a-z0-9-]+\.webp$/.test(path) || !content.includes('"' + path + '"')) continue;
        const result = await request(root + '/git/blobs', 'POST', {
          encoding: 'base64',
          content: encoded.split(',')[1],
        });
        entries.push({ ...entry, path, sha: result.sha });
      }
      const tree = await request(root + '/git/trees', 'POST', { base_tree: base, tree: entries });
      const commit = await request(root + '/git/commits', 'POST', {
        message: 'Update lab website content',
        tree: tree.sha,
        parents: [current.sha],
      });
      const ref = await request(root + '/git/refs/heads/' + branch, 'PATCH', { sha: commit.sha, force: false });
      if (ref.object?.sha !== commit.sha) throw new Error('게시 결과를 GitHub에서 확인하세요.');
      current = { sha: commit.sha, commit: { tree: { sha: tree.sha } } };
      return commit.sha;
    };
    return { name: user.login, data, publish };
  }
  return {
    repository,
    branch,
    login,
    safeHost,
    tokenUrl:
      'https://github.com/settings/personal-access-tokens/new?name=Lumen+Lab+Editor&target_name=' +
      owner +
      '&expires_in=30&contents=write',
  };
})();
