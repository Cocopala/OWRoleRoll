import { joinRoom as p2pJoin } from './vendor/trystero.js'
import { localJoin } from './local-sync.js'
import { ROLES, HEROES, HERO_BY_ID } from './heroes.js'

const APP_ID = 'cocopala/owroleroll'
const MODES = {
  q4: { label: '少于5人组排', teams: 1, size: 4, roleLock: true },
  q5: { label: '5人组排', teams: 1, size: 5, roleLock: true },
  q6: { label: '6人组排', teams: 1, size: 6, roleLock: false },
  c5: { label: '5v5 内战', teams: 2, size: 5, roleLock: false },
  c6: { label: '6v6 内战', teams: 2, size: 6, roleLock: false },
}
const ROLE_CAP = { tank: 1, damage: 2, support: 2 }
const SLOT_COUNT = 12 // 槽位编号 = 队伍*6 + 位置；切模式不丢人
const DEFAULT_CFG = { mode: 'q5', banOn: false, bans: [] }

const $ = (id) => document.getElementById(id)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const store = {
  get(k) { try { return localStorage.getItem(k) } catch { return null } },
  set(k, v) { try { localStorage.setItem(k, v) } catch {} },
}

// 每个标签页一个身份（刷新后保留），用来认回自己的位置
const ss = {
  get(k) { try { return sessionStorage.getItem(k) } catch { return null } },
  set(k, v) { try { sessionStorage.setItem(k, v) } catch {} },
}
let cid = ss.get('ow.cid')
if (!cid) { cid = Math.random().toString(36).slice(2, 10); ss.set('ow.cid', cid) }
// ?local=1 只在同一浏览器内多标签同步，用于本地测试
const joinRoom = new URLSearchParams(location.search).has('local') ? localJoin : p2pJoin
let myName = store.get('ow.name') || ''

let room, cfgState, slotStates, presence
let banEditing = false
let kickArm = null

/* ---------- 进入房间 ---------- */
function newCode() {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return Array.from({ length: 5 }, () => a[Math.floor(Math.random() * a.length)]).join('')
}
function cleanCode(s) { return (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12) }

function showJoin() {
  const params = new URLSearchParams(location.search)
  $('roomIn').value = cleanCode(params.get('r'))
  $('nameIn').value = myName
  $('join').hidden = false
  ;($('nameIn').value ? $('roomIn').value ? $('joinBtn') : $('roomIn') : $('nameIn')).focus()
  const go = () => {
    const name = $('nameIn').value.trim()
    if (!name) { toast('先输入你的游戏 ID'); $('nameIn').focus(); return }
    const code = cleanCode($('roomIn').value) || newCode()
    myName = name
    store.set('ow.name', name)
    history.replaceState(null, '', `?r=${code}${new URLSearchParams(location.search).has('local') ? '&local=1' : ''}`)
    $('join').hidden = true
    enter(code)
  }
  $('joinBtn').onclick = go
  for (const el of [$('nameIn'), $('roomIn')]) el.onkeydown = (e) => { if (e.key === 'Enter') go() }
}

function enter(code) {
  $('roominfo').hidden = false
  $('roomcode').textContent = code
  $('app').hidden = false
  $('copylink').onclick = async () => {
    const url = `${location.origin}${location.pathname}?r=${code}`
    try { await navigator.clipboard.writeText(url); toast('链接已复制，发给朋友') } catch { prompt('复制这个链接', url) }
  }

  room = joinRoom({ appId: APP_ID, identity: 'none' }, `room-${code}`)
  cfgState = room.makeState('cfg', DEFAULT_CFG)
  slotStates = Array.from({ length: SLOT_COUNT }, (_, i) => room.makeState(`slot${i}`, {}))
  presence = room.makeUserState('who', { cid, name: myName })
  presence.set({ cid, name: myName })

  cfgState.onChange(render)
  slotStates.forEach((s) => s.onChange(render))
  presence.onChange(render)
  room.onUserJoin(render)
  room.onUserLeave(render)

  // 我的名字变了（刷新后改 ID），同步到自己的位置
  slotStates.forEach((s) => { const v = s.get(); if (v.cid === cid && v.name !== myName) s.set((p) => (p.cid === cid ? { ...p, name: myName } : p)) })

  bindBar()
  render()
}

/* ---------- 读取状态 ---------- */
const cfg = () => ({ ...DEFAULT_CFG, ...cfgState.get() })
const mode = () => MODES[cfg().mode] || MODES.q5
function activeIdx() {
  const m = mode(), out = []
  for (let t = 0; t < m.teams; t++) for (let p = 0; p < m.size; p++) out.push(t * 6 + p)
  return out
}
const teamOf = (i) => Math.floor(i / 6)
const slot = (i) => slotStates[i].get() || {}
function mySlotIdx() { return activeIdx().find((i) => slot(i).cid === cid) }
function onlineCids() {
  const all = presence.getAll()
  return new Set(Object.values(all).map((v) => v && v.cid).filter(Boolean))
}

// 某个英雄对我是否可选，返回不可选原因
function blockReason(hero) {
  const c = cfg(), m = mode(), mi = mySlotIdx()
  if (mi === undefined) return '先在下方认领一个位置'
  const me = slot(mi)
  if (c.banOn && c.bans.includes(hero.id)) return `${hero.cn} 已被禁选`
  if (m.roleLock) {
    if (!me.role) return '先在你的位置上选职责（进游戏确定后再选）'
    if (me.role !== hero.role) return `你的职责是${ROLES[me.role].cn}，只能选${ROLES[me.role].cn}英雄`
  }
  const mate = activeIdx().find((i) => i !== mi && teamOf(i) === teamOf(mi) && slot(i).hero === hero.id)
  if (mate !== undefined) return `${slot(mate).name} 已选 ${hero.cn}`
  return ''
}

// 某位置可随机的英雄池：职责内、未禁、队友没用（exclude 为本轮已分配的）
function poolFor(i, taken) {
  const c = cfg(), s = slot(i)
  return HEROES.filter((h) => (!s.role || h.role === s.role) && !(c.banOn && c.bans.includes(h.id)) && !taken.has(h.id))
}
const pickRandom = (arr) => arr[Math.floor(Math.random() * arr.length)]
const teamTaken = (i) => new Set(activeIdx().filter((j) => j !== i && teamOf(j) === teamOf(i)).map((j) => slot(j).hero).filter(Boolean))

function rollMe(i) {
  const s = slot(i)
  if (mode().roleLock && !s.role) { toast('先选职责，再随机'); return }
  let pool = poolFor(i, teamTaken(i))
  if (pool.length > 1 && s.hero) pool = pool.filter((h) => h.id !== s.hero)
  if (!pool.length) { toast('这个职责没有可随机的英雄了'); return }
  const h = pickRandom(pool)
  slotStates[i].set((p) => (p.cid === cid ? { ...p, hero: h.id } : p))
  toast(`随机到：${h.cn}`)
}
// 全队一起重新随机，同队不重复
function rollAll() {
  const m = mode(), idx = activeIdx()
  let skipped = 0, done = 0
  for (let t = 0; t < m.teams; t++) {
    const seats = idx.filter((i) => teamOf(i) === t && slot(i).cid)
    for (let k = seats.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [seats[k], seats[j]] = [seats[j], seats[k]] }
    const taken = new Set()
    for (const i of seats) {
      const s = slot(i)
      if (m.roleLock && !s.role) { skipped++; continue }
      const pool = poolFor(i, taken)
      if (!pool.length) { skipped++; continue }
      const h = pickRandom(pool)
      taken.add(h.id)
      done++
      slotStates[i].set((p) => (p.cid === s.cid ? { ...p, hero: h.id } : p))
    }
  }
  if (!done && !skipped) toast('还没有人入座')
  else toast(skipped ? `已随机 ${done} 人，${skipped} 人还没选职责` : `已为 ${done} 人随机英雄`)
}

/* ---------- 操作 ---------- */
function claim(i) {
  const cur = mySlotIdx()
  slotStates[i].set((p) => (p.cid && p.cid !== cid ? p : { cid, name: myName }))
  if (cur !== undefined && cur !== i) slotStates[cur].set((p) => (p.cid === cid ? {} : p))
}
function leave(i) { slotStates[i].set((p) => (p.cid === cid ? {} : p)) }
function kick(i) {
  if (kickArm !== i) { kickArm = i; render(); setTimeout(() => { if (kickArm === i) { kickArm = null; render() } }, 3000); return }
  kickArm = null
  slotStates[i].set({})
}
function setRole(i, role) {
  if (!mode().roleLock || !role) { slotStates[i].set((p) => (p.cid !== cid ? p : { ...p, role: role || undefined, hero: role && p.hero && HERO_BY_ID[p.hero]?.role !== role ? undefined : p.hero })); return }
  const used = activeIdx().filter((j) => j !== i && teamOf(j) === teamOf(i) && slot(j).role === role).length
  if (used >= ROLE_CAP[role]) { toast(`${ROLES[role].cn}位置已满（${ROLE_CAP[role]}个）`); return }
  slotStates[i].set((p) => {
    if (p.cid !== cid) return p
    const keepHero = p.hero && HERO_BY_ID[p.hero]?.role === role
    return { ...p, role, hero: keepHero ? p.hero : undefined }
  })
}
function clickHero(hero) {
  const c = cfg()
  if (banEditing) {
    const bans = c.bans.includes(hero.id) ? c.bans.filter((b) => b !== hero.id) : [...c.bans, hero.id]
    cfgState.set((p) => ({ ...DEFAULT_CFG, ...p, bans }))
    return
  }
  const mi = mySlotIdx()
  if (mi !== undefined && slot(mi).hero === hero.id) { slotStates[mi].set((p) => ({ ...p, hero: undefined })); return }
  const why = blockReason(hero)
  if (why) { toast(why); return }
  slotStates[mi].set((p) => (p.cid === cid ? { ...p, hero: hero.id } : p))
}
function setCfg(patch) { cfgState.set((p) => ({ ...DEFAULT_CFG, ...p, ...patch })) }

function shuffleTeams() {
  const m = mode()
  if (m.teams !== 2) return
  const idx = activeIdx()
  const players = idx.map(slot).filter((s) => s.cid).map(({ cid, name }) => ({ cid, name }))
  for (let k = players.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [players[k], players[j]] = [players[j], players[k]] }
  // 交替分到两队，人数尽量平均
  const a = [], b = []
  players.forEach((p, n) => (n % 2 ? b : a).push(p))
  idx.forEach((i) => {
    const t = teamOf(i), pos = i % 6
    slotStates[i].set((t === 0 ? a : b)[pos] || {})
  })
  toast(`已随机分队：${a.length} vs ${b.length}`)
}
function resetHeroes() {
  activeIdx().forEach((i) => { if (slot(i).hero || slot(i).role) slotStates[i].set((p) => (p.cid ? { cid: p.cid, name: p.name } : {})) })
  toast('已清空所有人的英雄和职责')
}

function bindBar() {
  $('modes').innerHTML = Object.entries(MODES).map(([k, m]) => `<button class="btn" data-mode="${k}">${m.label}</button>`).join('')
  $('modes').onclick = (e) => { const k = e.target.closest('[data-mode]')?.dataset.mode; if (k) setCfg({ mode: k }) }
  $('rollAll').onclick = rollAll
  $('banOn').onchange = (e) => { setCfg({ banOn: e.target.checked }); if (!e.target.checked) banEditing = false; render() }
  $('banEdit').onclick = () => { banEditing = !banEditing; render() }
  $('shuffle').onclick = shuffleTeams
  $('resetHeroes').onclick = resetHeroes
  $('heroes').onclick = (e) => { const id = e.target.closest('[data-hero]')?.dataset.hero; if (id) clickHero(HERO_BY_ID[id]) }
  $('teams').onclick = (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return
    const i = +b.dataset.i, act = b.dataset.act
    if (act === 'claim') claim(i)
    else if (act === 'leave') leave(i)
    else if (act === 'kick') kick(i)
    else if (act === 'role') setRole(i, b.dataset.role)
    else if (act === 'roll') rollMe(i)
  }
}

/* ---------- 渲染 ---------- */
let raf = 0
function render() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw() }) }

function draw() {
  const c = cfg(), m = mode(), idx = activeIdx(), online = onlineCids(), mi = mySlotIdx()
  const peers = Object.keys(room.getUsers?.() || {}).length
  const net = $('net')
  net.textContent = online.size > 1 || peers > 1 ? `在线 ${Math.max(online.size, peers)} 人` : '已连接，等朋友加入…'
  net.classList.toggle('ok', online.size > 1 || peers > 1)

  // 顶栏
  for (const b of $('modes').children) b.classList.toggle('on', b.dataset.mode === c.mode)
  $('banOn').checked = !!c.banOn
  $('banEdit').hidden = !c.banOn
  if (!c.banOn) banEditing = false
  $('banEdit').classList.toggle('on', banEditing)
  $('banEdit').textContent = banEditing ? '完成禁选' : '编辑禁选'
  $('shuffle').hidden = m.teams !== 2
  const banner = $('banner')
  if (banEditing) { banner.hidden = false; banner.textContent = '禁选模式：点上方英雄即禁用 / 解禁，所有人同步。完成后点“完成禁选”。' }
  else if (mi === undefined) { banner.hidden = false; banner.textContent = '先在下方点“认领”占一个位置，然后再选英雄。' }
  else if (m.roleLock && !slot(mi).role) { banner.hidden = false; banner.textContent = '进游戏确定职责后，在你的位置上点职责，再点“🎲 随机”。' }
  else banner.hidden = true

  // 谁选了哪个英雄
  const pickedBy = {}
  idx.forEach((i) => { const s = slot(i); if (s.hero) (pickedBy[s.hero] ||= []).push({ name: s.name, team: teamOf(i) }) })

  // 英雄列表
  $('heroes').innerHTML = Object.entries(ROLES).map(([rk, r]) => {
    const list = HEROES.filter((h) => h.role === rk)
    return `<div class="rolecol r-${rk}"><h3><i style="background:var(--c)"></i>${r.cn} <span style="color:var(--muted);font-weight:400">${r.en} · ${list.length}</span></h3><div class="grid">${list.map((h) => {
      const banned = c.banOn && c.bans.includes(h.id)
      const mine = mi !== undefined && slot(mi).hero === h.id
      const dim = !banEditing && !mine && !banned && mi !== undefined && !!blockReason(h)
      const who = (pickedBy[h.id] || []).map((p) => `<span class="who ${m.teams === 2 ? (p.team ? 'b' : 'a') : ''}">${esc(p.name)}</span>`).join('')
      return `<button class="hero r-${rk}${banned ? ' banned' : ''}${mine ? ' mine' : ''}${dim ? ' dim' : ''}" data-hero="${esc(h.id)}" title="${esc(h.en)}"><span class="cn">${esc(h.cn)}</span>${h.cn !== h.en ? `<span class="en">${esc(h.en)}</span>` : ''}${who}</button>`
    }).join('')}</div></div>`
  }).join('')

  // 位置
  const teams = $('teams')
  teams.classList.toggle('two', m.teams === 2)
  let html = ''
  for (let t = 0; t < m.teams; t++) {
    const title = m.teams === 2 ? (t ? '红队' : '蓝队') : `${m.label}${m.roleLock ? ' · 职责锁定（1 重装 / 2 输出 / 2 支援）' : ' · 不锁职责'}`
    html += `<div class="team ${m.teams === 2 ? (t ? 'b' : 'a') : ''}"><h2>${title}</h2><div class="slots">`
    for (let p = 0; p < m.size; p++) html += slotHtml(t * 6 + p, m, online)
    html += '</div></div>'
  }
  teams.innerHTML = html

  // 在线但没入座的人
  const seated = new Set(idx.map((i) => slot(i).cid).filter(Boolean))
  const idle = Object.values(presence.getAll()).filter((v) => v && v.cid && !seated.has(v.cid)).map((v) => esc(v.name))
  $('lobby').innerHTML = idle.length ? `未入座：${idle.join('、')}` : ''
}

const lastHero = {}
function slotHtml(i, m, online) {
  const s = slot(i)
  if (!s.cid) delete lastHero[i]
  if (!s.cid) return `<div class="slot"><div class="pick none">空位</div><div class="acts"><button class="btn primary small" data-act="claim" data-i="${i}">认领</button></div></div>`
  const me = s.cid === cid
  const h = s.hero && HERO_BY_ID[s.hero]
  const pick = h ? `<div class="pick r-${h.role}" style="color:var(--c)">${esc(h.cn)}${h.cn !== h.en ? `<small>${esc(h.en)}</small>` : ''}</div>` : `<div class="pick none">${me ? '点上方英雄选择' : '未选英雄'}</div>`
  let roles = ''
  const opts = [...(m.roleLock ? [] : [['', { cn: '任意' }]]), ...Object.entries(ROLES)]
  if (me) roles = `<div class="roles">${opts.map(([rk, r]) => `<button class="btn${rk ? ' r-' + rk : ''}${(s.role || '') === rk ? ' on' : ''}" data-act="role" data-role="${rk}" data-i="${i}">${r.cn}</button>`).join('')}</div>`
  else roles = s.role ? `<div class="roletag r-${s.role}">${ROLES[s.role].cn}</div>` : `<div class="roletag" style="color:var(--muted)">${m.roleLock ? '职责未定' : '任意职责'}</div>`
  const acts = me
    ? `<button class="btn primary small" data-act="roll" data-i="${i}">🎲 随机</button><button class="btn small ghost" data-act="leave" data-i="${i}">离开</button>`
    : `<button class="btn small ghost" data-act="kick" data-i="${i}">${kickArm === i ? '确认踢出？' : '踢出'}</button>`
  const flash = s.hero && lastHero[i] !== undefined && lastHero[i] !== s.hero
  lastHero[i] = s.hero || ''
  return `<div class="slot taken${me ? ' me' : ''}${flash ? ' flash' : ''}">${pick}<div class="name"><span class="dot${online.has(s.cid) ? ' on' : ''}"></span><span>${esc(s.name)}${me ? '（我）' : ''}</span></div>${roles}<div class="acts">${acts}</div></div>`
}

let toastT
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.hidden = false
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true }, 2200)
}

showJoin()
