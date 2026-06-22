import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

function downloadInBrowser(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

async function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.readAsDataURL(blob);
  });
}

async function writeNativeFile(blob, filename, directory) {
  return Filesystem.writeFile({
    path: filename,
    data: await blobToBase64(blob),
    directory,
    recursive: true
  });
}

export async function savePdfToDevice(blob, filename) {
  if (!Capacitor.isNativePlatform()) {
    downloadInBrowser(blob, filename);
    return { method: 'download' };
  }
  try {
    const result = await writeNativeFile(blob, filename, Directory.Documents);
    return { method: 'documents', uri: result.uri };
  } catch (error) {
    console.warn('Écriture dans Documents impossible, ouverture du partage.', error);
    const result = await writeNativeFile(blob, filename, Directory.Cache);
    await Share.share({ title: filename, text: 'Enregistrer le PDF', files: [result.uri], dialogTitle: 'Enregistrer le PDF' });
    return { method: 'share', uri: result.uri };
  }
}

export async function sharePdf(blob, filename) {
  if (Capacitor.isNativePlatform()) {
    const result = await writeNativeFile(blob, `${Date.now()}-${filename}`, Directory.Cache);
    await Share.share({ title: filename, files: [result.uri], dialogTitle: 'Partager le PDF' });
    return;
  }

  const file = new File([blob], filename, { type: 'application/pdf' });
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ title: filename, files: [file] });
  } else {
    downloadInBrowser(blob, filename);
  }
}
