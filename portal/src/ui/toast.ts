/** Kurzer Hinweis oben in der Mitte (Glas-Pille). */
let el: HTMLElement | null = null;
let timer = 0;

export function toast(msg: string, ms = 2200) {
  if (!el) {
    el = document.createElement('div');
    el.className = 'toast glass';
    el.setAttribute('role', 'status');
    document.body.append(el);
  }
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(timer);
  timer = window.setTimeout(() => el!.classList.remove('on'), ms);
}
