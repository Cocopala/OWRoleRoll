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
const DEFAULT_CFG = { mode: 'q5', banCount: 2, bans: [], phase: 'pick', voteId: '' }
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

// 每个标签页一个身份（刷新后保留），用来认回自己的位置
let cid = ss.get('ow.cid')
if (!cid) { cid = rid(); ss.set('ow.cid', cid) }
let myName = store.get('ow.name') || ''
let spectator = false
let roomCode = ''

let room, cfgState, slotStates, presence, votes, hist
let kickArm = null, clearArm = false

/* ---------- 首页 ---------- */
function cleanCode(s) { return (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12) }

function showJoin() {
  $('nameIn').value = myName
  $('join').hidden = false
  $('nameIn').focus()
  const go = (watch) => {
    const name = $('nameIn').value.trim()
    if (!watch && !name) { toast('先输入你的游戏 ID'); $('nameIn').focus(); return }
    spectator = watch
    if (!watch) { myName = name; store.set('ow.name', name) }
    roomCode = cleanCode(params.get('r')) || DEFAULT_ROOM
    $('join').hidden = true
    enter()
  }
  $('joinBtn').onclick = () => go(false)
  $('watchBtn').onclick = () => go(true)
  $('nameIn').onkeydown = (e) => { if (e.key === 'Enter') go(false) }
}

function enter() {
  $('top').hidden = false
  $('app').hidden = false
  $('app').classList.toggle('watching', spectator)
  $('meTag').innerHTML = spectator ? '👀 围观中 <button class="btn ghost small" id="iJoin"><span>我要加入</span></button>' : `玩家：${esc(myName)}`
  if (spectator) $('iJoin').onclick = () => location.reload()
  $('copylink').onclick = async () => {
    const url = `${location.origin}${location.pathname}${roomCode === DEFAULT_ROOM ? '' : `?r=${roomCode}`}`
    try { await navigator.clipboard.writeText(url); toast('链接已复制，发给朋友') } catch { prompt('复制这个链接', url) }
  }

  room = joinRoom({ appId: APP_ID, identity: 'none' }, `room-${roomCode}`)
  cfgState = room.makeState('cfg', DEFAULT_CFG)
  slotStates = Array.from({ length: SLOT_COUNT }, (_, i) => room.makeState(`slot${i}`, {}))
  presence = room.makeUserState('who', { cid, name: myName, spec: spectator })
  presence.set({ cid, name: spectator ? '围观' : myName, spec: spectator })
  votes = room.makeUserState('vote', { id: '', heroes: [] })
  hist = room.makeState('hist', [], { maxBytes: 65536 }) // Trystero 上限 64KB，约 120 局

  for (const s of [cfgState, presence, votes, ...slotStates]) s.onChange(render)
  hist.onChange((v) => { if (Array.isArray(v) && v.length) store.set(`ow.hist.${roomCode}`, JSON.stringify(v)); render(); if (!$('stats').hidden) drawStats() })
  room.onUserJoin(render)
  room.onUserLeave(render)

  // 如果大家都离开过，房间记录会丢；用本机备份补回
  setTimeout(() => {
    if ((hist.get() || []).length) return
    try { const local = JSON.parse(store.get(`ow.hist.${roomCode}`) || '[]'); if (local.length) hist.set((p) => ((p || []).length ? p : local)) } catch {}
  }, 6000)

  // 刷新后改了 ID，同步到自己的位置
  if (!spectator) slotStates.forEach((s) => { const v = s.get(); if (v.cid === cid && v.name !== myName) s.set((p) => (p.cid === cid ? { ...p, name: myName } : p)) })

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
const mySlotIdx = () => (spectator ? undefined : activeIdx().find((i) => slot(i).cid === cid))
const onlinePeople = () => Object.values(presence.getAll()).filter((v) => v && v.cid)
const onlineCids = () => new Set(onlinePeople().map((v) => v.cid))
const isBanned = (id) => cfg().bans.includes(id)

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
function rollAll() {
  if (cfg().phase === 'vote') { toast('先结束禁选投票'); return }
  const m = mode(), idx = activeIdx()
  let skipped = 0, done = 0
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
      slotStates[i].set((p) => (p.cid === s.cid ? { ...p, hero: h.id } : p))
    }
  }
  if (!done && !skipped) toast('还没有人入座')
  else toast(skipped ? `已随机 ${done} 人，${skipped} 人还没选职责` : `已为 ${done} 人随机英雄`)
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
  toast(`禁选投票开始：每人点 ${cfg().banCount} 个想禁的英雄`)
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
  toast(bans.length ? `本局禁用：${bans.map((b) => HERO_BY_ID[b]?.cn || b).join('、')}` : '没人投票，本局不禁')
}

/* ---------- 记录与统计 ---------- */
function recordRound() {
  const m = mode(), c = cfg()
  const picks = activeIdx().map((i) => ({ i, s: slot(i) })).filter(({ s }) => s.cid && s.hero)
    .map(({ i, s }) => [s.name, s.hero, teamOf(i)]) // 紧凑存储：[名字, 英雄, 队伍]
  if (!picks.length) { toast('还没人有英雄，先随机'); return }
  const round = { t: Date.now(), m: c.mode, b: c.bans, p: picks }
  hist.set((p) => [...(Array.isArray(p) ? p : []), round].slice(-120))
  toast(`已记录第 ${(hist.get() || []).length} 局`)
}

function drawStats() {
  // 展开紧凑格式
  const rounds = (hist.get() || []).map((r) => ({ ...r, p: r.p.map((x) => (Array.isArray(x) ? { n: x[0], h: x[1], t: x[2], r: HERO_BY_ID[x[1]]?.role } : x)) }))
  const body = $('statsBody')
  if (!rounds.length) { body.innerHTML = '<div class="stats"><p class="empty">还没有记录。每局开打前点“✅ 记录本局”，这里就会统计。</p></div>'; return }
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
  const topHeroes = Object.entries(heroCount).sort((a, b) => b[1] - a[1])
  const maxH = topHeroes[0]?.[1] || 1
  const plist = Object.values(players).sort((a, b) => b.games - a.games)
  body.innerHTML = `<div class="stats">
    <div class="kpis">
      <div class="kpi"><b>${rounds.length}</b><span>局（${fmt(rounds[0].t)} 起）</span></div>
      <div class="kpi"><b>${plist.length}</b><span>位玩家</span></div>
      <div class="kpi"><b>${topHeroes.length}</b><span>个不同英雄</span></div>
      <div class="kpi"><b>${hn(topHeroes[0][0])}</b><span>出场最多（${topHeroes[0][1]} 次）</span></div>
    </div>
    <h3>每个人</h3>
    <table><tr><th>玩家</th><th>局数</th><th>职责</th><th>最常用</th></tr>
    ${plist.map((p) => `<tr><td><b>${esc(p.n)}</b></td><td>${p.games}</td><td>${Object.entries(ROLES).filter(([k]) => p.roles[k]).map(([k, r]) => `<span class="r-${k}" style="color:var(--c);font-weight:700">${r.cn} ${p.roles[k]}</span>`).join(' · ')}</td><td>${Object.entries(p.heroes).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([h, n]) => `${hn(h)} ×${n}`).join('、')}</td></tr>`).join('')}
    </table>
    <h3>英雄出场 Top 10</h3>
    <div class="bars">${topHeroes.slice(0, 10).map(([h, n]) => `<div class="barrow r-${HERO_BY_ID[h]?.role || 'damage'}"><span>${hn(h)}</span><i style="width:${(n / maxH) * 100}%"></i><b>${n}</b></div>`).join('')}</div>
    <h3>每局记录</h3>
    <table><tr><th>时间</th><th>模式</th><th>禁用</th><th>阵容</th></tr>
    ${rounds.slice().reverse().map((r) => `<tr><td>${fmt(r.t)}</td><td>${esc(MODES[r.m]?.label || r.m)}</td><td>${(r.b || []).map(hn).join('、') || '—'}</td><td>${r.p.map((p) => `<span style="color:${MODES[r.m]?.teams === 2 ? (p.t ? 'var(--teamB)' : 'var(--teamA)') : 'inherit'}">${esc(p.n)}</span>：${hn(p.h)}`).join('；')}</td></tr>`).join('')}
    </table>
    ${spectator ? '' : `<p style="margin-top:16px"><button class="btn ghost small" id="clearHist"><span>${clearArm ? '再点一次确认清空' : '清空记录（开始新的一晚）'}</span></button></p>`}
  </div>`
  const ch = $('clearHist')
  if (ch) ch.onclick = () => {
    if (!clearArm) { clearArm = true; drawStats(); setTimeout(() => { clearArm = false; if (!$('stats').hidden) drawStats() }, 3000); return }
    clearArm = false
    hist.set([])
    store.set(`ow.hist.${roomCode}`, '[]')
    toast('记录已清空')
  }
}

/* ---------- 位置操作 ---------- */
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
  if (mi !== undefined && slot(mi).hero === hero.id) { slotStates[mi].set((p) => ({ ...p, hero: undefined })); return }
  const why = blockReason(hero)
  if (why) { toast(why); return }
  slotStates[mi].set((p) => (p.cid === cid ? { ...p, hero: hero.id } : p))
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
  toast('已清空所有人的英雄和职责')
}

function bindBar() {
  $('modes').innerHTML = Object.entries(MODES).map(([k, m]) => `<button class="btn" data-mode="${k}"><span>${m.label}</span></button>`).join('')
  $('modes').onclick = (e) => { const k = e.target.closest('[data-mode]')?.dataset.mode; if (k && !spectator) setCfg({ mode: k }) }
  $('banCount').onclick = (e) => { const n = +e.target.closest('[data-n]')?.dataset.n; if (n) setCfg({ banCount: n }) }
  $('voteBtn').onclick = () => (cfg().phase === 'vote' ? endVote() : startVote())
  $('rollAll').onclick = rollAll
  $('recordBtn').onclick = recordRound
  $('shuffle').onclick = shuffleTeams
  $('resetHeroes').onclick = resetHeroes
  $('statsBtn').onclick = () => { $('stats').hidden = false; drawStats() }
  $('statsClose').onclick = () => { $('stats').hidden = true }
  $('stats').onclick = (e) => { if (e.target === $('stats')) $('stats').hidden = true }
  $('heroes').onclick = (e) => { const id = e.target.closest('[data-hero]')?.dataset.hero; if (id) clickHero(HERO_BY_ID[id]) }
  $('banner').onclick = (e) => {
    const a = e.target.closest('[data-act]')?.dataset.act
    if (a === 'endVote') endVote()
    else if (a === 'cancelVote') setCfg({ phase: 'pick' })
    else if (a === 'clearBans') setCfg({ bans: [] })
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

/* ---------- 渲染 ---------- */
let timer = 0
function render() { if (!timer) timer = setTimeout(() => { timer = 0; draw() }, 16) }

function draw() {
  const c = cfg(), m = mode(), idx = activeIdx(), online = onlineCids(), mi = mySlotIdx()
  const voting = c.phase === 'vote'
  const n = Math.max(online.size, Object.keys(room.getUsers?.() || {}).length)
  $('net').textContent = n > 1 ? `在线 ${n} 人` : '已连接，等朋友加入…'
  $('net').classList.toggle('ok', n > 1)
  const rounds = (hist.get() || []).length
  $('statsBtn').firstElementChild.textContent = `📊 今晚统计${rounds ? `（${rounds} 局）` : ''}`

  for (const b of $('modes').children) b.classList.toggle('on', b.dataset.mode === c.mode)
  for (const b of $('banCount').children) b.classList.toggle('on', +b.dataset.n === c.banCount)
  $('actions').hidden = spectator
  $('voteBtn').firstElementChild.textContent = voting ? '🗳 结束投票' : '🗳 禁选投票'
  $('voteBtn').classList.toggle('on', voting)
  $('shuffle').hidden = m.teams !== 2

  // 提示条
  const banner = $('banner')
  let bannerHtml = ''
  if (voting) {
    const { voters } = tally()
    const mine = myVote()
    bannerHtml = `🗳 禁选投票中：每人点 ${c.banCount} 个想禁的英雄（${spectator ? '围观不能投票' : `你已投 ${mine.length}/${c.banCount}`}），已有 ${voters} 人投票。${spectator ? '' : '<button class="btn primary small" data-act="endVote"><span>结束投票</span></button><button class="btn ghost small" data-act="cancelVote"><span>取消</span></button>'}`
  } else if (c.bans.length) {
    bannerHtml = `⛔ 本局禁用：${c.bans.map((b) => esc(HERO_BY_ID[b]?.cn || b)).join('、')}　随机会自动跳过。${spectator ? '' : '<button class="btn ghost small" data-act="clearBans"><span>解除禁用</span></button>'}`
  } else if (!spectator && mi === undefined) bannerHtml = '先在下方点“认领”占一个位置。'
  else if (!spectator && m.roleLock && !slot(mi).role) bannerHtml = '进游戏确定职责后，在你的位置上点职责，再点“🎲 随机”。'
  banner.hidden = !bannerHtml
  banner.innerHTML = bannerHtml

  // 谁选了哪个英雄 / 票数
  const pickedBy = {}
  idx.forEach((i) => { const s = slot(i); if (s.hero) (pickedBy[s.hero] ||= []).push({ name: s.name, team: teamOf(i) }) })
  const { counts } = voting ? tally() : { counts: {} }
  const mine = voting ? myVote() : []

  $('heroes').innerHTML = Object.entries(ROLES).map(([rk, r]) => {
    const list = HEROES.filter((h) => h.role === rk)
    return `<div class="rolecol r-${rk}"><h3>${r.cn} <small>${r.en} · ${list.length}</small></h3><div class="grid">${list.map((h) => {
      const banned = isBanned(h.id)
      const isMine = mi !== undefined && slot(mi).hero === h.id
      const dim = !voting && !isMine && !banned && mi !== undefined && !!blockReason(h)
      const who = (pickedBy[h.id] || []).map((p) => `<span class="who ${m.teams === 2 ? (p.team ? 'b' : 'a') : ''}">${esc(p.name)}</span>`).join('')
      const vc = counts[h.id] ? `<span class="votes">${counts[h.id]}</span>` : ''
      return `<button class="hero r-${rk}${banned ? ' banned' : ''}${isMine ? ' mine' : ''}${dim ? ' dim' : ''}${mine.includes(h.id) ? ' myvote' : ''}" data-hero="${esc(h.id)}" title="${esc(h.en)}"><span class="cn">${esc(h.cn)}</span>${h.cn !== h.en ? `<span class="en">${esc(h.en)}</span>` : ''}${who}${vc}</button>`
    }).join('')}</div></div>`
  }).join('')

  const teams = $('teams')
  teams.classList.toggle('two', m.teams === 2)
  let html = ''
  for (let t = 0; t < m.teams; t++) {
    const title = m.teams === 2 ? (t ? '红队' : '蓝队') : `${m.label}<small>${m.roleLock ? '职责锁定 · 1 重装 / 2 输出 / 2 支援' : '不锁职责'}</small>`
    html += `<div class="team ${m.teams === 2 ? (t ? 'b' : 'a') : ''}"><h2>${title}</h2><div class="slots">`
    for (let p = 0; p < m.size; p++) html += slotHtml(t * 6 + p, m, online)
    html += '</div></div>'
  }
  teams.innerHTML = html

  const seated = new Set(idx.map((i) => slot(i).cid).filter(Boolean))
  const people = onlinePeople().filter((v) => !seated.has(v.cid))
  const idle = people.filter((v) => !v.spec).map((v) => esc(v.name))
  const watchers = people.filter((v) => v.spec).length
  $('lobby').innerHTML = [idle.length ? `未入座：${idle.join('、')}` : '', watchers ? `👀 围观 ${watchers} 人` : ''].filter(Boolean).join('　')
}

const lastHero = {}
function slotHtml(i, m, online) {
  const s = slot(i)
  if (!s.cid) { delete lastHero[i]; return `<div class="slot"><div class="pick none">空位</div><div class="acts">${spectator ? '' : `<button class="btn primary small" data-act="claim" data-i="${i}"><span>认领</span></button>`}</div></div>` }
  const me = s.cid === cid && !spectator
  const h = s.hero && HERO_BY_ID[s.hero]
  const pick = h ? `<div class="pick r-${h.role}" style="color:var(--c)">${esc(h.cn)}${h.cn !== h.en ? `<small>${esc(h.en)}</small>` : ''}</div>` : `<div class="pick none">${me ? '点“🎲 随机”或上方英雄' : '未选英雄'}</div>`
  const opts = [...(m.roleLock ? [] : [['', { cn: '任意' }]]), ...Object.entries(ROLES)]
  const roles = me
    ? `<div class="roles">${opts.map(([rk, r]) => `<button class="${rk ? 'r-' + rk : ''}${(s.role || '') === rk ? ' on' : ''}" data-act="role" data-role="${rk}" data-i="${i}">${r.cn}</button>`).join('')}</div>`
    : s.role ? `<div class="roletag r-${s.role}">${ROLES[s.role].cn}</div>` : `<div class="roletag" style="color:var(--muted)">${m.roleLock ? '职责未定' : '任意职责'}</div>`
  const acts = spectator ? '' : me
    ? `<button class="btn primary small" data-act="roll" data-i="${i}"><span>🎲 随机</span></button><button class="btn ghost small" data-act="leave" data-i="${i}"><span>离开</span></button>`
    : `<button class="btn ghost small" data-act="kick" data-i="${i}"><span>${kickArm === i ? '确认踢出？' : '踢出'}</span></button>`
  const flash = s.hero && lastHero[i] !== undefined && lastHero[i] !== s.hero
  lastHero[i] = s.hero || ''
  return `<div class="slot taken${me ? ' me' : ''}${flash ? ' flash' : ''}">${pick}<div class="name"><span class="dot${online.has(s.cid) ? ' on' : ''}"></span><span>${esc(s.name)}${me ? '（我）' : ''}</span></div>${roles}<div class="acts">${acts}</div></div>`
}

let toastT
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.hidden = false
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true }, 2400)
}

showJoin()
