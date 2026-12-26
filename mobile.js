(() => {
  const id = key => document.getElementById(key);
  const small = matchMedia('(max-width: 760px)');
  const select = id('mobilPatok'), pens = id('patoklar'), prices = id('prices');
  const account = id('menuToggle'), priceBtn = id('priceToggle');
  const cards = () => Array.from(pens.querySelectorAll('.patok-card'));
  const close = () => account.setAttribute('aria-expanded', 'false');
  account.addEventListener('click', () => account.setAttribute('aria-expanded', String(account.getAttribute('aria-expanded') !== 'true')));
  document.addEventListener('click', evt => { if (!account.contains(evt.target)) close(); });
  document.addEventListener('keydown', evt => { if (evt.key === 'Escape') close(); });
  function priceState() {
    priceBtn.setAttribute('aria-expanded', String(prices.open));
    priceBtn.textContent = prices.open ? 'Kapat ▴' : 'Fiyatlar ▾';
  }
  prices.addEventListener('toggle', priceState);
  priceBtn.onclick = () => { prices.open = !prices.open; priceState(); };
  id('addPen').onclick = () => patokEkle();
  const key = () => 'mobilePen.' + (mevcutKullanici?.uid || 'local') + '.' + aktifIsletmeId;
  function filter() {
    for (const card of cards()) card.hidden = Boolean(select.value) && card.id !== 'patok_' + select.value;
  }
  function refresh() {
    const all = cards();
    const current = sessionStorage.getItem(key()) ?? (small.matches ? '1' : '');
    select.replaceChildren(new Option('Tüm patoklar', ''), ...all.map(card => {
      const num = card.id.slice(6);
      const count = id('p' + num + '_sayi').value || '0';
      const text = id('p' + num + '_aktif').checked ? count + ' baş' : 'Pasif';
      return new Option('Patok ' + num + ' · ' + text, num);
    }));
    select.value = [...select.options].some(o => o.value === current) ? current : '';
    filter();
  }
  select.onchange = () => { sessionStorage.setItem(key(), select.value); prices.open = false; filter(); };
  window.selectNewPen = num => {
    sessionStorage.setItem(key(), String(num));
    refresh();
    if (small.matches) prices.open = false;
    window.scrollTo(0,0);
  };
  new MutationObserver(refresh).observe(pens, {childList:true});
  pens.addEventListener('input', evt => { if (/^p\d+_(aktif|sayi)$/.test(evt.target.id)) refresh(); });
  pens.addEventListener('click', evt => {
    if (evt.target.closest('.movement, .patok-aksiyonlar')) setTimeout(refresh, 0);
  });
  document.addEventListener('click', evt => {
    if (evt.target.closest('.modal-overlay button')) setTimeout(refresh,0);
    if (small.matches && evt.target.closest('#besiModulu > .sekme-menu button, #anaModulSecici button')) {
      prices.open = false;
      window.scrollTo(0, 0);
    }
  });
  id('gorevMerkezi').addEventListener('toggle', evt => {
    if (!evt.target.open) sessionStorage.setItem('gorevKullaniciKapatti','1');
  });
  function layout() {
    prices.open = !small.matches;
    priceState();
    if (small.matches) id('gorevMerkezi').open = false;
    refresh();
  }
  small.addEventListener('change',layout);
  layout();
})();
