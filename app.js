import { joinRoom as p2pJoin } from './vendor/trystero.js'
import { localJoin } from './local-sync.js'
import { ROLES, HEROES, HERO_BY_ID, ULT } from './heroes.js'

const APP_ID = 'cocopala/owroleroll'
const MODES = {
  q5: { label: '5人组排', teams: 1, size: 5, roleLock: true },
  q6: { label: '6人组排', teams: 1, size: 6, roleLock: false },
  c5: { label: '5v5 内战', teams: 2, size: 5, roleLock: false },
  c6: { label: '6v6 内战', teams: 2, size: 6, roleLock: false },
}
const ROLE_CAP = { tank: 1, damage: 2, support: 2 }
const SLOT_COUNT = 12 // 槽位编号 = 队伍*6 + 位置；切模式不丢人
const DEFAULT_CFG = { mode: 'q5', banCount: 2, bans: [], phase: 'pick', voteId: '', host: null }
const DEFAULT_ROOM = 'MAIN'

const $ = (id) => document.getElementById(id)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const mkStore = (s) => ({
  get(k) { try { return s().getItem(k) } catch { return null } },
  set(k, v) { try { s().setItem(k, v) } catch {} },
})
const store = mkStore(() => localStorage)
const ss = mkStore(() => sessionStorage)
const params = new URLSearchParams(location.search)
const isLocal = params.has('local')
const joinRoom = isLocal ? localJoin : p2pJoin // ?local=1 同浏览器多标签模拟多人
const rid = () => Math.random().toString(36).slice(2, 10)
const pickRandom = (arr) => arr[Math.floor(Math.random() * arr.length)]
const shuffle = (arr) => { for (let k = arr.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [arr[k], arr[j]] = [arr[j], arr[k]] } return arr }

// 身份存本机：重新打开网站仍能认回自己的位置（本地测试模式按标签区分）
const idStore = isLocal ? ss : store
let cid = idStore.get('ow.cid')
if (!cid) { cid = rid(); idStore.set('ow.cid', cid) }
let myName = store.get('ow.name') || ''
// 房主凭证存在本机，关掉网页再打开仍是房主
let hostKey = store.get('ow.hostKey')
if (!hostKey) { hostKey = rid() + rid(); store.set('ow.hostKey', hostKey) }
const spectator = false // 围观功能已删（2026-12-11），保留常量免得改动所有判断
let roomCode = ''

let room, cfgState, slotStates, presence, votes, hist, rrState
let kickArm = null, delArm = false, statsNight = ''
// 版本号：每次上线改一下，左下角淡淡显示，方便看出谁还在用旧版
const VERSION = 'v1.1.12'
const joinedAt = Date.now() // 本次进房时间，用来判断同名时谁先来

/* ---------- 首页 ---------- */
function cleanCode(s) { return (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12) }

// 名字长度：最多 15 个英文字符或 8 个中文字符（中文/全角按 15/8 个宽度算）
function fitName(s) {
  let w = 0, out = ''
  for (const ch of String(s || '')) {
    w += /[\u0000-\u024f]/.test(ch) ? 1 : 15 / 8
    if (w > 15 + 1e-9) break
    out += ch
  }
  return out
}
const limitInput = (el) => { el.oninput = () => { const v = fitName(el.value); if (v !== el.value) el.value = v } }

// 首页 = 盖在主界面上的遮罩：主界面一开始就加载好，输入名字后遮罩淡出，不再跳转
function showJoin() {
  roomCode = cleanCode(params.get('r')) || DEFAULT_ROOM
  myName = fitName(myName)
  enter()
  if (store.get('ow.last') === 'play' && myName) return
  $('nameIn').value = myName
  limitInput($('nameIn'))
  $('join').hidden = false
  $('nameIn').focus()
  const go = () => {
    const name = fitName($('nameIn').value.trim())
    if (!name) { toast('先输入游戏 ID 或昵称'); $('nameIn').focus(); return }
    if (!setName(name)) return
    store.set('ow.last', 'play')
    $('join').classList.add('out')
    setTimeout(() => { $('join').hidden = true }, 350)
  }
  $('joinBtn').onclick = go
  $('nameIn').onkeydown = (e) => { if (e.key === 'Enter') go() }
}

// 改名：原地生效，同步到在线名单和自己的位置
function setName(name) {
  name = fitName(name.trim())
  if (!name) return false
  const clash = onlinePeople().some((v) => v.cid !== cid && normName(v.name) === normName(name)) ||
    activeIdx().some((j) => slot(j).cid && slot(j).cid !== cid && normName(slot(j).name) === normName(name))
  if (clash) { toast('这个名字已经有人在用了，换一个'); return false }
  myName = name
  store.set('ow.name', name)
  presence.set({ cid, name, since: joinedAt })
  slotStates.forEach((s) => { const v = s.get(); if (v.cid === cid && v.name !== name) s.set((p) => (p.cid === cid ? { ...p, name } : p)) })
  drawMe()
  render()
  return true
}

function drawMe() {
  $('meTag').innerHTML = `<button class="btn ghost small" id="iJoin" title="点击修改名字"><span>${esc(myName || '未命名')}</span></button>`
  $('iJoin').onclick = editName
}

function editName() {
  const pop = $('namePop')
  if (!pop.hidden) { pop.hidden = true; return }
  const r = $('iJoin').getBoundingClientRect()
  pop.style.top = `${r.bottom + 8}px`
  pop.style.right = `${Math.max(12, innerWidth - r.right)}px`
  const inp = $('nameEdit')
  inp.value = myName
  limitInput(inp)
  pop.hidden = false
  inp.focus(); inp.select()
  const save = () => { if (setName(inp.value)) pop.hidden = true }
  $('nameSave').onclick = save
  inp.onkeydown = (e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') pop.hidden = true }
}
document.addEventListener('pointerdown', (e) => {
  const pop = $('namePop')
  if (pop && !pop.hidden && !pop.contains(e.target) && !e.target.closest('#iJoin')) pop.hidden = true
})

function enter() {
  $('top').hidden = false
  $('recwrap').hidden = false
  $('app').hidden = false
  $('copylink').onclick = async () => {
    const url = `${location.origin}${location.pathname}${roomCode === DEFAULT_ROOM ? '' : `?r=${roomCode}`}`
    try { await navigator.clipboard.writeText(url); toast('链接已复制，发给朋友') } catch { prompt('复制这个链接', url) }
  }

  room = joinRoom({ appId: APP_ID, identity: 'none' }, `room-${roomCode}`)
  cfgState = room.makeState('cfg', DEFAULT_CFG)
  slotStates = Array.from({ length: SLOT_COUNT }, (_, i) => room.makeState(`slot${i}`, {}))
  presence = room.makeUserState('who', { cid, name: myName, since: joinedAt })
  presence.set({ cid, name: myName, since: joinedAt })
  votes = room.makeUserState('vote', { id: '', heroes: [] })
  rrState = room.makeState('rr', {}) // 每人本局的重 roll 次数，按人（cid）记，换位置也带着走
  hist = room.makeState('hist', [], { maxBytes: 65536 }) // Trystero 上限 64KB，约 120 局

  for (const s of [cfgState, presence, votes, rrState, ...slotStates]) s.onChange(render)
  hist.onChange((v) => { archiveMerge(v); render(); if (!$('stats').hidden) drawStats() })
  room.onUserJoin(render)
  room.onUserLeave(render)

  // 如果大家都离开过，房间记录会丢；用本机备份补回
  setTimeout(() => {
    if ((hist.get() || []).length) return
    const local = archive().slice(-120)
    if (local.length) hist.set((p) => ((p || []).length ? p : local))
  }, 6000)

  // 刷新后改了 ID，同步到自己的位置
  if (!spectator) slotStates.forEach((s) => { const v = s.get(); if (v.cid === cid && v.name !== myName) s.set((p) => (p.cid === cid ? { ...p, name: myName } : p)) })

  bindBar()
  drawMe()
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
const mySlotIdx = () => (spectator ? undefined : activeIdx().find((i) => slot(i).cid === cid))
const onlinePeople = () => Object.values(presence.getAll()).filter((v) => v && v.cid)
const onlineCids = () => new Set(onlinePeople().map((v) => v.cid))
// 名字重复：同房间里别人（不同 cid）已经在用这个名字（在线或已入座）
const normName = (n) => String(n || '').trim().toLowerCase()
// 两人同时在线同名时，先进来的保留名字（比 since，再比 cid）
const earlier = (v) => (v.since || 0) < joinedAt || ((v.since || 0) === joinedAt && v.cid < cid)
const nameTaken = () => !spectator && mySlotIdx() === undefined && (onlinePeople().some((v) => v.cid !== cid && !v.spec && normName(v.name) === normName(myName) && earlier(v)) ||
  activeIdx().some((j) => slot(j).cid && slot(j).cid !== cid && normName(slot(j).name) === normName(myName)))
const isBanned = (id) => cfg().bans.includes(id)
const isHost = () => !spectator && cfg().host?.key === hostKey

function blockReason(hero) {
  const m = mode(), mi = mySlotIdx()
  if (mi === undefined) return '先在下方认领一个位置'
  const me = slot(mi)
  if (isBanned(hero.id)) return `${hero.cn} 本局被禁`
  if (m.roleLock) {
    if (!me.role) return '先在你的位置上选职责'
    if (me.role !== hero.role) return `你的职责是${ROLES[me.role].cn}，只能选${ROLES[me.role].cn}英雄`
  }
  const mate = activeIdx().find((i) => i !== mi && teamOf(i) === teamOf(mi) && slot(i).hero === hero.id)
  if (mate !== undefined) return `${slot(mate).name} 已选 ${hero.cn}`
  return ''
}

/* ---------- 随机 ---------- */
function poolFor(i, taken) {
  const s = slot(i)
  return HEROES.filter((h) => (!s.role || h.role === s.role) && !isBanned(h.id) && !taken.has(h.id))
}
const teamTaken = (i) => new Set(activeIdx().filter((j) => j !== i && teamOf(j) === teamOf(i)).map((j) => slot(j).hero).filter(Boolean))

const MAX_REROLL = 2
const rrOf = (c) => (rrState.get() || {})[c] || {}
const rerollsLeft = (c) => MAX_REROLL - (rrOf(c).n || 0)
const outOfRolls = (c) => rrOf(c).rolled && rerollsLeft(c) <= 0
// 本局第一次随机免费，之后每次算一次重 roll（手动换英雄、取消再随机、换位置都算同一个人）
function useRoll(hero, free = false) { rrState.set((p) => { const m = { ...(p || {}) }, r = m[cid] || {}; m[cid] = { rolled: true, n: free ? r.n || 0 : r.rolled ? (r.n || 0) + 1 : 0, hero, free: r.free || free }; return m }) }
// 次数用完后，位置上没英雄（换了位置/被清掉）：能放回上次的英雄就放回；职责变了或被队友占了，就免费补抽一次
const canRestore = (i) => { const last = rrOf(cid).hero; return !!last && poolFor(i, teamTaken(i)).some((h) => h.id === last) }
function rollMe(i) {
  const s = slot(i)
  if (mode().roleLock && !s.role) { toast('先选职责，再随机'); return }
  const out = outOfRolls(cid)
  if (out && s.hero) { toast(`本局已重 roll ${MAX_REROLL} 次，等房主全队随机开新一局`); return }
  if (out && canRestore(i)) {
    const last = rrOf(cid).hero
    slotStates[i].set((p) => (p.cid === cid ? { ...p, hero: last, manual: true } : p))
    toast(`次数已用完，已放回上次的英雄：${HERO_BY_ID[last]?.cn || last}`)
    return
  }
  if (out && rrOf(cid).free) { toast(`本局的免费补抽已经用过了，等房主全队随机开新一局`); return }
  let pool = poolFor(i, teamTaken(i))
  if (pool.length > 1 && s.hero) pool = pool.filter((h) => h.id !== s.hero)
  if (!pool.length) { toast('这个职责没有可随机的英雄了'); return }
  const h = pickRandom(pool)
  // 本局第一次随机免费，之后每次算一次重 roll（取消英雄再随机也算）
  slotStates[i].set((p) => (p.cid === cid ? { ...p, hero: h.id, manual: false } : p))
  useRoll(h.id, out) // 次数用完后的补抽不算次数
  setTimeout(() => toast(`随机到：${h.cn}`), SPIN_MS)
}
function rollAll() {
  if (cfg().phase === 'vote') { toast('先结束 Ban 投票'); return }
  const m = mode(), idx = activeIdx()
  let skipped = 0, done = 0
  const sets = [], rr = {}
  for (let t = 0; t < m.teams; t++) {
    const taken = new Set()
    for (const i of shuffle(idx.filter((i) => teamOf(i) === t && slot(i).cid))) {
      const s = slot(i)
      if (m.roleLock && !s.role) { skipped++; continue }
      const pool = poolFor(i, taken)
      if (!pool.length) { skipped++; continue }
      const h = pickRandom(pool)
      taken.add(h.id)
      done++
      rr[s.cid] = { rolled: true, n: 0, hero: h.id } // 全队随机 = 新一局的第一次，所有人重 roll 次数归零
      sets.push(() => slotStates[i].set((p) => (p.cid === s.cid ? { ...p, hero: h.id, manual: false } : p)))
    }
  }
  if (done) rrState.set(rr)
  shuffle(sets).forEach((f) => f()) // 落下顺序随机
  if (!done && !skipped) toast('还没有人入座')
  else if (skipped) toast(`已随机 ${done} 人，${skipped} 人还没选职责`)
}

/* ---------- 禁选投票 ---------- */
function myVote() {
  const v = votes.get() || {}
  return v.id === cfg().voteId ? v.heroes || [] : []
}
function tally() {
  const id = cfg().voteId, counts = {}
  let voters = 0
  for (const v of Object.values(votes.getAll())) {
    if (!v || v.id !== id || !v.heroes?.length) continue
    voters++
    for (const h of v.heroes) counts[h] = (counts[h] || 0) + 1
  }
  return { counts, voters }
}
function startVote() {
  setCfg({ phase: 'vote', voteId: rid(), bans: [] })
  toast(`Ban 投票开始：每人点 ${cfg().banCount} 个想 Ban 的英雄`)
}
function toggleVote(hero) {
  const c = cfg(), mine = myVote()
  let next
  if (mine.includes(hero.id)) next = mine.filter((h) => h !== hero.id)
  else if (mine.length >= c.banCount) { toast(`每人最多投 ${c.banCount} 个，先点掉一个`); return }
  else next = [...mine, hero.id]
  votes.set({ id: c.voteId, heroes: next })
}
function endVote() {
  const c = cfg(), { counts } = tally()
  // 票数高的先禁，同票随机
  const ranked = shuffle(Object.entries(counts)).sort((a, b) => b[1] - a[1])
  const bans = ranked.slice(0, c.banCount).map(([h]) => h)
  setCfg({ phase: 'pick', bans })
  activeIdx().forEach((i) => { if (bans.includes(slot(i).hero)) slotStates[i].set((p) => (bans.includes(p.hero) ? { ...p, hero: undefined } : p)) })
  toast(bans.length ? `本局 Ban 掉：${bans.map((b) => HERO_BY_ID[b]?.cn || b).join('、')}` : '没人投票，本局不禁')
}

/* ---------- 记录与统计 ---------- */
// 本机永久存档（房间状态只留最近约 120 局），按时间去重合并
const archiveKey = () => `ow.archive.${roomCode}`
function archive() { try { return JSON.parse(store.get(archiveKey()) || '[]') } catch { return [] } }
function archiveMerge(list) {
  if (!Array.isArray(list) || !list.length) return
  const map = new Map(archive().map((r) => [r.t, r]))
  for (const r of list) map.set(r.t, r)
  store.set(archiveKey(), JSON.stringify([...map.values()].sort((a, b) => a.t - b.t)))
}
function allRounds() {
  const map = new Map(archive().map((r) => [r.t, r]))
  for (const r of hist.get() || []) map.set(r.t, r)
  return [...map.values()].sort((a, b) => a.t - b.t)
}
// 早上 6 点前算前一晚
const nightKey = (t) => { const d = new Date(t - 6 * 3600e3); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const nightLabel = (k) => { const [y, m, d] = k.split('-').map(Number); return `${m}月${d}日 周${'日一二三四五六'[new Date(y, m - 1, d).getDay()]}` }

function recordRound() {
  const m = mode(), c = cfg()
  const picks = activeIdx().map((i) => ({ i, s: slot(i) })).filter(({ s }) => s.cid && s.hero)
    .map(({ i, s }) => [s.name, s.hero, teamOf(i)]) // 紧凑存储：[名字, 英雄, 队伍]
  if (!picks.length) { toast('还没人有英雄，先随机'); return }
  const round = { t: Date.now(), m: c.mode, b: c.bans, p: picks }
  hist.set((p) => [...(Array.isArray(p) ? p : []), round].slice(-120))
  toast(`已记录今晚第 ${allRounds().filter((r) => nightKey(r.t) === nightKey(Date.now())).length} 局`)
}

function drawStats() {
  // 展开紧凑格式
  const all = allRounds()
  const body = $('statsBody')
  if (!all.length) { body.innerHTML = '<div class="stats"><p class="empty">还没有记录。每局开打前点“✅ 记录本局”，这里就会按晚统计。</p></div>'; return }
  const nights = {}
  for (const r of all) (nights[nightKey(r.t)] ||= []).push(r)
  const keys = Object.keys(nights).sort().reverse()
  if (!nights[statsNight]) statsNight = keys[0]
  const tabs = `<div class="nights">${keys.map((k) => `<button class="${k === statsNight ? 'on' : ''}" data-night="${k}">${k === nightKey(Date.now()) ? '今晚 · ' : ''}${nightLabel(k)}<small>${nights[k].length} 局</small></button>`).join('')}</div>`
  const rounds = nights[statsNight].map((r) => ({ ...r, p: r.p.map((x) => (Array.isArray(x) ? { n: x[0], h: x[1], t: x[2], r: HERO_BY_ID[x[1]]?.role } : x)) }))
  const fmt = (t) => new Date(t).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
  const players = {}, heroCount = {}
  for (const r of rounds) for (const p of r.p) {
    const pl = (players[p.n] ||= { n: p.n, games: 0, roles: {}, heroes: {} })
    pl.games++
    pl.roles[p.r] = (pl.roles[p.r] || 0) + 1
    pl.heroes[p.h] = (pl.heroes[p.h] || 0) + 1
    heroCount[p.h] = (heroCount[p.h] || 0) + 1
  }
  const hn = (id) => esc(HERO_BY_ID[id]?.cn || id)
  // 统计里英雄只用头像（悬停显示名字），方便对齐
  const hv = (id, cls = '') => { const h = HERO_BY_ID[id]; return h ? `<span class="hv r-${h.role} ${cls}" title="${esc(h.cn)}">${img(h)}</span>` : `<span class="hv ${cls}" title="${esc(id)}"></span>` }
  const topHeroes = Object.entries(heroCount).sort((a, b) => b[1] - a[1])
  const maxH = topHeroes[0]?.[1] || 1
  const plist = Object.values(players).sort((a, b) => b.games - a.games)
  body.innerHTML = `<div class="stats">${tabs}
    <div class="kpis">
      <div class="kpi"><b>${rounds.length}</b><span>局（${fmt(rounds[0].t)} 起）</span></div>
      <div class="kpi"><b>${plist.length}</b><span>位玩家</span></div>
      <div class="kpi"><b>${topHeroes.length}</b><span>个不同英雄</span></div>
      <div class="kpi">${hv(topHeroes[0][0], 'lg')}<span>出场最多（${topHeroes[0][1]} 次）</span></div>
    </div>
    <h3>每个人</h3>
    <table><tr><th>玩家</th><th>局数</th><th>职责</th><th>最常用</th></tr>
    ${plist.map((p) => `<tr><td><b>${esc(p.n)}</b></td><td>${p.games}</td><td>${Object.entries(ROLES).filter(([k]) => p.roles[k]).map(([k, r]) => `<span class="r-${k}" style="color:var(--c);font-weight:700">${r.cn} ${p.roles[k]}</span>`).join(' · ')}</td><td>${Object.entries(p.heroes).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([h, n]) => `<span class="hvn">${hv(h)}<small>×${n}</small></span>`).join('')}</td></tr>`).join('')}
    </table>
    <h3>英雄出场 Top 10</h3>
    <div class="bars">${topHeroes.slice(0, 10).map(([h, n]) => `<div class="barrow hb r-${HERO_BY_ID[h]?.role || 'damage'}">${hv(h)}<i style="width:${(n / maxH) * 100}%"></i><b>${n}</b></div>`).join('')}</div>
    <h3>每局记录</h3>
    <table><tr><th>时间</th><th>模式</th><th>Ban</th><th>阵容</th></tr>
    ${rounds.slice().reverse().map((r) => `<tr><td>${fmt(r.t)}</td><td>${esc(MODES[r.m]?.label || (r.m === 'q4' ? '少于5人组排' : r.m))}</td><td>${(r.b || []).map((b) => hv(b)).join('') || '—'}</td><td><div class="lineup">${r.p.map((p) => `<span class="lu">${hv(p.h)}<span style="color:${MODES[r.m]?.teams === 2 ? (p.t ? 'var(--teamB)' : 'var(--teamA)') : 'inherit'}">${esc(p.n)}</span></span>`).join('')}</div></td></tr>`).join('')}
    </table>
    ${spectator ? '' : `<p style="margin-top:16px"><button class="btn ghost small" id="delNight"><span>${delArm ? '再点一次确认删除' : `删除 ${nightLabel(statsNight)} 的记录`}</span></button></p>`}
  </div>`
  body.querySelector('.nights').onclick = (e) => { const k = e.target.closest('[data-night]')?.dataset.night; if (k) { statsNight = k; delArm = false; drawStats() } }
  const del = $('delNight')
  if (del) del.onclick = () => {
    if (!delArm) { delArm = true; drawStats(); setTimeout(() => { delArm = false; if (!$('stats').hidden) drawStats() }, 3000); return }
    delArm = false
    const k = statsNight
    store.set(archiveKey(), JSON.stringify(archive().filter((r) => nightKey(r.t) !== k)))
    hist.set((p) => (Array.isArray(p) ? p : []).filter((r) => nightKey(r.t) !== k))
    toast(`已删除 ${nightLabel(k)} 的记录`)
    drawStats()
  }
}

/* ---------- 位置操作 ---------- */
function claim(i) {
  if (nameTaken()) { toast(`“${myName}”已经有人在用了，点右上角自己的名字改一个`); return }
  const cur = mySlotIdx()
  slotStates[i].set((p) => (p.cid && p.cid !== cid ? p : { cid, name: myName }))
  if (cur !== undefined && cur !== i) slotStates[cur].set((p) => (p.cid === cid ? {} : p))
}
function leave(i) { slotStates[i].set((p) => (p.cid === cid ? {} : p)) }
function kick(i) {
  if (!isHost()) { toast(cfg().host ? `只有房主 ${cfg().host.name} 能踢人` : '先认领房主，才能踢人'); return }
  if (kickArm !== i) { kickArm = i; render(); setTimeout(() => { if (kickArm === i) { kickArm = null; render() } }, 3000); return }
  kickArm = null
  slotStates[i].set({})
}
// 职责锁定模式下，同队这个职责已经被别人占满
const roleFull = (i, role) => !!role && mode().roleLock && (slot(i).role || '') !== role &&
  activeIdx().filter((j) => j !== i && teamOf(j) === teamOf(i) && slot(j).role === role).length >= ROLE_CAP[role]
function setRole(i, role) {
  if (outOfRolls(cid) && slot(i).hero && role !== (slot(i).role || '')) { toast(`本局已重 roll ${MAX_REROLL} 次，不能再换职责，等房主全队随机`); return }
  if (mode().roleLock && role) {
    const used = activeIdx().filter((j) => j !== i && teamOf(j) === teamOf(i) && slot(j).role === role).length
    if (used >= ROLE_CAP[role]) { toast(`${ROLES[role].cn}位置已满（${ROLE_CAP[role]}个）`); return }
  }
  slotStates[i].set((p) => {
    if (p.cid !== cid) return p
    const keepHero = p.hero && (!role || HERO_BY_ID[p.hero]?.role === role)
    return { ...p, role: role || undefined, hero: keepHero ? p.hero : undefined }
  })
}
function clickHero(hero) {
  if (spectator) return
  if (cfg().phase === 'vote') { toggleVote(hero); return }
  const mi = mySlotIdx()
  if (mi !== undefined && slot(mi).hero === hero.id) {
    if (outOfRolls(cid)) { toast(`本局已重 roll ${MAX_REROLL} 次，不能取消英雄`); return }
    slotStates[mi].set((p) => ({ ...p, hero: undefined })); return
  }
  const why = blockReason(hero)
  if (why) { toast(why); return }
  const s = slot(mi)
  if (outOfRolls(cid)) { toast(`本局已重 roll ${MAX_REROLL} 次，不能再换英雄${s.hero ? '' : '，点“🎲 取回”'}`); return }
  slotStates[mi].set((p) => (p.cid === cid ? { ...p, hero: hero.id, manual: true } : p))
  useRoll(hero.id)
}
function setCfg(patch) { cfgState.set((p) => ({ ...DEFAULT_CFG, ...p, ...patch })) }

function shuffleTeams() {
  if (mode().teams !== 2) return
  const idx = activeIdx()
  const players = shuffle(idx.map(slot).filter((s) => s.cid).map(({ cid, name }) => ({ cid, name })))
  const a = [], b = []
  players.forEach((p, n) => (n % 2 ? b : a).push(p))
  idx.forEach((i) => slotStates[i].set((teamOf(i) === 0 ? a : b)[i % 6] || {}))
  toast(`已随机分队：${a.length} vs ${b.length}`)
}
function resetHeroes() {
  activeIdx().forEach((i) => { if (slot(i).hero || slot(i).role) slotStates[i].set((p) => (p.cid ? { cid: p.cid, name: p.name } : {})) })
  rrState.set({})
  toast('已清空所有人的英雄和职责')
}

// 房间级操作只有房主能做
const hostOnly = (fn, what) => (...a) => {
  if (spectator) { toast('围观中不能操作'); return }
  if (!isHost()) { toast(cfg().host ? `只有房主 ${cfg().host.name} 能${what}` : `先认领房主，才能${what}`); return }
  return fn(...a)
}
function bindBar() {
  $('modes').innerHTML = Object.entries(MODES).map(([k, m]) => `<button class="btn" data-mode="${k}"><span>${m.label}</span></button>`).join('')
  $('modes').onclick = (e) => {
    const k = e.target.closest('[data-mode]')?.dataset.mode
    if (!k || spectator) return
    if (!isHost()) { toast(cfg().host ? `只有房主 ${cfg().host.name} 能改模式` : '先认领房主，才能改模式'); return }
    setCfg({ mode: k })
  }
  $('hostbox').onclick = (e) => {
    const a = e.target.closest('[data-act]')?.dataset.act
    if (a === 'claimHost') cfgState.set((p) => { const c = { ...DEFAULT_CFG, ...p }; return c.host ? c : { ...c, host: { key: hostKey, name: myName } } })
    else if (a === 'releaseHost') cfgState.set((p) => { const c = { ...DEFAULT_CFG, ...p }; return c.host?.key === hostKey ? { ...c, host: null } : c })
  }
  $('banCount').onclick = (e) => { const n = +e.target.closest('[data-n]')?.dataset.n; if (n) hostOnly(() => setCfg({ banCount: n }), '改 Ban 数量')() }
  $('voteBtn').onclick = hostOnly(() => (cfg().phase === 'vote' ? endVote() : startVote()), '开始 Ban')
  $('rollAll').onclick = hostOnly(rollAll, '全队随机')
  $('recordBtn').onclick = hostOnly(recordRound, '记录本局')
  $('shuffle').onclick = hostOnly(shuffleTeams, '随机分队')
  $('resetHeroes').onclick = hostOnly(resetHeroes, '清空英雄')
  $('statsBtn').onclick = () => { $('stats').hidden = false; drawStats() }
  $('statsClose').onclick = () => { $('stats').hidden = true }
  $('stats').onclick = (e) => { if (e.target === $('stats')) $('stats').hidden = true }
  $('heroes').onclick = (e) => { const id = e.target.closest('[data-hero]')?.dataset.hero; if (id) clickHero(HERO_BY_ID[id]) }
  $('banner').onclick = (e) => {
    const a = e.target.closest('[data-act]')?.dataset.act
    if (a === 'endVote') hostOnly(endVote, '结束投票')()
    else if (a === 'cancelVote') hostOnly(() => setCfg({ phase: 'pick' }), '取消投票')()
    else if (a === 'clearBans') hostOnly(() => setCfg({ bans: [] }), '解除 Ban')()
  }
  $('teams').onclick = (e) => {
    const b = e.target.closest('[data-act]'); if (!b || spectator) return
    const i = +b.dataset.i, act = b.dataset.act
    if (act === 'claim') claim(i)
    else if (act === 'leave') leave(i)
    else if (act === 'kick') kick(i)
    else if (act === 'role') setRole(i, b.dataset.role)
    else if (act === 'roll') rollMe(i)
  }
}

/* ---------- 职责图标（自绘） ---------- */
const ICON = {
  tank: '<path d="M12 2 4 5v6c0 5 3.4 9.3 8 11 4.6-1.7 8-6 8-11V5l-8-3z"/>',
  damage: '<rect x="4" y="8" width="4" height="13" rx="1"/><rect x="10" y="3" width="4" height="18" rx="1"/><rect x="16" y="8" width="4" height="13" rx="1"/>',
  support: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
  any: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.5"/><circle cx="8.5" cy="8.5" r="1.8"/><circle cx="15.5" cy="15.5" r="1.8"/><circle cx="12" cy="12" r="1.8"/>',
}
const roleIcon = (rk) => `<svg class="ri" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${ICON[rk || 'any']}</svg>`

/* ---------- 渲染 ---------- */
let timer = 0
function render() { if (!timer) timer = setTimeout(() => { timer = 0; draw() }, 16) }

function draw() {
  const c = cfg(), m = mode(), idx = activeIdx(), online = onlineCids(), mi = mySlotIdx()
  const voting = c.phase === 'vote'
  const n = Math.max(online.size, Object.keys(room.getUsers?.() || {}).length)
  $('net').textContent = n > 1 ? `在线 ${n} 人` : ''
  $('net').hidden = n <= 1
  $('net').classList.toggle('ok', n > 1)
  const tonight = (hist.get() || []).filter((r) => nightKey(r.t) === nightKey(Date.now())).length
  $('statsBtn').firstElementChild.textContent = `📊 统计${tonight ? `（今晚 ${tonight} 局）` : ''}`

  for (const b of $('modes').children) { b.classList.toggle('on', b.dataset.mode === c.mode); b.classList.toggle('locked', !isHost()) }
  // 同一个位置一个按钮：认领 ⇄ 释放；别人是房主时显示房主名
  $('hostbox').innerHTML = c.host
    ? isHost()
      ? '<button class="btn hostbtn on" data-act="releaseHost" title="点击释放房主"><span>👑 释放房主</span></button>'
      : `<button class="btn hostbtn" disabled title="只有房主自己能释放"><span>👑 ${esc(c.host.name)}</span></button>`
    : `<button class="btn primary hostbtn" data-act="claimHost"${spectator ? ' disabled' : ''}><span>👑 认领房主</span></button>`
  for (const b of $('banCount').children) b.classList.toggle('on', +b.dataset.n === c.banCount)
  $('actions').hidden = spectator
  $('voteBtn').firstElementChild.textContent = voting ? '🚫 结束 Ban' : '🚫 Ban'
  $('voteBtn').classList.toggle('on', voting)
  $('shuffle').hidden = m.teams !== 2
  for (const id of ['banCount', 'voteBtn', 'rollAll', 'shuffle', 'resetHeroes']) $(id).classList.toggle('locked', !isHost())
  $('recwrap').classList.toggle('locked', !isHost())
  $('recordBtn').title = isHost() ? '把本局每个人的英雄记进统计' : '只有房主能记录本局'

  // 提示条
  const banner = $('banner')
  let bannerHtml = ''
  if (voting) {
    const { voters } = tally()
    const mine = myVote()
    bannerHtml = `🚫 Ban 投票中：每人点 ${c.banCount} 个想 Ban 的英雄（${spectator ? '围观不能投票' : `你已投 ${mine.length}/${c.banCount}`}），已有 ${voters} 人投票。${spectator ? '' : '<button class="btn primary small" data-act="endVote"><span>结束投票</span></button><button class="btn ghost small" data-act="cancelVote"><span>取消</span></button>'}`
  } else if (c.bans.length) {
    bannerHtml = `🚫 本局 Ban 掉：${c.bans.map((b) => esc(HERO_BY_ID[b]?.cn || b)).join('、')}　随机会自动跳过。${spectator ? '' : '<button class="btn ghost small" data-act="clearBans"><span>解除 Ban</span></button>'}`
  } else if (nameTaken()) bannerHtml = `⚠️ “${esc(myName)}”已经有人在用了，不能重复使用。点右上角自己的名字改一个。`
  else if (!spectator && mi === undefined) bannerHtml = '点任意空位上的“认领”占一个位置。'
  else if (!spectator && m.roleLock && !slot(mi).role) bannerHtml = '进游戏确定职责后，在你的位置上点职责，再点“🎲 随机”。'
  banner.hidden = !bannerHtml
  banner.innerHTML = bannerHtml

  detectSpins(idx)
  // 谁选了哪个英雄 / 票数（滚动中的不剧透）
  const pickedBy = {}
  idx.forEach((i) => { const s = slot(i); if (s.hero && !spinning(i)) (pickedBy[s.hero] ||= []).push({ name: s.name, team: teamOf(i) }) })
  const { counts } = voting ? tally() : { counts: {} }
  const mine = voting ? myVote() : []

  $('heroes').innerHTML = Object.entries(ROLES).map(([rk, r]) => {
    const list = HEROES.filter((h) => h.role === rk)
    return `<div class="rolecol r-${rk}"><h3>${roleIcon(rk)}${r.cn} <small>${r.en} · ${list.length}</small></h3><div class="grid">${list.map((h) => {
      const banned = isBanned(h.id)
      const isMine = mi !== undefined && !spinning(mi) && slot(mi).hero === h.id
      const dim = !voting && !isMine && !banned && mi !== undefined && !!blockReason(h)
      // 固定留一行显示选了这个英雄的人
      const who = `<span class="whos">${(pickedBy[h.id] || []).map((p) => `<span class="who ${m.teams === 2 ? (p.team ? 'b' : 'a') : ''}">${esc(p.name)}</span>`).join('<i>·</i>')}</span>`
      const vc = counts[h.id] ? `<span class="votes">${counts[h.id]}</span>` : ''
      return `<button class="hero r-${rk}${banned ? ' banned' : ''}${isMine ? ' mine' : ''}${dim ? ' dim' : ''}${mine.includes(h.id) ? ' myvote' : ''}" data-hero="${esc(h.id)}" title="${esc(h.cn)} · ${esc(h.en)}">${img(h)}<span class="cn">${esc(h.cn)}</span>${who}${vc}</button>`
    }).join('')}</div></div>`
  }).join('')

  drawTeams()

  const seated = new Set(idx.map((i) => slot(i).cid).filter(Boolean))
  const people = onlinePeople().filter((v) => !seated.has(v.cid))
  const idle = people.filter((v) => v.name && !v.spec).map((v) => esc(v.name))
  $('lobby').innerHTML = idle.length ? `未入座：${idle.join('、')}` : ''
}

// 只替换内容真的变了的位置：节点一旦被移出再放回，CSS 动画就会重播，
// 所以别人上线、选职责等引起的重画不能碰正在播特效的卡片
const seatCache = {}
let teamsSig = ''
function drawTeams() {
  const m = mode(), online = onlineCids()
  const teams = $('teams')
  teams.classList.toggle('two', m.teams === 2)
  const seats = {}
  let html = '', sig = ''
  for (let t = 0; t < m.teams; t++) {
    const title = m.teams === 2 ? (t ? '红队' : '蓝队') : `${m.label}<small>${m.roleLock ? '职责锁定 · 1 重装 / 2 输出 / 2 支援' : '不锁职责'}</small>`
    sig += title + m.size
    html += `<div class="team ${m.teams === 2 ? (t ? 'b' : 'a') : ''}"><h2>${title}</h2><div class="slots">`
    for (let p = 0; p < m.size; p++) { const i = t * 6 + p; seats[i] = slotHtml(i, m, online); html += seats[i] }
    html += '</div></div>'
  }
  if (sig !== teamsSig || !teams.firstChild) {
    teamsSig = sig
    teams.innerHTML = html
    for (const k of Object.keys(seatCache)) delete seatCache[k]
    Object.assign(seatCache, seats)
    return
  }
  for (const [i, h] of Object.entries(seats)) {
    if (seatCache[i] === h) continue
    const el = document.getElementById(`seat-${i}`)
    seatCache[i] = h
    if (!el) continue
    if (!patchSeat(el, h)) el.outerHTML = h
  }
}
// 头像和卡片样式没变时，只换职责/按钮/名字这些部分，头像动画不受影响
function patchSeat(el, h) {
  const tpl = document.createElement('template'); tpl.innerHTML = h
  const nu = tpl.content.firstElementChild
  const os = el.querySelector('.slot'), ns = nu.querySelector('.slot')
  if (!os || !ns || os.className !== ns.className || os.children.length !== ns.children.length) return false
  if (os.firstElementChild.outerHTML !== ns.firstElementChild.outerHTML) return false
  for (let k = os.children.length - 1; k >= 1; k--) if (os.children[k].outerHTML !== ns.children[k].outerHTML) os.children[k].replaceWith(ns.children[k])
  el.querySelector('.seatname').replaceWith(nu.querySelector('.seatname'))
  return true
}

/* ---------- 随机滚动动画：所有人看到的位置都先滚动再停 ---------- */
const SPIN_MS = 1400, SPIN_STEPS = 18
const lastHero = {}, spins = {}
let spinTick = 0
function detectSpins(idx) {
  const now = Date.now()
  for (const i of idx) {
    const s = slot(i)
    if (!s.cid) { delete lastHero[i]; delete spins[i]; continue }
    const cur = s.hero || ''
    if (cur && !s.manual && lastHero[i] !== undefined && lastHero[i] !== cur) { // 手动点选不滚动
      const role = HERO_BY_ID[cur]?.role
      const pool = shuffle(HEROES.filter((h) => h.role === role && h.id !== cur && !isBanned(h.id)))
      // 多张同时随机：一起开始滚，按到达顺序（全队随机时已打乱）依次落下
      const lastEnd = Math.max(0, ...Object.values(spins).filter((x) => !x.landed).map((x) => x.end))
      spins[i] = { start: now, end: Math.max(now + SPIN_MS, lastEnd + LAND_GAP), pool }
    }
    lastHero[i] = cur
  }
  if (Object.keys(spins).length && !spinTick) spinTick = setInterval(tickSpins, 60)
}
const LAND_GAP = 480
const spinning = (i) => spins[i] && Date.now() < spins[i].end
function spinIdx(i) {
  const sp = spins[i], dur = sp.end - sp.start, p = Math.min(1, (Date.now() - sp.start) / dur)
  const total = Math.floor(SPIN_STEPS * (dur / SPIN_MS))
  return { f: Math.floor(total * (1 - Math.pow(1 - p, 3))), total } // 先快后慢
}
function spinFrame(i) { const sp = spins[i]; return sp.pool[spinIdx(i).f % sp.pool.length] }
// 最后几下切换慢，用淡入代替硬切
const spinSoft = (i) => { const { f, total } = spinIdx(i); return f >= total - 2 }
const FLASH_MS = 3900 // 落定特效 + 大招气泡（1.1 秒后弹出，停留约 2.6 秒）
function tickSpins() {
  const now = Date.now()
  let landed = false
  const rolling = []
  for (const i of Object.keys(spins)) {
    const sp = spins[i]
    if (now < sp.end) rolling.push(+i)
    else if (!sp.landed) { sp.landed = true; landed = true }
    else if (now > sp.end + FLASH_MS) { delete spins[i]; landed = true }
  }
  if (!Object.keys(spins).length) { clearInterval(spinTick); spinTick = 0 }
  if (landed) render()
  // 只重画还在滚的位置，不打断刚落定的特效
  else for (const i of rolling) {
    const f = spinIdx(i).f
    if (spins[i].f === f) continue // 画面没换就不重画，淡入动画才不会被打断
    spins[i].f = f
    const el = document.getElementById(`seat-${i}`); if (el) el.outerHTML = seatCache[i] = slotHtml(i, mode(), onlineCids())
  }
}
// 落定特效全在 CSS：慢放大 → 快缩回（动感模糊代替残影）→ 辉光扫过

// 头像（暴雪官方 CDN），加载失败时显示首字
const img = (h, cls = '') => h.img ? `<span class="ph ${cls}"><img src="${h.img}" alt=""${cls ? '' : ' loading="lazy"'} referrerpolicy="no-referrer" onerror="this.remove()"><em>${esc(h.cn.slice(0, 1))}</em></span>` : `<span class="ph ${cls}"><em>${esc(h.cn.slice(0, 1))}</em></span>`

function slotHtml(i, m, online) {
  const s = slot(i)
  const opts = [...(m.roleLock ? [] : [['', { cn: '任意' }]]), ...Object.entries(ROLES)]
  if (!s.cid) { return `<div class="seat" id="seat-${i}"><div class="slot"><div class="pickrow"><div class="ph big">+</div><div class="pick none">空位</div></div><div class="roles idle">${opts.map(([rk]) => `<button disabled tabindex="-1">${roleIcon(rk)}</button>`).join('')}</div><div class="acts">${spectator ? '' : `<button class="btn primary small" data-act="claim" data-i="${i}"><span>认领</span></button>`}</div></div><div class="seatname"></div></div>` }
  const me = s.cid === cid && !spectator
  const spin = spinning(i)
  const h = spin ? spinFrame(i) : s.hero && HERO_BY_ID[s.hero]
  const flash = !spin && spins[i]?.landed
  const pick = h ? `<div class="pickrow r-${h.role}${spin && spinSoft(i) ? ' soft' : ''}">${img(h, 'big')}${flash && ULT[h.id] ? `<div class="ultb"><q>${esc(ULT[h.id])}</q></div>` : ''}<div class="pick" style="color:var(--c)">${esc(h.cn)}<small>${h.cn !== h.en ? esc(h.en) : '&nbsp;'}</small></div></div>` : `<div class="pickrow"><div class="ph big">?</div><div class="pick none">${me ? '点“🎲 随机”或上方英雄' : '未选英雄'}</div></div>`
  const roles = me
    ? `<div class="roles">${opts.map(([rk, r]) => { const full = roleFull(i, rk); return `<button class="${rk ? 'r-' + rk : ''}${(s.role || '') === rk ? ' on' : ''}${full ? ' full' : ''}" data-act="role" data-role="${rk}" data-i="${i}" title="${full ? `${r.cn}已满（${ROLE_CAP[rk]}个），等有人让出` : r.cn}"${full ? ' disabled' : ''}>${roleIcon(rk)}</button>` }).join('')}</div>`
    : s.role ? `<div class="roletag r-${s.role}">${roleIcon(s.role)}${ROLES[s.role].cn}</div>` : `<div class="roletag" style="color:var(--muted)">${m.roleLock ? '职责未定' : `${roleIcon('')}任意`}</div>`
  const acts = spectator ? '' : me
    ? `<button class="btn primary small${outOfRolls(s.cid) && (s.hero || (!canRestore(i) && rrOf(s.cid).free)) ? ' locked' : ''}" data-act="roll" data-i="${i}" title="每局最多重 roll ${MAX_REROLL} 次"><span>🎲 ${outOfRolls(s.cid) && !s.hero ? (canRestore(i) ? '取回' : rrOf(s.cid).free ? '重roll 0' : '补抽') : rrOf(s.cid).rolled ? `重roll ${rerollsLeft(s.cid)}` : '随机'}</span></button><button class="btn ghost small" data-act="leave" data-i="${i}"><span>离开</span></button>`
    : isHost() ? `<button class="btn ghost small" data-act="kick" data-i="${i}"><span>${kickArm === i ? '确认踢出？' : '踢出'}</span></button>` : ''
  // 名字放在框外正下方
  return `<div class="seat" id="seat-${i}"><div class="slot taken${me ? ' me' : ''}${spin ? ' spinning' : ''}${flash ? ' flash' : ''}">${pick}${roles}<div class="acts">${acts}</div></div><div class="seatname${me ? ' me' : ''}"><span class="dot${online.has(s.cid) ? ' on' : ''}"></span><span>${esc(s.name)}${me ? '（我）' : ''}</span></div></div>`
}

let toastT
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.hidden = false
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true }, 2400)
}

$('ver').textContent = VERSION
showJoin()
