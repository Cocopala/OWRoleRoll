// 测试用：用 BroadcastChannel 模拟 Trystero 的房间接口（同一浏览器内多标签/多上下文）
export function localJoin(_cfg, roomId) {
  const ch = new BroadcastChannel('ow-' + roomId)
  const me = Math.random().toString(36).slice(2)
  const states = {}, users = {}
  const listeners = []
  const emit = () => listeners.forEach((f) => f())
  function mk(key, init, perUser) {
    const st = { v: perUser ? {} : init, ts: 0, hs: [] }
    states[key] = st
    st.fire = () => st.hs.forEach((h) => h(st.v, {}))
    return st
  }
  ch.onmessage = ({ data: m }) => {
    if (m.t === 'set') { const st = states[m.k]; if (!st) return; if (m.u) { st.v = { ...st.v, [m.from]: m.v } } else if (m.ts > st.ts || (m.ts === st.ts && m.from > me)) { st.v = m.v; st.ts = m.ts } st.fire() }
    if (m.t === 'hello') { users[m.from] = 1; for (const [k, st] of Object.entries(states)) { if (st.u) { if (st.v[me] !== undefined) ch.postMessage({ t: 'set', k, u: 1, v: st.v[me], from: me }) } else if (st.ts) ch.postMessage({ t: 'set', k, v: st.v, ts: st.ts, from: me }) } if (!m.reply) ch.postMessage({ t: 'hello', from: me, reply: 1 }); emit() }
  }
  setTimeout(() => ch.postMessage({ t: 'hello', from: me }), 50)
  return {
    makeState(k, init) {
      const st = mk(k, init)
      return { get: () => st.v, onChange: (h) => st.hs.push(h), async set(n) { st.v = typeof n === 'function' ? n(st.v) : n; st.ts = Date.now(); ch.postMessage({ t: 'set', k, v: st.v, ts: st.ts, from: me }); st.fire() } }
    },
    makeUserState(k, init) {
      const st = mk(k, init, true); st.u = 1
      return { getAll: () => st.v, get: (id) => st.v[id || me], onChange: (h) => st.hs.push(h), async set(n) { st.v = { ...st.v, [me]: n }; ch.postMessage({ t: 'set', k, u: 1, v: n, from: me }); st.fire() } }
    },
    getUsers: () => ({ [me]: 1, ...users }),
    onUserJoin: (f) => listeners.push(f),
    onUserLeave: () => {},
  }
}
