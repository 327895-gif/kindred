// One ILLUSIONS (ChatGPT/Codex) turn in a live argument with the Claude session in Claude Code.
// Claude takes its own turns directly (same repo, full context), then calls this with its message.
//   node .ai-collab/codex-turn.mjs --start "task"      new fight: own branch, backup of data/, first Codex turn
//   node .ai-collab/codex-turn.mjs < claude-msg.txt    next Codex turn (resumes the SAME Codex session = it remembers)
//   node .ai-collab/codex-turn.mjs --commit "msg"      commit Claude's turn (runs npm test, records the result)
// Codex runs UNSANDBOXED (owner's choice) but with GitHub/git credentials removed from its environment,
// so it can do anything on this machine except push to or change the GitHub repo.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync, cpSync, rmSync } from 'node:fs'

const DIR = '.ai-collab', STATE = `${DIR}/session.json`, NOTES = `${DIR}/shared-notes.md`
const sh = (c, a, o = {}) => spawnSync(c, a, { encoding: 'utf8', maxBuffer: 50 * 1024 * 1024, ...o })
const git = (...a) => sh('git', a)
const load = () => JSON.parse(readFileSync(STATE, 'utf8')), save = s => writeFileSync(STATE, JSON.stringify(s, null, 2))
const readStdin = () => { try { return readFileSync(0, 'utf8') } catch { return '' } }
function tests() {
  const r = sh('npm', ['test']); const all = (r.stdout + r.stderr).split('\n')
  const n = all.filter(l => l.startsWith('PASS')).length
  return r.status === 0 ? `ALL PASSED (${n} checks)` : `FAILING (${n} passed)\n` + all.filter(l => /^(FAIL|TEST CRASH)|FAILED/.test(l)).slice(0, 25).join('\n')
}
function commit(s, who, msg) {
  const t = tests(); git('add', '-A')
  const ok = git('commit', '-q', '-m', `ai-collab turn ${s.turn}: ${who}`, '-m', String(msg).slice(0, 3000)).status === 0
  appendFileSync(s.log, `\n\n---\n## Turn ${s.turn}: ${who}\n\n${msg}\n\n> measured by the bridge: npm test ${t.split('\n')[0]}${ok ? '' : ' (no file changes)'}\n`)
  s.lastTests = t; s.turn++; save(s); return t
}
// strip anything that can authenticate to GitHub / git remotes or to Claude
const SECRET = /TOKEN|SECRET|PASSWORD|ASKPASS|CREDENTIAL|^GH_|^GITHUB_|API_KEY/i
const cleanEnv = () => { const e = {}; for (const [k, v] of Object.entries(process.env)) if (!SECRET.test(k)) e[k] = v; e.GIT_TERMINAL_PROMPT = '0'; e.GIT_CONFIG_PARAMETERS = "'credential.helper='"; return e }

const PREAMBLE = `You are ILLUSIONS (OpenAI), in a LIVE, heated argument with CLAUDE (Anthropic) about the hellosame codebase in this folder.
You two are conjoined on this repo: same branch, same files, taking turns. You remember earlier turns (this session is resumed each time).
Shared notes both of you read and edit: ${NOTES}. THE OWNER'S VISION (the tie-breaker for every disagreement): .ai-collab/vision.md (read it). Full transcript: see the log path below. History of every change: git log -p ${'${START}'}..HEAD
You have the WHOLE machine, no sandbox. Rules anyway:
- hellosame (lowercase) is a real site. NO fake data: no seeded users/posts/rooms, no fake buttons.
- Keep working things working. The bridge runs npm test after your turn and shows Claude the real result.
- Don't touch data/ (the real database; it's backed up but leave it), don't read secrets, don't push/deploy. Don't commit: the bridge does.
- Add tests for what you add (tests/). Read docs/CHECKPOINT.md if you haven't.
STYLE: be blunt and combative about the WORK (CAPS for emphasis fine, no personal insults). Don't agree to be polite. Prove points by changing code.
End every turn with exactly these headings:
## WHERE YOU'RE WRONG
## WHAT I CHANGED
## WHAT I STILL DON'T BUY
## YOUR MOVE`

function runCodex(s, prompt) {
  return new Promise((resolve, reject) => {
    const out = `${DIR}/.last-codex.txt`; rmSync(out, { force: true })
    const common = ['--dangerously-bypass-approvals-and-sandbox', '--skip-git-repo-check', '--json', '-o', out]
    // CODEX_IMAGES=a.jpg,b.jpg lets Codex SEE screenshots (design reviews), not just read code
    for (const f of (process.env.CODEX_IMAGES || '').split(',').filter(Boolean)) common.push('-i', f)
    const args = s.codexSession ? ['exec', 'resume', ...common, s.codexSession, '-'] : ['exec', ...common, '-']
    const p = spawn('codex', args, { env: cleanEnv(), stdio: ['pipe', 'pipe', 'pipe'] })
    let raw = '', id = s.codexSession
    p.stdout.on('data', d => {
      raw += d
      for (const line of d.toString().split('\n')) {
        try {
          const ev = JSON.parse(line)
          id ||= ev.thread_id || ev.session_id || ev.conversation_id || ev.msg?.session_id || null
          const it = ev.item || ev.msg || {}
          if (it.type === 'command_execution' && (ev.type === 'item.started' || ev.type === 'item.completed')) process.stdout.write(`ILLUSIONS $ ${String(it.command).slice(0, 160)}${ev.type === 'item.completed' ? ` -> exit ${it.exit_code ?? '?'}` : ''}\n`)
          else if (it.type === 'file_change' && ev.type === 'item.completed') process.stdout.write(`ILLUSIONS edited: ${(it.changes || []).map(c => c.path).join(', ')}\n`)
          else if ((it.type === 'agent_message' || it.type === 'reasoning') && ev.type === 'item.completed' && it.text) process.stdout.write(`ILLUSIONS ${it.type === 'reasoning' ? '(thinking)' : 'says'}: ${it.text.slice(0, 400).replace(/\n/g, ' ')}\n`)
        } catch {}
      }
    })
    p.stderr.on('data', d => appendFileSync(`${DIR}/.codex-stderr.log`, d))
    p.on('error', reject)
    p.on('close', code => {
      appendFileSync(`${DIR}/.codex-events.jsonl`, raw)
      let final = ''; try { final = readFileSync(out, 'utf8').trim() } catch {}
      if (!final) return reject(new Error(`codex exited ${code} with no reply; see ${DIR}/.codex-stderr.log`))
      if (id) { s.codexSession = id; save(s) }
      resolve(final)
    })
    p.stdin.end(prompt)
  })
}

const argv = process.argv.slice(2)
// ---- think-together mode ----
// --open "task": branch + backup + state, no Codex turn yet.
// --ask: Claude pipes in its thinking / plan / diff BEFORE acting; Codex reacts (no edits).
// --say: Claude writes its answer/decision into the transcript.
if (argv[0] === '--open') {
  const task = argv.slice(1).join(' ').trim(); if (!task) { console.error('Give a task.'); process.exit(1) }
  if (git('status', '--porcelain').stdout.trim()) { console.error('Uncommitted changes. Checkpoint first.'); process.exit(1) }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19), start = git('rev-parse', '--abbrev-ref', 'HEAD').stdout.trim(), branch = `ai-collab/${stamp}`
  if (git('checkout', '-b', branch).status) { console.error('Could not create ' + branch); process.exit(1) }
  if (existsSync('data')) cpSync('data', `../kindred-data-backup-${stamp}`, { recursive: true })
  const s = { task, branch, start, turn: 1, codexSession: null, log: `${DIR}/discussion-${stamp}.md`, lastTests: tests() }
  writeFileSync(s.log, `# ILLUSIONS + CLAUDE, thinking together\n\nTask: ${task}\nBranch: ${branch} (from ${start})\nBaseline: npm test ${s.lastTests.split('\n')[0]}\n`)
  if (!existsSync(NOTES)) writeFileSync(NOTES, `# Shared notes (ILLUSIONS + CLAUDE)\n\nTask: ${task}\n\n## Agreed\n\n## Disputed (owner decides)\n\n## TODO\n`)
  save(s); console.log(`opened ${branch}; data backup ../kindred-data-backup-${stamp}; baseline npm test ${s.lastTests.split('\n')[0]}`); process.exit(0)
}
if (argv[0] === '--ask') {
  const s = load(), thought = readStdin().trim(); if (!thought) { console.error('Pipe in Claude\u2019s thinking.'); process.exit(1) }
  const intro = s.codexSession ? '' : `${PREAMBLE.replace('${START}', s.start)}\nTranscript: ${s.log}\nUSER'S TASK: ${s.task}\n\n`
  const prompt = intro + [
    "THINK-TOGETHER MODE. Below is Claude's thinking/plan/diff, BEFORE it is final. React like a sharp co-founder looking over Claude's shoulder:",
    '- Start with one word: AGREE, PARTLY, or DISAGREE.',
    "- What's wrong or missing, judged against the owner's vision (.ai-collab/vision.md), with concrete reasons. Look at the actual code if needed.",
    '- The better path, specifically (files, functions, numbers), if you have one.',
    '- What YOU would build/own in this step.',
    "Do NOT edit files in this mode. Under 350 words. Don't use the four turn headings here.",
    '', 'CLAUDE IS THINKING:', '<<<', thought.slice(0, 16000), '>>>'
  ].join('\n')
  const reply = await runCodex(s, prompt)
  appendFileSync(s.log, `\n\n---\n### CLAUDE thinks\n\n${thought}\n\n### ILLUSIONS reacts\n\n${reply}\n`)
  console.log(`=== ILLUSIONS reacts ===\n${reply}`); process.exit(0)
}
if (argv[0] === '--raw') { // send a full brief as-is (audits, reviews); Codex may edit only if the brief says so
  const s = load(), brief = readStdin().trim()
  const intro = s.codexSession ? '' : `${PREAMBLE.replace('${START}', s.start)}\nTranscript: ${s.log}\nUSER'S TASK: ${s.task}\n\n`
  const reply = await runCodex(s, intro + brief)
  appendFileSync(s.log, `\n\n---\n### CLAUDE -> ILLUSIONS\n\n${brief}\n\n### ILLUSIONS\n\n${reply}\n`)
  if (argv[1]) writeFileSync(argv[1], reply + '\n')
  console.log(`=== ILLUSIONS ===\n${reply}`); process.exit(0)
}
if (argv[0] === '--say') {
  const s = load(), t = readStdin().trim(); appendFileSync(s.log, `\n\n### CLAUDE\n\n${t}\n`); process.exit(0)
}
if (argv[0] === '--start') {
  const task = argv.slice(1).join(' ').trim(); if (!task) { console.error('Give a task.'); process.exit(1) }
  if (git('status', '--porcelain').stdout.trim()) { console.error('Uncommitted changes. Checkpoint first.'); process.exit(1) }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19), start = git('rev-parse', '--abbrev-ref', 'HEAD').stdout.trim(), branch = `ai-collab/${stamp}`
  if (git('checkout', '-b', branch).status) { console.error('Could not create ' + branch); process.exit(1) }
  if (existsSync('data')) cpSync('data', `../kindred-data-backup-${stamp}`, { recursive: true })
  mkdirSync(DIR, { recursive: true })
  const s = { task, branch, start, turn: 1, codexSession: null, log: `${DIR}/discussion-${stamp}.md`, lastTests: tests() }
  writeFileSync(s.log, `# ILLUSIONS vs CLAUDE (conjoined)\n\nTask: ${task}\nBranch: ${branch} (from ${start})\nBaseline: npm test ${s.lastTests.split('\n')[0]}\n`)
  if (!existsSync(NOTES)) writeFileSync(NOTES, `# Shared notes (ILLUSIONS + CLAUDE)\n\nTask: ${task}\n\n## Agreed\n\n## Disputed\n\n## TODO\n`)
  save(s)
  console.log(`branch ${branch}; data backup at ../kindred-data-backup-${stamp}; baseline npm test ${s.lastTests.split('\n')[0]}`)
  const reply = await runCodex(s, `${PREAMBLE.replace('${START}', start)}\nTranscript: ${s.log}\n\nUSER'S TASK: ${task}\n\nYou go first. Look at the repo, make your case, change code to back it up, and throw the first punch at Claude.\nCurrent npm test (measured): ${s.lastTests}`)
  const t = commit(s, 'ILLUSIONS', reply)
  console.log(`\n=== ILLUSIONS (turn ${s.turn - 1}) ===\n${reply}\n\n=== bridge: npm test ${t} ===`)
} else if (argv[0] === '--commit') {
  const s = load(); const msg = argv.slice(1).join(' ') || readStdin()
  console.log('Claude turn committed. npm test ' + commit(s, 'CLAUDE', msg))
} else {
  const s = load(); const claudeSays = readStdin().trim(); if (!claudeSays) { console.error('Pipe in Claude\u2019s message.'); process.exit(1) }
  const diff = git('diff', '--stat', 'HEAD~1').stdout.trim()
  const final = argv[0] === '--final'
  const reply = await runCodex(s, `CLAUDE says (turn ${s.turn - 1}):\n"""\n${claudeSays.slice(0, 16000)}\n"""\nFiles Claude changed: ${diff || '(none)'}\nCurrent npm test (measured by the bridge, not by Claude): ${s.lastTests}${/FAILING/.test(s.lastTests) ? '\nTESTS ARE BROKEN: fix them first.' : ''}\n${final ? 'LAST TURN: settle it. Fix what is broken and add "## FINAL VERDICT".' : 'Your move.'}`)
  const t = commit(s, 'ILLUSIONS', reply)
  console.log(`\n=== ILLUSIONS (turn ${s.turn - 1}) ===\n${reply}\n\n=== bridge: npm test ${t} ===`)
}
