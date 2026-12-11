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
    if (tilt && !calm) {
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

  // video: plays silently while visible, pauses when scrolled away or on request
  const video = document.querySelector('.film video')
  if (video) {
    const button = document.querySelector('.film__toggle')
    let wanted = !calm
    const label = () => {
      button.textContent = video.paused ? 'Play video' : 'Pause'
    }
    const play = () => video.play().catch(() => label())
    video.addEventListener('play', label)
    video.addEventListener('pause', label)
    button.addEventListener('click', () => {
      wanted = video.paused
      wanted ? play() : video.pause()
    })
    video.addEventListener('click', () => button.click())
    // "Watch the video" starts it from the beginning
    document.querySelector('.watch')?.addEventListener('click', () => {
      wanted = true
      video.currentTime = 0
      play()
    })
    document.querySelector('.film__full')?.addEventListener('click', () => {
      (video.requestFullscreen || video.webkitEnterFullscreen)?.call(video)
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
