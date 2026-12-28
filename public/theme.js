// hellosame theme: runs in <head> before the page paints, so there's no flash. Preference only (not content), kept on this device.
// 'system' (default) follows the device's light/dark setting and updates live when it changes.
;(function () {
  var KEY = 'hs-theme', mq = window.matchMedia ? matchMedia('(prefers-color-scheme: light)') : null
  function pick() { var v = 'system'; try { v = localStorage.getItem(KEY) || 'system' } catch (e) {} return v === 'light' || v === 'dark' ? v : (mq && mq.matches ? 'light' : 'dark') }
  function apply() { document.documentElement.setAttribute('data-theme', pick()); var m = document.querySelector('meta[name=theme-color]'); if (m) m.content = pick() === 'light' ? '#ffffff' : '#181818' }
  apply(); if (mq && mq.addEventListener) mq.addEventListener('change', apply)
  window.hsTheme = { get: function () { try { return localStorage.getItem(KEY) || 'system' } catch (e) { return 'system' } }, set: function (v) { try { v === 'system' ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, v) } catch (e) {} apply() } }
})()
