export const $ = (selector) => document.querySelector(selector)
export const icon = (name) =>
  `<svg aria-hidden="true" class="icon"><use href="/assets/icons.svg#${name}"/></svg>`
export const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[c],
  )
export const link = (url, label) =>
  `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} ${icon('external-link')}</a>`
export const normalize = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, '')
export const matches = (text, q) =>
  q
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every(
      (word) =>
        text.toLowerCase().includes(word) ||
        (normalize(word) && normalize(text).includes(normalize(word))),
    )
export function read(key, fallback) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key))
    if (Array.isArray(fallback))
      return Array.isArray(parsed) ? parsed.filter((x) => x != null) : fallback
    return parsed ?? fallback
  } catch {
    return fallback
  }
}
export function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    notify('Unable to save. Check storage permissions and available space.')
    return false
  }
}
let timer
export function notify(message) {
  clearTimeout(timer)
  const panel = $('#panel')
  ;(panel?.open ? panel : document.body).append($('#toast'))
  $('#toast').textContent = message
  $('#toast').hidden = false
  timer = setTimeout(() => ($('#toast').hidden = true), 3000)
}
