import { CameraController } from './camera.js';
import { deleteFolder, getFolders, saveFolder } from './db.js';
import { ensurePageUrl, pageFromFile, revokePageUrl, stripPageUrl } from './image.js';
import { savePdfToDevice, sharePdf } from './native.js';
import { createPdf } from './pdf.js';
import { createId, markDirty, state } from './state.js';
import { $, formatDate, sanitizeName, showBusy, toast } from './utils.js';
import { ViewerController } from './viewer.js';

const camera = new CameraController(async page => {
  state.pages.push(page);
  markDirty();
  renderEditor();
});

const viewer = new ViewerController(handleCroppedPage);

bindEvents();
initialize().catch(error => {
  console.error(error);
  toast('Impossible de charger le stockage local.');
});

async function initialize() {
  renderEditor();
  showView('home');
  await refreshLibrary();
}

function bindEvents() {
  $('#homeBtn').addEventListener('click', goHome);
  $('#newFileBtn').addEventListener('click', startNewFile);
  $('#homeNewFileBtn').addEventListener('click', startNewFile);
  $('#openCameraBtn').addEventListener('click', openCameraSafely);
  $('#galleryInput').addEventListener('change', importGallery);
  $('#clearBtn').addEventListener('click', clearCurrentDocument);
  $('#savePdfBtn').addEventListener('click', () => exportCurrent('save'));
  $('#sharePdfBtn').addEventListener('click', () => exportCurrent('share'));

  $('#closeCameraBtn').addEventListener('click', () => camera.close());
  $('#cancelCameraBtn').addEventListener('click', () => camera.close());
  $('#doneCameraBtn').addEventListener('click', () => camera.close());
  $('#captureBtn').addEventListener('click', captureSafely);

  $('#closeFolderBtn').addEventListener('click', closeFolder);
  $('#folderModal').addEventListener('click', event => {
    if (event.target.id === 'folderModal') closeFolder();
  });
  $('#editFolderBtn').addEventListener('click', editOpenFolder);
  $('#folderPdfBtn').addEventListener('click', exportOpenFolder);
  $('#deleteFolderBtn').addEventListener('click', deleteOpenFolder);

  $('#closeViewerBtn').addEventListener('click', () => viewer.close());
  $('#viewerModal').addEventListener('click', event => {
    if (event.target.id === 'viewerModal') viewer.close();
  });
  $('#cropBtn').addEventListener('click', () => viewer.enterCrop());
  $('#cancelCropBtn').addEventListener('click', () => viewer.exitCrop());
  $('#replaceCropBtn').addEventListener('click', () => saveCropSafely('replace'));
  $('#addCropBtn').addEventListener('click', () => saveCropSafely('add'));

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && camera.stream) camera.close();
  });
}

function showView(name) {
  const home = name === 'home';
  $('#homeView').classList.toggle('hidden', !home);
  $('#editorView').classList.toggle('hidden', home);
  $('#homeBtn').classList.toggle('active', home);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function goHome() {
  if (state.dirty && state.pages.length) {
    const leave = confirm('Revenir à l’accueil ? Les modifications non enregistrées du fichier en cours seront perdues.');
    if (!leave) return;
  }
  closeOverlays();
  if (state.dirty) {
    replaceCurrentPages([]);
    state.editingFolderId = null;
    markDirty(false);
  }
  showView('home');
  await refreshLibrary();
}

function closeOverlays() {
  if (!$('#cameraModal').classList.contains('hidden')) camera.close();
  if (!$('#viewerModal').classList.contains('hidden')) viewer.close();
  if (!$('#folderModal').classList.contains('hidden')) closeFolder();
}

async function startNewFile() {
  if (state.dirty && state.pages.length) {
    const restart = confirm('Créer un nouveau fichier ? Les modifications non enregistrées seront perdues.');
    if (!restart) return;
  }
  closeOverlays();
  replaceCurrentPages([]);
  state.editingFolderId = null;
  markDirty(false);
  $('#filename').value = 'controle-final';
  $('#editorTitle').textContent = 'Nouveau fichier';
  renderEditor();
  showView('editor');
  await openCameraSafely();
}

function replaceCurrentPages(pages) {
  state.pages.forEach(revokePageUrl);
  state.pages = pages;
}

async function openCameraSafely() {
  try {
    await camera.open();
  } catch (error) {
    console.error(error);
    toast('La caméra ne peut pas être ouverte. Vérifiez son autorisation dans Android.');
  }
}

async function captureSafely() {
  try {
    await camera.capture();
  } catch (error) {
    console.error(error);
    toast('La photo n’a pas pu être prise.');
  }
}

async function importGallery(event) {
  const input = event.target;
  const files = [...(input.files || [])].filter(file => file.type.startsWith('image/'));
  input.value = '';
  if (!files.length) return;

  showBusy(true, 'Import des photos…');
  try {
    for (const file of files) state.pages.push(await pageFromFile(file));
    markDirty();
    renderEditor();
    showView('editor');
    toast(`${files.length} photo${files.length > 1 ? 's' : ''} ajoutée${files.length > 1 ? 's' : ''}`);
  } catch (error) {
    console.error(error);
    toast('Une photo n’a pas pu être importée.');
  } finally {
    showBusy(false);
  }
}

function renderEditor() {
  const hasPages = state.pages.length > 0;
  $('#emptyState').classList.toggle('hidden', hasPages);
  $('#documentSection').classList.toggle('hidden', !hasPages);
  $('#pageCount').textContent = `${state.pages.length} photo${state.pages.length > 1 ? 's' : ''}`;
  renderPageGrid($('#pageGrid'), state.pages, {
    onOpen: index => viewer.open(state.pages[index], { source: 'current', index }, `Photo ${index + 1}`),
    onRemove: removeCurrentPage
  });
}

function renderPageGrid(container, pages, actions) {
  container.innerHTML = '';
  pages.forEach((page, index) => {
    const card = document.createElement('article');
    card.className = 'page-card';
    card.tabIndex = 0;
    card.addEventListener('click', () => actions.onOpen(index));
    card.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') actions.onOpen(index);
    });

    const image = document.createElement('img');
    image.src = ensurePageUrl(page);
    image.alt = `Photo ${index + 1}`;
    image.loading = 'lazy';

    const label = document.createElement('span');
    label.className = 'page-label';
    label.textContent = `Photo ${index + 1}`;

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'remove-page';
    remove.textContent = '×';
    remove.setAttribute('aria-label', `Supprimer la photo ${index + 1}`);
    remove.addEventListener('click', event => {
      event.stopPropagation();
      actions.onRemove(index);
    });

    card.append(image, label, remove);
    container.append(card);
  });
}

function removeCurrentPage(index) {
  if (!confirm(`Supprimer la photo ${index + 1} ?`)) return;
  revokePageUrl(state.pages[index]);
  state.pages.splice(index, 1);
  markDirty();
  renderEditor();
  toast('Photo supprimée');
}

function clearCurrentDocument() {
  if (!state.pages.length) return;
  if (!confirm('Effacer toutes les photos du fichier en cours ?')) return;
  replaceCurrentPages([]);
  markDirty();
  renderEditor();
  toast('Fichier en cours vidé');
}

async function exportCurrent(action) {
  if (!state.pages.length) return toast('Ajoutez au moins une photo.');
  const name = sanitizeName($('#filename').value);
  const filename = `${name}.pdf`;
  const duplicate = state.folders.find(folder => folder.name === name && folder.id !== state.editingFolderId);
  if (duplicate && !confirm(`Un fichier nommé « ${name} » existe déjà. Le remplacer ?`)) return;

  showBusy(true, action === 'share' ? 'Préparation du partage…' : 'Création du PDF…');
  try {
    const folderId = state.editingFolderId || duplicate?.id || createId();
    const folder = {
      id: folderId,
      name,
      updatedAt: Date.now(),
      pages: state.pages.map(stripPageUrl)
    };
    await saveFolder(folder);
    const pdf = await createPdf(state.pages);
    if (action === 'share') {
      await sharePdf(pdf, filename);
      toast('PDF prêt à partager');
    } else {
      await savePdfToDevice(pdf, filename);
      toast('PDF enregistré');
    }
    state.editingFolderId = folderId;
    $('#editorTitle').textContent = name;
    markDirty(false);
    await refreshLibrary();
  } catch (error) {
    if (error?.name !== 'AbortError') {
      console.error(error);
      toast('Le PDF n’a pas pu être créé ou enregistré.');
    }
  } finally {
    showBusy(false);
  }
}

async function refreshLibrary() {
  state.folders.forEach(folder => folder.pages.forEach(revokePageUrl));
  state.folders = (await getFolders()).sort((a, b) => b.updatedAt - a.updatedAt);
  renderLibrary();
}

function renderLibrary() {
  $('#libraryEmpty').classList.toggle('hidden', state.folders.length > 0);
  const grid = $('#folderGrid');
  grid.innerHTML = '';

  state.folders.forEach(folder => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'folder-card';

    if (folder.pages[0]) {
      const image = document.createElement('img');
      image.src = ensurePageUrl(folder.pages[0]);
      image.alt = '';
      button.append(image);
    } else {
      const placeholder = document.createElement('span');
      placeholder.className = 'folder-placeholder';
      placeholder.textContent = '📁';
      button.append(placeholder);
    }

    const info = document.createElement('span');
    info.className = 'folder-info';
    const title = document.createElement('strong');
    title.textContent = folder.name;
    const meta = document.createElement('small');
    meta.textContent = `${folder.pages.length} photo${folder.pages.length > 1 ? 's' : ''} · ${formatDate(folder.updatedAt)}`;
    info.append(title, meta);
    button.append(info);
    button.addEventListener('click', () => openFolder(folder.id));
    grid.append(button);
  });
}

function openFolder(id) {
  const folder = state.folders.find(item => item.id === id);
  if (!folder) return;
  state.openFolderId = id;
  $('#folderTitle').textContent = folder.name;
  $('#folderMeta').textContent = `${folder.pages.length} photo${folder.pages.length > 1 ? 's' : ''}`;
  renderPageGrid($('#folderPages'), folder.pages, {
    onOpen: index => viewer.open(folder.pages[index], { source: 'folder', folderId: id, index }, `Photo ${index + 1}`),
    onRemove: removeFolderPage
  });
  $('#folderModal').classList.remove('hidden');
  document.body.classList.add('no-scroll');
}

function closeFolder() {
  $('#folderModal').classList.add('hidden');
  document.body.classList.remove('no-scroll');
  state.openFolderId = null;
}

async function removeFolderPage(index) {
  const folder = state.folders.find(item => item.id === state.openFolderId);
  if (!folder) return;
  if (!confirm(`Supprimer la photo ${index + 1} du fichier « ${folder.name} » ?`)) return;
  revokePageUrl(folder.pages[index]);
  folder.pages.splice(index, 1);
  folder.updatedAt = Date.now();
  await saveFolder(folder);
  await refreshLibrary();
  if (folder.pages.length) openFolder(folder.id);
  else closeFolder();
  toast('Photo supprimée');
}

async function deleteOpenFolder() {
  const folder = state.folders.find(item => item.id === state.openFolderId);
  if (!folder) return;
  if (!confirm(`Supprimer définitivement « ${folder.name} » et toutes ses photos ?`)) return;
  await deleteFolder(folder.id);
  closeFolder();
  await refreshLibrary();
  toast('Fichier supprimé');
}

function editOpenFolder() {
  const folder = state.folders.find(item => item.id === state.openFolderId);
  if (!folder) return;
  replaceCurrentPages(folder.pages.map(page => ({ ...stripPageUrl(page) })));
  state.editingFolderId = folder.id;
  markDirty(false);
  $('#filename').value = folder.name;
  $('#editorTitle').textContent = folder.name;
  closeFolder();
  renderEditor();
  showView('editor');
}

async function exportOpenFolder() {
  const folder = state.folders.find(item => item.id === state.openFolderId);
  if (!folder?.pages.length) return toast('Ce fichier ne contient aucune photo.');
  showBusy(true, 'Création du PDF…');
  try {
    const pdf = await createPdf(folder.pages);
    await savePdfToDevice(pdf, `${folder.name}.pdf`);
    toast('PDF enregistré');
  } catch (error) {
    console.error(error);
    toast('Le PDF n’a pas pu être créé.');
  } finally {
    showBusy(false);
  }
}

async function saveCropSafely(mode) {
  showBusy(true, 'Création de l’image recadrée…');
  try {
    await viewer.saveCrop(mode);
  } catch (error) {
    console.error(error);
    toast('Le recadrage n’a pas pu être enregistré.');
  } finally {
    showBusy(false);
  }
}

async function handleCroppedPage({ mode, page, context }) {
  if (context.source === 'current') {
    const current = state.pages[context.index];
    if (!current) return;
    if (mode === 'replace') {
      revokePageUrl(current);
      state.pages.splice(context.index, 1, page);
      toast('Image actuelle remplacée');
    } else {
      state.pages.splice(context.index + 1, 0, page);
      toast('Nouvelle image ajoutée après l’image actuelle');
    }
    markDirty();
    renderEditor();
    return;
  }

  const folder = state.folders.find(item => item.id === context.folderId);
  if (!folder?.pages[context.index]) return;
  if (mode === 'replace') {
    revokePageUrl(folder.pages[context.index]);
    folder.pages.splice(context.index, 1, page);
  } else {
    folder.pages.splice(context.index + 1, 0, page);
  }
  folder.updatedAt = Date.now();
  await saveFolder(folder);
  await refreshLibrary();
  openFolder(folder.id);
  toast(mode === 'replace' ? 'Image actuelle remplacée' : 'Nouvelle image ajoutée après l’image actuelle');
}
