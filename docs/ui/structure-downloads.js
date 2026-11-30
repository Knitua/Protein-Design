// Preserve the original CIF download while storing a lossless compressed copy on Pages.
document.addEventListener('click', async event => {
  const link = event.target.closest('a[href$=".cif.gz"]');
  if (!link || link.origin !== location.origin || event.defaultPrevented ||
      event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
      !('DecompressionStream' in window)) return;
  event.preventDefault();
  const url = link.href;
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(String(response.status));
    const bytes = await response.arrayBuffer();
    const signature = new Uint8Array(bytes, 0, 2);
    let file = new Blob([bytes]);
    if (signature[0] === 0x1f && signature[1] === 0x8b) {
      const stream = file.stream().pipeThrough(new DecompressionStream('gzip'));
      file = await new Response(stream).blob();
    }
    const objectURL = URL.createObjectURL(file);
    const save = document.createElement('a');
    save.href = objectURL;
    save.download = decodeURIComponent(new URL(url).pathname.split('/').pop()).slice(0, -3);
    document.body.append(save);
    save.click();
    save.remove();
    setTimeout(() => URL.revokeObjectURL(objectURL), 60000);
  } catch {
    location.assign(url);
  }
}, true);
