window.MG = window.MG || {};

(function (MG) {
  'use strict';

  const U = MG.U;

  const Touch = {
    enabled: false,
    initialized: false,
    moveX: 0,
    moveY: 0,
    moveId: null,
    moveOx: 0,
    moveOy: 0,
    maxR: 58,
    els: {},

    detectTouchDevice() {
      if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return true;
      if (navigator.maxTouchPoints && navigator.maxTouchPoints > 0) return true;
      return 'ontouchstart' in window;
    },

    vibrate(ms = 16) {
      try {
        if (navigator.vibrate) navigator.vibrate(ms);
      } catch (e) {}
    },

    init(game) {
      if (this.initialized) return;
      this.initialized = true;
      this.game = game;

      const ids = [
        'touch-controls',
        'joy-move-zone', 'joy-move-base', 'joy-move-knob',
        'tbtn-dash', 'tbtn-skill', 'tbtn-ult',
        'tcd-dash', 'tcd-skill', 'tcd-ult', 'tname-skill', 'tult-fill',
        'rotate-overlay', 'btn-dismiss-rotate',
      ];
      ids.forEach((id) => { this.els[id] = document.getElementById(id); });

      this.enabled = this.detectTouchDevice();
      this.applyTouchClass();

      window.addEventListener('touchstart', () => {
        MG.Audio.init();
        if (!this.enabled) {
          this.enabled = true;
          this.applyTouchClass();
          this.updateVisibility();
        }
      }, { once: true, passive: true });

      if (this.els['btn-dismiss-rotate']) {
        this.els['btn-dismiss-rotate'].addEventListener('click', () => {
          MG.Audio.click();
          document.body.classList.add('rotate-dismissed');
        });
      }

      document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });

      this.bindMoveJoystick();

      this.bindBtn(this.els['tbtn-dash'], () => {
        if (this.game.mode === 'playing') this.game.tryDash();
      });
      this.bindBtn(this.els['tbtn-skill'], () => {
        if (this.game.mode === 'playing') this.game.trySkill();
      });
      this.bindBtn(this.els['tbtn-ult'], () => {
        if (this.game.mode === 'playing') this.game.tryUlt();
      });

      this.updateVisibility();
    },

    toggleManual() {
      this.enabled = !this.enabled;
      this.resetStick();
      this.applyTouchClass();
      this.updateVisibility();
      return this.enabled;
    },

    applyTouchClass() {
      document.body.classList.toggle('touch-mode', this.enabled);
    },

    updateVisibility() {
      const show = this.enabled && this.game && this.game.mode === 'playing';
      if (this.els['touch-controls']) {
        this.els['touch-controls'].classList.toggle('hidden', !show);
      }
      if (!show) this.resetStick();
    },

    resetStick() {
      this.moveId = null;
      this.moveX = 0;
      this.moveY = 0;
      const base = this.els['joy-move-base'];
      const knob = this.els['joy-move-knob'];
      if (base && knob) {
        base.classList.remove('active');
        base.style.left = '';
        base.style.top = '';
        knob.style.transform = 'translate(0px, 0px)';
      }
    },

    bindMoveJoystick() {
      const zone = this.els['joy-move-zone'];
      const base = this.els['joy-move-base'];
      const knob = this.els['joy-move-knob'];
      if (!zone || !base || !knob) return;

      const start = (id, cx, cy) => {
        if (this.game.mode !== 'playing') return;
        MG.Audio.init();
        const rect = zone.getBoundingClientRect();
        const ox = U.clamp(cx - rect.left, 72, rect.width - 72);
        const oy = U.clamp(cy - rect.top, 72, rect.height - 72);
        base.style.left = `${ox}px`;
        base.style.top = `${oy}px`;
        base.classList.add('active');
        knob.style.transform = 'translate(0px, 0px)';
        this.moveId = id;
        this.moveOx = cx;
        this.moveOy = cy;
        this.moveX = 0;
        this.moveY = 0;
      };

      const move = (cx, cy) => {
        let dx = cx - this.moveOx;
        let dy = cy - this.moveOy;
        const d = Math.hypot(dx, dy);
        if (d > this.maxR) {
          dx = (dx / d) * this.maxR;
          dy = (dy / d) * this.maxR;
        }
        const dead = 0.09;
        this.moveX = d / this.maxR > dead ? dx / this.maxR : 0;
        this.moveY = d / this.maxR > dead ? dy / this.maxR : 0;
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
      };

      const end = (id) => {
        if (id === this.moveId) this.resetStick();
      };

      zone.addEventListener('touchstart', (e) => {
        e.preventDefault();
        for (const t of e.changedTouches) {
          if (this.moveId === null) start(t.identifier, t.clientX, t.clientY);
        }
      }, { passive: false });

      zone.addEventListener('touchmove', (e) => {
        e.preventDefault();
        for (const t of e.changedTouches) {
          if (t.identifier === this.moveId) move(t.clientX, t.clientY);
        }
      }, { passive: false });

      const onEnd = (e) => {
        for (const t of e.changedTouches) end(t.identifier);
      };
      zone.addEventListener('touchend', onEnd, { passive: false });
      zone.addEventListener('touchcancel', onEnd, { passive: false });

      zone.addEventListener('mousedown', (e) => {
        if (!this.enabled) return;
        e.preventDefault();
        start('mouse', e.clientX, e.clientY);
        const mm = (ev) => move(ev.clientX, ev.clientY);
        const mu = () => {
          end('mouse');
          window.removeEventListener('mousemove', mm);
          window.removeEventListener('mouseup', mu);
        };
        window.addEventListener('mousemove', mm);
        window.addEventListener('mouseup', mu);
      });
    },

    bindBtn(btn, action) {
      if (!btn) return;
      const fire = (e) => {
        e.preventDefault();
        e.stopPropagation();
        MG.Audio.init();
        this.vibrate(14);
        btn.classList.add('pressed');
        action();
      };
      const release = () => btn.classList.remove('pressed');
      btn.addEventListener('touchstart', fire, { passive: false });
      btn.addEventListener('touchend', release, { passive: false });
      btn.addEventListener('touchcancel', release, { passive: false });
      btn.addEventListener('mousedown', fire);
      btn.addEventListener('mouseup', release);
      btn.addEventListener('mouseleave', release);
    },

    updateHud() {
      if (!this.enabled || !this.game || !this.game.player) return;
      const p = this.game.player;
      const setCd = (btn, cdEl, rem) => {
        if (!btn || !cdEl) return;
        const cooling = rem > 0.05;
        btn.classList.toggle('cooling', cooling);
        cdEl.textContent = cooling ? rem.toFixed(1) : '';
      };
      setCd(this.els['tbtn-dash'], this.els['tcd-dash'], p.dashRecharge);
      setCd(this.els['tbtn-skill'], this.els['tcd-skill'], p.skillTimer);

      const ultBtn = this.els['tbtn-ult'];
      const ultCd = this.els['tcd-ult'];
      const ultFill = this.els['tult-fill'];
      if (ultBtn && ultCd && ultFill) {
        const pct = U.clamp(Math.floor(p.ultCharge), 0, 100);
        const ready = pct >= 100;
        ultBtn.classList.toggle('ult-ready', ready);
        ultFill.style.height = `${pct}%`;
        ultCd.textContent = ready ? '' : `${pct}%`;
      }
    },
  };

  MG.Touch = Touch;
})(window.MG);
