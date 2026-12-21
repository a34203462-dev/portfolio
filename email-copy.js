const mountedButtons = new WeakSet();

function copyWithTextarea(text) {
  const previousFocus = document.activeElement;
  const selection = document.getSelection();
  const ranges = selection ? Array.from({ length: selection.rangeCount }, (_, index) => selection.getRangeAt(index).cloneRange()) : [];
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.readOnly = true;
  textarea.tabIndex = -1;
  textarea.setAttribute('aria-hidden', 'true');
  Object.assign(textarea.style, { position: 'fixed', left: '-9999px', top: '0' });
  document.body.append(textarea);
  try {
    textarea.focus({ preventScroll: true });
    textarea.select();
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    textarea.remove();
    previousFocus?.focus?.({ preventScroll: true });
    if (selection) {
      selection.removeAllRanges();
      ranges.forEach(range => selection.addRange(range));
    }
  }
}

export async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Older browsers and denied clipboard access can still allow a user-initiated copy.
    }
  }
  return copyWithTextarea(text);
}

export function mountEmailCopy() {
  for (const button of document.querySelectorAll('button.footer__email[data-copy-email]')) {
    if (mountedButtons.has(button)) continue;
    const status = button.closest('.footer__email-wrap')?.querySelector('.footer__email-status[role="status"]');
    if (!status) continue;
    mountedButtons.add(button);
    let hideTimer;
    let latestAttempt = 0;
    button.addEventListener('click', async () => {
      const attempt = ++latestAttempt;
      clearTimeout(hideTimer);
      const email = button.dataset.copyEmail;
      const copied = email ? await copyText(email) : false;
      if (attempt !== latestAttempt) return;
      status.textContent = copied ? 'Скопировано' : 'Не удалось скопировать';
      status.classList.add('is-visible');
      hideTimer = setTimeout(() => status.classList.remove('is-visible'), 2000);
    });
  }
}
