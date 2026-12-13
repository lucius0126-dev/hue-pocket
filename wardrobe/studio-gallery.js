const views = [
  ['front-fit', '試穿身形'],
  ['front-head', '正面近照'], ['front', '正面全身'], ['turn', '斜側半身'],
  ['turn-head', '斜側近照'], ['side', '側面半身'], ['back', '背面全身']
];
const photo = name => './assets/studio/' + name + '.webp';

export function initStudioGallery() {
  const tools = document.querySelector('.masthead .head-tools');
  if (!tools || document.getElementById('studio-gallery')) return;

  const link = document.createElement('a');
  link.className = 'studio-entry';
  link.href = '#model';
  link.textContent = '模特兒';
  link.setAttribute('aria-haspopup', 'dialog');
  link.setAttribute('aria-controls', 'studio-gallery');
  tools.prepend(link);

  const gallery = document.createElement('dialog');
  gallery.id = 'studio-gallery';
  gallery.setAttribute('aria-labelledby', 'studio-heading');
  gallery.innerHTML = `
    <header>
      <h2 id="studio-heading">試穿模特兒</h2>
      <button type="button" class="studio-dismiss" aria-label="關閉模特兒相簿" autofocus>×</button>
    </header>
    <div class="studio-layout-photos">
      <div class="studio-photo"><img alt=""></div>
      <div class="studio-controls">
        <div class="studio-selector">
          <button type="button" aria-label="上一張">‹</button>
          <p aria-live="polite" aria-atomic="true"></p>
          <button type="button" aria-label="下一張">›</button>
        </div>
        <div class="studio-thumbs" role="group" aria-label="選擇模特兒照片">
          ${views.map(([,label])=>`<button type="button" aria-label="${label}"><img alt=""></button>`).join('')}
        </div>
        <a href="#looks" class="studio-choose">選穿搭試穿 <span aria-hidden="true">→</span></a>
      </div>
    </div>`;
  document.body.append(gallery);

  const image = gallery.querySelector('.studio-photo img');
  const caption = gallery.querySelector('.studio-selector p');
  const thumbs = [...gallery.querySelectorAll('.studio-thumbs button')];
  const [previous, next] = gallery.querySelectorAll('.studio-selector button');
  let current = 0;
  let pushed = false;
  function select(index) {
    current = (index + views.length) % views.length;
    const [name, label] = views[current];
    image.alt = '試穿模特兒，' + label;
    image.src = photo(name);
    caption.textContent = label + '　' + String(current + 1).padStart(2,'0') + ' / ' + String(views.length).padStart(2,'0');
    thumbs.forEach((button, i) => button.setAttribute('aria-pressed', String(i === current)));
  }
  thumbs.forEach((button, i) => button.onclick = () => select(i));
  previous.onclick = () => select(current - 1);
  next.onclick = () => select(current + 1);
  gallery.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    select(current + (event.key === 'ArrowLeft' ? -1 : 1));
    if (thumbs.includes(event.target)) thumbs[current].focus();
  });
  function show() {
    if (gallery.open) return;
    select(0);
    thumbs.forEach((button, i) => button.firstElementChild.src = photo(views[i][0]));
    gallery.showModal();
    gallery.scrollTop = 0;
  }
  // Keep the current route and scroll position underneath the dialog.
  link.addEventListener('click', event => {
    if (event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    history.pushState(null, '', '#model');
    pushed = true;
    show();
  });
  function syncHash() {
    if (location.hash === '#model') show();
    else {
      pushed = false;
      if (gallery.open) gallery.close();
    }
  }
  gallery.querySelector('.studio-dismiss').onclick = () => gallery.close();
  gallery.addEventListener('click', event => {
    if (event.target !== gallery) return;
    const r = gallery.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) gallery.close();
  });
  gallery.addEventListener('close', () => {
    if (gallery.open || location.hash !== '#model') return;
    if (pushed) history.back();
    else history.replaceState(null, '', '#closet');
    pushed = false;
  });
  gallery.querySelector('.studio-choose').onclick = event => {
    event.preventDefault();
    location.replace('#looks');
    gallery.close();
  };
  window.addEventListener('hashchange', syncHash);
  syncHash();
}
