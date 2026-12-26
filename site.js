// Motion for the BurqFlow site. Transform and opacity only, so scrolling stays smooth.
// Without JavaScript (or with "reduce motion" on) every page is fully visible and still.
(() => {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const header = document.querySelector('.top')
  const bar = document.querySelector('.progress')
  const tilt = document.querySelector('[data-tilt]')
  let queued = false

  const onScroll = () => {
    queued = false
    const y = window.scrollY
    header?.classList.toggle('is-scrolled', y > 8)
    if (bar) {
      const max = document.documentElement.scrollHeight - window.innerHeight
      bar.style.transform = `scaleX(${max > 0 ? Math.min(1, y / max) : 0})`
    }
    // the video frame lies back slightly and straightens as it comes into view
    if (tilt && !calm && window.innerWidth > 620) {
      const top = tilt.getBoundingClientRect().top
      const p = Math.max(0, Math.min(1, (top - window.innerHeight * 0.12) / (window.innerHeight * 0.6)))
      tilt.style.transform = p ? `perspective(1600px) rotateX(${p * 9}deg) scale(${1 - p * 0.05})` : ''
    }
  }
  window.addEventListener('scroll', () => {
    if (!queued) { queued = true; requestAnimationFrame(onScroll) }
  }, { passive: true })
  onScroll()

  // sections rise into place as they enter the screen
  if (!calm && 'IntersectionObserver' in window) {
    const watcher = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return
        entry.target.classList.add('is-in')
        watcher.unobserve(entry.target)
      })
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 })
    document.querySelectorAll('.head, .feature__text, .feature > .shot, .card, .band, .faq details, .cta, .strip ul')
      .forEach((el) => {
        const siblings = el.parentElement ? [...el.parentElement.children].filter((c) => c.className === el.className) : []
        el.style.setProperty('--delay', `${(siblings.indexOf(el) % 3) * 90}ms`)
        el.classList.add('reveal')
        watcher.observe(el)
      })
  }

  // a soft light follows the pointer across cards
  document.querySelectorAll('.card').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      const box = card.getBoundingClientRect()
      card.style.setProperty('--mx', `${e.clientX - box.left}px`)
      card.style.setProperty('--my', `${e.clientY - box.top}px`)
    })
  })

  // phone and tablet menu
  const nav = document.querySelector('.nav')
  if (nav && header) {
    const menu = document.createElement('button')
    menu.type = 'button'
    menu.className = 'menu'
    menu.setAttribute('aria-label', 'Menu')
    menu.setAttribute('aria-expanded', 'false')
    menu.innerHTML = '<i></i><i></i>'
    const open = (state) => {
      header.classList.toggle('is-open', state)
      menu.setAttribute('aria-expanded', String(state))
    }
    menu.addEventListener('click', () => open(!header.classList.contains('is-open')))
    nav.addEventListener('click', (e) => { if (e.target.closest('a')) open(false) })
    document.addEventListener('click', (e) => { if (!header.contains(e.target)) open(false) })
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') open(false) })
    nav.after(menu)
  }

  // video: plays silently while visible. No control bar: a click pauses or resumes,
  // a tap on a phone opens it full screen, and a play mark shows only while paused.
  const video = document.querySelector('.film video')
  if (video) {
    const mark = document.querySelector('.film__play')
    const phone = () => window.matchMedia('(max-width: 620px)').matches
    let wanted = !calm
    const label = () => {
      mark.hidden = !video.paused
    }
    const play = () => video.play().catch(() => label())
    // full screen, turned sideways on phones where the browser allows it
    const full = () => {
      wanted = true
      play()
      if (video.requestFullscreen) {
        video.requestFullscreen().then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {})
      } else video.webkitEnterFullscreen?.()
    }
    const press = () => {
      if (phone() && !document.fullscreenElement) return full()
      wanted = video.paused
      wanted ? play() : video.pause()
    }
    video.addEventListener('play', label)
    video.addEventListener('pause', label)
    video.addEventListener('click', press)
    mark.addEventListener('click', press)
    // "Watch the video" starts it from the beginning
    document.querySelector('.watch')?.addEventListener('click', (e) => {
      wanted = true
      video.currentTime = 0
      if (phone()) {
        e.preventDefault()
        full()
      } else play()
    })
    label()
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting && wanted) play()
        else if (!entry.isIntersecting) video.pause()
      }, { threshold: 0.35 }).observe(video)
    } else if (wanted) play()
  }
})()

// Installer published in parts: fetch several at once, keep every finished part on disk
// (Cache Storage) and join them into one ZIP. After sleep, a lost connection or a closed
// tab only the missing parts are fetched.
;(() => {
  const button = document.querySelector('#download[data-parts]')
  if (!button) return
  const { file, size, sha, mirror } = button.dataset
  const parts = Number(button.dataset.parts)
  const label = button.innerHTML
  const note = document.createElement('p')
  note.className = 'fine'
  note.setAttribute('role', 'status')
  const STORE = 'installer-parts'
  // The host is slow per connection and a browser puts all requests to one site on one connection.
  // Requests without credentials, and requests to the mirror, get connections of their own.
  const LANES = [(url) => [url, {}], (url) => [url, { credentials: 'omit' }]]
  if (mirror) LANES.push((url) => [mirror + url, {}])
  const pause = (ms) => new Promise((done) => setTimeout(done, ms))
  let busy = false

  async function open() {
    try {
      const store = await caches.open(STORE)
      for (const old of await store.keys()) if (!old.url.includes(file)) await store.delete(old) // older version
      return store
    } catch {
      return null // private window: works, but cannot continue after closing the tab
    }
  }

  async function part(store, url, count, lane) {
    const kept = store && (await store.match(url))
    if (kept) {
      const blob = await kept.blob()
      count(blob.size)
      return blob
    }
    for (let attempt = 0; ; attempt++) {
      const stop = new AbortController()
      let got = 0
      let timer
      const alive = () => {
        clearTimeout(timer)
        timer = setTimeout(() => stop.abort(), 30000) // a connection that died during sleep never reports it
      }
      try {
        alive()
        const [address, options] = LANES[attempt ? attempt % 2 : lane](url) // after a failure: our own site
        const reply = await fetch(address, { ...options, signal: stop.signal })
        if (!reply.ok) throw new Error(reply.status)
        const chunks = []
        const reader = reply.body.getReader()
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          alive()
          chunks.push(value)
          got += value.length
          count(value.length)
        }
        clearTimeout(timer)
        const blob = new Blob(chunks)
        if (store) await store.put(url, new Response(blob)).catch(() => {})
        return blob
      } catch (error) {
        clearTimeout(timer)
        count(-got)
        if (attempt >= 40) throw error
        note.textContent = 'Connection lost. Continuing automatically…'
        await pause(Math.min(2000 * (attempt + 1), 15000))
      }
    }
  }

  button.addEventListener('click', async (event) => {
    event.preventDefault()
    if (busy) return
    busy = true
    button.after(note)
    let lock
    const awake = async () => {
      try {
        if (document.visibilityState === 'visible') lock = await navigator.wakeLock.request('screen')
      } catch { /* not supported, or battery saver */ }
    }
    document.addEventListener('visibilitychange', awake)
    awake()
    try {
      const store = await open()
      const saved = []
      let got = 0
      let next = 0
      const count = (bytes) => {
        got += bytes
        button.textContent = `Downloading ${Math.floor((got / size) * 100)}%`
        if (bytes > 0) note.textContent = 'You can use other tabs. If the PC sleeps or the connection drops, it continues from here.'
      }
      count(0)
      await Promise.all(Array.from({ length: LANES.length * 2 }, async (_, worker) => {
        while (next < parts) {
          const index = next++
          saved[index] = await part(store, `${file}.part${index + 1}`, count, worker % LANES.length)
        }
      }))
      const zip = new Blob(saved, { type: 'application/zip' })
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', await zip.arrayBuffer()))
      const hex = Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('')
      if (zip.size !== Number(size) || hex !== sha) {
        await caches.delete(STORE).catch(() => {})
        throw new Error('incomplete')
      }
      const link = document.createElement('a')
      link.href = URL.createObjectURL(zip)
      link.download = file.split('/').pop()
      document.body.append(link)
      link.click()
      link.remove()
      button.innerHTML = label
      note.textContent = 'Saved to your Downloads folder.'
    } catch {
      button.textContent = 'Continue download'
      note.textContent = 'The download stopped. Click to continue from where it was.'
    }
    document.removeEventListener('visibilitychange', awake)
    lock?.release().catch(() => {})
    busy = false
  })
})()
