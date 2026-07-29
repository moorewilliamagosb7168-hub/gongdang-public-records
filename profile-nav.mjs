const nav = document.querySelector('.profile-tabs');

if (nav) {
  const links = [...nav.querySelectorAll('a[href^="#"]')];
  const sections = links
    .map((link) => ({
      link,
      section: document.querySelector(link.getAttribute('href')),
    }))
    .filter((item) => item.section);
  let frame = 0;

  function setCurrent(link) {
    for (const item of sections) {
      if (item.link === link) item.link.setAttribute('aria-current', 'page');
      else item.link.removeAttribute('aria-current');
    }
  }

  function updateCurrent() {
    frame = 0;
    const threshold = nav.getBoundingClientRect().height + 28;
    let current = sections[0];
    for (const item of sections) {
      if (item.section.getBoundingClientRect().top <= threshold) current = item;
      else break;
    }
    if (current) setCurrent(current.link);
  }

  function scheduleUpdate() {
    if (frame) return;
    frame = window.requestAnimationFrame(updateCurrent);
  }

  for (const item of sections) {
    item.link.addEventListener('click', () => setCurrent(item.link));
  }
  window.addEventListener('scroll', scheduleUpdate, { passive: true });
  window.addEventListener('resize', scheduleUpdate);
  window.addEventListener('hashchange', scheduleUpdate);
  updateCurrent();
}
