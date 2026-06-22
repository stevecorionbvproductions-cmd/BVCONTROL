import { blobToImage, ensurePageUrl, pageFromDrawable } from './image.js';
import { $, $$, clamp, distance } from './utils.js';

export class ViewerController {
  constructor(onSaveCrop) {
    this.onSaveCrop = onSaveCrop;
    this.stage = $('#viewerStage');
    this.image = $('#viewerImage');
    this.cropRectElement = $('#cropRect');
    this.page = null;
    this.context = null;
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.pointers = new Map();
    this.pinchStartDistance = 0;
    this.pinchStartZoom = 1;
    this.lastTapAt = 0;
    this.pointerMoved = false;
    this.cropMode = false;
    this.cropRect = null;
    this.cropDrag = null;
    this.bindGestures();
    this.bindCropHandles();
    this.image.addEventListener('load', () => this.updateTransform());
  }

  open(page, context, title) {
    this.page = page;
    this.context = context;
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.exitCrop();
    $('#viewerTitle').textContent = title;
    this.image.src = ensurePageUrl(page);
    $('#viewerModal').classList.remove('hidden');
    document.body.classList.add('no-scroll');
    requestAnimationFrame(() => this.updateTransform());
  }

  close() {
    this.exitCrop();
    $('#viewerModal').classList.add('hidden');
    document.body.classList.remove('no-scroll');
    this.page = null;
    this.context = null;
    this.pointers.clear();
  }

  enterCrop() {
    if (!this.page || this.cropMode) return;
    this.cropMode = true;
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.updateTransform();
    $('#cropLayer').classList.remove('hidden');
    $('#viewerNormalActions').classList.add('hidden');
    $('#viewerCropActions').classList.remove('hidden');
    $('#viewerHelp').textContent = 'Déplacez les quatre coins, puis choisissez comment enregistrer.';
    requestAnimationFrame(() => this.initializeCrop(false));
  }

  exitCrop() {
    this.cropMode = false;
    this.cropRect = null;
    this.cropDrag = null;
    $('#cropLayer').classList.add('hidden');
    $('#viewerNormalActions').classList.remove('hidden');
    $('#viewerCropActions').classList.add('hidden');
    $('#viewerHelp').textContent = 'Pincez pour zoomer. Double-touchez pour recadrer.';
  }

  async saveCrop(mode) {
    if (!this.page || !this.cropRect) return;
    const stageRect = this.stage.getBoundingClientRect();
    const imageRect = this.image.getBoundingClientRect();
    const sourceCrop = {
      x: ((this.cropRect.left + stageRect.left) - imageRect.left) * (this.page.width / imageRect.width),
      y: ((this.cropRect.top + stageRect.top) - imageRect.top) * (this.page.height / imageRect.height),
      width: (this.cropRect.right - this.cropRect.left) * (this.page.width / imageRect.width),
      height: (this.cropRect.bottom - this.cropRect.top) * (this.page.height / imageRect.height)
    };
    const sourceImage = await blobToImage(this.page.blob);
    const croppedPage = await pageFromDrawable(sourceImage, sourceCrop, { maxSide: 3400, quality: 0.97 });
    await this.onSaveCrop({ mode, page: croppedPage, context: this.context });
    this.close();
  }

  updateTransform() {
    if (!this.image.src) return;
    const maxX = Math.max(0, (this.image.clientWidth * this.zoom - this.stage.clientWidth) / 2 + 24);
    const maxY = Math.max(0, (this.image.clientHeight * this.zoom - this.stage.clientHeight) / 2 + 24);
    this.panX = clamp(this.panX, -maxX, maxX);
    this.panY = clamp(this.panY, -maxY, maxY);
    this.image.style.transform = `translate(calc(-50% + ${this.panX}px), calc(-50% + ${this.panY}px)) scale(${this.zoom})`;
  }

  initializeCrop(preserve = false) {
    const stageRect = this.stage.getBoundingClientRect();
    const imageRect = this.image.getBoundingClientRect();
    if (!imageRect.width || !imageRect.height) return;
    if (!preserve || !this.cropRect) {
      const marginX = Math.max(20, imageRect.width * 0.1);
      const marginY = Math.max(20, imageRect.height * 0.1);
      this.cropRect = {
        left: imageRect.left - stageRect.left + marginX,
        top: imageRect.top - stageRect.top + marginY,
        right: imageRect.right - stageRect.left - marginX,
        bottom: imageRect.bottom - stageRect.top - marginY
      };
    }
    this.constrainCrop(imageRect, stageRect);
    this.renderCrop();
  }

  renderCrop() {
    const rect = this.cropRect;
    if (!rect) return;
    this.cropRectElement.style.left = `${rect.left}px`;
    this.cropRectElement.style.top = `${rect.top}px`;
    this.cropRectElement.style.width = `${rect.right - rect.left}px`;
    this.cropRectElement.style.height = `${rect.bottom - rect.top}px`;
  }

  constrainCrop(imageRect, stageRect) {
    const minX = imageRect.left - stageRect.left;
    const minY = imageRect.top - stageRect.top;
    const maxX = imageRect.right - stageRect.left;
    const maxY = imageRect.bottom - stageRect.top;
    const minSize = 48;
    this.cropRect.left = clamp(this.cropRect.left, minX, maxX - minSize);
    this.cropRect.top = clamp(this.cropRect.top, minY, maxY - minSize);
    this.cropRect.right = clamp(this.cropRect.right, this.cropRect.left + minSize, maxX);
    this.cropRect.bottom = clamp(this.cropRect.bottom, this.cropRect.top + minSize, maxY);
  }

  bindGestures() {
    this.stage.addEventListener('pointerdown', event => {
      if (this.cropMode) return;
      this.stage.setPointerCapture?.(event.pointerId);
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      this.pointerMoved = false;
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.pinchStartDistance = distance(a, b);
        this.pinchStartZoom = this.zoom;
      }
    });

    this.stage.addEventListener('pointermove', event => {
      if (this.cropMode || !this.pointers.has(event.pointerId)) return;
      const previous = this.pointers.get(event.pointerId);
      const current = { x: event.clientX, y: event.clientY };
      this.pointers.set(event.pointerId, current);
      if (Math.abs(current.x - previous.x) + Math.abs(current.y - previous.y) > 4) this.pointerMoved = true;
      if (this.pointers.size === 1 && this.zoom > 1) {
        this.panX += current.x - previous.x;
        this.panY += current.y - previous.y;
        this.updateTransform();
      } else if (this.pointers.size === 2 && this.pinchStartDistance) {
        const [a, b] = [...this.pointers.values()];
        this.zoom = clamp(this.pinchStartZoom * distance(a, b) / this.pinchStartDistance, 1, 5);
        this.updateTransform();
      }
    });

    const endPointer = event => {
      this.pointers.delete(event.pointerId);
      if (this.pointers.size < 2) this.pinchStartDistance = 0;
      if (!this.cropMode && !this.pointerMoved && event.pointerType !== 'mouse') {
        const now = Date.now();
        if (now - this.lastTapAt < 320) {
          this.lastTapAt = 0;
          this.enterCrop();
        } else {
          this.lastTapAt = now;
        }
      }
    };
    this.stage.addEventListener('pointerup', endPointer);
    this.stage.addEventListener('pointercancel', endPointer);
    this.stage.addEventListener('dblclick', () => this.enterCrop());
    this.stage.addEventListener('wheel', event => {
      if (this.cropMode) return;
      event.preventDefault();
      this.zoom = clamp(this.zoom + (event.deltaY < 0 ? 0.2 : -0.2), 1, 5);
      this.updateTransform();
    }, { passive: false });
  }

  bindCropHandles() {
    $$('.crop-handle').forEach(handle => {
      handle.addEventListener('pointerdown', event => {
        if (!this.cropMode) return;
        event.stopPropagation();
        handle.setPointerCapture?.(event.pointerId);
        this.cropDrag = { pointerId: event.pointerId, corner: handle.dataset.corner };
      });
      handle.addEventListener('pointermove', event => {
        if (!this.cropDrag || this.cropDrag.pointerId !== event.pointerId || !this.cropRect) return;
        const stageRect = this.stage.getBoundingClientRect();
        const imageRect = this.image.getBoundingClientRect();
        const x = clamp(event.clientX - stageRect.left, imageRect.left - stageRect.left, imageRect.right - stageRect.left);
        const y = clamp(event.clientY - stageRect.top, imageRect.top - stageRect.top, imageRect.bottom - stageRect.top);
        const minSize = 48;
        const rect = this.cropRect;
        switch (this.cropDrag.corner) {
          case 'tl': rect.left = Math.min(x, rect.right - minSize); rect.top = Math.min(y, rect.bottom - minSize); break;
          case 'tr': rect.right = Math.max(x, rect.left + minSize); rect.top = Math.min(y, rect.bottom - minSize); break;
          case 'br': rect.right = Math.max(x, rect.left + minSize); rect.bottom = Math.max(y, rect.top + minSize); break;
          case 'bl': rect.left = Math.min(x, rect.right - minSize); rect.bottom = Math.max(y, rect.top + minSize); break;
        }
        this.constrainCrop(imageRect, stageRect);
        this.renderCrop();
      });
      const endDrag = event => {
        if (this.cropDrag?.pointerId === event.pointerId) this.cropDrag = null;
      };
      handle.addEventListener('pointerup', endDrag);
      handle.addEventListener('pointercancel', endDrag);
    });

    window.addEventListener('resize', () => {
      if (this.cropMode) requestAnimationFrame(() => this.initializeCrop(true));
    });
  }
}
