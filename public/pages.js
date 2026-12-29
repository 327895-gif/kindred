// hellosame: the plain pages. Settings, Safety, About and the form for a new post. Loaded after profile.js.
// CLUE: this replaces the prototype's settingsPage/safetyPage/aboutPage in app.js (a generated file, see port.py). Every control here does something:
//       a setting with nothing behind it does not get a switch. hs2.js, hs3.js and kindred.js add the live parts (email, theme, interests, blocked people).
;(function () {
  'use strict'
  const live = () => !!K.liveOn, head = t => `<div class="page-head"><div><h1>${t}</h1></div></div>`, block = (t, h) => `<div class="setting-block"><h3>${t}</h3>${h}</div>`
  const NAV = [['settings-account', 'Account'], ['settings-privacy', 'Privacy'], ['settings-discovery', 'What you’re shown'], ['settings-notifications', 'Notifications'], ['settings-appearance', 'Light or dark'], ['settings-blocked', 'Blocked people'], ['settings-safety', 'Safety']]
  const sw = (key, t, d, def) => `<label class="setting-row"><span>${t}<small>${d}</small></span><input type="checkbox" data-setting="${key}" ${state.settings[key] ?? def ? 'checked' : ''}></label>`
  const field = (t, name, more) => `<label>${t}<input class="setting-field" name="${name}" type="password" required ${more}></label>`
  const BODY = {
    'settings-account': () => block('Your profile', `<div class="pg-me"><img src="${IMG['avatar:' + state.profile.id] || ''}" alt=""><span><b>${esc(state.profile.name)}</b><small>@${esc(String(state.profile.handle || '').replace('@', ''))}</small></span><button class="button" data-go="edit-profile">Edit profile</button></div>`)
      + block('Password', `<form data-kform="pwForm" class="pg-form">${field('Current password', 'oldPassword', 'autocomplete="current-password"')}${field('New password', 'newPassword', 'minlength="8" maxlength="72" autocomplete="new-password"')}<button class="button">Change password</button></form>`)
      + block('Log out', '<p>On this device.</p><button class="button" data-k="logout">Log out</button>')
      + block('Delete account', `<p>This permanently deletes your profile, posts, comments and messages you sent. It cannot be undone.</p><form data-kform="delForm" class="pg-form">${field('Confirm with your password', 'password', 'autocomplete="current-password"')}<button class="button k-danger">Delete my account</button></form>`),
    'settings-privacy': () => block('Who can find and reach you', (live() ? sw('discoverable', 'Show when I’m live', 'Off means you don’t appear on Home while you’re live.', true) : '') + sw('allowMessages', 'Messages from new people', 'Off means only people you follow or have written to can message you.', true) + sw('guestbookOpen', 'Guestbook open', 'People can write or draw on your profile. What’s already there stays.', true) + sw('showInRooms', 'Show which room I’m in', 'People in the same community see your face on the room you’re in.', false))
      + block('Your town', '<p>You choose in Edit profile whether anyone sees it.</p><button class="button" data-go="edit-profile">Edit profile</button>'),
    'settings-discovery': () => block('How it picks', sw('learnFromKindred', 'Learn from what I do', 'What you save, open and follow changes what you’re shown.', true) + sw('showMatchReasons', 'Say why', 'A short line on people and communities you’re shown.', true)),
    'settings-notifications': () => block('Tell me about', sw('notifyMessages', 'Messages', 'When someone writes to you.', true) + sw('notifyReplies', 'Comments', 'On your posts, and replies to what you said.', true) + sw('notifyEvents', 'Events', 'Within an hour of the start, if you’re going or interested.', false)),
    'settings-appearance': () => '<div class="setting-block" hidden></div><input type="hidden" id="accentColor">', // hs3.js puts the three choices here; app.js still looks for the old colour box
    'settings-blocked': () => block('Blocked accounts', '<p>They can’t see you, write to you or join a call with you.</p><div class="empty-state"><p>You haven’t blocked anyone.</p></div>'),
    'settings-safety': () => block('Report something', '<p>You can also report from any profile, post, room or call.</p><button class="button" data-go="report">Make a report</button>') + block('The rules', '<p>What’s allowed here, and what happens when someone breaks a rule.</p><button class="button" data-go="guidelines">Read the guidelines</button>')
  }
  window.settingsPage = () => `<div class="page active">${head('Settings')}<div class="settings-layout"><nav class="pg-nav" aria-label="Settings">${NAV.map(([r, t]) => `<button class="${route === r ? 'on' : ''}" ${route === r ? 'aria-current="page"' : ''} data-go="${r}">${t}</button>`).join('')}</nav><main class="settings-content">${(BODY[route] || BODY['settings-account'])()}</main></div></div>${footer()}`

  const card = (t, d, b) => `<section class="setting-block"><h2>${t}</h2><p>${d}</p>${b}</section>`
  window.safetyPage = () => `<div class="page active">${head('Safety')}<div class="safety-grid">
    ${card('Something is wrong', 'Report a person, post, community, event, room or message. A moderator reads it.', '<button class="button primary" data-go="report">Make a report</button>')}
    ${card('Block someone', 'Use Block on their profile. You stop seeing each other everywhere, and they aren’t told.', '<button class="button" data-go="settings-blocked">Blocked people</button>')}
    ${card('Who can reach you', 'Turn off messages from new people, or close your guestbook.', '<button class="button" data-go="settings-privacy">Privacy</button>')}
    ${card('The rules', 'What’s allowed here, and what happens when someone breaks a rule.', '<button class="button" data-go="guidelines">Read the guidelines</button>')}</div>
    <p class="r3-note">If someone is in danger right now, call your local emergency number.</p></div>${footer()}`
  window.aboutPage = () => `<div class="page active">${head('About hellosame')}<div class="r3-text">
    <p>hellosame is for meeting people through the things you each care about.</p>
    <p>You put up photos, links and writing, and save what you like to boards. What you save decides what you’re shown and who you’re introduced to.${live() ? ' Home shows people who are live, and you can start a video chat with someone new.' : ''} Communities have rooms where people put things up, listen together and draw.</p>
    <p>No ads, and nothing about you is sold.</p></div>${footer()}</div>`

  // ---------- a new post: the picture first, because that is what people see in Explore ----------
  const postForm = () => `<div class="page active">${head('New post')}<form id="newPostForm" class="cp">
    <label class="cp-drop" for="postFile"><span class="cp-ask"><span class="button">Choose a photo<span class="cp-v"> or video</span></span><small>or drop one here</small></span><div id="filePreview"></div><input type="file" id="postFile" accept="image/*,video/*"></label>
    <div class="cp-side"><label>Title<input id="postTitle" class="setting-field" maxlength="120" placeholder="If it needs one"></label><label>Words<textarea id="postBody" rows="7" maxlength="5000"></textarea></label><label>Link<input id="postLink" class="setting-field" placeholder="https://"></label>
      <div class="cp-acts"><button class="button primary">Post</button><button type="button" class="button" data-go="explore">Cancel</button></div></div></form></div>${footer()}`
  const _form = window.formPage
  window.formPage = function () {
    if (route === 'create-post') return postForm(); const h = _form()
    return route === 'create-community' ? h.replace('<p>Make a place people can return to.</p>', '').replace('Music, art, gardening, programming…', 'In your own words') : h // never a list of subjects to pick from
  }
  const over = (e, on) => { const d = e.target.closest?.('.cp-drop'); if (d) { e.preventDefault(); d.classList.toggle('over', on) } return d }
  document.addEventListener('dragover', e => over(e, true)); document.addEventListener('dragleave', e => over(e, false))
  document.addEventListener('drop', e => { if (!over(e, false)) return; const i = document.getElementById('postFile'), f = e.dataTransfer?.files?.[0]; if (!f || !i) return; if (!(f.type.startsWith('image/') || (f.type.startsWith('video/') && /video/.test(i.accept)))) return toast('That kind of file can’t be posted here.'); const t = new DataTransfer(); t.items.add(f); i.files = t.files; i.dispatchEvent(new Event('change', { bubbles: true })) })

  const _render = window.render
  window.render = function () { if (route === 'settings') route = 'settings-account'; _render.apply(this, arguments) }
  if (K.ready) render()
})()
