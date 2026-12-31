const SOFTWARE_RENDERER_REGEX =
  /swiftshader|llvmpipe|softpipe|microsoft basic render|software/i;

export class GpuWarning {
  private readonly element: HTMLDivElement | null = null;
  private readonly closeButton: HTMLButtonElement | null = null;
  private readonly onCloseBound: (() => void) | null = null;

  constructor(container: HTMLElement, rendererInfo: string) {
    if (!SOFTWARE_RENDERER_REGEX.test(rendererInfo)) {
      return;
    }

    const banner = document.createElement('div');
    banner.id = 'gpu-warning-banner';

    const text = document.createElement('span');
    text.textContent =
      'Akselerasi GPU browser belum aktif (software renderer terdeteksi). Buka chrome://settings/system lalu aktifkan "Use graphics acceleration" agar FPS lancar.';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'gpu-warning-close';
    closeBtn.textContent = 'TUTUP';

    const onClose = () => {
      banner.remove();
    };
    closeBtn.addEventListener('click', onClose);

    banner.appendChild(text);
    banner.appendChild(closeBtn);
    container.appendChild(banner);

    this.element = banner;
    this.closeButton = closeBtn;
    this.onCloseBound = onClose;
  }

  public dispose(): void {
    if (this.closeButton && this.onCloseBound) {
      this.closeButton.removeEventListener('click', this.onCloseBound);
    }
    this.element?.remove();
  }
}
