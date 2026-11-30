import { guideField, fieldError } from './input-validation.js';
const imageTypes = ['image/png', 'image/jpeg', 'image/webp'];

export async function readLogo(file) {
  if (!imageTypes.includes(file.type) || file.size > 10 * 1024 * 1024) {
    throw new Error('Choose a PNG, JPEG or WebP image under 10 MB.');
  }
  const image = new Image();
  const url = URL.createObjectURL(file);
  try {
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 192 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.9, 0.75, 0.55, 0.35]) {
      const logo = canvas.toDataURL('image/webp', quality);
      if (logo.length <= 48_000) return logo;
    }
    const reduced = Math.min(1, 80 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * reduced));
    canvas.height = Math.max(1, Math.round(image.height * reduced));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const logo = canvas.toDataURL('image/png');
    if (logo.length <= 48_000) return logo;
    throw new Error('This image could not be reduced to the logo size limit.');
  } catch (error) {
    if (error instanceof DOMException) throw new Error('The image could not be opened.');
    throw error;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function setLogoBadge(node, name, logo) {
  node.classList.remove('has-logo');
  node.textContent = Array.from(name?.trim() || '')[0]?.toUpperCase() || '—';
  if (!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(logo || '')) return node;
  const image = document.createElement('img');
  image.alt = '';
  image.addEventListener('error', () => { if (node.contains(image)) { image.remove(); node.classList.remove('has-logo'); } });
  image.src = logo;
  node.classList.add('has-logo');
  node.append(image);
  return node;
}

export function logoBadge(name, logo) {
  const node = document.createElement('span');
  node.className = 'board-avatar';
  node.style.setProperty('--player-hue', '220');
  node.setAttribute('aria-hidden', 'true');
  return setLogoBadge(node, name, logo);
}

export function logoPicker(label, name, initialLogo = '') {
  const container = document.createElement('div');
  container.className = 'logo-picker';
  const preview = logoBadge(name(), initialLogo);
  const field = document.createElement('label');
  const caption = document.createElement('span');
  caption.textContent = label;
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = imageTypes.join(',');
  field.append(caption, input);
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'btn btn-ghost';
  remove.textContent = 'Remove image';
  const error = document.createElement('span');
  error.className = 'field-error';
  error.setAttribute('role', 'alert');
  input.setAttribute('aria-label', label);
  guideField(input, { hint: 'Optional. PNG, JPEG or WebP up to 10 MB. Images are resized automatically.', errorElement: error });
  let value = initialLogo;
  let pending = Promise.resolve();
  function update() {
    preview.classList.remove('has-logo');
    setLogoBadge(preview, name(), value);
    remove.hidden = !value;
  }
  input.addEventListener('change', () => {
    const file = input.files[0];
    if (!file) return;
    input.disabled = true;
    remove.disabled = true;
    fieldError(input);
    pending = readLogo(file).then(logo => { value = logo; update(); })
      .catch(err => { fieldError(input, err.message); })
      .finally(() => { input.value = ''; input.disabled = false; remove.disabled = false; });
  });
  remove.addEventListener('click', () => { value = ''; fieldError(input); update(); });
  container.append(preview, field, remove, error);
  update();
  return { container, update, async value() { await pending; return value; } };
}
