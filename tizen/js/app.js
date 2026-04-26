// ===== Taizen TV App =====
const BASE_URL = window.TAIZEN_BASE_URL || '';
let token = null;
let currentProfile = null;
let videos = [];
let focusedIndex = 0;
let currentScreen = 'profile';
let pinCode = '';
let hlsInstance = null;
let overlayTimeout = null;

// Elements
const screens = {
  profile: document.getElementById('profileScreen'),
  pin: document.getElementById('pinScreen'),
  catalog: document.getElementById('catalogScreen'),
  player: document.getElementById('playerScreen'),
};

// === Screen Management ===
function showScreen(name) {
  Object.values(screens).forEach(s => { s.classList.remove('active'); });
  screens[name].classList.add('active');
  currentScreen = name;
  focusedIndex = 0;
  if (name === 'profile') loadProfiles();
  if (name === 'catalog') loadCatalog();
}

// === API ===
async function api(method, path, body = null) {
  const opts = { method, headers: {} };
  if (token) opts.headers['Authorization'] = 'Bearer ' + token;
  if (body) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(BASE_URL + path, opts);
  return res.json();
}

// === Profiles ===
async function loadProfiles() {
  const data = await api('GET', '/api/profiles/children');
  const row = document.getElementById('profilesRow');
  if (!data.length) {
    row.innerHTML = '<div style="color:var(--text-secondary);font-size:1.3rem">No profiles available</div>';
    return;
  }
  row.innerHTML = data.map((p, i) => `
    <div class="profile-card ${i === 0 ? 'focused' : ''}" data-id="${p.id}" data-index="${i}" onclick="selectProfile('${p.id}','${p.name}','${p.avatar}')">
      <div class="avatar">${p.avatar || '👶'}</div>
      <div class="name">${p.name}</div>
    </div>
  `).join('');
  focusedIndex = 0;
}

function selectProfile(id, name, avatar) {
  currentProfile = { id, name, avatar };
  document.getElementById('pinProfileName').textContent = name;
  pinCode = '';
  updatePinDots();
  document.getElementById('pinError').textContent = '';
  showScreen('pin');
  buildPinPad();
}

// === PIN ===
function buildPinPad() {
  const pad = document.getElementById('pinPad');
  const keys = ['1','2','3','4','5','6','7','8','9','⌫','0','OK'];
  pad.innerHTML = keys.map((k, i) => `
    <div class="pin-key ${i === 0 ? 'focused' : ''}" data-key="${k}" data-index="${i}" onclick="handlePinKey('${k}')">
      ${k}
    </div>
  `).join('');
  focusedIndex = 0;
}

function handlePinKey(key) {
  if (key === '⌫') {
    pinCode = pinCode.slice(0, -1);
  } else if (key === 'OK') {
    submitPin();
    return;
  } else if (pinCode.length < 4) {
    pinCode += key;
  }
  updatePinDots();
}

function updatePinDots() {
  const dots = document.querySelectorAll('.pin-dot');
  dots.forEach((d, i) => d.classList.toggle('filled', i < pinCode.length));
}

async function submitPin() {
  if (pinCode.length !== 4) {
    document.getElementById('pinError').textContent = 'Enter 4 digits';
    return;
  }
  const data = await api('POST', '/api/auth/profile-login', {
    profileId: currentProfile.id,
    pin: pinCode,
  });
  if (data.token) {
    token = data.token;
    document.getElementById('pinError').textContent = '';
    showScreen('catalog');
  } else {
    document.getElementById('pinError').textContent = 'Wrong PIN! Try again';
    pinCode = '';
    updatePinDots();
  }
}

// === Catalog ===
async function loadCatalog() {
  document.getElementById('catalogProfileAvatar').textContent = currentProfile.avatar || '👶';
  document.getElementById('catalogProfileName').textContent = currentProfile.name;
  
  videos = await api('GET', '/api/profile/' + currentProfile.id + '/videos');
  const grid = document.getElementById('videoGrid');
  
  if (!videos.length) {
    grid.innerHTML = '<div class="empty-catalog"><div class="icon">🎬</div><p>No videos available yet</p></div>';
    return;
  }
  
  grid.innerHTML = videos.map((v, i) => `
    <div class="video-card ${i === 0 ? 'focused' : ''}" data-id="${v.id}" data-index="${i}" onclick="playVideo('${v.id}')">
      <div class="thumb">🎬</div>
      <div class="info">
        <h3>${v.title}</h3>
        <div class="desc">${v.description || ''}</div>
        ${v.duration ? '<div class="duration">⏱ ' + Math.floor(v.duration/60) + ':' + String(v.duration%60).padStart(2,'0') + '</div>' : ''}
      </div>
    </div>
  `).join('');
  focusedIndex = 0;
}

// === Video Player ===
async function playVideo(videoId) {
  const video = videos.find(v => v.id === videoId);
  if (!video || video.status !== 'ready') return;
  
  showScreen('player');
  
  const videoEl = document.getElementById('videoPlayer');
  const overlayTitle = document.getElementById('playerTitle');
  overlayTitle.textContent = video.title;
  
  const hlsUrl = BASE_URL + '/api/stream/' + videoId + '/' + currentProfile.id + '/index.m3u8';
  
  if (Hls.isSupported()) {
    hlsInstance = new Hls({
      xhrSetup: (xhr) => {
        xhr.setRequestHeader('Authorization', 'Bearer ' + token);
      }
    });
    hlsInstance.loadSource(hlsUrl);
    hlsInstance.attachMedia(videoEl);
    hlsInstance.on(Hls.Events.MANIFEST_PARSED, () => {
      videoEl.play();
    });
    hlsInstance.on(Hls.Events.ERROR, (event, data) => {
      console.error('HLS error:', data);
    });
  } else if (videoEl.canPlayType('application/vnd.apple.mpegurl')) {
    // Native HLS (Safari / some TVs)
    videoEl.src = hlsUrl;
    videoEl.play();
  }
  
  showOverlay();
}

function stopVideo() {
  const videoEl = document.getElementById('videoPlayer');
  videoEl.pause();
  if (hlsInstance) {
    hlsInstance.destroy();
    hlsInstance = null;
  }
  videoEl.src = '';
  showScreen('catalog');
}

function togglePlay() {
  const v = document.getElementById('videoPlayer');
  if (v.paused) v.play(); else v.pause();
}

function showOverlay() {
  const overlay = document.getElementById('playerOverlay');
  overlay.classList.add('visible');
  clearTimeout(overlayTimeout);
  overlayTimeout = setTimeout(() => overlay.classList.remove('visible'), 4000);
}

// Update progress bar
setInterval(() => {
  const v = document.getElementById('videoPlayer');
  const fill = document.getElementById('progressFill');
  const timeEl = document.getElementById('playerTime');
  if (v && v.duration) {
    const pct = (v.currentTime / v.duration) * 100;
    fill.style.width = pct + '%';
    const cur = Math.floor(v.currentTime);
    const dur = Math.floor(v.duration);
    timeEl.textContent = formatTime(cur) + ' / ' + formatTime(dur);
  }
}, 500);

function formatTime(s) {
  return Math.floor(s/60) + ':' + String(Math.floor(s%60)).padStart(2,'0');
}

// === Keyboard / Remote Control ===
document.addEventListener('keydown', (e) => {
  const key = e.keyCode;
  
  if (currentScreen === 'profile') {
    handleProfileNav(key);
  } else if (currentScreen === 'pin') {
    handlePinNav(key);
  } else if (currentScreen === 'catalog') {
    handleCatalogNav(key);
  } else if (currentScreen === 'player') {
    handlePlayerNav(key);
  }
});

function handleProfileNav(key) {
  const cards = document.querySelectorAll('.profile-card');
  if (!cards.length) return;
  
  if (key === 37 || key === 38) { // Left / Up
    focusedIndex = Math.max(0, focusedIndex - 1);
  } else if (key === 39 || key === 40) { // Right / Down
    focusedIndex = Math.min(cards.length - 1, focusedIndex + 1);
  } else if (key === 13) { // Enter
    cards[focusedIndex].click();
    return;
  }
  cards.forEach((c, i) => c.classList.toggle('focused', i === focusedIndex));
}

function handlePinNav(key) {
  const keys = document.querySelectorAll('.pin-key');
  
  // Number keys
  if (key >= 48 && key <= 57) {
    handlePinKey(String(key - 48));
    return;
  }
  
  if (key === 37) { // Left
    focusedIndex = Math.max(0, focusedIndex - 1);
  } else if (key === 39) { // Right
    focusedIndex = Math.min(keys.length - 1, focusedIndex + 1);
  } else if (key === 13) { // Enter
    keys[focusedIndex].click();
    return;
  } else if (key === 27 || key === 10009) { // Back
    showScreen('profile');
    return;
  } else if (key === 8) { // Backspace
    handlePinKey('⌫');
    return;
  }
  keys.forEach((k, i) => k.classList.toggle('focused', i === focusedIndex));
}

function handleCatalogNav(key) {
  const cards = document.querySelectorAll('.video-card');
  if (!cards.length) return;
  
  const cols = Math.floor(window.innerWidth / 412) || 4;
  
  if (key === 37) { // Left
    focusedIndex = Math.max(0, focusedIndex - 1);
  } else if (key === 39) { // Right
    focusedIndex = Math.min(cards.length - 1, focusedIndex + 1);
  } else if (key === 38) { // Up
    focusedIndex = Math.max(0, focusedIndex - cols);
  } else if (key === 40) { // Down
    focusedIndex = Math.min(cards.length - 1, focusedIndex + cols);
  } else if (key === 13) { // Enter
    cards[focusedIndex].click();
    return;
  } else if (key === 27 || key === 10009) { // Back
    token = null;
    currentProfile = null;
    showScreen('profile');
    return;
  }
  cards.forEach((c, i) => c.classList.toggle('focused', i === focusedIndex));
  // Scroll into view
  cards[focusedIndex]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function handlePlayerNav(key) {
  const v = document.getElementById('videoPlayer');
  
  if (key === 27 || key === 10009) { // Back
    stopVideo();
  } else if (key === 13 || key === 415) { // Enter / Play
    togglePlay();
    showOverlay();
  } else if (key === 19) { // Pause
    v.pause();
    showOverlay();
  } else if (key === 417) { // FF
    v.currentTime = Math.min(v.duration, v.currentTime + 10);
    showOverlay();
  } else if (key === 412) { // RW
    v.currentTime = Math.max(0, v.currentTime - 10);
    showOverlay();
  } else if (key === 38) { // Up
    showOverlay();
  } else {
    showOverlay();
  }
}

// Initialize
document.addEventListener('DOMContentLoaded', () => {
  showScreen('profile');
});
