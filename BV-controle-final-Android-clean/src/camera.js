import { pageFromDrawable } from './image.js';
import { $, clamp, distance, toast } from './utils.js';

export class CameraController {
  constructor(onCapture) {
    this.onCapture = onCapture;
    this.video = $('#cameraVideo');
    this.stage = $('#cameraStage');
    this.slider = $('#zoomSlider');
    this.value = $('#zoomValue');
    this.counter = $('#cameraCounter');
    this.flash = $('#cameraFlash');
    this.stream = null;
    this.track = null;
    this.captured = 0;
    this.zoom = 1;
    this.minZoom = 1;
    this.maxZoom = 4;
    this.hardwareZoom = false;
    this.pointers = new Map();
    this.pinchStartDistance = 0;
    this.pinchStartZoom = 1;
    this.lastTapAt = 0;
    this.bindGestures();
  }

  async open() {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Caméra non disponible');
    this.captured = 0;
    this.counter.textContent = '0 photo ajoutée';
    $('#cameraModal').classList.remove('hidden');
    document.body.classList.add('no-scroll');

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 2560 },
          height: { ideal: 1440 }
        },
        audio: false
      });
      this.video.srcObject = this.stream;
      this.track = this.stream.getVideoTracks()[0] || null;
      await this.video.play();
      await this.initializeZoom();
    } catch (error) {
      this.close();
      throw error;
    }
  }

  close() {
    this.pointers.clear();
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = null;
    this.track = null;
    this.video.pause();
    this.video.srcObject = null;
    this.video.style.transform = '';
    $('#cameraModal').classList.add('hidden');
    document.body.classList.remove('no-scroll');
  }

  async capture() {
    if (!this.video.videoWidth || !this.video.videoHeight) return;
    const crop = this.hardwareZoom ? null : this.digitalZoomCrop();
    const page = await pageFromDrawable(this.video, crop, { maxSide: 3400, quality: 0.96 });
    this.captured += 1;
    this.counter.textContent = `${this.captured} photo${this.captured > 1 ? 's' : ''} ajoutée${this.captured > 1 ? 's' : ''}`;
    this.flash.classList.add('show');
    setTimeout(() => this.flash.classList.remove('show'), 130);
    await this.onCapture(page);
  }

  async initializeZoom() {
    this.zoom = 1;
    this.hardwareZoom = false;
    this.minZoom = 1;
    this.maxZoom = 4;

    const capabilities = this.track?.getCapabilities?.() || {};
    if (capabilities.zoom) {
      this.hardwareZoom = true;
      this.minZoom = Math.max(1, Number(capabilities.zoom.min) || 1);
      this.maxZoom = Math.max(this.minZoom, Number(capabilities.zoom.max) || 4);
      this.zoom = clamp(Number(this.track.getSettings?.().zoom) || this.minZoom, this.minZoom, this.maxZoom);
    }

    this.slider.min = String(this.minZoom);
    this.slider.max = String(this.maxZoom);
    this.slider.step = this.hardwareZoom ? '0.1' : '0.05';
    await this.setZoom(this.zoom);
  }

  async setZoom(next) {
    this.zoom = clamp(Number(next) || 1, this.minZoom, this.maxZoom);
    this.slider.value = String(this.zoom);
    this.value.textContent = `${this.zoom.toFixed(this.zoom % 1 ? 1 : 0)}×`;

    if (this.hardwareZoom && this.track) {
      try {
        await this.track.applyConstraints({ advanced: [{ zoom: this.zoom }] });
        this.video.style.transform = '';
        return;
      } catch (error) {
        console.warn('Zoom matériel indisponible, zoom numérique utilisé.', error);
        this.hardwareZoom = false;
        this.minZoom = 1;
        this.maxZoom = 4;
        this.slider.min = '1';
        this.slider.max = '4';
      }
    }
    this.video.style.transform = `scale(${this.zoom})`;
  }

  digitalZoomCrop() {
    const width = this.video.videoWidth;
    const height = this.video.videoHeight;
    const cropWidth = width / this.zoom;
    const cropHeight = height / this.zoom;
    return {
      x: (width - cropWidth) / 2,
      y: (height - cropHeight) / 2,
      width: cropWidth,
      height: cropHeight
    };
  }

  bindGestures() {
    this.slider.addEventListener('input', event => this.setZoom(event.target.value));
    $('#zoomInBtn').addEventListener('click', () => this.setZoom(this.zoom + 0.25));
    $('#zoomOutBtn').addEventListener('click', () => this.setZoom(this.zoom - 0.25));

    this.stage.addEventListener('pointerdown', event => {
      this.stage.setPointerCapture?.(event.pointerId);
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.pinchStartDistance = distance(a, b);
        this.pinchStartZoom = this.zoom;
      }
    });

    this.stage.addEventListener('pointermove', event => {
      if (!this.pointers.has(event.pointerId)) return;
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (this.pointers.size === 2 && this.pinchStartDistance) {
        const [a, b] = [...this.pointers.values()];
        const factor = distance(a, b) / this.pinchStartDistance;
        this.setZoom(this.pinchStartZoom * factor);
      }
    });

    const endPointer = event => {
      this.pointers.delete(event.pointerId);
      if (this.pointers.size < 2) this.pinchStartDistance = 0;
      if (event.pointerType !== 'mouse' && this.pointers.size === 0) {
        const now = Date.now();
        if (now - this.lastTapAt < 320) {
          this.setZoom(this.zoom < 1.6 ? Math.min(2, this.maxZoom) : 1);
          this.lastTapAt = 0;
        } else {
          this.lastTapAt = now;
        }
      }
    };
    this.stage.addEventListener('pointerup', endPointer);
    this.stage.addEventListener('pointercancel', endPointer);
    this.stage.addEventListener('dblclick', () => this.setZoom(this.zoom < 1.6 ? Math.min(2, this.maxZoom) : 1));
  }
}
