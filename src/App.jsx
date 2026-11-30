import React, { useCallback, useEffect, useRef, useState } from 'react'
import { scaleLinear } from 'd3-scale'

const sgn = (v, d = 1) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d)
const pct = (v, d = 1) => (v * 100).toFixed(d) + '%'
const fmt = (n) => n.toLocaleString('en-US')
const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]] } return b }
const TYP = { 0: 'Free throw', 1: 'Three-pointer', 2: 'Mid-range jumper', 3: 'Layup / dunk / tip' }

function useWidth(initial = 760) {
  const ref = useRef(null)
  const [w, setW] = useState(initial)
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver((e) => setW(Math.max(300, Math.round(e[0].contentRect.width))))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return [ref, w]
}
function useTip() {
  const ref = useRef(null)
  const [tip, setTip] = useState(null)
  const show = (e, html) => {
    const r = ref.current.getBoundingClientRect()
    setTip({ x: Math.min(Math.max(e.clientX - r.left, 120), r.width - 120), y: e.clientY - r.top, html })
  }
  return { ref, show, hide: () => setTip(null), node: tip && <div className="tip" style={{ left: tip.x, top: tip.y }} role="status">{tip.html}</div> }
}

/* ───────────── Answer ───────────── */
function Answer({ H }) {
  const ft = H.ft, fg = H.fg
  return (
    <div className="answer-chips" id="answer">
      <div className="chip ft">
        <div className="chip-label">Free throws</div>
        <div className="chip-num">{sgn(ft.effect)}<span>pts</span></div>
        <div className="chip-verdict">Yes, a little</div>
      </div>
      <div className="chip fg">
        <div className="chip-label">Field goals</div>
        <div className="chip-num">{sgn(fg.effect)}<span>pts</span></div>
        <div className="chip-verdict">No</div>
      </div>
    </div>
  )
}

/* ───────────── Guided walkthrough (drives the dashboard below) ───────────── */
const pct1 = (v) => (v * 100).toFixed(1) + '%'
function storySteps(H, S) {
  const pu = String(S.purdue), f = S.pur_ft, g = S.pur_fg, pl = S.pur_players_fg, all = S.all_players_fg
  const allPct = Math.round(all.better / (all.better + all.worse) * 100)
  return [
    { title: 'All 8.3 million shots', view: {}, focus: 'kpis',
      text: <>After three made free throws in a row, players hit the next one <b>{sgn(H.ft.effect)} points</b> more often than chance explains. For field goals there is no real difference (<b>{sgn(H.fg.effect)}</b>, within chance).</> },
    { title: 'Take Purdue', view: { team: pu, shot: 'FT', k: 3 }, focus: 'raw',
      text: <>Purdue players made <b>{pct1(f.pH)}</b> of free throws after three straight makes but only <b>{pct1(f.pM)}</b> after three straight misses. Even compared with each shooter’s own average, the gap is <b>{sgn(f.raw)} points</b>. It looks like a hot hand.</> },
    { title: 'Most of it is chance', view: { team: pu, shot: 'FT', k: 3 }, focus: 'chanceeffect',
      text: <>Reshuffle Purdue’s games and the same counting already gives <b>{sgn(f.chance)} points</b>. What is left is <b>{sgn(f.effect)}</b>, well inside its ± {f.ci.toFixed(1)} range: it could be noise.</> },
    { title: 'Streak by streak', view: { team: pu, shot: 'FG', k: 3 }, focus: 'streak',
      text: <>For field goals, each column shows how Purdue players shoot after a streak, compared with their usual rate. After makes and after misses they land at about the same level, within a point of normal.</> },
    { title: 'Player by player', view: { team: pu, shot: 'FG', k: 3 }, focus: 'players',
      text: <><b>{pl.better}</b> Purdue players shot better right after a make and <b>{pl.worse}</b> shot worse. Across all teams it is {allPct}% vs. {100 - allPct}%, so one team’s split is mostly luck. Click any dot to see that player’s games.</> },
    { title: 'Your turn', view: {}, focus: null,
      text: <>Pick any team, shot type, game situation or player. Every number below is recomputed from the shots you select.</> },
  ]
}

function Story({ H, S, frameRef }) {
  const steps = storySteps(H, S)
  const [i, setI] = useState(0)
  const [ready, setReady] = useState(false)
  const boxRef = useRef(null)
  useEffect(() => {
    const on = (e) => { if (e.data && e.data.type === 'hh:ready') setReady(true) }
    window.addEventListener('message', on)
    return () => window.removeEventListener('message', on)
  }, [])
  useEffect(() => {
    if (!ready || !frameRef.current) return
    const st = steps[i]
    frameRef.current.contentWindow.postMessage({ type: 'hh:view', state: st.view, focus: st.focus }, '*')
  }, [i, ready]) // eslint-disable-line
  const go = (n) => {
    setI(n)
    // keep the part being explained in view: the top of the dashboard for the number cards, further down for the charts
    const f = steps[n].focus
    const frame = frameRef.current, box = boxRef.current
    if (!frame || !box) return
    const navH = 64, boxH = box.offsetHeight
    const offset = f === 'streak' || f === 'players' ? 150 : 0
    const top = f && offset ? frame.getBoundingClientRect().top + window.scrollY + offset - navH - boxH - 8
      : box.getBoundingClientRect().top + window.scrollY - navH - 8
    window.scrollTo({ top, behavior: 'smooth' })
  }
  const st = steps[i]
  return (
    <div className="story" ref={boxRef} aria-live="polite">
      <div className="story-steps" role="tablist" aria-label="Walkthrough steps">
        {steps.map((x, k) => (
          <button key={k} role="tab" aria-selected={k === i} className={k === i ? 'on' : k < i ? 'seen' : ''} onClick={() => go(k)}>
            <span className="n">{k + 1}</span><span className="t">{x.title}</span>
          </button>
        ))}
      </div>
      <div className="story-body">
        <p className="story-text"><b className="story-title">{st.title}.</b> {st.text}</p>
        <div className="story-nav">
          <button className="textlink" disabled={i === 0} onClick={() => go(i - 1)}>← Back</button>
          {i < steps.length - 1
            ? <button className="btn primary" onClick={() => go(i + 1)}>Next →</button>
            : <button className="textlink" onClick={() => go(0)}>Start the walkthrough again</button>}
        </div>
      </div>
    </div>
  )
}

/* ───────────── 3. Why it fooled people ───────────── */
function Shrink({ H }) {
  const [wref, W] = useWidth()
  const narrow = W < 560
  const rowH = narrow ? 50 : 38, left = narrow ? 34 : 250, right = 64, gap = 52
  const panels = [{ key: 'ft', title: 'Free throws', color: 'var(--series-ft)' }, { key: 'fg', title: 'Field goals', color: 'var(--series-fg)' }]
  const x = scaleLinear().domain([-2, 16]).range([left, W - right])
  const tp = useTip()
  const ph = 3 * rowH + gap
  return (
    <div ref={wref}>
      <div className="chartbox" ref={tp.ref}>
        <svg className="chart" width={W} height={panels.length * ph + 24} viewBox={`0 0 ${W} ${panels.length * ph + 24}`} role="img" aria-label="How the streak gap shrinks after each correction">
          {panels.map((p, pi) => {
            const h = H[p.key]
            const rows = [
              { l: 'Raw: everyone pooled', v: h.pooled, t: `All shots after three makes (${pct(h.pH)}) vs after three misses (${pct(h.pM)}). Good shooters dominate the first group.` },
              { l: 'Vs. each shooter’s own average', v: h.own, t: 'Skill differences removed. The way streaks are counted still tilts this number.' },
              { l: 'Beyond chance (shuffled)', v: h.effect, t: `What is left after subtracting the gap that ${H.shuffles} reshuffled versions of the same games produce (${sgn(h.chance, 2)}). ± ${h.ci.toFixed(2)}.` },
            ]
            return (
              <g key={p.key} transform={`translate(0,${22 + pi * ph})`}>
                <text className="lbl-strong" x={0} y={-6} style={{ fontSize: 15 }}>{p.title}</text>
                {[0, 5, 10, 15].map((t) => <g key={t}><line x1={x(t)} x2={x(t)} y1={4} y2={3 * rowH} stroke={t === 0 ? 'var(--axis)' : 'var(--grid)'} strokeWidth={t === 0 ? 1.5 : 1} /><text className="tick" x={x(t)} y={3 * rowH + 16} textAnchor="middle">{t === 0 ? '0' : '+' + t}</text></g>)}
                {rows.map((r, k) => {
                  const bx = Math.min(x(0), x(r.v)), bw = Math.abs(x(r.v) - x(0))
                  const by = narrow ? 22 : 8, bh = narrow ? 20 : rowH - 16
                  return (
                    <g key={k} transform={`translate(0,${k * rowH})`} onMouseMove={(e) => tp.show(e, <><b>{r.l}</b><br />{sgn(r.v, 2)} points<br />{r.t}</>)} onMouseLeave={tp.hide}>
                      <rect x={0} y={0} width={W} height={rowH} fill="transparent" />
                      <text className={narrow ? 'halo' : ''} x={0} y={narrow ? 15 : rowH / 2 + 4}>{r.l}</text>
                      <rect x={bx} y={by} width={Math.max(bw, 2)} height={bh} rx={4} fill={p.color} opacity={[0.35, 0.65, 1][k]} />
                      <text className="lbl-strong" x={r.v >= 0 ? x(r.v) + 7 : x(r.v) - 7} y={by + bh / 2 + 4} textAnchor={r.v >= 0 ? 'start' : 'end'}>{sgn(r.v)}</text>
                    </g>
                  )
                })}
              </g>
            )
          })}
        </svg>
        {tp.node}
      </div>
    </div>
  )
}

function Why({ H }) {
  return (
    <>
      <h3 className="sub-h">Why the hot hand fooled people for 40 years</h3>
      <div className="timeline">
        <div className="card"><span className="year">1985</span><p>Gilovich, Vallone and Tversky concluded the hot hand is an illusion: streaks look meaningful, but shots behave like coin flips.</p></div>
        <div className="card"><span className="year">2018</span><p>Miller and Sanjurjo showed that counting streaks inside short sequences has a built-in bias. The fix is to compare real games with shuffled versions of themselves.</p></div>
      </div>
      <p>Look at every shot after three makes versus three misses and you see a huge “hot hand”. Compare each shooter with her own average, then with chance, and it nearly disappears.</p>
      <Shrink H={H} />
      <p className="caption">Hover a bar for details. Points = percentage points.</p>
    </>
  )
}

function Coach({ H }) {
  return (
    <>
      <h3 className="sub-h">What this means for a coach</h3>
      <div className="cols3">
        <div className="card"><div className="pill ft">Free throws</div><h3>Trust the routine</h3><p>A make streak at the line is worth about <strong>{sgn(H.ft.effect)} pts</strong>. Real, but far too small to change who goes to the line.</p></div>
        <div className="card"><div className="pill fg">Field goals</div><h3>Don’t feed the streak</h3><p>A shooter on a run is no more likely to hit her next field goal (<strong>{sgn(H.fg.effect)} pts</strong>, ± {H.fg.ci.toFixed(1)}, within chance). Run the best shot, not the hottest player.</p></div>
        <div className="card"><div className="pill fg">Three-pointers</div><h3>A small exception</h3><p>Threes show a measurable streak effect (<strong>{sgn(H.three.effect)} pts</strong>, ± {H.three.ci.toFixed(1)}), but most of it comes from shooters doing worse after three straight misses, not better after makes. Shooters also take more threes after a make streak. Worth a look in scouting, not a reason to force shots.</p></div>
      </div>
      <div className="rule">
        <div className="kicker">Decision rule</div>
        <p>Pick shots and shooters by season-long accuracy and shot quality. A streak tells you what already happened. Across 8.3 million shots it barely predicts what happens next.</p>
      </div>
    </>
  )
}

function Method({ H }) {
  return (
    <>
      <h3 className="sub-h">Method and limits</h3>
      <ul className="method">
        <li><b>Data:</b> 8.3 million NCAA women’s basketball shots, 2006–2026. Streaks count within one player’s game. Putbacks within 6 seconds are excluded.</li>
        <li><b>Comparison:</b> each next shot is measured against the shooter’s own average for that kind of shot (free throw, 2, or 3), so good shooters don’t inflate the result.</li>
        <li><b>Chance:</b> every game’s shots were reshuffled {H.shuffles} times. The hot hand effect is the real gap minus the shuffled gap (Miller–Sanjurjo correction).</li>
        <li><b>Limits:</b> defense and shot difficulty aren’t observed. Views with fewer than 30 shots on either side are not scored, and single teams or players are too small for firm conclusions.</li>
      </ul>
      <p className="caption credit">By Yewon and Shinyoung for Purdue Love Data Week · Data: NCAA women’s basketball play-by-play</p>
    </>
  )
}

/* ───────────── Page shell ───────────── */
export default function App() {
  const [H, setH] = useState(null)
  const [S, setS] = useState(null)
  const frameRef = useRef(null)
  const [err, setErr] = useState(false)
  const readHash = () => { const n = parseInt((window.location.hash || '').replace(/\D/g, ''), 10); return n === 2 ? 1 : 0 }
  const [ch, setCh] = useState(readHash)

  useEffect(() => {
    Promise.all([fetch('./data/dash/headline.json').then((r) => r.json()), fetch('./data/dash/story.json').then((r) => r.json())])
      .then(([a, b]) => { setH(a); setS(b) }).catch(() => setErr(true))
  }, [])

  const CH = [{ t: 'Explore' }, { t: 'What it means' }]
  const go = useCallback((n) => {
    const c = Math.max(0, Math.min(1, n))
    setCh(c)
    window.history.replaceState(null, '', '#' + (c + 1))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])
  useEffect(() => {
    const onHash = () => setCh(readHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  if (err) return <div className="wrap"><p style={{ paddingTop: 80 }}>Could not load the data files.</p></div>
  if (!H) return <div className="wrap"><p style={{ paddingTop: 80 }}>Loading 8.3 million shots…</p></div>

  return (
    <div className="shell">
      <nav className="topnav" aria-label="Sections">
        <div className="topnav-in">
          <button className="brand" onClick={() => go(0)}><img src="./trophy.webp" alt="" />Hot Hand</button>
          <ol className="tabs">
            {CH.map((c, i) => (
              <li key={i}><button aria-current={i === ch ? 'step' : undefined} onClick={() => go(i)}>
                <span className="num">{i + 1}</span><span className="tlabel">{c.t}</span></button></li>
            ))}
          </ol>
        </div>
      </nav>

      {ch === 0 ? (
        <main className="chapter wide" key={ch}>
          <header className="hero">
            <div className="kicker">NCAA women’s basketball · 8.3 million shots · 2006–2026</div>
            <h1>Is the hot hand real?</h1>
            <p className="define"><b>The hot hand</b> is the idea that a player who has just made several shots in a row is more likely to make the next one.</p>
            <Answer H={H} />
            <div className="btn-row">
              <button className="btn primary" onClick={() => document.getElementById('explorer')?.scrollIntoView({ behavior: 'smooth' })}>See how we got there ↓</button>
            </div>
          </header>
          <div className="wide-head" id="explorer">
            <h2 className="explore-h">How to read it, with Purdue</h2>
            <p className="lede-sm">Follow six short steps, then explore any team or player yourself. The conclusions come from all teams; Purdue is just the example.</p>
            <a className="linkbtn" href="./explorer/index.html" target="_blank" rel="noopener">Open full screen ↗</a>
          </div>
          {S && <Story H={H} S={S} frameRef={frameRef} />}
          <iframe ref={frameRef} className="explorer" src="./explorer/index.html" title="Hot Hand Explorer: filter 8.3 million shots by shot type, streak, score, half, team and player" />
        </main>
      ) : (
        <main className="wrap chapter" key={ch}>
          <div className="kicker">What it means</div>
          <h2>Why it fooled us, and what to do about it</h2>
          <Why H={H} />
          <Coach H={H} />
          <Method H={H} />
        </main>
      )}

      {ch === 1 && (
        <footer className="pager wrap">
          <button className="textlink" onClick={() => go(0)}>← Back to Explore</button>
        </footer>
      )}
    </div>
  )
}
