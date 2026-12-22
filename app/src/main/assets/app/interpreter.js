// ============================================================================
// Ruina HD Remake — Authentic RPG Maker 2000 Event Command Interpreter
// ============================================================================
(function () {
  function sleep(ms) {
    const f = (window.RuinaCfg && window.RuinaCfg.gameFactor) ? window.RuinaCfg.gameFactor() : 1;
    return new Promise((r) => setTimeout(r, Math.max(0, ms * f)));
  }

  class EventInterpreter {
    constructor(game) {
      this.game = game;
      this.running = false;
      this.runToken = 0;
      this.activeRunToken = 0;
      this._sleepCancels = new Set();
    }

    isAborted(token) {
      return !token || token !== this.runToken;
    }

    _sleep(ms, token) {
      return new Promise((resolve) => {
        if (this.isAborted(token) || ms <= 0) {
          resolve();
          return;
        }
        let done = false;
        const cancel = () => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          this._sleepCancels.delete(cancel);
          resolve();
        };
        const f = (window.RuinaCfg && window.RuinaCfg.gameFactor) ? window.RuinaCfg.gameFactor() : 1;
        const timer = setTimeout(cancel, Math.max(0, ms * f));
        this._sleepCancels.add(cancel);
      });
    }

    stopAll() {
      this.runToken += 1;
      this.activeRunToken = 0;
      this.running = false;
      if (this._sleepCancels && this._sleepCancels.size > 0) {
        const fns = Array.from(this._sleepCancels);
        this._sleepCancels.clear();
        for (const fn of fns) {
          try { fn(); } catch (_) {}
        }
      }
    }

    // Evaluate an event page's conditions (exact RM2000 flags bitmask)
    checkPageCondition(cond) {
      if (!cond) return true;
      const f = cond.flags || 0;
      const st = this.game.state;
      if ((f & 1) && !st.switches[cond.switchA]) return false;
      if ((f & 2) && !st.switches[cond.switchB]) return false;
      if ((f & 4) && ((st.variables[cond.varId] || 0) < (cond.varVal || 0))) return false;
      if ((f & 8) && !this.game.hasItem(cond.itemId)) return false;
      if ((f & 16) && !st.party.includes(cond.actorId)) return false;
      return true;
    }

    // Get highest-index active page of an event
    getActivePage(ev) {
      if (!ev || !ev.pages) return null;
      for (let i = ev.pages.length - 1; i >= 0; i--) {
        if (this.checkPageCondition(ev.pages[i].condition)) return ev.pages[i];
      }
      return null;
    }

    async runCommands(commands, context = {}) {
      if (!commands || commands.length === 0) return;
      const wasTop = !context.nested;
      let token = context.runToken;
      if (wasTop) {
        token = ++this.runToken;
        this.activeRunToken = token;
        this.running = true;
        this.game.state.faceName = '';
        this.game.state.faceIndex = 0;
      } else if (!token) {
        token = this.activeRunToken || this.runToken;
      }
      const runCtx = wasTop
        ? { ...context, originMapId: this.game.state.mapId, runToken: token }
        : { ...context, runToken: token };
      try {
        await this._execList(commands, runCtx);
      } finally {
        if (wasTop && this.activeRunToken === token) {
          this.running = false;
          this.activeRunToken = 0;
          if (!this.isAborted(token) && this.game && this.game.state) {
            this.game.state.faceName = '';
            this.game.state.faceIndex = 0;
          }
          if (!this.isAborted(token) && this.game && this.game.inGame) {
            this.game.refreshAfterEvent();
          }
        }
      }
    }

    async _execList(cmds, ctx) {
      let ip = 0;
      let ops = 0;
      const loopStack = [];
      const token = ctx.runToken;

      while (ip < cmds.length && !this.isAborted(token)) {
        ops++;
        if (ops > 8000) {
          await this._sleep(16, token);
          if (this.isAborted(token)) return;
          ops = 0;
        }
        const cmd = cmds[ip];
        const code = cmd.code;
        const p = cmd.params || [];
        const s = cmd.str || '';
        const ind = cmd.indent || 0;

        // End of list
        if (code === 0) break;

        // Comments / NOP
        if (code === 10 || code === 12410 || code === 22410) {
          ip++;
          continue;
        }

        // ---- SHOW MESSAGE (10110 + 20110) ----
        if (code === 10110) {
          const lines = [s];
          let next = ip + 1;
          while (next < cmds.length && cmds[next].code === 20110) {
            lines.push(cmds[next].str || '');
            next++;
          }
          // Check if immediately followed by ShowChoices (10140) at same indent!
          if (next < cmds.length && cmds[next].code === 10140 && cmds[next].indent === ind) {
            const choiceCmd = cmds[next];
            const choiceLabels = this._collectChoiceLabels(cmds, next, ind, choiceCmd.str || '');
            const choiceIdx = await this.game.showMessageWithChoices(lines.join('\n'), choiceLabels, choiceCmd.params[0] || 0);
            if (this.isAborted(token)) return;
            ip = this._jumpToChoiceBranch(cmds, next, ind, choiceIdx);
            continue;
          } else {
            await this.game.showMessage(lines.join('\n'));
            if (this.isAborted(token)) return;
            ip = next;
            continue;
          }
        }

        // ---- MESSAGE OPTIONS (10120) ----
        if (code === 10120) {
          // p: [transparent, position, autoPos, allowEventMove]
          ip++;
          continue;
        }

        // ---- CHANGE FACE GRAPHIC (10130) ----
        if (code === 10130) {
          this.game.state.faceName = s;
          this.game.state.faceIndex = p[0] || 0;
          ip++;
          continue;
        }

        // ---- SHOW CHOICES STANDALONE (10140) ----
        if (code === 10140) {
          const choiceLabels = this._collectChoiceLabels(cmds, ip, ind, s);
          const choiceIdx = await this.game.showMessageWithChoices('', choiceLabels, p[0] || 0);
          if (this.isAborted(token)) return;
          ip = this._jumpToChoiceBranch(cmds, ip, ind, choiceIdx);
          continue;
        }

        // Hitting another choice branch (20140) while finishing a prior branch -> jump to EndChoices (20141)
        if (code === 20140) {
          ip = this._findMatchingCode(cmds, ip + 1, ind, 20141);
          continue;
        }
        if (code === 20141) { ip++; continue; }

        // ---- INPUT NUMBER (10150) ----
        if (code === 10150) {
          const digits = Math.max(1, Math.min(6, p[0] || 2));
          const maxVal = Math.pow(10, digits) - 1;
          const varId = p[1] || 1;
          const val = await this.game.promptNumberInput(digits, this.game.state.variables[varId] || 0);
          if (this.isAborted(token)) return;
          this.game.state.variables[varId] = Number.isFinite(val) ? Math.max(0, Math.min(maxVal, val)) : 0;
          ip++;
          continue;
        }

        // ---- CHANGE SWITCH (10210) ----
        if (code === 10210) {
          const type = p[0] || 0;
          let startId = p[1] || 1;
          let endId = p[2] || startId;
          const op = p[3] || 0;
          if (type === 0) endId = startId;
          else if (type === 2) { startId = this.game.state.variables[startId] || 0; endId = startId; }
          for (let id = startId; id <= endId; id++) {
            if (id <= 0) continue;
            if (op === 0) this.game.state.switches[id] = true;
            else if (op === 1) this.game.state.switches[id] = false;
            else this.game.state.switches[id] = !this.game.state.switches[id];
          }
          this.game._bumpStateVersion();
          ip++;
          continue;
        }

        // ---- CHANGE VARIABLE (10220) ----
        if (code === 10220) {
          const tType = p[0] || 0;
          let startId = p[1] || 1;
          let endId = p[2] || startId;
          const op = p[3] || 0;
          const operandType = p[4] || 0;
          const op1 = p[5] || 0;
          const op2 = p[6] || 0;

          if (tType === 0) endId = startId;
          else if (tType === 2) { startId = this.game.state.variables[startId] || 0; endId = startId; }

          const val = this._evalVariableOperand(operandType, op1, op2, ctx);
          for (let id = startId; id <= endId; id++) {
            if (id <= 0) continue;
            const cur = this.game.state.variables[id] || 0;
            let nextVal = cur;
            switch (op) {
              case 0: nextVal = val; break;
              case 1: nextVal = cur + val; break;
              case 2: nextVal = cur - val; break;
              case 3: nextVal = cur * val; break;
              case 4: nextVal = val !== 0 ? Math.trunc(cur / val) : cur; break;
              case 5: nextVal = val !== 0 ? (cur % val) : 0; break;
            }
            this.game.state.variables[id] = nextVal;
            if (id === 460 && nextVal === 2 && this.game.startEndingCreditsIfReady) {
              this.game.startEndingCreditsIfReady();
            }
          }
          this.game._bumpStateVersion();
          ip++;
          continue;
        }

        // ---- CHANGE GOLD (10310) ----
        if (code === 10310) {
          const amt = (p[1] === 1) ? (this.game.state.variables[p[2]] || 0) : (p[2] || 0);
          this.game.state.gold = Math.max(0, this.game.state.gold + (p[0] === 0 ? amt : -amt));
          this.game.renderPartySidebar();
          ip++;
          continue;
        }

        // ---- CHANGE ITEMS (10320) ----
        if (code === 10320) {
          const itemId = (p[1] === 1) ? (this.game.state.variables[p[2]] || 0) : (p[2] || 0);
          const qty = (p[3] === 1) ? (this.game.state.variables[p[4]] || 0) : (p[4] || 1);
          this.game.changeItem(itemId, p[0] === 0 ? qty : -qty);
          ip++;
          continue;
        }

        // ---- CHANGE PARTY MEMBERS (10330) ----
        if (code === 10330) {
          const actorId = (p[1] === 1) ? (this.game.state.variables[p[2]] || 0) : (p[2] || 0);
          if (p[0] === 0) this.game.addPartyMember(actorId);
          else this.game.removePartyMember(actorId);
          this.game.renderPartySidebar();
          ip++;
          continue;
        }

        // ---- ACTOR STAT / EXP / LEVEL / SKILL / EQUIP / HP / MP / STATE / HEAL (10410..10500) ----
        if (code >= 10410 && code <= 10500) {
          const wipedOut = this._handleActorCommand(code, p);
          this.game.renderPartySidebar();
          if (wipedOut) {
            await this.game.triggerGameOver();
            return;
          }
          ip++;
          continue;
        }

        // ---- ACTOR NAME / TITLE / GRAPHIC / FACE / SYSTEM (10610..10690) ----
        if (code === 10610) {
          const a = this.game.getActor(p[0]);
          if (a) a.name = s;
          this.game.renderPartySidebar();
          ip++;
          continue;
        }
        if (code === 10620) {
          const a = this.game.getActor(p[0]);
          if (a) a.title = s;
          this.game.renderPartySidebar();
          ip++;
          continue;
        }
        if (code === 10640) {
          const a = this.game.getActor(p[0]);
          if (a) { a.faceName = s; a.faceIndex = p[1] || 0; }
          this.game.renderPartySidebar();
          ip++;
          continue;
        }
        if (code === 10660) {
          // ChangeSystemBGM: p[0]=slot (0=battle, 1=victory/battleEnd, 2=inn, ..., 6=gameover)
          if (p[0] === 0) this.game.state.battleMusic = s;
          else if (p[0] === 1) this.game.state.battleEndMusic = s;
          else if (p[0] === 6) this.game.state.gameoverMusic = s;
          ip++;
          continue;
        }
        if (code >= 10630 && code <= 10690) { ip++; continue; }

        // ---- BATTLE PROCESSING (10710) ----
        if (code === 10710) {
          const troopId = (p[0] === 1) ? (this.game.state.variables[p[1]] || 1) : (p[1] || 1);
          const backdrop = (p[2] === 1) ? s : '';
          const escapeMode = p[3] !== undefined ? p[3] : 1;
          const loseMode = p[4] !== undefined ? p[4] : 0;
          const res = await this.game.battleEngine.start(troopId, backdrop, escapeMode, loseMode);
          if (this.isAborted(token) || res === -1) return;
          // Authentic RM2K: loseMode === 0 triggers Game Over immediately even when 20710/20711 branches exist without 20712
          if (res === 2 && loseMode === 0) {
            await this.game.triggerGameOver();
            return;
          }
          // Authentic RM2K: escapeMode === 1 ("End Event Processing on Escape") stops the current event immediately
          if (res === 1 && escapeMode === 1) {
            return;
          }
          // Check if next command is a battle branch (20710/20711/20712)
          // Note: res === 3 (RM2K 13410 TerminateBattle, e.g. Dragon Egg + ※予名之术) skips Victory/Escape/Defeat and jumps straight to 20713 (EndBattle)!
          if (ip + 1 < cmds.length && (cmds[ip + 1].code === 20710 || cmds[ip + 1].code === 20711 || cmds[ip + 1].code === 20712)) {
            const targetCode = res === 0 ? 20710 : (res === 1 ? 20711 : (res === 3 ? 20713 : 20712));
            const found = this._findMatchingCode(cmds, ip + 1, ind, targetCode, 20713);
            ip = found;
          } else {
            ip++;
          }
          continue;
        }
        if (code === 20710 || code === 20711 || code === 20712) {
          ip = this._findMatchingCode(cmds, ip + 1, ind, 20713);
          continue;
        }
        if (code === 20713) { ip++; continue; }

        // ---- SHOP PROCESSING (10720) ----
        if (code === 10720) {
          const shopType = p[0] || 0;
          const goods = p.slice(4).filter((id) => id > 0);
          await this.game.openShop(goods, shopType);
          if (this.isAborted(token)) return;
          ip++;
          continue;
        }
        if (code === 20720 || code === 20721 || code === 20722) { ip++; continue; }

        // ---- SHOW INN (10730) ----
        if (code === 10730) {
          const price = p[1] || 0;
          const choice = await this.game.showMessageWithChoices(`在这里休整需要 ${price} G，要休息吗？`, '休息/离开', 2);
          if (this.isAborted(token)) return;
          if (choice === 0) {
            if (this.game.state.gold >= price) {
              this.game.state.gold -= price;
              this.game.fullHealParty();
              window.RuinaAudio.memorizeBGM();
              window.RuinaAudio.playBGM('J廻2', { noAutoResume: true });
              await this._sleep(900, token);
              if (this.isAborted(token)) return;
              window.RuinaAudio.playMemorizedBGM();
            } else {
              window.RuinaAudio.playSE(this.game.getSystemSe('buzzer'), 70);
              this.game.showToast('金币不足！');
              await this.game.showMessage('金币不足，无法在此休整。');
              if (this.isAborted(token)) return;
            }
          }
          ip++;
          continue;
        }

        // ---- ENTER HERO NAME (10740) ----
        if (code === 10740) {
          const actorId = p[0] || 1;
          await this.game.promptHeroName(actorId);
          if (this.isAborted(token)) return;
          ip++;
          continue;
        }

        // ---- TELEPORT (10810) ----
        if (code === 10810) {
          const mapId = p[0] || 3;
          const tx = p[1] || 0;
          const ty = p[2] || 0;
          await this.game.loadMap(mapId, tx, ty, true);
          if (this.isAborted(token)) return;
          ip++;
          continue;
        }
        if (code === 10820) {
          this.game.state.variables[p[0]] = this.game.state.mapId;
          this.game.state.variables[p[1]] = this.game.state.playerX;
          this.game.state.variables[p[2]] = this.game.state.playerY;
          ip++;
          continue;
        }
        if (code === 10830) {
          const mapId = this.game.state.variables[p[0]] || 3;
          const tx = this.game.state.variables[p[1]] || 0;
          const ty = this.game.state.variables[p[2]] || 0;
          await this.game.loadMap(mapId, tx, ty, true);
          if (this.isAborted(token)) return;
          ip++;
          continue;
        }
        if (code === 10860) {
          // SetEventLocation
          const evId = p[0];
          const x = (p[1] === 1) ? (this.game.state.variables[p[2]] || 0) : (p[2] || 0);
          const y = (p[1] === 1) ? (this.game.state.variables[p[3]] || 0) : (p[3] || 0);
          const ev = this.game.currentMap && this.game.currentMap.events.find((e) => e.id === evId);
          if (ev) { ev.x = x; ev.y = y; }
          ip++;
          continue;
        }

        // ---- SCREEN FX (11010..11070) ----
        if (code === 11010) {
          this.game.setScreenFade(1);
          await this._sleep(220, token);
          if (this.isAborted(token)) return;
          ip++;
          continue;
        }
        if (code === 11020) {
          this.game.setScreenFade(0);
          await this._sleep(220, token);
          if (this.isAborted(token)) return;
          ip++;
          continue;
        }
        if (code === 11030) {
          // TintScreen: p=[r,g,b,sat,dur,wait]
          this.game.tintScreen(p[0], p[1], p[2], p[3] !== undefined ? p[3] : 100);
          if (p[5] && p[4] > 0) {
            await this._sleep(Math.min(500, p[4] * 45), token);
            if (this.isAborted(token)) return;
          }
          ip++;
          continue;
        }
        if (code === 11040) {
          this.game.flashScreen(p[0], p[1], p[2]);
          if (p[5] && p[4] > 0) {
            await this._sleep(Math.min(350, p[4] * 35), token);
            if (this.isAborted(token)) return;
          }
          ip++;
          continue;
        }
        if (code === 11050) {
          this.game.shakeScreen();
          if (p[3] && p[2] > 0) {
            await this._sleep(Math.min(400, p[2] * 40), token);
            if (this.isAborted(token)) return;
          }
          ip++;
          continue;
        }
        if (code === 11060) {
          await this.game.panScreen(p[0] || 0, p[1] || 0, p[2] || 0, p[3] || 4, !!p[4]);
          if (this.isAborted(token)) return;
          ip++;
          continue;
        }
        if (code === 11070) { ip++; continue; }

        // ---- PICTURES (11110 / 11120 / 11130) ----
        if (code === 11110) {
          const picId = p[0] || 1;
          const x = (p[1] === 1) ? (this.game.state.variables[p[2]] || 160) : (p[2] !== undefined ? p[2] : 160);
          const y = (p[1] === 1) ? (this.game.state.variables[p[3]] || 120) : (p[3] !== undefined ? p[3] : 120);
          const mag = p[5] !== undefined ? p[5] : 100;
          const transp = p[6] !== undefined ? p[6] : 0;
          const useTranspKey = p[7] === 1;
          const tone = (p.length >= 12) ? [p[8], p[9], p[10], p[11]] : null;
          this.game.showPicture(picId, s, x, y, mag, transp, useTranspKey, tone);
          ip++;
          continue;
        }
        if (code === 11120) {
          const picId = p[0] || 1;
          const x = (p[1] === 1) ? (this.game.state.variables[p[2]] || 160) : (p[2] !== undefined ? p[2] : 160);
          const y = (p[1] === 1) ? (this.game.state.variables[p[3]] || 120) : (p[3] !== undefined ? p[3] : 120);
          const mag = p[5] !== undefined ? p[5] : 100;
          const transp = p[6] !== undefined ? p[6] : 0;
          const tone = (p.length >= 12) ? [p[8], p[9], p[10], p[11]] : null;
          const dur = p[14] || 0;
          const wait = p[15] || 0;
          this.game.movePicture(picId, x, y, mag, transp, Math.min(800, dur * 65), tone);
          if (wait && dur > 0) {
            await this._sleep(Math.min(700, dur * 55), token);
            if (this.isAborted(token)) return;
          }
          ip++;
          continue;
        }
        if (code === 11130) {
          this.game.erasePicture(p[0] || 1);
          ip++;
          continue;
        }

        // ---- MOVE EVENT / PROCEED WITH MOVEMENT (11330 / 11340) ----
        if (code === 11330) {
          await this._handleMoveEvent(p, ctx);
          if (this.isAborted(token)) return;
          ip++;
          continue;
        }
        if (code === 11340 || code === 11350) { ip++; continue; }

        // ---- WAIT (11410) ----
        if (code === 11410) {
          const tenths = p[0] || 0;
          await this._sleep(Math.min(1100, tenths * 65), token);
          if (this.isAborted(token)) return;
          ip++;
          continue;
        }

        // ---- AUDIO (11510..11550) ----
        if (code === 11510) {
          window.RuinaAudio.playBGM(s, { fadein: p[0] || 0, volume: p[1] !== undefined ? p[1] : 100 });
          ip++;
          continue;
        }
        if (code === 11520) {
          window.RuinaAudio.stopBGM(Math.min(1200, p[0] || 400));
          ip++;
          continue;
        }
        if (code === 11530) { window.RuinaAudio.memorizeBGM(); ip++; continue; }
        if (code === 11540) { window.RuinaAudio.playMemorizedBGM(); ip++; continue; }
        if (code === 11550) { window.RuinaAudio.playSE(s, p[0] !== undefined ? p[0] : 80); ip++; continue; }

        // ---- KEY INPUT PROCESSING (11610) ----
        if (code === 11610) {
          const varId = p[0] || 1;
          const wait = p[1] !== 0;
          if (wait) {
            const keyVal = await this.game.waitForKeyCode();
            if (this.isAborted(token)) return;
            this.game.state.variables[varId] = keyVal;
          } else {
            await this._sleep(16, token);
            if (this.isAborted(token)) return;
            this.game.state.variables[varId] = this.game.consumeLastKeyCode();
          }
          ip++;
          continue;
        }

        // ---- PARALLAX / TILE SUBSTITUTION (FOG-OF-WAR) / MENUS ----
        if (code === 11720) { this.game.setPanorama(s); ip++; continue; }
        if (code === 11750) { this.game.substituteTile(p[0] || 0, p[1] || 0, p[2] || 0); ip++; continue; }
        if (code === 11910) {
          await this.game.openSaveModal('save');
          if (this.isAborted(token)) return;
          ip++;
          continue;
        }
        if (code === 11950) {
          await this.game.openMainMenu();
          if (this.isAborted(token)) return;
          ip++;
          continue;
        }

        // ---- CONDITIONAL BRANCH (12010 / 22010 / 22011) ----
        if (code === 12010) {
          const passed = this._evalCondition(p, s);
          if (passed) {
            ip++;
          } else {
            // Jump to matching Else (22010) or EndIf (22011) at same indent
            ip = this._findElseOrEnd(cmds, ip + 1, ind);
          }
          continue;
        }
        if (code === 22010) {
          // Finished True branch, skip Else branch to EndIf (22011)
          ip = this._findMatchingCode(cmds, ip + 1, ind, 22011);
          continue;
        }
        if (code === 22011) { ip++; continue; }

        // ---- LABEL / JUMP (12110 / 12120) ----
        if (code === 12110) { ip++; continue; }
        if (code === 12120) {
          const lbl = p[0];
          const found = cmds.findIndex((c) => c.code === 12110 && c.params && c.params[0] === lbl);
          if (found >= 0) { ip = found + 1; continue; }
          ip++;
          continue;
        }

        // ---- LOOP / BREAK / ENDLOOP (12210 / 12220 / 22210) ----
        if (code === 12210) {
          loopStack.push({ startIp: ip, indent: ind });
          ip++;
          continue;
        }
        if (code === 12220) {
          const top = loopStack.pop();
          if (top) {
            ip = this._findMatchingCode(cmds, ip + 1, top.indent, 22210);
          } else {
            ip++;
          }
          continue;
        }
        if (code === 22210) {
          const top = loopStack[loopStack.length - 1];
          if (top && top.indent === ind) {
            ip = top.startIp + 1;
            continue;
          }
          ip++;
          continue;
        }

        // ---- EXIT / ERASE / CALL EVENT (12310=Exit, 12320=EraseEvent, 12330=CallEvent) ----
        if (code === 12310) {
          return;
        }
        if (code === 12320) {
          // Authentic RM2000: EraseEvent only erases the event on its ORIGIN map — never erase a same-ID event on a new map after Teleport (10810)!
          if (ctx.eventId && (ctx.originMapId === undefined || ctx.originMapId === this.game.state.mapId)) {
            this.game.erasedEvents.add(ctx.eventId);
            this.game._bumpStateVersion();
          }
          return;
        }
        if (code === 12330) {
          const callType = p[0] || 0;
          if (callType === 0) {
            const ce = this.game._dbGet('commonEvents', p[1]);
            if (ce && ce.commands && ce.commands.length) {
              await this._execList(ce.commands, { ...ctx, nested: true });
              if (this.isAborted(token)) return;
            }
          } else {
            let targetEvId = callType === 2 ? (this.game.state.variables[p[1]] || 0) : p[1];
            if (targetEvId === 10005) targetEvId = ctx.eventId;
            const targetPage = callType === 2 ? (this.game.state.variables[p[2]] || 1) : (p[2] || 1);
            const ev = this.game.currentMap && this.game.currentMap.events.find((e) => e.id === targetEvId);
            const pg = ev && ev.pages && ev.pages[targetPage - 1];
            if (pg && pg.commands && pg.commands.length) {
              await this._execList(pg.commands, { ...ctx, nested: true, eventId: ev.id });
              if (this.isAborted(token)) return;
            }
          }
          ip++;
          continue;
        }

        // ---- GAME OVER / RETURN TO TITLE ----
        if (code === 12420) { await this.game.triggerGameOver(); return; }
        if (code === 12510) { this.game.returnToTitle(); return; }

        // Default: advance past any other benign display/move command
        ip++;
      }
    }

    _collectChoiceLabels(cmds, startIp, indent, fallbackStr) {
      // RM2K 10140 concatenates options with '/', which breaks when an option label itself
      // contains '/' (e.g. "所持SP的一半和称号/熟练之证", "提示功能ON/OFF", "on/off").
      // Each 20140 branch at the same indent stores the exact unsplit option label and index.
      const labels = [];
      for (let i = startIp + 1; i < cmds.length; i++) {
        const c = cmds[i];
        if (c.indent === indent) {
          if (c.code === 20140) {
            const idx = (c.params && c.params[0] != null) ? c.params[0] : 0;
            if (idx >= 0 && idx < 4) {
              labels[idx] = c.str || '';
            }
          } else if (c.code === 20141) {
            break;
          }
        }
      }
      if (labels.length > 0) {
        let dense = true;
        for (let k = 0; k < labels.length; k++) {
          if (labels[k] === undefined) { dense = false; break; }
        }
        if (dense) return labels;
      }
      return (fallbackStr || '').split('/');
    }

    _jumpToChoiceBranch(cmds, startIp, indent, choiceIdx) {
      for (let i = startIp + 1; i < cmds.length; i++) {
        if (cmds[i].indent === indent) {
          if (cmds[i].code === 20140 && cmds[i].params && cmds[i].params[0] === choiceIdx) {
            return i + 1;
          }
          if (cmds[i].code === 20141) return i + 1;
        }
      }
      return startIp + 1;
    }

    _findElseOrEnd(cmds, startIp, indent) {
      for (let i = startIp; i < cmds.length; i++) {
        if (cmds[i].indent === indent && (cmds[i].code === 22010 || cmds[i].code === 22011)) {
          return i + 1;
        }
      }
      return cmds.length;
    }

    _findMatchingCode(cmds, startIp, indent, targetCode, fallbackEndCode = -1) {
      for (let i = startIp; i < cmds.length; i++) {
        if (cmds[i].indent === indent) {
          if (cmds[i].code === targetCode) return i + 1;
          if (fallbackEndCode > 0 && cmds[i].code === fallbackEndCode) return i + 1;
        }
      }
      return cmds.length;
    }

    _evalVariableOperand(type, op1, op2, ctx) {
      const st = this.game.state;
      switch (type) {
        case 0: return op1;
        case 1: return st.variables[op1] || 0;
        case 2: return st.variables[st.variables[op1] || 0] || 0;
        case 3: {
          const min = Math.min(op1, op2), max = Math.max(op1, op2);
          return Math.floor(Math.random() * (max - min + 1)) + min;
        }
        case 4: {
          // Item count (op2=0 owned in bag, 1 equipped by party)
          if (op2 === 1) {
            return this.game.getPartyActors().reduce((cnt, a) => cnt + (a.equipment || []).filter((id) => id === op1).length, 0);
          }
          return this.game.getItemCount(op1);
        }
        case 5: {
          // Actor stat: op1=actorId, op2=statIdx
          const a = this.game.getActor(op1);
          if (!a) return 0;
          const stats = this.game.getActorStats(op1);
          switch (op2) {
            case 0: return a.level;
            case 1: return a.exp;
            case 2: return a.hp;
            case 3: return a.mp;
            case 4: return stats.maxHp;
            case 5: return stats.maxMp;
            case 6: return stats.atk;
            case 7: return stats.def;
            case 8: return stats.spi;
            case 9: return stats.agi;
            case 10: return a.equipment[0] || 0;
            case 11: return a.equipment[1] || 0;
            case 12: return a.equipment[2] || 0;
            case 13: return a.equipment[3] || 0;
            case 14: return a.equipment[4] || 0;
            default: return 0;
          }
        }
        case 6: {
          // Event coordinates: op1=eventId (10001=Player, 10005=ThisEvent), op2=0:mapId,1:x,2:y,3:dir
          let x = st.playerX, y = st.playerY;
          if (op1 !== 10001) {
            const eid = (op1 === 10005) ? ctx.eventId : op1;
            const ev = this.game.currentMap && this.game.currentMap.events.find((e) => e.id === eid);
            if (ev) { x = ev.x; y = ev.y; }
          }
          if (op2 === 0) return st.mapId;
          if (op2 === 1) return x;
          if (op2 === 2) return y;
          if (op2 === 3) return 2;
          return 0;
        }
        case 7: {
          // Other: 0=Gold, 1=Timer1, 2=PartySize, 3=SaveCount, 4=BattleCount, 5=WinCount, 6=LoseCount, 7=EscapeCount, 8=MIDI Play Position
          if (op1 === 0) return st.gold;
          if (op1 === 2) return st.party.length;
          if (op1 === 8) return (window.RuinaAudio && window.RuinaAudio.getMidiPositionTicks) ? window.RuinaAudio.getMidiPositionTicks() : 0;
          return 0;
        }
        default: return 0;
      }
    }

    _evalCondition(p, s) {
      const st = this.game.state;
      const type = p[0] || 0;
      switch (type) {
        case 0: { // Switch
          const val = !!st.switches[p[1]];
          return (p[2] === 0) ? val : !val;
        }
        case 1: { // Variable
          const lhs = st.variables[p[1]] || 0;
          const rhs = (p[2] === 1) ? (st.variables[p[3]] || 0) : (p[3] || 0);
          switch (p[4] || 0) {
            case 0: return lhs === rhs;
            case 1: return lhs >= rhs;
            case 2: return lhs <= rhs;
            case 3: return lhs > rhs;
            case 4: return lhs < rhs;
            case 5: return lhs !== rhs;
            default: return false;
          }
        }
        case 2: return false; // Timer
        case 3: return (p[2] === 0) ? (st.gold >= p[1]) : (st.gold <= p[1]);
        case 4: { // Item owned
          const has = this.game.hasItem(p[1]);
          return (p[2] === 0) ? has : !has;
        }
        case 5: { // Authentic RM2K Actor condition: 0=InParty, 1=Name, 2=Level>=, 3=HP>=, 4=Skill, 5=ItemEquipped, 6=State
          const actorId = p[1];
          const sub = p[2] || 0;
          const a = this.game.getActor(actorId);
          if (sub === 0) return st.party.includes(actorId);
          if (!a) return false;
          if (sub === 1) return a.name === s;
          if (sub === 2) return (a.level || 1) >= (p[3] || 1);
          if (sub === 3) return (a.hp || 0) >= (p[3] || 0);
          if (sub === 4) return (a.skills || []).includes(p[3]);
          if (sub === 5) return (a.equipment || []).includes(p[3]);
          if (sub === 6) return (p[3] === 1) ? (a.hp <= 0) : (a.states || []).includes(p[3]);
          return false;
        }
        case 6: return true; // Facing direction
        case 7: return false; // Vehicle
        case 8: return true; // Started by decision key
        case 9: return !!(window.RuinaAudio && window.RuinaAudio.hasBgmPlayedOnce && window.RuinaAudio.hasBgmPlayedOnce()); // BGM played once
        default: return false;
      }
    }

    _handleActorCommand(code, p) {
      const mode = p[0] || 0; // 0=entire party, 1=fixed actor, 2=var actor
      let targets = [];
      if (mode === 0) targets = this.game.getPartyActors();
      else {
        const aid = (mode === 2) ? (this.game.state.variables[p[1]] || 0) : p[1];
        const a = this.game.getActor(aid);
        if (a) targets = [a];
      }

      for (const a of targets) {
        const stats = this.game.getActorStats(a.id);
        if (code === 10410) { // ChangeExp
          const val = (p[3] === 1) ? (this.game.state.variables[p[4]] || 0) : (p[4] || 0);
          if (p[2] === 0) this.game.gainExp(a.id, val);
          else a.exp = Math.max(0, a.exp - val);
        } else if (code === 10420) { // ChangeLevel
          const val = (p[3] === 1) ? (this.game.state.variables[p[4]] || 0) : (p[4] || 1);
          a.level = Math.max(1, Math.min(50, a.level + (p[2] === 0 ? val : -val)));
          this.game.syncActorSkillsForLevel(a);
        } else if (code === 10430) { // ChangeParameters
          const val = (p[4] === 1) ? (this.game.state.variables[p[5]] || 0) : (p[5] || 0);
          const delta = (p[2] === 0 ? val : -val);
          const keys = ['maxHp', 'maxMp', 'atk', 'def', 'spi', 'agi'];
          const k = keys[p[3] || 0];
          a.bonus[k] = (a.bonus[k] || 0) + delta;
        } else if (code === 10440) { // ChangeSkills
          const sid = (p[3] === 1) ? (this.game.state.variables[p[4]] || 0) : (p[4] || 0);
          if (p[2] === 0) { if (!a.skills.includes(sid)) a.skills.push(sid); }
          else { a.skills = a.skills.filter((x) => x !== sid); }
        } else if (code === 10450) { // ChangeEquipment
          if (p[2] === 0) {
            const iid = (p[3] === 1) ? (this.game.state.variables[p[4]] || 0) : (p[4] || 0);
            this.game.equipItem(a.id, iid, true);
          } else {
            const slot = p[3] || 0;
            if (slot === 5) {
              for (let sIdx = 0; sIdx < 5; sIdx++) this.game.unequipItem(a.id, sIdx, true);
            } else {
              this.game.unequipItem(a.id, slot, true);
            }
          }
        } else if (code === 10460) { // ChangeHP
          if (a.hp <= 0) continue; // Authentic RM2K: KO'd actors are unaffected by ChangeHP
          const val = (p[3] === 1) ? (this.game.state.variables[p[4]] || 0) : (p[4] || 0);
          const delta = (p[2] === 0 ? val : -val);
          const minHp = (p[5] === 1) ? 0 : 1;
          a.hp = Math.max(minHp, Math.min(stats.maxHp, a.hp + delta));
          if (a.hp <= 0) {
            a.hp = 0;
            a.states = [];
          }
        } else if (code === 10470) { // ChangeMP
          const val = (p[3] === 1) ? (this.game.state.variables[p[4]] || 0) : (p[4] || 0);
          a.mp = Math.max(0, Math.min(stats.maxMp, a.mp + (p[2] === 0 ? val : -val)));
        } else if (code === 10480) { // ChangeState
          const sid = p[3] || 1;
          if (sid === 1) {
            if (p[2] === 0) {
              a.hp = 0;
              a.states = [];
            } else {
              a.hp = Math.max(1, a.hp);
            }
          } else if (p[2] === 0) {
            if (!a.states.includes(sid)) a.states.push(sid);
          } else {
            a.states = a.states.filter((x) => x !== sid);
          }
        } else if (code === 10490) { // FullRecovery
          a.hp = stats.maxHp;
          a.mp = stats.maxMp;
          a.states = [];
        } else if (code === 10500) { // SimulateEnemyAttack (Damage)
          if (a.hp <= 0) continue; // Authentic RM2K: KO'd actors are skipped
          const basePower = p[2] || 0;
          const defEffect = p[3] || 0;
          const spiEffect = p[4] || 0;
          const variance = p[5] || 0;
          let dmg = basePower - Math.floor((stats.def * defEffect) / 400) - Math.floor((stats.spi * spiEffect) / 800);
          if (dmg < 0) dmg = 0;
          if (variance > 0 && dmg > 0) {
            const spread = Math.max(1, Math.floor((dmg * variance * 5) / 100));
            dmg += Math.floor(Math.random() * (spread * 2 + 1)) - spread;
          }
          dmg = Math.max(0, dmg);
          a.hp = Math.max(0, a.hp - dmg);
          if (a.hp <= 0) {
            a.hp = 0;
            a.states = [];
          }
          if (p[6] === 1 && p[7]) {
            this.game.state.variables[p[7]] = dmg;
          }
        }
      }

      // Authentic RM2K: outside battle, if ChangeHP / ChangeState / SimulateEnemyAttack leaves the active party wiped out, trigger Game Over immediately
      if (code === 10460 || code === 10480 || code === 10500) {
        const inBattle = !!(this.game.battleEngine && this.game.battleEngine.active);
        const party = this.game.getPartyActors();
        if (!inBattle && party.length > 0 && party.every((m) => m.hp <= 0 || (Array.isArray(m.states) && m.states.includes(1)))) {
          return true;
        }
      }

      return false;
    }

    // Authentic RM2000 MoveEvent (11330) — glides player/event along scripted move route (e.g. Dragon's Tower ferryboat, Waterfall Cave passages, secret room entry)
    async _handleMoveEvent(p, ctx) {
      if (!p || p.length < 5 || !this.game.currentMap) return;
      const targetId = p[0];
      const repeat = p[2] === 1;
      if (repeat) return; // Don't block interpreter on infinite background event patrol routes

      const isPlayer = targetId === 10001;
      let ev = null;
      if (!isPlayer) {
        const eid = (targetId === 10005) ? ctx.eventId : targetId;
        ev = this.game.currentMap.events.find((e) => e.id === eid);
        if (!ev) return;
      }

      const maxW = (this.game.currentMap.width || 20) - 1;
      const maxH = (this.game.currentMap.height || 15) - 1;
      const deltas = {
        0: [0, -1], 1: [1, 0], 2: [0, 1], 3: [-1, 0],
        4: [1, -1], 5: [1, 1], 6: [-1, 1], 7: [-1, -1]
      };

      const token = ctx.runToken;
      let stepMs = 85;
      let movedAny = false;
      if (isPlayer) this.game._scriptMovingPlayer = true;
      try {
        let i = 4;
        while (i < p.length && !this.isAborted(token)) {
          const op = p[i];
          if (op >= 0 && op <= 7) {
            const [dx, dy] = deltas[op];
            if (isPlayer) {
              const nx = Math.max(0, Math.min(maxW, (this.game.state.playerX || 0) + dx));
              const ny = Math.max(0, Math.min(maxH, (this.game.state.playerY || 0) + dy));
              if (nx !== this.game.state.playerX || ny !== this.game.state.playerY) {
                this.game.state.playerX = nx;
                this.game.state.playerY = ny;
                movedAny = true;
              }
              await this._sleep(stepMs, token);
              if (this.isAborted(token)) return;
            } else if (ev) {
              ev.x = Math.max(0, Math.min(maxW, ev.x + dx));
              ev.y = Math.max(0, Math.min(maxH, ev.y + dy));
            }
            i++;
          } else if (op === 26) { // Wait 1 frame/beat
            if (isPlayer) {
              await this._sleep(Math.min(180, stepMs), token);
              if (this.isAborted(token)) return;
            }
            i++;
          } else if (op === 28) { // Speed Up
            stepMs = Math.max(45, stepMs - 22);
            i++;
          } else if (op === 29) { // Speed Down
            stepMs = Math.min(175, stepMs + 28);
            i++;
          } else if (op === 32) { // Switch ON (1 extra param)
            const sid = p[i + 1];
            if (sid > 0) { this.game.state.switches[sid] = true; this.game._bumpStateVersion(); }
            i += 2;
          } else if (op === 33) { // Switch OFF (1 extra param)
            const sid = p[i + 1];
            if (sid > 0) { this.game.state.switches[sid] = false; this.game._bumpStateVersion(); }
            i += 2;
          } else if (op === 34) { // Change Graphic: len + len bytes + index
            const len = Math.max(0, p[i + 1] || 0);
            i += 2 + len + 1;
          } else if (op === 35) { // Play SE: len + len bytes + vol + tempo + bal
            const len = Math.max(0, p[i + 1] || 0);
            i += 2 + len + 3;
          } else {
            // Facing / phasing / animation / transparency toggles (0 extra params)
            i++;
          }
        }
      } finally {
        if (isPlayer && !this.isAborted(token)) {
          this.game._scriptMovingPlayer = false;
          if (movedAny) this.game._movedByScript = true;
        }
      }
    }
  }

  window.RuinaInterpreter = EventInterpreter;
})();
