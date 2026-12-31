window.MG = window.MG || {};

(function (MG) {
  'use strict';

  const U = MG.U;

  const Touch = {
    enabled: false,
    autoAim: true,
    initialized: false,

    // 输出给主循环的标准化状态
    moveX: 0,
    moveY: 0,
    aimX: 0,
    aimY: 0,
    aimActive: false,
    firing: false,

    // 摇杆跟踪状态
    moveId: null,
    moveOx: 0,
    moveOy: 0,
    aimId: null,
    aimOx: 0,
    aimOy: 0,
    maxR: 52,

    els: {},

    detectTouchDevice() {
      if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return true;
      if (navigator.maxTouchPoints && navigator.maxTouchPoints > 0) return true;
      return 'ontouchstart' in window;
    },

    init(game) {
      if (this.initialized) return;
      this.initialized = true;
      this.game = game;

      const ids = [
        'touch-controls',
        'joy-move-zone', 'joy-move-base', 'joy-move-knob',
        'joy-aim-zone', 'joy-aim-base', 'joy-aim-knob',
        'tbtn-secondary', 'tbtn-dash', 'tbtn-skill', 'tbtn-vent', 'tbtn-auto',
        'tcd-secondary', 'tcd-dash', 'tcd-skill',
        'btn-touch-toggle', 'rotate-overlay', 'btn-dismiss-rotate',
      ];
      ids.forEach((id) => (this.els[id] = document.getElementById(id)));

      this.enabled = this.detectTouchDevice();
      this.applyTouchClass();

      // 首次真实触屏自动开启触控模式
      window.addEventListener('touchstart', () => {
        MG.Audio.init();
        if (!this.enabled) {
          this.enabled = true;
          this.applyTouchClass();
          this.updateVisibility();
        }
      }, { once: true, passive: true });

      // 绑定手动切换按钮（桌面/二合一设备调试用）
      if (this.els['btn-touch-toggle']) {
        this.els['btn-touch-toggle'].addEventListener('click', () => {
          MG.Audio.click();
          this.enabled = !this.enabled;
          this.resetSticks();
          this.applyTouchClass();
          this.updateVisibility();
        });
      }

      if (this.els['btn-dismiss-rotate']) {
        this.els['btn-dismiss-rotate'].addEventListener('click', () => {
          MG.Audio.click();
          document.body.classList.add('rotate-dismissed');
        });
      }

      // 禁止全局双指缩放/长按菜单
      document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
      document.addEventListener('dblclick', (e) => {
        if (this.enabled) e.preventDefault();
      }, { passive: false });

      this.bindJoystick(
        this.els['joy-move-zone'],
        this.els['joy-move-base'],
        this.els['joy-move-knob'],
        true
      );
      this.bindJoystick(
        this.els['joy-aim-zone'],
        this.els['joy-aim-base'],
        this.els['joy-aim-knob'],
        false
      );

      this.bindActionBtn(this.els['tbtn-secondary'], () => {
        if (this.game.mode === 'playing') this.game.trySecondary();
      }, true);
      this.bindActionBtn(this.els['tbtn-dash'], () => {
        if (this.game.mode === 'playing') this.game.tryDash();
      });
      this.bindActionBtn(this.els['tbtn-skill'], () => {
        if (this.game.mode === 'playing') this.game.trySkill();
      });
      this.bindActionBtn(this.els['tbtn-vent'], () => {
        if (this.game.mode === 'playing') this.game.tryActiveVent();
      });

      if (this.els['tbtn-auto']) {
        this.updateAutoBtn();
        const toggleAuto = (e) => {
          e.preventDefault();
          e.stopPropagation();
          MG.Audio.click();
          this.autoAim = !this.autoAim;
          this.updateAutoBtn();
          if (MG.UI) MG.UI.showToast(this.autoAim ? '自动锁敌辅助：已开启' : '自动锁敌辅助：已关闭', 1.4);
        };
        this.els['tbtn-auto'].addEventListener('touchstart', toggleAuto, { passive: false });
        this.els['tbtn-auto'].addEventListener('mousedown', toggleAuto);
      }

      this.updateVisibility();
    },

    applyTouchClass() {
      document.body.classList.toggle('touch-mode', this.enabled);
      if (this.els['btn-touch-toggle']) {
        this.els['btn-touch-toggle'].classList.toggle('active-on', this.enabled);
      }
    },

    updateAutoBtn() {
      const btn = this.els['tbtn-auto'];
      if (!btn) return;
      btn.classList.toggle('active', this.autoAim);
      btn.textContent = this.autoAim ? '锁敌 ON' : '锁敌 OFF';
    },

    updateVisibility() {
      const show = this.enabled && this.game && this.game.mode === 'playing';
      if (this.els['touch-controls']) {
        this.els['touch-controls'].classList.toggle('hidden', !show);
      }
      if (!show) this.resetSticks();
    },

    resetSticks() {
      this.moveId = null;
      this.aimId = null;
      this.moveX = 0;
      this.moveY = 0;
      this.aimX = 0;
      this.aimY = 0;
      this.aimActive = false;
      this.firing = false;
      this.placeKnob(this.els['joy-move-base'], this.els['joy-move-knob'], 0, 0, false);
      this.placeKnob(this.els['joy-aim-base'], this.els['joy-aim-knob'], 0, 0, false);
    },

    placeKnob(baseEl, knobEl, dx, dy, active) {
      if (!baseEl || !knobEl) return;
      baseEl.classList.toggle('active', active);
      knobEl.style.transform = `translate(${dx}px, ${dy}px)`;
    },

    bindJoystick(zone, baseEl, knobEl, isMove) {
      if (!zone) return;

      const start = (id, clientX, clientY) => {
        if (this.game.mode !== 'playing') return;
        MG.Audio.init();
        const rect = zone.getBoundingClientRect();
        // 以触点为圆心（动态浮标摇杆，各种手机握持尺寸都顺手）
        const ox = U.clamp(clientX - rect.left, 56, rect.width - 56);
        const oy = U.clamp(clientY - rect.top, 56, rect.height - 56);
        baseEl.style.left = `${ox}px`;
        baseEl.style.top = `${oy}px`;

        if (isMove) {
          this.moveId = id;
          this.moveOx = clientX;
          this.moveOy = clientY;
          this.moveX = 0;
          this.moveY = 0;
        } else {
          this.aimId = id;
          this.aimOx = clientX;
          this.aimOy = clientY;
          this.aimActive = true;
          this.firing = true;
        }
        this.placeKnob(baseEl, knobEl, 0, 0, true);
      };

      const move = (id, clientX, clientY) => {
        const ox = isMove ? this.moveOx : this.aimOx;
        const oy = isMove ? this.moveOy : this.aimOy;
        let dx = clientX - ox;
        let dy = clientY - oy;
        const d = Math.hypot(dx, dy);
        const maxR = this.maxR;
        if (d > maxR) {
          dx = (dx / d) * maxR;
          dy = (dy / d) * maxR;
        }
        const nx = d / maxR > 0.12 ? dx / maxR : 0;
        const ny = d / maxR > 0.12 ? dy / maxR : 0;

        if (isMove) {
          this.moveX = nx;
          this.moveY = ny;
        } else {
          if (Math.hypot(nx, ny) > 0.18) {
            this.aimX = nx;
            this.aimY = ny;
          }
          this.aimActive = true;
          this.firing = true;
        }
        this.placeKnob(baseEl, knobEl, dx, dy, true);
      };

      const end = (id) => {
        if (isMove && id === this.moveId) {
          this.moveId = null;
          this.moveX = 0;
          this.moveY = 0;
          this.placeKnob(baseEl, knobEl, 0, 0, false);
        } else if (!isMove && id === this.aimId) {
          this.aimId = null;
          this.aimActive = false;
          this.firing = false;
          this.placeKnob(baseEl, knobEl, 0, 0, false);
        }
      };

      zone.addEventListener('touchstart', (e) => {
        e.preventDefault();
        for (const t of e.changedTouches) {
          if (isMove && this.moveId === null) start(t.identifier, t.clientX, t.clientY);
          else if (!isMove && this.aimId === null) start(t.identifier, t.clientX, t.clientY);
        }
      }, { passive: false });

      zone.addEventListener('touchmove', (e) => {
        e.preventDefault();
        for (const t of e.changedTouches) {
          if (isMove && t.identifier === this.moveId) move(t.identifier, t.clientX, t.clientY);
          else if (!isMove && t.identifier === this.aimId) move(t.identifier, t.clientX, t.clientY);
        }
      }, { passive: false });

      const onTouchEnd = (e) => {
        for (const t of e.changedTouches) {
          end(t.identifier);
        }
      };
      zone.addEventListener('touchend', onTouchEnd, { passive: false });
      zone.addEventListener('touchcancel', onTouchEnd, { passive: false });

      // 桌面测试支持（鼠标拖动摇杆）
      zone.addEventListener('mousedown', (e) => {
        if (!this.enabled) return;
        e.preventDefault();
        e.stopPropagation();
        start('mouse', e.clientX, e.clientY);
        const mm = (ev) => move('mouse', ev.clientX, ev.clientY);
        const mu = () => {
          end('mouse');
          window.removeEventListener('mousemove', mm);
          window.removeEventListener('mouseup', mu);
        };
        window.addEventListener('mousemove', mm);
        window.addEventListener('mouseup', mu);
      });
    },

    bindActionBtn(btn, action, repeatable = false) {
      if (!btn) return;
      let holdTimer = null;
      const fire = (e) => {
        e.preventDefault();
        e.stopPropagation();
        MG.Audio.init();
        btn.classList.add('pressed');
        action();
        if (repeatable) {
          clearInterval(holdTimer);
          holdTimer = setInterval(() => {
            if (this.game.mode === 'playing') action();
          }, 180);
        }
      };
      const release = () => {
        btn.classList.remove('pressed');
        if (holdTimer) {
          clearInterval(holdTimer);
          holdTimer = null;
        }
      };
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

      const setBtn = (btn, cdEl, rem) => {
        if (!btn || !cdEl) return;
        const cooling = rem > 0.05;
        btn.classList.toggle('cooling', cooling);
        cdEl.textContent = cooling ? rem.toFixed(1) : '';
      };

      setBtn(this.els['tbtn-secondary'], this.els['tcd-secondary'], p.secondaryTimer);
      setBtn(this.els['tbtn-dash'], this.els['tcd-dash'], p.dashCharges > 0 ? 0 : p.dashRecharge);
      setBtn(this.els['tbtn-skill'], this.els['tcd-skill'], p.skillTimer);

      if (this.els['tbtn-vent']) {
        const hot = p.overheated || p.heat / p.heatCap >= 0.7;
        this.els['tbtn-vent'].classList.toggle('hot', hot);
      }
    },

    // 自动锁敌最近有效敌军（供手机触控辅助）
    findAutoAimTarget(player, enemies) {
      let best = null;
      let bestD = 720;
      for (const e of enemies) {
        const d = U.dist(player.x, player.y, e.x, e.y);
        if (d < bestD) {
          bestD = d;
          best = e;
        }
      }
      return best;
    },
  };

  MG.Touch = Touch;
})(window.MG);
