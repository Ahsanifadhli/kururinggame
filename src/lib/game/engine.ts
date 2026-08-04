// ─────────────────────────────────────────────────────────────
//  Kururing Game Engine — TypeScript / HTML5 Canvas
//  Port dari versi Python/Pygame
// ─────────────────────────────────────────────────────────────

// ── Constants ────────────────────────────────────────────────
const GW = 1024; // Game Width
const GH = 768;  // Game Height
const PLAYER_ANIM_DELAY   = 0.05;
const ENEMY_ANIM_DELAY    = 0.08;
const COLLISION_DELAY     = 0.09;
const COLLISION_DURATION  = 5.0;
const INVINCIBILITY_DUR   = 2.0;
const POWERUP_MAX_CHARGE  = 3;
const POWERUP_STARS_NEED  = 5;
const PLAYER_BASE_SPEED   = 5;
const ENEMY_BASE_SPEED    = 1.5;

export const POWERUP_DURATION: Record<PowerUpType, number> = {
  shield: 5, freeze: 3, speed: 5,
};
export const POWERUP_ICONS: Record<PowerUpType, string> = {
  shield: '🛡', freeze: '❄', speed: '⚡',
};
export const POWERUP_COLORS: Record<PowerUpType, string> = {
  shield: '#50a0ff', freeze: '#a0dcff', speed: '#ffdc50',
};
export const POWERUP_LABELS: Record<PowerUpType, string> = {
  shield: 'SHIELD AKTIF! (5s)',
  freeze: 'MUSUH DIBEKUKAN! (3s)',
  speed:  'SPEED BOOST! (5s)',
};

// ── Types ────────────────────────────────────────────────────
export type GameState   = 'loading' | 'menu' | 'playing' | 'game_over';
export type PowerUpType = 'shield' | 'freeze' | 'speed';

export interface GameStats {
  state:             GameState;
  lives:             number;
  stars:             number;
  highScore:         number;
  powerupCharges:    PowerUpType[];
  activePowerup:     PowerUpType | null;
  powerupTimeLeft:   number;
  powerupDuration:   number;
  collisionActive:   boolean;
  collisionTimeLeft: number;
  notif:             { text: string; color: string; alpha: number } | null;
  newHighScore:      boolean;
  hasCharge:         boolean;
}

// ── Asset Loader ─────────────────────────────────────────────
function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload  = () => res(img);
    img.onerror = rej;
    img.src = src;
  });
}

async function loadFrames(
  folder: string, prefix: string, count: number, scale = 1
): Promise<HTMLImageElement[]> {
  const promises = Array.from({ length: count }, (_, i) => {
    const n = String(i + 1).padStart(2, '0');
    return loadImg(`/assets/${folder}/${prefix}_${n}.png`).then(img => {
      if (scale === 1) return img;
      const c = document.createElement('canvas');
      c.width  = Math.round(img.naturalWidth  * scale);
      c.height = Math.round(img.naturalHeight * scale);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      return new Promise<HTMLImageElement>((r) => {
        const out = new Image();
        out.onload = () => r(out);
        out.src = c.toDataURL();
      });
    });
  });
  return Promise.all(promises);
}

// Enemy uses the exact same source art as the player (identical sprite files),
// so tint it red once at load time — cheap, and makes "who is the threat" instant.
function tintImage(img: HTMLImageElement, rgba: string): Promise<HTMLImageElement> {
  const c = document.createElement('canvas');
  c.width  = img.width;
  c.height = img.height;
  const cx = c.getContext('2d')!;
  cx.drawImage(img, 0, 0);
  cx.globalCompositeOperation = 'source-atop';
  cx.fillStyle = rgba;
  cx.fillRect(0, 0, c.width, c.height);
  return new Promise((r) => {
    const out = new Image();
    out.onload = () => r(out);
    out.src = c.toDataURL();
  });
}

// ── Sprite Animator ───────────────────────────────────────────
class SpriteAnimator {
  private _frame = 0;
  private _t     = 0;
  constructor(public frames: HTMLImageElement[], public delay: number) {}
  get image() { return this.frames[this._frame]; }
  update(dt: number) {
    this._t += dt;
    if (this._t >= this.delay) {
      this._t = 0;
      this._frame = (this._frame + 1) % this.frames.length;
    }
  }
}

// ── Rect Collision Helper ────────────────────────────────────
function rectsOverlap(
  ax: number, ay: number, aw: number, ah: number,
  bx: number, by: number, bw: number, bh: number,
  inflate = 0
): boolean {
  return ax - inflate < bx + bw + inflate &&
         ax + aw + inflate > bx - inflate &&
         ay - inflate < by + bh + inflate &&
         ay + ah + inflate > by - inflate;
}

// ── Player ───────────────────────────────────────────────────
class PlayerEntity {
  x: number; y: number;
  w: number; h: number;
  lives  = 3;
  inv    = false;
  invT   = 0;
  visible = true;
  blinkT = 0;
  afterimages: { x: number; y: number; img: HTMLImageElement; a: number }[] = [];
  private afterT = 0;
  animator: SpriteAnimator;

  constructor(frames: HTMLImageElement[]) {
    this.w = frames[0].width;
    this.h = frames[0].height;
    this.x = GW / 2 - this.w / 2;
    this.y = GH / 2 - this.h / 2;
    this.animator = new SpriteAnimator(frames, PLAYER_ANIM_DELAY);
  }

  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  update(keys: Set<string>, dt: number, speedMult: number) {
    const spd = PLAYER_BASE_SPEED * speedMult;
    if (keys.has('ArrowLeft')  || keys.has('KeyA')) this.x -= spd;
    if (keys.has('ArrowRight') || keys.has('KeyD')) this.x += spd;
    if (keys.has('ArrowUp')    || keys.has('KeyW')) this.y -= spd;
    if (keys.has('ArrowDown')  || keys.has('KeyS')) this.y += spd;
    this.x = Math.max(0, Math.min(GW - this.w, this.x));
    this.y = Math.max(0, Math.min(GH - this.h, this.y));
    this.animator.update(dt);
    this._updateInv(dt);

    // Afterimage trail (speed boost)
    if (speedMult > 1) {
      this.afterT += dt;
      if (this.afterT >= 0.04) {
        this.afterT = 0;
        this.afterimages.push({ x: this.x, y: this.y, img: this.animator.image, a: 150 });
      }
    }
    this.afterimages = this.afterimages
      .map(a => ({ ...a, a: a.a - 20 }))
      .filter(a => a.a > 0);
  }

  updateBlink(dt: number) {
    this.animator.update(dt);
    this._updateInv(dt);
  }

  private _updateInv(dt: number) {
    if (!this.inv) return;
    this.invT -= dt;
    this.blinkT += dt;
    if (this.blinkT >= 0.1) { this.blinkT = 0; this.visible = !this.visible; }
    if (this.invT <= 0) { this.inv = false; this.visible = true; }
  }

  startInv() {
    this.inv = true; this.invT = INVINCIBILITY_DUR;
    this.blinkT = 0; this.visible = true;
  }

  canBeHit(shieldActive: boolean) {
    return !this.inv && !shieldActive;
  }

  reset() {
    this.x = GW / 2 - this.w / 2;
    this.y = GH / 2 - this.h / 2;
    this.afterimages = [];
  }
}

// ── Enemy ────────────────────────────────────────────────────
class EnemyEntity {
  x: number; y: number;
  w: number; h: number;
  dirX = 1; dirY = 1;
  changeCount = 0;
  animator: SpriteAnimator;

  constructor(frames: HTMLImageElement[]) {
    this.w = frames[0].width;
    this.h = frames[0].height;
    const p = EnemyEntity.edgePos(this.w, this.h);
    this.x = p.x; this.y = p.y;
    this.dirX = Math.random() > .5 ? 1 : -1;
    this.dirY = Math.random() > .5 ? 1 : -1;
    this.animator = new SpriteAnimator(frames, ENEMY_ANIM_DELAY);
  }

  static edgePos(w: number, h: number) {
    const side = Math.floor(Math.random() * 4);
    switch (side) {
      case 0: return { x: Math.random() * (GW - w), y: 0 };
      case 1: return { x: Math.random() * (GW - w), y: GH - h };
      case 2: return { x: 0, y: Math.random() * (GH - h) };
      default:return { x: GW - w, y: Math.random() * (GH - h) };
    }
  }

  respawn() {
    const p = EnemyEntity.edgePos(this.w, this.h);
    this.x = p.x; this.y = p.y;
  }

  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  update(pcx: number, pcy: number, dt: number, frozen: boolean) {
    this.animator.update(dt);
    if (frozen) return;
    if (Math.random() < .02 || this.changeCount <= 0) {
      this.dirX = pcx > this.cx ? 1 : -1;
      this.dirY = pcy > this.cy ? 1 : -1;
      this.changeCount = 30;
    } else { this.changeCount--; }
    this.x += this.dirX * ENEMY_BASE_SPEED;
    this.y += this.dirY * ENEMY_BASE_SPEED;
    if (this.x < 0)          { this.x = 0;          this.dirX *= -1; }
    if (this.x + this.w > GW){ this.x = GW - this.w; this.dirX *= -1; }
    if (this.y < 0)          { this.y = 0;          this.dirY *= -1; }
    if (this.y + this.h > GH){ this.y = GH - this.h; this.dirY *= -1; }
  }
}

// ── Star ─────────────────────────────────────────────────────
class StarEntity {
  x = 0; y = 0;
  constructor(public img: HTMLImageElement) { this.respawn(); }
  get w() { return this.img.width; }
  get h() { return this.img.height; }

  respawn(avoid: Array<{ x: number; y: number; w: number; h: number }> = []) {
    const M = 80;
    for (let i = 0; i < 60; i++) {
      const x = M + Math.random() * (GW - M * 2 - this.w);
      const y = M + 80 + Math.random() * (GH - M * 2 - 80 - this.h);
      const safe = avoid.every(a => !rectsOverlap(x, y, this.w, this.h, a.x, a.y, a.w, a.h, 50));
      if (safe) { this.x = x; this.y = y; return; }
    }
    this.x = M + Math.random() * (GW - M * 2);
    this.y = M + 80 + Math.random() * (GH - M * 2 - 80);
  }
}

// ── Power-up Manager ─────────────────────────────────────────
class PowerUpManager {
  charges:   PowerUpType[] = [];
  active:    PowerUpType | null = null;
  timer      = 0;
  threshold  = POWERUP_STARS_NEED;

  get shieldOn() { return this.active === 'shield'; }
  get freezeOn() { return this.active === 'freeze'; }
  get speedOn()  { return this.active === 'speed'; }
  get timeLeft() { return Math.max(0, this.timer); }
  get hasCharge(){ return this.charges.length > 0; }

  reset() { this.charges = []; this.active = null; this.timer = 0; this.threshold = POWERUP_STARS_NEED; }

  update(dt: number) {
    if (!this.active) return;
    this.timer -= dt;
    if (this.timer <= 0) { this.active = null; this.timer = 0; }
  }

  checkReward(stars: number): PowerUpType | null {
    if (stars >= this.threshold && this.charges.length < POWERUP_MAX_CHARGE) {
      const types: PowerUpType[] = ['shield', 'freeze', 'speed'];
      const pu = types[Math.floor(Math.random() * 3)];
      this.charges.push(pu);
      this.threshold += POWERUP_STARS_NEED;
      return pu;
    }
    while (stars >= this.threshold) this.threshold += POWERUP_STARS_NEED;
    return null;
  }

  activate(): boolean {
    if (!this.charges.length || this.active) return false;
    this.active = this.charges.shift()!;
    this.timer  = POWERUP_DURATION[this.active];
    return true;
  }
}

// ── Collision Animation ───────────────────────────────────────
class CollisionAnim {
  frame   = 0;
  animT   = 0;
  elapsed = 0;
  active  = false;
  x = 0; y = 0;
  constructor(public frames: HTMLImageElement[]) {}
  get img()     { return this.frames[this.frame]; }
  get timeLeft(){ return Math.max(0, COLLISION_DURATION - this.elapsed); }
  start(cx: number, cy: number) {
    this.frame = 0; this.animT = 0; this.elapsed = 0; this.active = true;
    this.x = cx - this.img.width / 2;
    this.y = cy - this.img.height / 2;
  }
  update(dt: number) {
    if (!this.active) return;
    this.elapsed += dt;
    if (this.elapsed >= COLLISION_DURATION) { this.active = false; return; }
    this.animT += dt;
    if (this.animT >= COLLISION_DELAY) {
      this.animT = 0;
      this.frame = (this.frame + 1) % this.frames.length;
    }
  }
}

// ── Notification Manager ──────────────────────────────────────
class NotifManager {
  msgs: { text: string; color: string; t: number; max: number }[] = [];
  add(text: string, color = '#ffdc32', dur = 2.5) {
    this.msgs.push({ text, color, t: dur, max: dur });
  }
  update(dt: number) {
    this.msgs = this.msgs.filter(m => { m.t -= dt; return m.t > 0; });
  }
  get current() {
    if (!this.msgs.length) return null;
    const m = this.msgs[this.msgs.length - 1];
    return { text: m.text, color: m.color, alpha: Math.min(1, m.t / m.max) };
  }
}

// ── Drawing Helpers ───────────────────────────────────────────
function drawHeart(ctx: CanvasRenderingContext2D, cx: number, cy: number, filled: boolean, size = 22) {
  const r = size / 2;
  ctx.fillStyle = filled ? '#dc3250' : '#502840';
  ctx.beginPath(); ctx.arc(cx - r/2, cy - r/4, r/2, 0, Math.PI*2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + r/2, cy - r/4, r/2, 0, Math.PI*2); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - r, cy - r/4);
  ctx.lineTo(cx + r, cy - r/4);
  ctx.lineTo(cx, cy + r);
  ctx.closePath(); ctx.fill();
}

interface BgParticle { x: number; y: number; r: number; phase: number; speed: number; }

function makeBgParticles(count: number): BgParticle[] {
  return Array.from({ length: count }, () => ({
    x:     Math.random() * GW,
    y:     Math.random() * GH,
    r:     0.6 + Math.random() * 1.8,
    phase: Math.random() * Math.PI * 2,
    speed: 6 + Math.random() * 14,
  }));
}

// Slow-shifting nebula gradient + drifting starfield so the backdrop keeps
// feeling alive during long sessions instead of a single static gradient.
function drawBg(ctx: CanvasRenderingContext2D, particles: BgParticle[], elapsed: number, dt: number) {
  const cyclePos  = (elapsed % 60) / 60;
  const hueShift  = Math.sin(cyclePos * Math.PI * 2) * 20;
  const grad = ctx.createLinearGradient(0, 0, 0, GH);
  grad.addColorStop(0, `hsl(${248 + hueShift}, 55%, 11%)`);
  grad.addColorStop(1, `hsl(${262 + hueShift}, 50%, 22%)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, GW, GH);

  ctx.save();
  ctx.fillStyle = '#ffffff';
  for (const p of particles) {
    p.y += p.speed * dt;
    if (p.y > GH) { p.y = 0; p.x = Math.random() * GW; }
    const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(elapsed * 1.5 + p.phase));
    ctx.globalAlpha = twinkle * 0.8;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawShield(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  const t = performance.now() / 1000;
  // Outer glow ring
  ctx.save();
  ctx.strokeStyle = 'rgba(80,160,255,0.7)';
  ctx.lineWidth   = 3;
  ctx.shadowColor = '#50a0ff';
  ctx.shadowBlur  = 15;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  // Inner fill
  ctx.fillStyle = 'rgba(80,160,255,0.10)';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  // Orbiting dots
  for (let i = 0; i < 4; i++) {
    const a = t * 3 + i * (Math.PI / 2);
    ctx.fillStyle = 'rgba(200,240,255,0.9)';
    ctx.beginPath();
    ctx.arc(cx + r * Math.cos(a), cy + r * Math.sin(a), 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ── Sound ─────────────────────────────────────────────────────
function createAudio(src: string, volume = 0.8): HTMLAudioElement {
  const a = new Audio(src);
  a.volume = volume;
  return a;
}

// ─────────────────────────────────────────────────────────────
//  Main Game Engine
// ─────────────────────────────────────────────────────────────
export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx:    CanvasRenderingContext2D;
  private onStats: (s: GameStats) => void;

  // Assets
  private playerFrames:    HTMLImageElement[] = [];
  private enemyFrames:     HTMLImageElement[] = [];
  private collisionFrames: HTMLImageElement[] = [];
  private starImg!:         HTMLImageElement;
  private sfx!:             HTMLAudioElement;

  // Game objects
  private player!:    PlayerEntity;
  private enemy!:     EnemyEntity;
  private stars!:     StarEntity[];
  private powerup!:   PowerUpManager;
  private colAnim!:   CollisionAnim;
  private notif!:     NotifManager;

  // State
  private _state:       GameState = 'loading';
  private stars_count   = 0;
  private highScore:    number;
  private newHighScore  = false;
  private keys          = new Set<string>();
  private raf:          number | null = null;
  private lastT         = 0;
  private bgElapsed     = 0;
  private bgParticles   = makeBgParticles(80);
  private lastEmitT     = 0;
  private lastEmitState: GameState = 'loading';

  constructor(canvas: HTMLCanvasElement, onStats: (s: GameStats) => void) {
    this.canvas   = canvas;
    this.ctx      = canvas.getContext('2d')!;
    this.onStats  = onStats;
    this.highScore = +(localStorage.getItem('herta_hi') ?? 0);
  }

  // ── Asset Loading ─────────────────────────────────────────
  async loadAssets() {
    this._state = 'loading';
    const [pf, ef, cf, si] = await Promise.all([
      loadFrames('Herta Player',    'Player',           6, 0.3),
      loadFrames('Herta Enemy',     'Enemy',            6, 0.3),
      loadFrames('Herta Collision', 'Herta_Collision',  5, 0.5),
      loadImg('/assets/Star/star.png').then(img => {
        const c = document.createElement('canvas');
        c.width  = Math.round(img.naturalWidth  * 0.5);
        c.height = Math.round(img.naturalHeight * 0.5);
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
        return new Promise<HTMLImageElement>(r => {
          const o = new Image(); o.onload = () => r(o); o.src = c.toDataURL();
        });
      }),
    ]);
    this.playerFrames    = pf;
    // Enemy art is byte-identical to the player's — tint it red so the two
    // are never mistaken for each other, no new art needed.
    this.enemyFrames     = await Promise.all(ef.map(f => tintImage(f, 'rgba(220,40,60,0.55)')));
    this.collisionFrames = cf;
    this.starImg         = si as HTMLImageElement;
    try { this.sfx = createAudio('/assets/kururing.mp3', 0.8); } catch {}
    this._state = 'menu';
    this._initObjects();
  }

  // ── Object Init ──────────────────────────────────────────
  private _initObjects() {
    this.player     = new PlayerEntity(this.playerFrames);
    this.enemy      = new EnemyEntity(this.enemyFrames);
    this.powerup    = new PowerUpManager();
    this.colAnim    = new CollisionAnim(this.collisionFrames);
    this.notif      = new NotifManager();
    this.stars_count = 0;
    this.newHighScore = false;
    this.stars = [];
    const avoid = [
      { x: this.player.x, y: this.player.y, w: this.player.w, h: this.player.h },
      { x: this.enemy.x,  y: this.enemy.y,  w: this.enemy.w,  h: this.enemy.h },
    ];
    for (let i = 0; i < 3; i++) {
      const s = new StarEntity(this.starImg);
      s.respawn(avoid);
      avoid.push({ x: s.x, y: s.y, w: s.w, h: s.h });
      this.stars.push(s);
    }
  }

  // ── Game Loop ─────────────────────────────────────────────
  // HUD stats feed a React setState — emitting every rAF frame (60/s) forces
  // the overlay (blur/shadow-heavy) to reconcile 60x/s, which is the main
  // source of jank. 24/s is smooth for numbers/timers and cuts that by more
  // than half; state transitions still emit immediately regardless.
  private static readonly STATS_EMIT_INTERVAL = 1000 / 24;

  start() {
    this.lastT = performance.now();
    const loop = (ts: number) => {
      const dt = Math.min((ts - this.lastT) / 1000, 0.05);
      this.lastT = ts;
      this._update(dt);
      this._draw(dt);
      if (ts - this.lastEmitT >= GameEngine.STATS_EMIT_INTERVAL || this._state !== this.lastEmitState) {
        this.lastEmitT     = ts;
        this.lastEmitState = this._state;
        this._emitStats();
      }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  destroy() {
    if (this.raf !== null) cancelAnimationFrame(this.raf);
  }

  // ── Input ─────────────────────────────────────────────────
  handleKeyDown(code: string) {
    this.keys.add(code);
    if (this._state === 'menu' && code === 'Enter') {
      this._startPlaying();
    }
    if (this._state === 'playing' && code === 'Space') {
      if (this.powerup.activate()) {
        this.notif.add(
          `${POWERUP_ICONS[this.powerup.active!]} ${POWERUP_LABELS[this.powerup.active!]}`,
          POWERUP_COLORS[this.powerup.active!]
        );
      }
    }
    if (this._state === 'playing' && code === 'Escape') {
      this._state = 'menu';
    }
    if (this._state === 'game_over' && code === 'KeyM') {
      this._state = 'menu';
    }
  }

  handleKeyUp(code: string) {
    this.keys.delete(code);
  }

  startPlaying() { this._startPlaying(); }

  private _startPlaying() {
    this._initObjects();
    this._state = 'playing';
  }

  // ── Update ────────────────────────────────────────────────
  private _update(dt: number) {
    if (this._state !== 'playing') return;
    this.powerup.update(dt);
    this.notif.update(dt);

    if (this.colAnim.active) {
      this.colAnim.update(dt);
      this.player.updateBlink(dt);
      if (!this.colAnim.active) {
        this.player.reset();
        this.enemy.respawn();
        this.player.startInv();
      }
      return;
    }

    this.player.update(this.keys, dt, this.powerup.speedOn ? 2 : 1);
    this.enemy.update(this.player.cx, this.player.cy, dt, this.powerup.freezeOn);

    // Star collection
    const avoid = [
      { x: this.player.x, y: this.player.y, w: this.player.w, h: this.player.h },
      { x: this.enemy.x,  y: this.enemy.y,  w: this.enemy.w,  h: this.enemy.h  },
    ];
    for (const star of this.stars) {
      if (rectsOverlap(this.player.x, this.player.y, this.player.w, this.player.h,
                       star.x, star.y, star.w, star.h)) {
        this.stars_count++;
        star.respawn(avoid);
        try { this.sfx?.cloneNode ? (this.sfx.cloneNode(true) as HTMLAudioElement).play().catch(() => {}) : this.sfx?.play().catch(() => {}); }
        catch {}
        const pu = this.powerup.checkReward(this.stars_count);
        if (pu) {
          this.notif.add(`Reward! ${POWERUP_ICONS[pu]} ${pu[0].toUpperCase() + pu.slice(1)}`, POWERUP_COLORS[pu]);
        }
      }
    }

    // Enemy collision
    if (this.player.canBeHit(this.powerup.shieldOn)) {
      if (rectsOverlap(this.player.x, this.player.y, this.player.w, this.player.h,
                       this.enemy.x,  this.enemy.y,  this.enemy.w,  this.enemy.h)) {
        this.colAnim.start(
          (this.player.cx + this.enemy.cx) / 2,
          (this.player.cy + this.enemy.cy) / 2,
        );
        this.player.lives--;
        if (this.player.lives <= 0) {
          if (this.stars_count > this.highScore) {
            this.highScore = this.stars_count;
            this.newHighScore = true;
            localStorage.setItem('herta_hi', String(this.highScore));
          }
          this._state = 'game_over';
        }
      }
    }
  }

  // ── Draw ──────────────────────────────────────────────────
  private _draw(dt: number) {
    const ctx = this.ctx;
    this.bgElapsed += dt;
    drawBg(ctx, this.bgParticles, this.bgElapsed, dt);

    if (this._state === 'loading') {
      ctx.fillStyle = '#a080ff';
      ctx.font = 'bold 28px Arial';
      ctx.textAlign = 'center';
      ctx.fillText('Memuat aset...', GW / 2, GH / 2);
      return;
    }

    if (this._state === 'menu') { this._drawMenu(); return; }
    if (this._state === 'game_over') { this._drawGameOver(); return; }

    // ── Playing ──────────────────────────────────────────
    // Stars
    for (const star of this.stars) {
      ctx.drawImage(star.img, star.x, star.y);
    }

    if (this.colAnim.active) {
      ctx.drawImage(this.colAnim.img, this.colAnim.x, this.colAnim.y);
      // Countdown text
      const sisa = Math.ceil(this.colAnim.timeLeft);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = '18px Arial';
      ctx.textAlign = 'center';
      ctx.fillText(`Hati-hati! Kembali dalam ${sisa} detik...`, GW / 2, GH - 30);
    } else {
      // Afterimages
      for (const af of this.player.afterimages) {
        ctx.globalAlpha = af.a / 255;
        ctx.drawImage(af.img, af.x, af.y);
      }
      ctx.globalAlpha = 1;

      // Player
      if (this.player.visible) {
        ctx.drawImage(this.player.animator.image, this.player.x, this.player.y);
      }
      // Shield effect
      if (this.powerup.shieldOn) {
        const r = Math.max(this.player.w, this.player.h) / 2 + 14;
        drawShield(ctx, this.player.cx, this.player.cy, r);
      }

      // Enemy — pulsing red ring reinforces the red tint so it always
      // reads as the threat, even mid-animation or partly offscreen.
      const auraR = Math.max(this.enemy.w, this.enemy.h) / 2 + 6 + Math.sin(this.bgElapsed * 4) * 3;
      ctx.save();
      ctx.strokeStyle = 'rgba(220,40,60,0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(this.enemy.cx, this.enemy.cy, auraR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.drawImage(this.enemy.animator.image, this.enemy.x, this.enemy.y);
      if (this.powerup.freezeOn) {
        ctx.fillStyle = 'rgba(100,180,255,0.35)';
        ctx.fillRect(this.enemy.x, this.enemy.y, this.enemy.w, this.enemy.h);
        ctx.fillStyle = '#a0dcff';
        ctx.font = 'bold 14px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('❄ FROZEN', this.enemy.cx, this.enemy.y - 8);
      }
    }

    // ESC hint
    ctx.fillStyle = 'rgba(150,150,150,0.7)';
    ctx.font = '14px Arial';
    ctx.textAlign = 'left';
    ctx.fillText('ESC: Menu', 10, GH - 12);
  }

  private _drawMenu() {
    const ctx = this.ctx;
    // Title
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'bold 60px Arial';
    ctx.fillStyle = '#502890';
    ctx.fillText('KURURING GAME', GW / 2 + 4, GH / 2 - 206);
    ctx.fillStyle = '#dc9cff';
    ctx.fillText('KURURING GAME', GW / 2, GH / 2 - 210);

    ctx.font = 'bold 26px Arial';
    ctx.fillStyle = '#ffdc32';
    ctx.fillText(`High Score: ${this.highScore}`, GW / 2, GH / 2 - 148);

    // Instructions panel
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.roundRect(GW/2 - 220, GH/2 - 120, 440, 200, 12);
    ctx.fill();

    const controls = [
      ['ENTER',           'Mulai Game'],
      ['← ↑ ↓ → / WASD', 'Gerak Player'],
      ['SPACE',           'Aktifkan Power-Up'],
      ['ESC',             'Kembali ke Menu'],
    ];
    ctx.font = '18px Arial';
    let y = GH/2 - 93;
    for (const [key, desc] of controls) {
      ctx.fillStyle = '#ffdc32'; ctx.textAlign = 'left';
      ctx.fillText(key, GW/2 - 205, y);
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'right';
      ctx.fillText(desc, GW/2 + 205, y);
      y += 38;
    }

    // Power-up legend
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.roundRect(GW/2 - 220, GH/2 + 92, 440, 38, 8);
    ctx.fill();
    ctx.font = '15px Arial';
    ctx.textAlign = 'center';
    const legend = [
      { icon: '🛡', label: 'Shield 5s', color: '#50a0ff' },
      { icon: '❄', label: 'Freeze 3s', color: '#a0dcff' },
      { icon: '⚡', label: 'Speed 5s',  color: '#ffdc50' },
    ];
    let lx = GW/2 - 145;
    for (const { icon, label, color } of legend) {
      ctx.fillStyle = color;
      ctx.fillText(`${icon} ${label}`, lx, GH/2 + 118);
      lx += 148;
    }

    ctx.fillStyle = 'rgba(190,190,190,0.7)';
    ctx.font = '14px Arial';
    ctx.fillText('Kumpulkan 5 bintang → dapat 1 charge power-up (max 3)', GW/2, GH/2 + 148);
    ctx.restore();
  }

  private _drawGameOver() {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, GW, GH);
    ctx.textAlign = 'center';

    ctx.font = 'bold 60px Arial';
    ctx.fillStyle = '#dc3250';
    ctx.fillText('GAME OVER', GW/2, GH/2 - 165);

    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.roundRect(GW/2 - 220, GH/2 - 120, 440, 180, 12);
    ctx.fill();

    if (this.newHighScore) {
      ctx.font = 'bold 22px Arial';
      ctx.fillStyle = '#ffdc32';
      ctx.fillText('✨ HIGH SCORE BARU! ✨', GW/2, GH/2 - 90);
    }
    const ly = this.newHighScore ? GH/2 - 52 : GH/2 - 70;
    ctx.font = 'bold 24px Arial';
    ctx.fillStyle = '#ffdc32';
    ctx.fillText(`Bintang terkumpul: ${this.stars_count}`, GW/2, ly);
    ctx.fillStyle = '#82a0ff';
    ctx.fillText(`High Score: ${this.highScore}`, GW/2, ly + 50);

    ctx.font = '16px Arial';
    ctx.fillStyle = 'rgba(200,200,200,0.8)';
    ctx.fillText('M — Menu Utama', GW/2, GH/2 + 90);
    ctx.restore();
  }

  // ── Emit stats to React ───────────────────────────────────
  private _emitStats() {
    this.onStats({
      state:             this._state,
      lives:             this.player?.lives ?? 3,
      stars:             this.stars_count,
      highScore:         this.highScore,
      powerupCharges:    this.powerup?.charges ?? [],
      activePowerup:     this.powerup?.active ?? null,
      powerupTimeLeft:   this.powerup?.timeLeft ?? 0,
      powerupDuration:   this.powerup?.active ? POWERUP_DURATION[this.powerup.active] : 1,
      collisionActive:   this.colAnim?.active ?? false,
      collisionTimeLeft: this.colAnim?.timeLeft ?? 0,
      notif:             this.notif?.current ?? null,
      newHighScore:      this.newHighScore,
      hasCharge:         this.powerup?.hasCharge ?? false,
    });
  }

  // ── Public getters ────────────────────────────────────────
  get state() { return this._state; }
  get finalStars() { return this.stars_count; }
}
