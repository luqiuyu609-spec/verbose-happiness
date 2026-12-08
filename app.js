const DB_NAME = 'liu-zhu-pian-ke';
const DB_VERSION = 1;
const STORE_NAME = 'photos';
let db;
let photos = [];
let currentPhotoIndex = 0;
let activeObjectUrls = [];
let toastTimer;

const fileInput = document.querySelector('#fileInput');
const gallery = document.querySelector('#gallery');
const emptyState = document.querySelector('#emptyState');
const photoCount = document.querySelector('#photoCount');
const dropZone = document.querySelector('#dropZone');
const lightbox = document.querySelector('#lightbox');
const toast = document.querySelector('#toast');

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('当前浏览器不支持本地照片存储。'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('无法打开照片相册。'));
  });
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('保存照片时发生错误。'));
  });
}

function getAllPhotos() {
  const transaction = db.transaction(STORE_NAME, 'readonly');
  return requestResult(transaction.objectStore(STORE_NAME).getAll());
}

function savePhoto(photo) {
  const transaction = db.transaction(STORE_NAME, 'readwrite');
  return requestResult(transaction.objectStore(STORE_NAME).put(photo));
}

function removePhoto(id) {
  const transaction = db.transaction(STORE_NAME, 'readwrite');
  return requestResult(transaction.objectStore(STORE_NAME).delete(id));
}

function formatDate(timestamp) {
  return new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(timestamp));
}

function clearObjectUrls() {
  activeObjectUrls.forEach((url) => URL.revokeObjectURL(url));
  activeObjectUrls = [];
}

function renderGallery() {
  clearObjectUrls();
  gallery.replaceChildren();
  photos.sort((a, b) => b.createdAt - a.createdAt);
  emptyState.hidden = photos.length > 0;
  photoCount.textContent = `${photos.length} 张照片`;

  photos.forEach((photo, index) => {
    const url = URL.createObjectURL(photo.blob);
    activeObjectUrls.push(url);
    const card = document.createElement('article');
    card.className = 'photo-card';
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', `查看照片：${photo.name}`);
    card.dataset.index = String(index);

    const imageWrap = document.createElement('div');
    imageWrap.className = 'photo-image-wrap';
    const image = document.createElement('img');
    image.src = url;
    image.alt = photo.name;
    image.loading = 'lazy';
    imageWrap.append(image);

    const meta = document.createElement('div');
    meta.className = 'photo-meta';
    const name = document.createElement('span');
    name.className = 'photo-name';
    name.textContent = photo.name;
    const date = document.createElement('span');
    date.className = 'photo-date';
    date.textContent = formatDate(photo.createdAt);
    meta.append(name, date);
    card.append(imageWrap, meta);
    gallery.append(card);
  });
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('visible'), 2800);
}

async function addFiles(fileList) {
  const files = Array.from(fileList || []).filter((file) => file.type.startsWith('image/'));
  if (!files.length) {
    showToast('请选择 JPG、PNG 或其他图片文件。');
    return;
  }
  let added = 0;
  for (const file of files) {
    try {
      await savePhoto({ id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`, name: file.name, blob: file, createdAt: Date.now() + added });
      added += 1;
    } catch (error) {
      console.error(error);
      showToast('保存失败，可能是浏览器空间不足。');
      break;
    }
  }
  photos = await getAllPhotos();
  renderGallery();
  if (added) showToast(`已添加 ${added} 张照片`);
  fileInput.value = '';
}

function openPhoto(index) {
  if (!photos.length) return;
  currentPhotoIndex = (index + photos.length) % photos.length;
  const photo = photos[currentPhotoIndex];
  const url = URL.createObjectURL(photo.blob);
  const oldUrl = document.querySelector('#lightboxImage').dataset.objectUrl;
  if (oldUrl) URL.revokeObjectURL(oldUrl);
  const image = document.querySelector('#lightboxImage');
  image.src = url;
  image.alt = photo.name;
  image.dataset.objectUrl = url;
  document.querySelector('#lightboxCaption').textContent = `${photo.name} · ${formatDate(photo.createdAt)}`;
  document.querySelector('#previousPhoto').hidden = photos.length < 2;
  document.querySelector('#nextPhoto').hidden = photos.length < 2;
  if (!lightbox.open) lightbox.showModal();
}

function closeLightbox() {
  const image = document.querySelector('#lightboxImage');
  const url = image.dataset.objectUrl;
  if (url) URL.revokeObjectURL(url);
  image.removeAttribute('src');
  delete image.dataset.objectUrl;
  lightbox.close();
}

async function deleteCurrentPhoto() {
  const photo = photos[currentPhotoIndex];
  if (!photo) return;
  try {
    await removePhoto(photo.id);
    photos = await getAllPhotos();
    if (!photos.length) {
      closeLightbox();
    } else {
      currentPhotoIndex = Math.min(currentPhotoIndex, photos.length - 1);
      openPhoto(currentPhotoIndex);
    }
    renderGallery();
    showToast('照片已删除');
  } catch (error) {
    console.error(error);
    showToast('删除失败，请稍后再试。');
  }
}

function chooseFiles() {
  fileInput.click();
}

document.querySelector('#addButton').addEventListener('click', chooseFiles);
document.querySelector('#emptyAddButton').addEventListener('click', chooseFiles);
fileInput.addEventListener('change', (event) => addFiles(event.target.files));

dropZone.addEventListener('click', chooseFiles);
dropZone.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    chooseFiles();
  }
});
['dragenter', 'dragover'].forEach((eventName) => dropZone.addEventListener(eventName, (event) => {
  event.preventDefault();
  dropZone.classList.add('dragging');
}));
['dragleave', 'drop'].forEach((eventName) => dropZone.addEventListener(eventName, (event) => {
  event.preventDefault();
  dropZone.classList.remove('dragging');
}));
dropZone.addEventListener('drop', (event) => addFiles(event.dataTransfer.files));

gallery.addEventListener('click', (event) => {
  const card = event.target.closest('.photo-card');
  if (card) openPhoto(Number(card.dataset.index));
});
gallery.addEventListener('keydown', (event) => {
  if ((event.key === 'Enter' || event.key === ' ') && event.target.matches('.photo-card')) {
    event.preventDefault();
    openPhoto(Number(event.target.dataset.index));
  }
});
document.querySelector('#closeLightbox').addEventListener('click', closeLightbox);
document.querySelector('#previousPhoto').addEventListener('click', () => openPhoto(currentPhotoIndex - 1));
document.querySelector('#nextPhoto').addEventListener('click', () => openPhoto(currentPhotoIndex + 1));
document.querySelector('#deletePhoto').addEventListener('click', deleteCurrentPhoto);
lightbox.addEventListener('click', (event) => {
  if (event.target === lightbox) closeLightbox();
});
lightbox.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowLeft') openPhoto(currentPhotoIndex - 1);
  if (event.key === 'ArrowRight') openPhoto(currentPhotoIndex + 1);
});

(async function init() {
  try {
    db = await openDatabase();
    photos = await getAllPhotos();
    renderGallery();
  } catch (error) {
    console.error(error);
    showToast(error.message || '相册初始化失败，请使用较新的浏览器打开。');
  }
})();
