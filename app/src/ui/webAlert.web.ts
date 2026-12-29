import { Alert, type AlertButton } from 'react-native';

/** react-native-web's Alert.alert does nothing, so confirmations never appeared in the browser. This shows them in a <dialog>. */
Alert.alert = (title, message, buttons, options) => {
  const actions: AlertButton[] = buttons?.length ? buttons : [{ text: 'OK' }];
  const dialog = document.createElement('dialog');
  dialog.setAttribute('role', 'alertdialog');
  dialog.setAttribute('aria-label', title);
  dialog.style.cssText =
    'margin:auto;border:0;padding:20px;box-sizing:border-box;width:min(340px,calc(100vw - 32px));border-radius:20px;background:#1C1C1E;color:#fff;font-family:Inter,system-ui,sans-serif;box-shadow:0 12px 48px rgba(0,0,0,.5)';

  const line = (text: string, css: string) => {
    const p = document.createElement('p');
    p.textContent = text;
    p.style.cssText = css;
    dialog.append(p);
  };
  line(title, 'margin:0;font-size:17px;font-weight:600;line-height:22px');
  if (message) line(message, 'margin:6px 0 0;font-size:15px;line-height:20px;color:rgba(235,235,245,.7)');

  const close = (action?: AlertButton) => {
    dialog.close();
    dialog.remove();
    action?.onPress?.();
  };
  const row = document.createElement('div');
  row.style.cssText = `display:flex;gap:8px;margin-top:18px;flex-direction:${actions.length > 2 ? 'column' : 'row'}`;
  for (const action of actions) {
    const b = document.createElement('button');
    b.textContent = action.text ?? 'OK';
    b.style.cssText = `flex:1;min-height:44px;border:0;border-radius:12px;padding:10px 12px;cursor:pointer;font:600 15px Inter,system-ui,sans-serif;background:rgba(120,120,128,.32);color:${action.style === 'destructive' ? '#FF6961' : '#fff'}`;
    b.onclick = () => close(action);
    row.append(b);
  }
  dialog.append(row);

  // Escape means cancel, and does nothing when there is no such choice.
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    const cancel = actions.find((a) => a.style === 'cancel') ?? (actions.length === 1 && options?.cancelable !== false ? actions[0] : undefined);
    if (cancel) close(cancel);
  });
  document.body.append(dialog);
  dialog.showModal();
};
