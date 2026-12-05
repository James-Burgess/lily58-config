// configbar.mjs — thin top bar to switch between every discovered config.
// Shared by both editors; renders itself as the first child of <body>.

const EDITOR = { lily58: '/lily/', corne: '/corne/' }

async function mount() {
  let configs = []
  try {
    configs = (await fetch('/api/configs').then((r) => r.json())).configs || []
  } catch {
    return
  }
  if (!configs.length) return

  const here = location.pathname.startsWith('/corne') ? 'corne' : 'lily58'
  const wanted = new URLSearchParams(location.search).get('config')
  const current = configs.find((c) => c.slug === wanted) || configs.find((c) => c.board === here)

  const bar = document.createElement('nav')
  bar.className = 'configbar'
  bar.setAttribute('aria-label', 'configs')

  const home = document.createElement('a')
  home.href = '/'
  home.className = 'configbar-home'
  home.textContent = 'keys'
  bar.append(home)

  for (const c of configs) {
    const a = document.createElement('a')
    a.href = `${EDITOR[c.board] || '/'}?config=${encodeURIComponent(c.slug)}`
    a.textContent = `${c.board}/${c.name}`.toLowerCase()
    if (c === current) {
      a.className = 'active'
      a.setAttribute('aria-current', 'page')
    }
    bar.append(a)
  }
  document.body.prepend(bar)
}

mount()
