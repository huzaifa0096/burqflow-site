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

// installer published in parts: fetch them, join them and save one ZIP
;(() => {
  const button = document.querySelector('#download[data-parts]')
  if (!button) return
  const { file, parts, size } = button.dataset
  const label = button.innerHTML
  let busy = false
  button.addEventListener('click', async (event) => {
    event.preventDefault()
    if (busy) return
    busy = true
    try {
      const saved = []
      let got = 0
      for (let i = 1; i <= Number(parts); i++) {
        const reply = await fetch(`${file}.part${i}`)
        if (!reply.ok) throw new Error(reply.status)
        let chunks = []
        const reader = reply.body.getReader()
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          chunks.push(value)
          got += value.length
          button.textContent = `Downloading ${Math.floor((got / size) * 100)}%`
        }
        saved.push(new Blob(chunks))
        chunks = null
      }
      if (got !== Number(size)) throw new Error('incomplete')
      const link = document.createElement('a')
      link.href = URL.createObjectURL(new Blob(saved, { type: 'application/zip' }))
      link.download = file.split('/').pop()
      document.body.append(link)
      link.click()
      link.remove()
      button.innerHTML = label
    } catch {
      button.textContent = 'Download failed. Click to try again'
    }
    busy = false
  })
})()
