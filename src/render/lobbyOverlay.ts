import {
  DEFAULT_DIFFICULTY,
  DEFAULT_DURATION_MINUTES,
  DIFFICULTIES,
  DIFFICULTY_ORDER,
  DURATION_OPTIONS,
  type DifficultyId,
} from '../data/gameConfig';
import {
  DEFAULT_VEHICLE,
  VEHICLES,
  VEHICLE_ORDER,
  type VehicleTypeId,
} from '../data/vehicles';
import {
  DEFAULT_PRIMARY_WEAPON,
  PRIMARY_WEAPONS,
  PRIMARY_WEAPON_ORDER,
  type PrimaryWeaponId,
} from '../data/weapons';
import {
  CONVOY_MAX_PLAYERS,
  normalizeRoomCode,
  sanitizePlayerName,
  type LobbySettings,
  type LobbyStateSnapshot,
  type LobbyUpdatePlayerPayload,
  type LobbyUpdateSettingsPayload,
} from '../net/convoyProtocol';

const PLAYER_NAME_KEY = 'survive_the_mid_player_name_v1';

function loadPlayerName(): string {
  try {
    const raw = window.localStorage.getItem(PLAYER_NAME_KEY);
    return sanitizePlayerName(raw, 'Pemain');
  } catch {
    return 'Pemain';
  }
}

function savePlayerName(name: string): void {
  try {
    window.localStorage.setItem(PLAYER_NAME_KEY, name);
  } catch {
    // ignore storage errors
  }
}

export interface LobbyOverlayCallbacks {
  onCreateRoom: (opts: {
    name: string;
    vehicleType: VehicleTypeId;
    weaponId: PrimaryWeaponId;
    difficulty: DifficultyId;
    durationMinutes: number;
  }) => Promise<void>;
  onJoinRoom: (opts: {
    code: string;
    name: string;
    vehicleType: VehicleTypeId;
    weaponId: PrimaryWeaponId;
  }) => Promise<void>;
  onUpdatePlayer: (patch: LobbyUpdatePlayerPayload) => void;
  onUpdateSettings: (patch: LobbyUpdateSettingsPayload) => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
  onClose: () => void;
  onUiClick?: () => void;
}

export class LobbyOverlay {
  private readonly overlay: HTMLDivElement;
  private readonly entryView: HTMLDivElement;
  private readonly roomView: HTMLDivElement;
  private readonly statusEl: HTMLDivElement;
  private readonly nameInput: HTMLInputElement;
  private readonly codeInput: HTMLInputElement;
  private readonly createBtn: HTMLButtonElement;
  private readonly joinBtn: HTMLButtonElement;
  private readonly closeBtn: HTMLButtonElement;

  private readonly roomCodeValueEl: HTMLSpanElement;
  private readonly copyCodeBtn: HTMLButtonElement;
  private readonly copyLinkBtn: HTMLButtonElement;
  private readonly countBadgeEl: HTMLSpanElement;
  private readonly playerSlotsEl: HTMLDivElement;
  private readonly vehicleBtns = new Map<VehicleTypeId, HTMLButtonElement>();
  private readonly weaponBtns = new Map<PrimaryWeaponId, HTMLButtonElement>();
  private readonly diffBtns = new Map<DifficultyId, HTMLButtonElement>();
  private readonly durBtns = new Map<number, HTMLButtonElement>();
  private readonly settingsNoteEl: HTMLDivElement;
  private readonly primaryActionBtn: HTMLButtonElement;
  private readonly leaveRoomBtn: HTMLButtonElement;

  private readonly callbacks: LobbyOverlayCallbacks;
  private localSessionId = '';
  private selectedVehicle: VehicleTypeId = DEFAULT_VEHICLE;
  private selectedWeapon: PrimaryWeaponId = DEFAULT_PRIMARY_WEAPON;
  private selectedDifficulty: DifficultyId = DEFAULT_DIFFICULTY;
  private selectedDuration: number = DEFAULT_DURATION_MINUTES;
  private currentLobby: LobbyStateSnapshot | null = null;
  private busy = false;
  private isOpen = false;
  private copyResetTimer = 0;

  constructor(container: HTMLElement, callbacks: LobbyOverlayCallbacks) {
    this.callbacks = callbacks;

    this.overlay = document.createElement('div');
    this.overlay.id = 'lobby-overlay';
    this.overlay.className = 'comic-overlay is-lobby-overlay';

    const card = document.createElement('div');
    card.className = 'lobby-card';

    const header = document.createElement('div');
    header.className = 'lobby-header';
    const title = document.createElement('h2');
    title.className = 'lobby-title';
    title.textContent = 'MABAR KONVOI';
    this.closeBtn = document.createElement('button');
    this.closeBtn.type = 'button';
    this.closeBtn.className = 'lobby-close-btn';
    this.closeBtn.textContent = '✕';
    this.closeBtn.title = 'Tutup';
    this.closeBtn.addEventListener('click', () => {
      callbacks.onUiClick?.();
      if (this.currentLobby) {
        callbacks.onLeaveRoom();
      } else {
        callbacks.onClose();
      }
      this.closeBtn.blur();
    });
    header.appendChild(title);
    header.appendChild(this.closeBtn);

    this.statusEl = document.createElement('div');
    this.statusEl.className = 'lobby-status';

    // -------- ENTRY VIEW (CREATE OR JOIN BY CODE) --------
    this.entryView = document.createElement('div');
    this.entryView.className = 'lobby-entry-view';

    const nameField = document.createElement('label');
    nameField.className = 'lobby-field';
    const nameLbl = document.createElement('span');
    nameLbl.className = 'lobby-field-label';
    nameLbl.textContent = 'NAMA PEMAIN';
    this.nameInput = document.createElement('input');
    this.nameInput.type = 'text';
    this.nameInput.className = 'lobby-input';
    this.nameInput.maxLength = 16;
    this.nameInput.placeholder = 'Nama kamu';
    this.nameInput.value = loadPlayerName();
    this.nameInput.addEventListener('change', () => {
      const clean = sanitizePlayerName(this.nameInput.value, 'Pemain');
      this.nameInput.value = clean;
      savePlayerName(clean);
    });
    nameField.appendChild(nameLbl);
    nameField.appendChild(this.nameInput);

    this.createBtn = document.createElement('button');
    this.createBtn.type = 'button';
    this.createBtn.className = 'lobby-btn is-primary';
    this.createBtn.textContent = 'BUAT ROOM BARU';
    this.createBtn.addEventListener('click', () => {
      callbacks.onUiClick?.();
      void this.handleCreateClick();
      this.createBtn.blur();
    });

    const divider = document.createElement('div');
    divider.className = 'lobby-divider';
    divider.textContent = 'ATAU GABUNG DENGAN KODE';

    const joinRow = document.createElement('div');
    joinRow.className = 'lobby-join-row';
    this.codeInput = document.createElement('input');
    this.codeInput.type = 'text';
    this.codeInput.className = 'lobby-input is-code';
    this.codeInput.maxLength = 6;
    this.codeInput.placeholder = 'KODE ROOM';
    this.codeInput.autocomplete = 'off';
    this.codeInput.spellcheck = false;
    this.codeInput.addEventListener('input', () => {
      this.codeInput.value = normalizeRoomCode(this.codeInput.value);
    });
    this.codeInput.addEventListener('keydown', (e) => {
      if (e.code === 'Enter') {
        e.preventDefault();
        void this.handleJoinClick();
      }
    });

    this.joinBtn = document.createElement('button');
    this.joinBtn.type = 'button';
    this.joinBtn.className = 'lobby-btn is-secondary';
    this.joinBtn.textContent = 'GABUNG';
    this.joinBtn.addEventListener('click', () => {
      callbacks.onUiClick?.();
      void this.handleJoinClick();
      this.joinBtn.blur();
    });
    joinRow.appendChild(this.codeInput);
    joinRow.appendChild(this.joinBtn);

    const entryFooter = document.createElement('div');
    entryFooter.className = 'lobby-entry-footer';
    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'lobby-btn is-ghost';
    backBtn.textContent = 'KEMBALI';
    backBtn.addEventListener('click', () => {
      callbacks.onUiClick?.();
      callbacks.onClose();
      backBtn.blur();
    });
    entryFooter.appendChild(backBtn);

    this.entryView.appendChild(nameField);
    this.entryView.appendChild(this.createBtn);
    this.entryView.appendChild(divider);
    this.entryView.appendChild(joinRow);
    this.entryView.appendChild(entryFooter);

    // -------- ROOM VIEW (CONNECTED IN LOBBY) --------
    this.roomView = document.createElement('div');
    this.roomView.className = 'lobby-room-view';

    const codeBar = document.createElement('div');
    codeBar.className = 'lobby-code-bar';
    const codeGroup = document.createElement('div');
    codeGroup.className = 'lobby-code-group';
    const codeCaption = document.createElement('span');
    codeCaption.className = 'lobby-code-caption';
    codeCaption.textContent = 'KODE';
    this.roomCodeValueEl = document.createElement('span');
    this.roomCodeValueEl.className = 'lobby-code-value';
    this.roomCodeValueEl.textContent = '------';
    codeGroup.appendChild(codeCaption);
    codeGroup.appendChild(this.roomCodeValueEl);

    const copyGroup = document.createElement('div');
    copyGroup.className = 'lobby-copy-group';
    this.copyCodeBtn = document.createElement('button');
    this.copyCodeBtn.type = 'button';
    this.copyCodeBtn.className = 'lobby-chip-btn';
    this.copyCodeBtn.textContent = 'SALIN KODE';
    this.copyCodeBtn.addEventListener('click', () => {
      this.copyText(this.currentLobby?.roomCode ?? '', this.copyCodeBtn, 'SALIN KODE');
      this.copyCodeBtn.blur();
    });
    this.copyLinkBtn = document.createElement('button');
    this.copyLinkBtn.type = 'button';
    this.copyLinkBtn.className = 'lobby-chip-btn is-gold';
    this.copyLinkBtn.textContent = 'SALIN LINK';
    this.copyLinkBtn.addEventListener('click', () => {
      const code = this.currentLobby?.roomCode ?? '';
      const url = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(code)}`;
      this.copyText(url, this.copyLinkBtn, 'SALIN LINK');
      this.copyLinkBtn.blur();
    });
    copyGroup.appendChild(this.copyCodeBtn);
    copyGroup.appendChild(this.copyLinkBtn);
    codeBar.appendChild(codeGroup);
    codeBar.appendChild(copyGroup);

    const bodyGrid = document.createElement('div');
    bodyGrid.className = 'lobby-room-grid';

    // Left: 4 Player Slots
    const rosterPanel = document.createElement('div');
    rosterPanel.className = 'lobby-panel';
    const rosterHead = document.createElement('div');
    rosterHead.className = 'lobby-panel-head';
    const rosterLbl = document.createElement('span');
    rosterLbl.textContent = 'PEMAIN';
    this.countBadgeEl = document.createElement('span');
    this.countBadgeEl.className = 'lobby-count-badge';
    this.countBadgeEl.textContent = `0/${CONVOY_MAX_PLAYERS}`;
    rosterHead.appendChild(rosterLbl);
    rosterHead.appendChild(this.countBadgeEl);
    this.playerSlotsEl = document.createElement('div');
    this.playerSlotsEl.className = 'lobby-player-slots';
    rosterPanel.appendChild(rosterHead);
    rosterPanel.appendChild(this.playerSlotsEl);

    // Right: Local Loadout + Host Settings
    const configCol = document.createElement('div');
    configCol.className = 'lobby-config-col';

    const loadoutPanel = document.createElement('div');
    loadoutPanel.className = 'lobby-panel';
    const loadoutHead = document.createElement('div');
    loadoutHead.className = 'lobby-panel-head';
    loadoutHead.textContent = 'LOADOUT KAMU';
    const vehRow = document.createElement('div');
    vehRow.className = 'lobby-pill-row';
    for (const vId of VEHICLE_ORDER) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lobby-pill';
      btn.textContent = VEHICLES[vId].name.toUpperCase();
      btn.addEventListener('click', () => {
        this.selectedVehicle = vId;
        callbacks.onUiClick?.();
        callbacks.onUpdatePlayer({ vehicleType: vId });
        this.syncLocalPills();
        btn.blur();
      });
      this.vehicleBtns.set(vId, btn);
      vehRow.appendChild(btn);
    }
    const wepRow = document.createElement('div');
    wepRow.className = 'lobby-pill-row is-wrap';
    for (const wId of PRIMARY_WEAPON_ORDER) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lobby-pill is-compact';
      btn.textContent = PRIMARY_WEAPONS[wId].shortLabel.toUpperCase();
      btn.title = PRIMARY_WEAPONS[wId].name;
      btn.addEventListener('click', () => {
        this.selectedWeapon = wId;
        callbacks.onUiClick?.();
        callbacks.onUpdatePlayer({ weaponId: wId });
        this.syncLocalPills();
        btn.blur();
      });
      this.weaponBtns.set(wId, btn);
      wepRow.appendChild(btn);
    }
    loadoutPanel.appendChild(loadoutHead);
    loadoutPanel.appendChild(vehRow);
    loadoutPanel.appendChild(wepRow);

    const settingsPanel = document.createElement('div');
    settingsPanel.className = 'lobby-panel';
    const settingsHead = document.createElement('div');
    settingsHead.className = 'lobby-panel-head';
    settingsHead.textContent = 'PENGATURAN ROOM';
    const diffRow = document.createElement('div');
    diffRow.className = 'lobby-pill-row';
    for (const dId of DIFFICULTY_ORDER) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lobby-pill';
      btn.textContent = DIFFICULTIES[dId].label.toUpperCase();
      btn.addEventListener('click', () => {
        callbacks.onUiClick?.();
        callbacks.onUpdateSettings({ difficulty: dId });
        btn.blur();
      });
      this.diffBtns.set(dId, btn);
      diffRow.appendChild(btn);
    }
    const durRow = document.createElement('div');
    durRow.className = 'lobby-pill-row';
    for (const opt of DURATION_OPTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lobby-pill is-compact';
      btn.textContent = opt.isEndless ? '∞' : `${opt.minutes}M`;
      btn.addEventListener('click', () => {
        callbacks.onUiClick?.();
        callbacks.onUpdateSettings({ durationMinutes: opt.minutes });
        btn.blur();
      });
      this.durBtns.set(opt.minutes, btn);
      durRow.appendChild(btn);
    }
    this.settingsNoteEl = document.createElement('div');
    this.settingsNoteEl.className = 'lobby-settings-note';
    settingsPanel.appendChild(settingsHead);
    settingsPanel.appendChild(diffRow);
    settingsPanel.appendChild(durRow);
    settingsPanel.appendChild(this.settingsNoteEl);

    configCol.appendChild(loadoutPanel);
    configCol.appendChild(settingsPanel);
    bodyGrid.appendChild(rosterPanel);
    bodyGrid.appendChild(configCol);

    const roomFooter = document.createElement('div');
    roomFooter.className = 'lobby-room-footer';
    this.leaveRoomBtn = document.createElement('button');
    this.leaveRoomBtn.type = 'button';
    this.leaveRoomBtn.className = 'lobby-btn is-ghost';
    this.leaveRoomBtn.textContent = 'KELUAR ROOM';
    this.leaveRoomBtn.addEventListener('click', () => {
      callbacks.onUiClick?.();
      callbacks.onLeaveRoom();
      this.leaveRoomBtn.blur();
    });
    this.primaryActionBtn = document.createElement('button');
    this.primaryActionBtn.type = 'button';
    this.primaryActionBtn.className = 'lobby-btn is-primary';
    this.primaryActionBtn.textContent = 'MULAI KONVOI';
    this.primaryActionBtn.addEventListener('click', () => {
      callbacks.onUiClick?.();
      this.handlePrimaryRoomAction();
      this.primaryActionBtn.blur();
    });
    roomFooter.appendChild(this.leaveRoomBtn);
    roomFooter.appendChild(this.primaryActionBtn);

    this.roomView.appendChild(codeBar);
    this.roomView.appendChild(bodyGrid);
    this.roomView.appendChild(roomFooter);

    card.appendChild(header);
    card.appendChild(this.statusEl);
    card.appendChild(this.entryView);
    card.appendChild(this.roomView);
    this.overlay.appendChild(card);
    container.appendChild(this.overlay);

    this.syncViewMode();
  }

  public open(defaults: {
    vehicleType: VehicleTypeId;
    weaponId: PrimaryWeaponId;
    difficulty: DifficultyId;
    durationMinutes: number;
    prefillCode?: string;
  }): void {
    this.selectedVehicle = defaults.vehicleType;
    this.selectedWeapon = defaults.weaponId;
    this.selectedDifficulty = defaults.difficulty;
    this.selectedDuration = defaults.durationMinutes;
    if (defaults.prefillCode) {
      this.codeInput.value = normalizeRoomCode(defaults.prefillCode);
    }
    this.setStatus(null);
    this.isOpen = true;
    this.overlay.classList.add('is-visible');
    this.syncViewMode();
    this.syncLocalPills();
  }

  public close(): void {
    this.isOpen = false;
    this.overlay.classList.remove('is-visible');
    this.currentLobby = null;
    this.localSessionId = '';
    this.setBusy(false);
    this.setStatus(null);
    this.syncViewMode();
  }

  public getIsOpen(): boolean {
    return this.isOpen;
  }

  public setLocalSessionId(sessionId: string): void {
    this.localSessionId = sessionId;
  }

  public setLobbyState(snapshot: LobbyStateSnapshot | null): void {
    this.currentLobby = snapshot;
    this.syncViewMode();
    if (!snapshot) {
      return;
    }

    this.roomCodeValueEl.textContent = snapshot.roomCode;
    this.countBadgeEl.textContent = `${snapshot.players.length}/${CONVOY_MAX_PLAYERS}`;

    this.playerSlotsEl.textContent = '';
    for (let slot = 0; slot < CONVOY_MAX_PLAYERS; slot += 1) {
      const player = snapshot.players.find((p) => p.slot === slot);
      const row = document.createElement('div');
      row.className = `lobby-player-row${player ? '' : ' is-empty'}${player?.sessionId === this.localSessionId ? ' is-me' : ''}`;
      if (!player) {
        row.innerHTML = `<span class="lobby-slot-num">${slot + 1}</span><span class="lobby-empty-label">Kosong</span>`;
      } else {
        const badgeClass = player.isHost
          ? 'is-host'
          : player.ready
            ? 'is-ready'
            : 'is-wait';
        const badgeText = player.isHost
          ? 'HOST'
          : player.ready
            ? 'SIAP'
            : 'BELUM SIAP';
        const vName = VEHICLES[player.vehicleType].name;
        const wName = PRIMARY_WEAPONS[player.weaponId].shortLabel;
        row.innerHTML =
          `<span class="lobby-slot-num">${slot + 1}</span>` +
          `<div class="lobby-player-info">` +
          `<div class="lobby-player-name"></div>` +
          `<div class="lobby-player-loadout">${vName} · ${wName}</div>` +
          `</div>` +
          `<span class="lobby-ready-badge ${badgeClass}">${badgeText}</span>`;
        row.querySelector('.lobby-player-name')!.textContent =
          player.sessionId === this.localSessionId
            ? `${player.name} (Kamu)`
            : player.name;
      }
      this.playerSlotsEl.appendChild(row);
    }

    const me = snapshot.players.find((p) => p.sessionId === this.localSessionId);
    const isHost = snapshot.hostSessionId === this.localSessionId;
    if (me) {
      this.selectedVehicle = me.vehicleType;
      this.selectedWeapon = me.weaponId;
    }
    this.syncLocalPills();
    this.syncRoomSettings(snapshot.settings, isHost);

    if (isHost) {
      const allReady = snapshot.players.every((p) => p.isHost || p.ready);
      this.primaryActionBtn.textContent = 'MULAI KONVOI';
      this.primaryActionBtn.disabled = !allReady || this.busy;
      this.primaryActionBtn.classList.toggle('is-ready-state', false);
      this.settingsNoteEl.textContent = allReady
        ? 'Semua pemain siap.'
        : 'Menunggu semua pemain siap.';
    } else {
      const ready = Boolean(me?.ready);
      this.primaryActionBtn.textContent = ready ? 'BATAL SIAP' : 'SIAP';
      this.primaryActionBtn.disabled = this.busy;
      this.primaryActionBtn.classList.toggle('is-ready-state', ready);
      this.settingsNoteEl.textContent = 'Menunggu host memulai.';
    }
  }

  public setStatus(text: string | null, isError = false): void {
    if (!text) {
      this.statusEl.textContent = '';
      this.statusEl.classList.remove('is-visible', 'is-error');
      return;
    }
    this.statusEl.textContent = text;
    this.statusEl.classList.add('is-visible');
    this.statusEl.classList.toggle('is-error', isError);
  }

  public setBusy(busy: boolean): void {
    this.busy = busy;
    this.createBtn.disabled = busy;
    this.joinBtn.disabled = busy;
    this.nameInput.disabled = busy;
    this.codeInput.disabled = busy;
    if (this.currentLobby) {
      this.setLobbyState(this.currentLobby);
    }
  }

  private async handleCreateClick(): Promise<void> {
    if (this.busy) return;
    const name = sanitizePlayerName(this.nameInput.value, 'Pemain');
    this.nameInput.value = name;
    savePlayerName(name);
    this.setBusy(true);
    this.setStatus('Membuat room...');
    try {
      await this.callbacks.onCreateRoom({
        name,
        vehicleType: this.selectedVehicle,
        weaponId: this.selectedWeapon,
        difficulty: this.selectedDifficulty,
        durationMinutes: this.selectedDuration,
      });
      this.setStatus(null);
    } catch (err) {
      this.setStatus(
        err instanceof Error ? err.message : 'Gagal membuat room.',
        true,
      );
    } finally {
      this.setBusy(false);
    }
  }

  private async handleJoinClick(): Promise<void> {
    if (this.busy) return;
    const name = sanitizePlayerName(this.nameInput.value, 'Pemain');
    const code = normalizeRoomCode(this.codeInput.value);
    this.nameInput.value = name;
    this.codeInput.value = code;
    savePlayerName(name);
    if (code.length < 4) {
      this.setStatus('Masukkan kode room.', true);
      return;
    }
    this.setBusy(true);
    this.setStatus(`Bergabung ke ${code}...`);
    try {
      await this.callbacks.onJoinRoom({
        code,
        name,
        vehicleType: this.selectedVehicle,
        weaponId: this.selectedWeapon,
      });
      this.setStatus(null);
    } catch (err) {
      this.setStatus(
        err instanceof Error ? err.message : 'Gagal bergabung ke room.',
        true,
      );
    } finally {
      this.setBusy(false);
    }
  }

  private handlePrimaryRoomAction(): void {
    const snap = this.currentLobby;
    if (!snap) return;
    const isHost = snap.hostSessionId === this.localSessionId;
    if (isHost) {
      this.callbacks.onStartMatch();
    } else {
      const me = snap.players.find((p) => p.sessionId === this.localSessionId);
      this.callbacks.onUpdatePlayer({ ready: !me?.ready });
    }
  }

  private syncViewMode(): void {
    const inRoom = this.currentLobby !== null;
    this.entryView.style.display = inRoom ? 'none' : 'flex';
    this.roomView.style.display = inRoom ? 'flex' : 'none';
  }

  private syncLocalPills(): void {
    for (const [id, btn] of this.vehicleBtns) {
      btn.classList.toggle('is-active', id === this.selectedVehicle);
    }
    for (const [id, btn] of this.weaponBtns) {
      btn.classList.toggle('is-active', id === this.selectedWeapon);
    }
  }

  private syncRoomSettings(settings: LobbySettings, isHost: boolean): void {
    for (const [id, btn] of this.diffBtns) {
      btn.classList.toggle('is-active', id === settings.difficulty);
      btn.disabled = !isHost;
    }
    for (const [mins, btn] of this.durBtns) {
      btn.classList.toggle('is-active', mins === settings.durationMinutes);
      btn.disabled = !isHost;
    }
  }

  private copyText(text: string, btn: HTMLButtonElement, defaultLabel: string): void {
    if (!text) return;
    const onCopied = () => {
      btn.textContent = 'TERSALIN';
      if (this.copyResetTimer) {
        window.clearTimeout(this.copyResetTimer);
      }
      this.copyResetTimer = window.setTimeout(() => {
        this.copyCodeBtn.textContent = 'SALIN KODE';
        this.copyLinkBtn.textContent = 'SALIN LINK';
      }, 1500);
    };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      void navigator.clipboard.writeText(text).then(onCopied, () => {
        btn.textContent = defaultLabel;
      });
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        onCopied();
      } catch {
        // ignore fallback copy errors
      }
      ta.remove();
    }
  }

  public dispose(): void {
    if (this.copyResetTimer) {
      window.clearTimeout(this.copyResetTimer);
    }
    this.overlay.remove();
  }
}
