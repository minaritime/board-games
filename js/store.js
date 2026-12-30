// 하던 판과 마지막 설정을 이 기기에 남긴다.
const key = (id, kind) => `board-games.${id}.${kind}`;

export function load(id, kind) {
  try { return JSON.parse(localStorage.getItem(key(id, kind))); } catch { return null; }
}

export function save(id, kind, value) {
  try {
    if (value === null) localStorage.removeItem(key(id, kind));
    else localStorage.setItem(key(id, kind), JSON.stringify(value));
  } catch { /* 저장 공간을 막아 둔 브라우저에서도 게임은 된다 */ }
}
