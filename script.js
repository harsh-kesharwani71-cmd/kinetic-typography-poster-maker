(() => {
  'use strict';

  const canvas = document.getElementById('posterCanvas');
  const ctx = canvas.getContext('2d');
  const headlineInput = document.getElementById('headlineInput');
  const taglineInput = document.getElementById('taglineInput');
  const modeSelect = document.getElementById('modeSelect');
  const fontSelect = document.getElementById('fontSelect');
  const weightSelect = document.getElementById('weightSelect');
  const repeatRange = document.getElementById('repeatRange');
  const amplitudeRange = document.getElementById('amplitudeRange');
  const speedRange = document.getElementById('speedRange');
  const motionBtn = document.getElementById('motionBtn');
  const randomizeBtn = document.getElementById('randomizeBtn');
  const exportBtn = document.getElementById('exportBtn');
  const mobileExportBtn = document.getElementById('mobileExportBtn');
  const toast = document.getElementById('toast');

  const palettes = {
    volt: { bg: '#171915', fg: '#e9f0d7', accent: '#d9f96b', secondary: '#ff684d', grid: '#a9b786', muted: '#879078' },
    oxide: { bg: '#211614', fg: '#f4dfc9', accent: '#ff704d', secondary: '#ffc36c', grid: '#a77a62', muted: '#a08376' },
    glacier: { bg: '#e9f0eb', fg: '#173c49', accent: '#277d8d', secondary: '#d15a51', grid: '#6d9da0', muted: '#6a8889' },
    mono: { bg: '#e8e6df', fg: '#171717', accent: '#171717', secondary: '#77736c', grid: '#8e8b84', muted: '#77736c' }
  };

  const fontFamilies = {
    sans: 'Arial, Helvetica, sans-serif',
    condensed: 'Impact, "Arial Narrow", sans-serif',
    serif: 'Georgia, "Times New Roman", serif',
    mono: '"Courier New", monospace'
  };

  const state = {
    mode: 'wave',
    font: 'condensed',
    weight: 800,
    repeat: 8,
    amplitude: 42,
    speed: 1,
    palette: 'volt',
    paused: false,
    pointer: { x: 400, y: 500, active: false },
    startedAt: performance.now(),
    frame: 0,
    lastTime: 0
  };

  let animationId = 0;
  let toastTimer = 0;

  const cleanText = (value, fallback) => value.trim().replace(/\r/g, '').slice(0, 64) || fallback;
  const getLines = () => cleanText(headlineInput.value, 'MAKE SOME NOISE').split('\n').map(line => line.trim()).filter(Boolean).slice(0, 3);
  const palette = () => palettes[state.palette];

  function setCanvasSize() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const width = Math.round(rect.width * dpr);
    const height = Math.round(rect.height * dpr);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    drawPoster(ctx, canvas.width, canvas.height, state.lastTime, state.pointer, false);
  }

  function setFont(context, size, weight = state.weight) {
    context.font = `${weight} ${size}px ${fontFamilies[state.font]}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
  }

  function fitFontSize(context, lines, maxWidth, preferred) {
    let size = preferred;
    while (size > 24) {
      setFont(context, size);
      if (lines.every(line => context.measureText(line).width <= maxWidth)) break;
      size -= 2;
    }
    return size;
  }

  function drawBackground(context, colors) {
    context.fillStyle = colors.bg;
    context.fillRect(0, 0, 800, 1000);

    const glow = context.createRadialGradient(395, 420, 20, 395, 420, 620);
    glow.addColorStop(0, state.palette === 'glacier' ? '#ffffff32' : `${colors.accent}0b`);
    glow.addColorStop(1, '#00000000');
    context.fillStyle = glow;
    context.fillRect(0, 0, 800, 1000);

    context.save();
    context.globalAlpha = state.palette === 'glacier' || state.palette === 'mono' ? 0.12 : 0.16;
    context.strokeStyle = colors.grid;
    context.lineWidth = 1;
    for (let x = 40; x < 800; x += 40) {
      context.beginPath(); context.moveTo(x, 34); context.lineTo(x, 966); context.stroke();
    }
    for (let y = 40; y < 1000; y += 40) {
      context.beginPath(); context.moveTo(25, y); context.lineTo(775, y); context.stroke();
    }
    context.restore();
  }

  function drawFrameDetails(context, colors, time) {
    context.save();
    context.strokeStyle = colors.fg;
    context.globalAlpha = 0.65;
    context.lineWidth = 1;
    context.strokeRect(27, 27, 746, 946);
    context.globalAlpha = 0.9;
    context.fillStyle = colors.fg;
    context.font = '500 10px "Courier New", monospace';
    context.textAlign = 'left';
    context.fillText('K / T — EXPERIMENTAL TYPE', 43, 56);
    context.textAlign = 'right';
    context.fillText('VOL. 001     /     26', 757, 56);
    context.textAlign = 'left';
    context.fillStyle = colors.accent;
    context.fillRect(43, 73, 42, 4);
    context.textAlign = 'right';
    context.fillStyle = colors.fg;
    context.fillText('KINETIC STUDIES', 757, 949);
    context.textAlign = 'left';
    context.fillText('FORM / MOTION / TYPE', 43, 949);
    context.globalAlpha = 0.7;
    context.beginPath(); context.arc(742, 106, 10 + Math.sin(time * 1.5) * 2, 0, Math.PI * 2); context.stroke();
    context.beginPath(); context.moveTo(742, 88); context.lineTo(742, 124); context.stroke();
    context.beginPath(); context.moveTo(724, 106); context.lineTo(760, 106); context.stroke();
    context.restore();
  }

  function drawTagline(context, colors, tagline, y = 885) {
    if (!tagline) return;
    context.save();
    context.fillStyle = colors.accent;
    context.font = '500 13px "Courier New", monospace';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(tagline.toUpperCase(), 400, y, 680);
    context.restore();
  }

  function drawWave(context, lines, colors, time, pointer) {
    const repetitions = state.repeat;
    const preferred = lines.length > 1 ? 125 : 158;
    const size = fitFontSize(context, lines, 675, preferred);
    const lineGap = size * 0.86;
    const groupHeight = (lines.length - 1) * lineGap;
    const centerY = 505 - groupHeight / 2;
    context.save();
    for (let i = repetitions; i >= 0; i--) {
      const depth = i / repetitions;
      const alpha = 0.14 + (1 - depth) * 0.82;
      const phase = time * (0.72 + state.speed * 0.18) + i * 0.42;
      const offset = (i - repetitions / 2) * state.amplitude * 0.42;
      context.save();
      context.globalAlpha = alpha;
      context.fillStyle = i === 0 ? colors.fg : (i % 3 === 0 ? colors.secondary : colors.accent);
      if (i !== 0) context.globalAlpha *= 0.56;
      lines.forEach((line, lineIndex) => {
        setFont(context, size - depth * 8);
        const y = centerY + lineIndex * lineGap + offset + Math.sin(phase + lineIndex * 0.8) * state.amplitude * 0.2;
        const width = context.measureText(line).width;
        const tilt = Math.sin(phase + lineIndex) * 0.035;
        context.save();
        context.translate(400 + (pointer.active ? (pointer.x - 400) * depth * 0.045 : 0), y);
        context.rotate(tilt);
        context.scale(1 + Math.sin(phase * 0.7) * 0.018, 1);
        context.fillText(line, 0, 0, 690);
        if (i === 0 && lineIndex === 0) {
          context.globalAlpha = 0.72;
          context.strokeStyle = colors.accent;
          context.lineWidth = 1.5;
          context.beginPath(); context.moveTo(-width / 2, size * 0.56); context.lineTo(width / 2, size * 0.56); context.stroke();
        }
        context.restore();
      });
      context.restore();
    }
    context.restore();
  }

  function drawRadial(context, lines, colors, time, pointer) {
    const text = lines.join(' / ');
    const size = fitFontSize(context, [text], 470, 82);
    const rings = state.repeat;
    const centerX = 400 + (pointer.active ? (pointer.x - 400) * 0.08 : 0);
    const centerY = 505 + (pointer.active ? (pointer.y - 500) * 0.08 : 0);
    context.save();
    for (let i = rings; i >= 0; i--) {
      const progress = i / rings;
      const angle = time * (0.12 + state.speed * 0.055) * (i % 2 ? -1 : 1) + i * 0.1;
      const radius = 38 + progress * (170 + state.amplitude * 1.8);
      context.save();
      context.translate(centerX, centerY);
      context.rotate(angle);
      context.scale(1 - progress * 0.2, 1 - progress * 0.2);
      context.globalAlpha = i === 0 ? 1 : 0.12 + (1 - progress) * 0.34;
      context.fillStyle = i === 0 ? colors.fg : (i % 2 ? colors.accent : colors.secondary);
      setFont(context, size - progress * 13);
      context.fillText(text.toUpperCase(), 0, -radius, 600);
      context.rotate(Math.PI);
      context.fillText(text.toUpperCase(), 0, -radius, 600);
      context.restore();
    }
    context.restore();
    context.save();
    context.strokeStyle = colors.accent;
    context.globalAlpha = 0.6;
    context.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      context.beginPath(); context.arc(centerX, centerY, 50 + i * (35 + state.amplitude * .15), 0, Math.PI * 2); context.stroke();
    }
    context.restore();
  }

  function drawGrid(context, lines, colors, time, pointer) {
    const text = lines.join('  /  ');
    const cols = Math.max(2, Math.min(5, Math.round(state.repeat / 3)));
    const rows = Math.max(3, Math.min(8, state.repeat));
    const baseSize = fitFontSize(context, [text], 260, 58);
    const centerX = pointer.active ? (pointer.x - 400) / 400 : 0;
    const centerY = pointer.active ? (pointer.y - 500) / 500 : 0;
    context.save();
    context.beginPath(); context.rect(44, 92, 712, 796); context.clip();
    for (let row = 0; row < rows; row++) {
      const depth = row / Math.max(1, rows - 1);
      const perspective = 0.48 + depth * 0.8;
      const y = 138 + row * (730 / Math.max(1, rows - 1));
      for (let col = 0; col < cols; col++) {
        const x = 400 + (col - (cols - 1) / 2) * (250 + depth * 24);
        const wave = Math.sin(time * (0.8 + state.speed * 0.12) + row * 0.5 + col) * state.amplitude * 0.2;
        const tilt = (col - (cols - 1) / 2) * 0.1 + centerX * 0.06;
        context.save();
        context.translate(x + centerX * 30 * (1 - depth), y + wave + centerY * 15 * depth);
        context.transform(1, 0, tilt, 1, 0, 0);
        context.scale(perspective, perspective * (0.7 + depth * 0.25));
        context.globalAlpha = 0.2 + depth * 0.8;
        context.fillStyle = row === rows - 1 ? colors.fg : (row % 3 === 0 ? colors.secondary : colors.accent);
        setFont(context, baseSize, state.weight);
        context.fillText(text.toUpperCase(), 0, 0, 350);
        context.restore();
      }
    }
    context.restore();
    context.save();
    context.strokeStyle = colors.accent;
    context.globalAlpha = 0.8;
    context.lineWidth = 1;
    context.beginPath(); context.moveTo(400, 90); context.lineTo(400, 890); context.stroke();
    context.restore();
  }

  function drawCursor(context, lines, colors, time, pointer) {
    const size = fitFontSize(context, lines, 660, lines.length > 1 ? 132 : 166);
    const lineGap = size * 0.9;
    const totalHeight = (lines.length - 1) * lineGap;
    const pointerDistance = pointer.active ? Math.hypot(pointer.x - 400, pointer.y - 500) : 0;
    const tilt = pointer.active ? (pointer.x - 400) / 400 * 0.14 : Math.sin(time * 0.5) * 0.025;
    const repetitions = state.repeat;
    context.save();
    for (let i = repetitions; i >= 0; i--) {
      const depth = i / repetitions;
      context.save();
      context.translate(400, 505 - totalHeight / 2);
      context.rotate(tilt * (1 - depth * 0.35));
      const push = pointer.active ? Math.max(0, 1 - pointerDistance / 460) * state.amplitude * 1.4 : 0;
      context.translate(-400, 0);
      context.globalAlpha = i === 0 ? 1 : 0.13 + (1 - depth) * 0.22;
      context.fillStyle = i === 0 ? colors.fg : (i % 2 ? colors.accent : colors.secondary);
      lines.forEach((line, lineIndex) => {
        setFont(context, size - depth * 9);
        const baseY = lineIndex * lineGap;
        const xDistance = pointer.active ? 400 - pointer.x : 0;
        const yDistance = pointer.active ? baseY + 505 - pointer.y : 0;
        const distance = Math.max(1, Math.hypot(xDistance, yDistance));
        const repel = push * (i === 0 ? 1 : 1 - depth * .5);
        const dx = pointer.active ? (xDistance / distance) * repel : Math.sin(time + i) * state.amplitude * 0.12;
        const dy = pointer.active ? (yDistance / distance) * repel : Math.cos(time * .9 + lineIndex) * state.amplitude * 0.12;
        context.fillText(line, 400 + dx, baseY + dy, 690);
      });
      context.restore();
    }
    context.restore();
    context.save();
    context.strokeStyle = colors.accent;
    context.lineWidth = 1;
    context.globalAlpha = pointer.active ? 0.85 : 0.4;
    const crossX = pointer.active ? pointer.x : 400;
    const crossY = pointer.active ? pointer.y : 505;
    context.beginPath(); context.arc(crossX, crossY, pointer.active ? 18 : 8, 0, Math.PI * 2); context.stroke();
    context.beginPath(); context.moveTo(crossX - 28, crossY); context.lineTo(crossX + 28, crossY); context.moveTo(crossX, crossY - 28); context.lineTo(crossX, crossY + 28); context.stroke();
    context.restore();
  }

  function drawPoster(context, width, height, time, pointer, exportMode) {
    const colors = palette();
    const headline = getLines();
    const tagline = cleanText(taglineInput.value, 'FORM FOLLOWS FEELING — 2026');
    context.save();
    context.setTransform(width / 800, 0, 0, height / 1000, 0, 0);
    context.clearRect(0, 0, 800, 1000);
    drawBackground(context, colors);
    if (state.mode === 'wave') drawWave(context, headline, colors, time, pointer);
    if (state.mode === 'radial') drawRadial(context, headline, colors, time, pointer);
    if (state.mode === 'grid') drawGrid(context, headline, colors, time, pointer);
    if (state.mode === 'cursor') drawCursor(context, headline, colors, time, pointer);
    drawTagline(context, colors, tagline, 885);
    drawFrameDetails(context, colors, time);
    context.restore();
  }

  function animate(now) {
    if (!state.paused) {
      const elapsed = Math.min((now - state.startedAt) / 1000, 100000);
      const time = elapsed * state.speed;
      state.lastTime = time;
      state.frame += 1;
      if (canvas.width && canvas.height) {
        drawPoster(ctx, canvas.width, canvas.height, time, state.pointer, false);
      }
      if (state.frame % 12 === 0) document.getElementById('frameCounter').textContent = String(Math.floor(state.frame / 12) % 999 + 1).padStart(3, '0');
    }
    animationId = requestAnimationFrame(animate);
  }

  function updateReadouts() {
    document.getElementById('headlineCount').textContent = `${headlineInput.value.length} / 36`;
    document.getElementById('repeatValue').textContent = repeatRange.value;
    document.getElementById('amplitudeValue').textContent = amplitudeRange.value;
    document.getElementById('speedValue').textContent = `${(Number(speedRange.value) / 10).toFixed(1)}×`;
    document.getElementById('modeReadout').textContent = `${modeSelect.options[modeSelect.selectedIndex].text.toUpperCase()} / ${state.paused ? 'PAUSED' : 'ACTIVE'}`;
  }

  function syncState() {
    state.mode = modeSelect.value;
    state.font = fontSelect.value;
    state.weight = Number(weightSelect.value);
    state.repeat = Number(repeatRange.value);
    state.amplitude = Number(amplitudeRange.value);
    state.speed = Number(speedRange.value) / 10;
    updateReadouts();
    if (state.paused) drawPoster(ctx, canvas.width, canvas.height, state.lastTime, state.pointer, false);
  }

  function selectPalette(name) {
    if (!palettes[name]) return;
    state.palette = name;
    document.querySelectorAll('.palette-option').forEach(button => {
      const selected = button.dataset.palette === name;
      button.classList.toggle('is-selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 2200);
  }

  function pauseMotion() {
    state.paused = !state.paused;
    motionBtn.setAttribute('aria-pressed', String(state.paused));
    motionBtn.querySelector('span').textContent = state.paused ? 'Resume motion' : 'Pause motion';
    motionBtn.querySelector('svg').innerHTML = state.paused ? '<path d="m7 4 9 6-9 6z"/>' : '<path d="M6.5 4.5v11m7-11v11"/>';
    document.getElementById('motionState').textContent = state.paused ? 'MOTION PAUSED' : 'MOTION ON';
    updateReadouts();
  }

  function randomizeStyle() {
    const choose = list => list[Math.floor(Math.random() * list.length)];
    modeSelect.value = choose(['wave', 'radial', 'grid', 'cursor']);
    fontSelect.value = choose(['sans', 'condensed', 'serif', 'mono']);
    weightSelect.value = choose(['700', '800', '900']);
    repeatRange.value = String(Math.floor(Math.random() * 13) + 5);
    amplitudeRange.value = String(Math.floor(Math.random() * 90) + 15);
    speedRange.value = String(Math.floor(Math.random() * 19) + 5);
    selectPalette(choose(Object.keys(palettes)));
    syncState();
    if (state.paused) pauseMotion();
    showToast('New composition style applied');
  }

  function exportPNG() {
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = 1600;
    exportCanvas.height = 2000;
    const exportContext = exportCanvas.getContext('2d');
    const exportTime = state.paused ? state.lastTime : performance.now() / 1000 * state.speed;
    drawPoster(exportContext, 1600, 2000, exportTime, state.pointer, true);
    exportCanvas.toBlob(blob => {
      if (!blob) {
        showToast('Export failed. Please try again.');
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'kinetic-typography-poster.png';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showToast('PNG poster exported · 1600 × 2000');
    }, 'image/png');
  }

  function updatePointer(event) {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width * 800;
    const y = (event.clientY - rect.top) / rect.height * 1000;
    state.pointer.x = Math.max(0, Math.min(800, x));
    state.pointer.y = Math.max(0, Math.min(1000, y));
    state.pointer.active = true;
  }

  function handlePointerLeave() {
    state.pointer.active = false;
  }

  [headlineInput, taglineInput, modeSelect, fontSelect, weightSelect, repeatRange, amplitudeRange, speedRange].forEach(control => {
    control.addEventListener('input', syncState);
    control.addEventListener('change', syncState);
  });
  document.querySelectorAll('.palette-option').forEach(button => button.addEventListener('click', () => selectPalette(button.dataset.palette)));
  motionBtn.addEventListener('click', pauseMotion);
  randomizeBtn.addEventListener('click', randomizeStyle);
  exportBtn.addEventListener('click', exportPNG);
  mobileExportBtn.addEventListener('click', exportPNG);
  canvas.addEventListener('pointermove', updatePointer);
  canvas.addEventListener('pointerleave', handlePointerLeave);
  canvas.addEventListener('pointerdown', updatePointer);
  window.addEventListener('resize', setCanvasSize);

  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(setCanvasSize);
    observer.observe(canvas);
  }

  syncState();
  setCanvasSize();
  animationId = requestAnimationFrame(animate);

  window.addEventListener('beforeunload', () => cancelAnimationFrame(animationId));
})();
