export function mountWaffleSwitch(root: ParentNode) {
  const wrap = root.querySelector<HTMLElement>('[data-waffle-switch]');
  if (!wrap) return;

  const waffles = root.querySelectorAll<HTMLDetailsElement>('.prose .waffle');
  if (waffles.length === 0) {
    wrap.remove();
    return;
  }

  const button = wrap.querySelector('[data-waffle-toggle]');
  const readingTime = root.querySelector<HTMLElement>('[data-reading-time]');
  if (!(button instanceof HTMLButtonElement)) return;

  const read = () => {
    try {
      return localStorage.getItem('waffle') || 'on';
    } catch {
      return 'on';
    }
  };
  const write = (value: string) => {
    try {
      localStorage.setItem('waffle', value);
    } catch {
      // The toggle still works for the current page without storage.
    }
  };
  const apply = (value: string) => {
    const on = value !== 'off';
    button.setAttribute('aria-checked', String(on));
    const state = button.querySelector('[data-waffle-state]');
    if (state) state.textContent = on ? 'on' : 'off';
    button.classList.toggle('is-off', !on);
    waffles.forEach((item) => {
      item.open = on;
    });
    if (readingTime) {
      readingTime.textContent =
        (on ? readingTime.dataset.readingTimeOn : readingTime.dataset.readingTimeOff) ?? '';
    }
  };

  apply(read());
  wrap.hidden = false;

  button.addEventListener('click', () => {
    const next = button.getAttribute('aria-checked') === 'true' ? 'off' : 'on';
    apply(next);
    write(next);
  });
}
