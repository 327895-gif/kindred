// hellosame legal pages (v20). Replaces the prototype drafts in app.js. Every statement here matches what the code does
// (server/index.js, server/safety.js, public/guard.js); if the code changes, change this too. docs/SAFETY_DESIGN.md has the why.
// Operator details come from the server's settings (OPERATOR_NAME etc.) and are never invented: unset = a visible "not filled in".
;(function () {
  let OP = { name: '', email: '', country: '', host: '' }
  fetch('/api/config').then(r => r.json()).then(c => { if (c.operator) { OP = c.operator; if (/^(terms|privacy-policy|guidelines)$/.test(window.route)) window.render() } }).catch(() => {})
  const e = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  const missing = what => `<mark class="hs-unset">${what}: not filled in yet</mark>`
  const who = () => OP.name ? e(OP.name) : missing('Operator name')
  const mail = () => OP.email ? `<a href="mailto:${e(OP.email)}">${e(OP.email)}</a>` : missing('Contact email')
  const draft = OP => (!OP.name || !OP.email) ? `<div class="draft-note"><strong>Not ready for launch.</strong> The operator's name and contact address must be filled in (server settings OPERATOR_NAME and CONTACT_EMAIL), and these pages should be checked by a lawyer before the site opens to the public.</div>` : `<div class="draft-note">Last updated by the operator. Plain-language summary of how hellosame works; questions: ${mail()}.</div>`

  const terms = () => `${draft(OP)}
<h2>1. Who we are</h2><p>hellosame is run by ${who()}${OP.country ? ', ' + e(OP.country) : ''}. Contact: ${mail()}.</p>
<h2>2. Who can use hellosame</h2><p>You must be 18 or over. hellosame is adults-only at launch. Give your real date of birth; accounts that appear to belong to someone under 18 are closed. One account per person; don't make accounts for anyone else or pretend to be someone else.</p>
<h2>3. Your account</h2><p>Keep your password private. Verify your email to message people, meet, go live and join rooms. Random video chat also needs a profile photo, an account at least a day old and no current breaks from the rules. You can delete your account at any time in Settings &gt; Account; that deletes your profile, posts, photos and messages.</p>
<h2>4. What you post</h2><p>You own what you post. You give hellosame permission to store it and show it to the people your settings allow, only to run the service. Only post what you have the right to share.</p>
<h2>5. Video calls and rooms</h2><p>Calls go directly between devices, or through an encrypted relay when a network needs it. hellosame does not record calls. Do not record other people without their permission. On random video, both pictures start blurred for a moment; your device (not our server) checks for nudity and can blur what you see or pause your own camera. Nothing is sent to us unless you report someone.</p>
<h2>6. Not allowed</h2><p>Nudity or sexual content in calls or posts; anything sexual involving anyone under 18 (reported to the authorities); threats, harassment, hate, stalking or sharing someone's private details; scams and spam; encouraging self-harm; getting round a block or a ban. The <button class="hs-textlink" data-go="guidelines">Community guidelines</button> explain these in everyday words.</p>
<h2>7. What happens when rules are broken</h2><p>Strikes count for 90 days: first a warning, then a 24-hour break from random video, then 7 days, then the account is closed. Serious harm, such as anything sexual involving a child, closes the account straight away. Several reports from different people in a day, or a camera that keeps being paused, can pause random video for you until a moderator looks. You can appeal any strike from Settings &gt; Account; a moderator answers.</p>
<h2>8. Changes</h2><p>If these terms change in a way that matters, we'll tell you in the app before the change applies.</p>
<h2>9. Contact</h2><p>${who()} · ${mail()}</p>`

  const privacy = () => `${draft(OP)}
<h2>1. Who is responsible</h2><p>${who()}${OP.country ? ', ' + e(OP.country) : ''} is responsible for your data. Contact: ${mail()}.</p>
<h2>2. What we keep, and why</h2><ul>
<li><b>Account:</b> handle, name, date of birth (to keep the site adults-only; never shown), email (to verify you and reset your password; never shown), password (stored only as a salted scrypt hash).</li>
<li><b>Profile:</b> what you choose to add: photo, banner, bio, interests, and your town and country (never an exact location). New people in your age group are shown words to tap when they join; your interests, board names, community topics and what you have on can be among them, without your name.</li>
<li><b>What you leave in someone's space:</b> votes, questions, things you give and drawings are stored with your name until you, they or a moderator takes them down, or they remove that part of their space. Anyone who can see the space can see them, except a question: only you and they see it until they answer.</li>
<li><b>Your space:</b> if you make one, we store where each block sits, its colours and lettering, and what you write and draw on it, until you change it or take it down, or a moderator does. Anyone on hellosame in your age group who can see your profile can see it.</li>
<li><b>Hello clip:</b> if you record one, about three silent seconds of you, stored until you replace it, take it down or a moderator removes it. Every still in it is checked for nudity on our own server before anyone can see it. Adults on hellosame can see it. No sound is recorded.</li>
<li><b>What you do on hellosame:</b> posts, comments, messages, follows, rooms, events. Messages are stored so they can be delivered; their text is never used to profile you or pick recommendations.</li>
<li><b>Rooms in communities:</b> what you put up, draw and say there is stored until you or a moderator removes it. In a public community, anyone on hellosame in your age group can see what is in the middle of a room; only members can read the talk. We also keep when you last went into a room, to size the floor plan. Others see which room you're in only if you press "Show me".</li>
<li><b>Guestbooks, Playing now and boards you follow:</b> what you write or draw in someone's guestbook, and what you say you have on, can be read by anyone on hellosame in your age group who can see that page, until you, they (in their own guestbook) or a moderator takes it down. What you have on is also used to suggest people with the same thing on. The owner of a board is told when you follow it; nobody else sees which boards you follow.</li>
<li><b>Moments:</b> if you press "Stop here" on a video, we store the second, what you wrote and which video it is, until you or a moderator takes it down. People in your age group who can see that video see it with your name, wherever the same video is on hellosame; in a private community, only its members do. People who stopped at the same second can be suggested to each other. How long you watch is not recorded.</li>
<li><b>Recommendations:</b> the meaning of what you write on your profile and posts is read by a small model running on our own server (no outside AI service). Activity such as follows, long calls and the fact that you messaged someone can also count, only while "Use my activity in hellosame to improve discovery" is on in Settings &gt; Discovery. You can see and correct what it inferred.</li>
<li><b>Talk to someone:</b> what you type there is read by the same model on our server to find a match, and shown to the person you meet. The text is held in memory only while you look and talk, not written to our database. If a conversation goes well, a topic it names can count as activity, as above. The chat itself disappears when it ends, unless one of you reports it.</li>
<li><b>Safety:</b> a random device ID in a cookie and a keyed hash of your IP address, so bans can't be dodged by making a new account. Rate limits count requests by IP address in memory only, for at most a day, and are never written to disk.</li>
<li><b>Reports:</b> when you report someone from a call, a still of what was on your screen and the call's chat go to moderators only.</li></ul>
<h2>3. What we don't do</h2><p>No ads, no selling data, no call recording, no exact locations, no reading private messages to profile you. In live video, the camera check runs on your device; frames are never uploaded unless you choose to report. A hello clip is different: you record it to be shown, so it is uploaded and checked on our server.</p>
<h2>4. Who else handles data</h2><ul>
<li><b>Cloudflare:</b> delivers the website, protects it from attacks, checks sign-ups for bots (Turnstile), relays calls on networks that need it (encrypted end to end; the relay can't see or hear the call), and compares uploaded images with known child-abuse images (matches are reported to NCMEC, as the law requires).</li>
<li><b>YouTube (Google):</b> only if you press Listen along or Play, in a listening room, on a video’s page or in someone’s space. The video then comes from YouTube, which sees your IP address and what you watch, under Google's own privacy policy.</li>
<li><b>Resend:</b> sends verification and password-reset emails.</li>
<li><b>Server host:</b> ${OP.host ? e(OP.host) : missing('Hosting provider')} stores the database and uploads.</li></ul>
<h2>5. How long we keep it</h2><ul>
<li>Your account and posts: until you delete them or your account.</li>
<li>Report evidence (screen still and call chat): 90 days after the report is closed, so appeals can be checked; reports about child safety: 1 year.</li>
<li>Camera-check flags: 30 days. Device and network hashes: 1 year after last seen. Network bans: 30 days (device bans last).</li>
<li>Moderator audit log: 2 years. Backups: 14 days.</li></ul>
<h2>6. Your rights</h2><p>You can see and edit your profile, see what recommendations inferred, turn off learning, and delete your account in Settings. For a copy of your data or any other request (UK GDPR / GDPR), email ${mail()}. You can also complain to the Information Commissioner's Office (ico.org.uk) in the UK, or your local data protection authority.</p>
<h2>7. Cookies</h2><p>Only what's needed: a sign-in cookie, a device-ID cookie for safety, and your light/dark choice stored on your device. No tracking or advertising cookies.</p>`

  const guidelines = () => `<div class="draft-note">hellosame is for meeting people who get you. These rules keep it safe enough to do that.</div>
<h2>Keep your clothes on</h2><p>No nudity or sexual content on camera or in posts. Your camera is paused if it looks like nudity; if it keeps happening, random video is paused for you.</p>
<h2>Adults only</h2><p>hellosame is 18+. If someone seems to be under 18, leave and report them as "Child safety". Anything sexual involving a minor is reported to the authorities.</p>
<h2>Respect a no</h2><p>If someone leaves, declines, blocks you or doesn't reply, let it go. No threats, harassment, hate or stalking, and no sharing anyone's address, school, workplace or private messages.</p>
<h2>Be yourself</h2><p>No pretending to be someone else, no scams, no spam, no new accounts to get round a block or a ban.</p>
<h2>Ask before recording</h2><p>Don't record or screenshot people without asking, and never share anything from a private call.</p>
<h2>If someone may be hurt</h2><p>Report it as "Someone may hurt themselves" or "Threats or violence". If someone is in danger right now, call your local emergency number.</p>
<h2>Use the tools</h2><p>Report or Block is on every profile, post, room and call. Reporting from a call ends it and blocks them at once. Moderators see the most serious reports first.</p>`

  window.legalPage = function (kind) {
    const content = kind === 'terms' ? terms() : kind === 'privacy-policy' ? privacy() : guidelines()
    return `<div class="page active legal-copy">${pageHead(kind === 'terms' ? 'Terms of Service' : kind === 'privacy-policy' ? 'Privacy Policy' : 'Community guidelines', 'Plain language. If anything here doesn\u2019t match how hellosame behaves, tell us.')}<article class="legal-body">${content}</article></div>`
  }
})()
