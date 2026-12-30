(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const canvas = $('game-canvas');
  const ctx = canvas.getContext('2d');
  const state = {
    coins: 240, strength: 1, grip: 1, builds: { ramp: false, coins: false, bridge: false },
    best: 0, distance: 0, rideCoins: 0, charge: 0, riding: false, jumping: false,
    jumpTime: 0, speed: 0, combo: 0, nextCoin: 45, coinIndex: 0, obstacleIndex: 0,
    hits: 0, lastTime: 0, elapsed: 0, runId: 0, sound: true
  };
  const finishAt = 850;
  const obstacles = [165, 315, 478, 626, 765];
  const coinSpots = [];
  let pointerCharging = false;
  let toastTimer;
  let audio;

  try {
    const saved = JSON.parse(localStorage.getItem('boulderBurnSave') || '{}');
    if (saved && typeof saved === 'object') Object.assign(state, {
      coins: saved.coins == null ? state.coins : Math.max(0, Number(saved.coins) || 0),
      strength: Math.max(1, Number(saved.strength) || 1),
      grip: Math.max(1, Number(saved.grip) || 1),
      builds: Object.assign({ ramp: false, coins: false, bridge: false }, saved.builds || {}),
      best: Math.max(0, Number(saved.best) || 0)
    });
  } catch (_) {}

  function save() {
    try { localStorage.setItem('boulderBurnSave', JSON.stringify({ coins: state.coins, strength: state.strength, grip: state.grip, builds: state.builds, best: state.best })); } catch (_) {}
  }
  function sound(type) {
    if (!state.sound) return;
    try {
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      const osc = audio.createOscillator(), gain = audio.createGain();
      osc.type = type === 'coin' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(type === 'coin' ? 720 : type === 'throw' ? 190 : 320, audio.currentTime);
      if (type === 'coin') osc.frequency.exponentialRampToValueAtTime(1100, audio.currentTime + .08);
      gain.gain.setValueAtTime(.0001, audio.currentTime); gain.gain.exponentialRampToValueAtTime(.07, audio.currentTime + .015); gain.gain.exponentialRampToValueAtTime(.0001, audio.currentTime + .16);
      osc.connect(gain); gain.connect(audio.destination); osc.start(); osc.stop(audio.currentTime + .17);
    } catch (_) {}
  }
  function notify(text) {
    const el = $('toast'); el.textContent = text; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2100);
  }
  function coinCount() { return (state.builds.coins ? 1.2 : 1) * (state.builds.ramp ? 1.15 : 1) * (state.builds.bridge ? 1.25 : 1); }
  function updateUI() {
    $('wallet').textContent = Math.floor(state.coins).toLocaleString();
    $('best-distance').textContent = state.best;
    $('strength-level').textContent = `LEVEL ${state.strength}`;
    $('bike-level').textContent = `LEVEL ${state.grip}`;
    $('strength-cost').textContent = 80 + (state.strength - 1) * 90;
    $('bike-cost').textContent = 100 + (state.grip - 1) * 85;
    $('power-stat').textContent = `LV. ${state.strength}`;
    $('power-bar').style.width = `${Math.min(100, 22 + (state.strength - 1) * 13)}%`;
    $('strength-buy').disabled = state.coins < 80 + (state.strength - 1) * 90;
    $('bike-buy').disabled = state.coins < 100 + (state.grip - 1) * 85;
    document.querySelectorAll('.build-button').forEach(button => {
      const kind = button.dataset.upgrade;
      const price = { ramp: 150, coins: 220, bridge: 300 }[kind];
      button.disabled = state.builds[kind] || state.coins < price;
      button.innerHTML = state.builds[kind] ? '<b>BUILT ✓</b><small>YOURS</small>' : `<b>BUILD</b><small>● <span>${price}</span></small>`;
    });
    $('multiplier').textContent = `${coinCount().toFixed(2).replace(/0$/, '')}×`;
    $('distance-label').textContent = Math.floor(state.distance);
    $('combo-label').textContent = state.combo;
    $('progress-fill').style.width = `${Math.min(100, state.distance / finishAt * 100)}%`;
  }

  function resize() {
    const box = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(box.width * dpr)); canvas.height = Math.max(1, Math.round(box.height * dpr));
    draw(performance.now() / 1000);
  }
  function terrain(x, progress = state.distance) {
    const world = progress + (x - 210) / 1.75;
    return 285 + Math.sin(world * .018) * 15 + Math.sin(world * .043 + 1.3) * 6 + Math.sin(world * .007 - .7) * 14;
  }
  function draw(time) {
    if (!canvas.width || !canvas.height) return;
    const w = 960, h = 420, scaleX = canvas.width / w, scaleY = canvas.height / h;
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const sky = ctx.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#83b9b3'); sky.addColorStop(.55, '#d8c17f'); sky.addColorStop(1, '#f0b66a');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
    // Sun and distant mesas
    ctx.fillStyle = '#f3d990'; ctx.beginPath(); ctx.arc(751, 93, 42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c99d67'; ctx.beginPath(); ctx.moveTo(0, 232); ctx.lineTo(89, 164); ctx.lineTo(164, 213); ctx.lineTo(254, 145); ctx.lineTo(365, 236); ctx.lineTo(474, 179); ctx.lineTo(585, 241); ctx.lineTo(693, 162); ctx.lineTo(803, 229); ctx.lineTo(900, 178); ctx.lineTo(960, 217); ctx.lineTo(960, 315); ctx.lineTo(0, 315); ctx.fill();
    ctx.fillStyle = '#b27b55'; ctx.beginPath(); ctx.moveTo(0, 265); ctx.lineTo(103, 210); ctx.lineTo(183, 252); ctx.lineTo(317, 190); ctx.lineTo(420, 264); ctx.lineTo(534, 207); ctx.lineTo(655, 271); ctx.lineTo(776, 206); ctx.lineTo(875, 266); ctx.lineTo(960, 220); ctx.lineTo(960, 330); ctx.lineTo(0, 330); ctx.fill();
    // Tiny desert shrubs and wind streaks
    ctx.globalAlpha = .45; ctx.strokeStyle = '#f9e2ab'; ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) { const x = ((i * 223 - state.distance * .32) % 1050 + 1050) % 1050 - 45; ctx.beginPath(); ctx.moveTo(x, 205 + (i % 3) * 13); ctx.lineTo(x + 28, 203 + (i % 3) * 13); ctx.stroke(); }
    ctx.globalAlpha = 1;
    // Ground fill and a little parallax texture
    ctx.beginPath(); ctx.moveTo(0, h); for (let x = 0; x <= w; x += 8) ctx.lineTo(x, terrain(x)); ctx.lineTo(w, h); ctx.closePath();
    const ground = ctx.createLinearGradient(0, 280, 0, 420); ground.addColorStop(0, '#cb7749'); ground.addColorStop(1, '#754b3a'); ctx.fillStyle = ground; ctx.fill();
    ctx.beginPath(); for (let x = 0; x <= w; x += 8) { const y = terrain(x); if (!x) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.strokeStyle = '#e4a858'; ctx.lineWidth = 9; ctx.stroke(); ctx.strokeStyle = '#f0cb7c'; ctx.lineWidth = 2; ctx.stroke();
    for (let i = 0; i < 15; i++) { const x = ((i * 93 - state.distance * 1.75) % 1000 + 1000) % 1000; const y = terrain(x) + 28 + (i * 37 % 74); ctx.fillStyle = i % 2 ? '#a05c42' : '#d18a54'; ctx.beginPath(); ctx.ellipse(x, y, 3 + i % 4, 1.6, .1, 0, Math.PI * 2); ctx.fill(); }
    // Cacti in the distance
    for (let i = 0; i < 4; i++) { const x = ((i * 301 - state.distance * .5 + 900) % 1050); const y = terrain(x) - 36; drawCactus(x, y, .55 + (i % 2) * .17); }
    // coins and obstacles in course-space
    const px = 1.75;
    const futureCoins = [];
    for (let d = Math.ceil(Math.max(0, state.distance - 25) / 48) * 48 + 45; d < state.distance + 480; d += 48) futureCoins.push(d);
    futureCoins.forEach((d, i) => {
      const x = 210 + (d - state.distance) * px;
      if (x < -20 || x > 990) return;
      const base = terrain(x, d);
      const bob = Math.sin(time * 3 + i) * 3;
      ctx.save(); ctx.translate(x, base - 55 - (i % 3) * 10 + bob); ctx.rotate(Math.sin(time * 2 + i) * .12);
      ctx.fillStyle = '#f1ca4f'; ctx.strokeStyle = '#b77e29'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, 0, 9, 11, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff0a1'; ctx.beginPath(); ctx.ellipse(-2, -2, 2, 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    });
    obstacles.forEach((d, i) => {
      if (d < state.distance - 20 || d > state.distance + 440) return;
      const x = 210 + (d - state.distance) * px, y = terrain(x, d);
      if (x < -30 || x > 990) return;
      if (i % 2 === 0) { ctx.fillStyle = '#745445'; ctx.beginPath(); ctx.moveTo(x - 14, y); ctx.lineTo(x - 9, y - 17); ctx.lineTo(x + 4, y - 23); ctx.lineTo(x + 17, y - 8); ctx.lineTo(x + 19, y); ctx.fill(); ctx.fillStyle = '#9c6c50'; ctx.beginPath(); ctx.ellipse(x - 3, y - 17, 6, 3, -.3, 0, Math.PI * 2); ctx.fill(); }
      else { ctx.fillStyle = '#51463a'; ctx.beginPath(); ctx.ellipse(x, y - 8, 18, 9, 0, Math.PI, Math.PI * 2); ctx.lineTo(x + 18, y); ctx.lineTo(x - 18, y); ctx.fill(); }
    });
    // Rider and bike stay close to camera, with a subtle wheel animation
    const riderX = 210, groundY = terrain(riderX), airborne = state.jumping ? Math.sin(Math.min(1, state.jumpTime / .85) * Math.PI) * 58 : 0;
    const bob = state.riding && !state.jumping ? Math.sin(time * 15) * 2 : 0;
    drawBike(riderX, groundY - 7 - airborne + bob, time, state.riding);
    if (state.jumping) { ctx.globalAlpha = .18; ctx.fillStyle = '#342b24'; ctx.beginPath(); ctx.ellipse(riderX, groundY + 2, 31, 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
    // Decorative foreground edge
    ctx.globalAlpha = .38; ctx.fillStyle = '#573d32';
    for (let i = 0; i < 18; i++) { const x = ((i * 71 - state.distance * 2.5) % 1000 + 1000) % 1000; ctx.fillRect(x, terrain(x) + 1, 2, 1 + (i % 3)); }
    ctx.globalAlpha = 1;
  }
  function drawCactus(x, y, s) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.strokeStyle = '#536a4b'; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -30); ctx.moveTo(0, -17); ctx.lineTo(-9, -17); ctx.lineTo(-9, -26); ctx.moveTo(0, -11); ctx.lineTo(10, -11); ctx.lineTo(10, -22); ctx.stroke(); ctx.restore();
  }
  function drawBike(x, y, time, moving) {
    const roll = moving ? state.distance * .14 : time * .12;
    ctx.save(); ctx.translate(x, y);
    const wheel = (wx) => { ctx.fillStyle = '#282b26'; ctx.beginPath(); ctx.arc(wx, 0, 14, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#ddd4b6'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(wx, 0, 8, 0, Math.PI * 2); ctx.stroke(); ctx.strokeStyle = '#8d8c78'; ctx.lineWidth = 1;
      for (let i = 0; i < 8; i++) { const a = roll + i * Math.PI / 4; ctx.beginPath(); ctx.moveTo(wx, 0); ctx.lineTo(wx + Math.cos(a) * 7, Math.sin(a) * 7); ctx.stroke(); }
      ctx.fillStyle = '#e6dcbb'; ctx.beginPath(); ctx.arc(wx, 0, 2, 0, Math.PI * 2); ctx.fill(); };
    wheel(-21); wheel(22);
    ctx.strokeStyle = '#e1dcbd'; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(-21, 0); ctx.lineTo(-8, -17); ctx.lineTo(4, 0); ctx.lineTo(-21, 0); ctx.moveTo(-8, -17); ctx.lineTo(12, -16); ctx.lineTo(22, 0); ctx.lineTo(4, 0); ctx.moveTo(12, -16); ctx.lineTo(7, -22); ctx.stroke();
    ctx.strokeStyle = '#30342c'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-8, -18); ctx.lineTo(-2, -23); ctx.moveTo(13, -16); ctx.lineTo(19, -20); ctx.stroke();
    // rider's bent legs and torso
    ctx.lineCap = 'round'; ctx.strokeStyle = '#272d28'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-3, -30); ctx.lineTo(-10, -21); ctx.lineTo(0, -15); ctx.moveTo(-10, -21); ctx.lineTo(-21, -4); ctx.stroke();
    ctx.strokeStyle = '#eb714b'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(-4, -35); ctx.lineTo(7, -29); ctx.lineTo(12, -20); ctx.stroke();
    ctx.strokeStyle = '#f1cf9d'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(5, -29); ctx.lineTo(15, -20); ctx.stroke();
    ctx.fillStyle = '#e6bc84'; ctx.beginPath(); ctx.arc(-2, -43, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d8fa5c'; ctx.beginPath(); ctx.arc(-3, -46, 8, Math.PI, Math.PI * 2); ctx.lineTo(5, -43); ctx.lineTo(-10, -43); ctx.fill();
    ctx.fillStyle = '#20251e'; ctx.fillRect(-6, -39, 9, 2);
    // pebble boulder trailing the rider, grows with strength
    const size = 8 + Math.min(6, state.strength * 1.2);
    ctx.fillStyle = '#77786a'; ctx.strokeStyle = '#4c5047'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(-45, -size + 2, size, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#a3a28c'; ctx.beginPath(); ctx.ellipse(-49, -size, size * .35, size * .2, -.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function startCharge() {
    if (state.riding) { jump(); return; }
    if (pointerCharging) return;
    pointerCharging = true; state.charge = 0;
    $('scene-overlay').classList.add('hidden-overlay');
    $('charge-hint').innerHTML = 'KEEP HOLDING... <span>✦</span>';
    $('launch-label').textContent = 'BUILDING POWER';
    sound('press');
  }
  function endCharge() {
    if (!pointerCharging) return;
    pointerCharging = false;
    if (state.charge < .07) state.charge = .32;
    startRide();
  }
  function startRide() {
    state.runId++; state.distance = 0; state.rideCoins = 0; state.combo = 0; state.speed = 36 + state.strength * 3 + state.charge * 22 + (state.builds.ramp ? 8 : 0);
    state.riding = true; state.jumping = false; state.jumpTime = 0; state.hits = 0; state.elapsed = 0; state.obstacleIndex = 0;
    $('scene-overlay').classList.add('hidden-overlay'); $('launch-label').textContent = 'TAP TO JUMP'; $('charge-hint').innerHTML = 'OBSTACLES AHEAD <span>↑</span>';
    $('status-text').textContent = 'SEND IT — KEEP YOUR EYES UP'; $('status-dot').classList.add('riding'); updateUI(); sound('throw');
  }
  function jump() {
    if (!state.riding || state.jumping) return;
    state.jumping = true; state.jumpTime = .001; sound('press');
    $('charge-hint').innerHTML = 'NICE AIR <span>✦</span>';
  }
  function completeRide() {
    state.riding = false; state.jumping = false;
    const distance = Math.floor(state.distance), earned = Math.max(6, Math.floor(state.rideCoins * coinCount() + distance / 58));
    state.coins += earned; state.best = Math.max(state.best, distance); save(); updateUI();
    $('status-text').textContent = distance >= finishAt ? 'TRAIL CONQUERED' : 'WHEELS DOWN — NICE TRY';
    $('status-dot').classList.remove('riding'); $('launch-label').textContent = 'HOLD TO THROW'; $('charge-hint').innerHTML = 'HOLD TO BUILD POWER <span>↘</span>';
    $('finish-title').textContent = distance >= finishAt ? 'TRAIL BOSS.' : 'NICE RUN.';
    $('finish-message').textContent = distance >= finishAt ? 'You just made the desert your own.' : 'The desert is still yours for the taking.';
    $('finish-distance').textContent = distance; $('finish-coins').textContent = earned;
    setTimeout(() => $('finish-modal').classList.remove('hidden'), 350);
    sound('coin');
  }
  function tick(now) {
    if (!state.lastTime) state.lastTime = now;
    const dt = Math.min(.05, (now - state.lastTime) / 1000); state.lastTime = now;
    if (pointerCharging) { state.charge = Math.min(1, state.charge + dt * .38); $('charge-fill').style.width = `${state.charge * 100}%`; $('launch-label').textContent = state.charge > .85 ? 'MAX POWER!' : 'BUILDING POWER'; }
    if (state.riding) {
      state.elapsed += dt;
      const targetSpeed = 41 + state.strength * 3 + (state.builds.ramp ? 5 : 0);
      state.speed += (targetSpeed - state.speed) * dt * .23;
      state.distance += state.speed * dt;
      if (state.jumping) { state.jumpTime += dt; if (state.jumpTime > .86) { state.jumping = false; state.jumpTime = 0; } }
      // Collect a tightly spaced trail of coins as it passes the rider.
      const coinIndex = Math.floor((state.distance + 8) / 48);
      if (coinIndex > state.coinIndex) {
        state.coinIndex = coinIndex; state.rideCoins++; state.combo++;
        $('combo-label').textContent = state.combo; sound('coin');
        if (state.rideCoins % 4 === 0) notify(`✦ ${state.combo} COIN STREAK!`);
      }
      // Jump at the right moment to clear the rocks; upgrades soften the landing.
      while (state.obstacleIndex < obstacles.length && state.distance > obstacles[state.obstacleIndex] + 10) {
        const obstacle = obstacles[state.obstacleIndex++];
        if (!(state.jumping || state.distance - obstacle < 17 && state.jumpTime > 0)) {
          state.hits++; state.combo = 0; state.speed = Math.max(22, state.speed - (13 - Math.min(6, state.grip * 1.5)));
          $('combo-label').textContent = '0'; $('status-text').textContent = 'BUMP! TAP TO JUMP OVER ROCKS';
          notify('Oof! Tap to jump over the trail rocks');
        }
      }
      if (state.distance >= finishAt) { state.distance = finishAt; completeRide(); }
      updateUI();
    }
    draw(now / 1000);
    requestAnimationFrame(tick);
  }

  $('launch-button').addEventListener('pointerdown', e => { e.preventDefault(); $('launch-button').setPointerCapture?.(e.pointerId); startCharge(); });
  $('launch-button').addEventListener('pointerup', e => { e.preventDefault(); if (pointerCharging) endCharge(); });
  $('launch-button').addEventListener('pointercancel', () => { if (pointerCharging) endCharge(); });
  $('launch-button').addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('keydown', e => {
    if ((e.code === 'Space' || e.code === 'ArrowUp') && !e.repeat) { e.preventDefault(); if (state.riding) jump(); else startCharge(); }
  });
  window.addEventListener('keyup', e => { if (e.code === 'Space' || e.code === 'ArrowUp') endCharge(); });
  $('again-button').addEventListener('click', () => { $('finish-modal').classList.add('hidden'); $('scene-overlay').classList.remove('hidden-overlay'); $('status-text').textContent = 'THE TRAIL IS YOURS'; $('launch-label').textContent = 'HOLD TO THROW'; $('charge-fill').style.width = '0%'; state.charge = 0; state.distance = 0; state.combo = 0; state.coinIndex = 0; state.obstacleIndex = 0; updateUI(); });
  $('strength-buy').addEventListener('click', () => {
    const cost = 80 + (state.strength - 1) * 90; if (state.coins < cost) return;
    state.coins -= cost; state.strength++; save(); updateUI(); sound('coin'); notify('RIDER STRENGTH UP! BIGGER LAUNCHES AHEAD.');
  });
  $('bike-buy').addEventListener('click', () => {
    const cost = 100 + (state.grip - 1) * 85; if (state.coins < cost) return;
    state.coins -= cost; state.grip++; save(); updateUI(); sound('coin'); notify('BIKE GRIP UPGRADED! STICK THE LANDING.');
  });
  document.querySelectorAll('.build-button').forEach(button => button.addEventListener('click', () => {
    const key = button.dataset.upgrade, costs = { ramp: 150, coins: 220, bridge: 300 }, names = { ramp: 'BIG SEND RAMP BUILT!', coins: 'COIN COUNTRY IS OPEN!', bridge: 'HIGH LINE UNLOCKED!' };
    if (state.builds[key] || state.coins < costs[key]) return;
    state.coins -= costs[key]; state.builds[key] = true; save(); updateUI(); sound('coin'); notify(names[key]);
  }));
  document.querySelectorAll('.nav-item[data-tab]').forEach(button => button.addEventListener('click', () => {
    const build = button.dataset.tab === 'build'; document.querySelector('.app-shell').classList.toggle('build-mode', build);
    $('builder-panel').classList.toggle('hidden', !build);
    document.querySelectorAll('.nav-item[data-tab]').forEach(item => item.classList.toggle('active', item === button));
    $('mode-title').textContent = build ? 'YOUR CUSTOM TRAIL' : 'DUST DEVIL RUN';
    $('mode-subtitle').textContent = build ? 'A LITTLE DIRT. A LOT OF POTENTIAL.' : 'YOUR NEXT BIG RIDE';
    if (build) { $('scene-overlay').classList.add('hidden-overlay'); notify('Build a track for a bigger coin bonus on every run.'); }
    else if (!state.riding && $('finish-modal').classList.contains('hidden')) $('scene-overlay').classList.remove('hidden-overlay');
    resize();
  }));
  $('garage-button').addEventListener('click', () => notify(`YOUR GARAGE · STRENGTH LV.${state.strength} · GRIP LV.${state.grip}`));
  $('sound-toggle').addEventListener('click', e => { state.sound = !state.sound; e.currentTarget.textContent = state.sound ? '♫' : '♪'; e.currentTarget.style.opacity = state.sound ? '1' : '.5'; if (state.sound) sound('coin'); });
  window.addEventListener('resize', resize, { passive: true });
  state.coinIndex = 0; updateUI(); resize(); requestAnimationFrame(tick);
})();
