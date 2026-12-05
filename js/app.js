/* ============================================================================
   KONEAT SPA — AUTH + STORE ÚNICO + INDEXEDDB (50MB) + PLAYER CENTRAL + 5 NAVS
   + CONFIGURAÇÕES INTEGRADAS
   ============================================================================ */

const STORE_KEY = 'koneat_unified_v6';
const DB_NAME = 'koneat-db';
const DB_STORE = 'videos';
const MAX_VIDEO = 50 * 1024 * 1024; // 50MB
const STORY_DURATION_MS = 6000;
const MAX_ACCOUNTS = 3;

const INITIAL_STORE = {
  isAuthenticated: false,
  user: {
    name: '',
    handle: '',
    email: '',
    phone: '',
    bio: '',
    birth: '',
    gender: '',
    linkUrl: '',
    linkTitle: '',
    location: '',
    avatar: '',
    followers: 0,
    following: 0
  },
  settings: {
    notifications: true,
    privateAccount: true,
    language: 'Português (Brasil)',
    accountStatus: 'Ativa'
  },
  hiddenViralIds: [],
  blockedAuthors: [],
  stories: [],
  posts: []
};

let store = loadStore();
let activeScreen = 'home';
let previousScreen = 'home';
let profileTab = 'todos';
let isCreateFullscreen = false;
let currentCommentPostId = null;
let settingsOrigin = 'profile'; // 'profile' | 'edit-profile'
let activeEditFieldSheet = null; // 'contact' | 'link' | 'location'

// Estado interno da suíte de Configurações
let selectedLanguage = store.settings.language || 'Português (Brasil)';
let selectedPrivacy = store.settings.privateAccount ? 'Conta privada' : 'Conta pública';
let selectedSupportTopic = 'Alguém está se passando por mim.';
let accountSheetMode = 'delete';

const accounts = [
  { id: 1, handle: store.user.handle || '@usuário', name: store.user.name || '' },
  { id: 2, handle: '@usuário', name: '' },
  { id: 3, handle: '@usuário', name: '' }
].slice(0, MAX_ACCOUNTS);

let activeAccountId = accounts[0].id;

const storyViewerState = {
  isOpen: false,
  isPlaceholder: false,
  currentIndex: 0,
  elapsedMs: 0,
  paused: false,
  rafId: null,
  lastTick: 0
};

const pendingAuth = {
  origin: 'register', // 'register' | 'recover' | 'reset'
  handle: '',
  email: '',
  phone: '',
  password: ''
};

const objectUrlCache = new Map();

function loadStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) {
      localStorage.setItem(STORE_KEY, JSON.stringify(INITIAL_STORE));
      return JSON.parse(JSON.stringify(INITIAL_STORE));
    }
    const parsed = JSON.parse(raw);
    if (!parsed.user) parsed.user = JSON.parse(JSON.stringify(INITIAL_STORE.user));
    if (typeof parsed.user.bio !== 'string') parsed.user.bio = '';
    if (typeof parsed.user.linkUrl !== 'string') parsed.user.linkUrl = '';
    if (typeof parsed.user.linkTitle !== 'string') parsed.user.linkTitle = '';
    if (typeof parsed.user.location !== 'string') parsed.user.location = '';
    if (!parsed.settings) {
      parsed.settings = {
        notifications: true,
        privateAccount: true,
        language: 'Português (Brasil)',
        accountStatus: 'Ativa'
      };
    }
    if (typeof parsed.settings.language !== 'string') parsed.settings.language = 'Português (Brasil)';
    if (typeof parsed.settings.accountStatus !== 'string') parsed.settings.accountStatus = 'Ativa';
    if (!Array.isArray(parsed.hiddenViralIds)) parsed.hiddenViralIds = [];
    if (!Array.isArray(parsed.blockedAuthors)) parsed.blockedAuthors = [];
    if (!Array.isArray(parsed.stories)) parsed.stories = [];
    if (!Array.isArray(parsed.posts)) parsed.posts = [];
    return parsed;
  } catch (e) {
    return JSON.parse(JSON.stringify(INITIAL_STORE));
  }
}

function saveStore() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch (e) {
    openToast('Aviso: limite de armazenamento de texto atingido.');
  }
}

// ----------------------------------------------------------------------------
// AUTENTICAÇÃO
// ----------------------------------------------------------------------------
function showAuthView(view) {
  document.getElementById('screen-auth')?.classList.add('active');
  document.getElementById('bottom-nav')?.classList.add('hidden');
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));

  ['login', 'register', 'recover', 'reset', 'verify'].forEach(v => {
    const el = document.getElementById('auth-view-' + v);
    if (el) el.classList.toggle('hidden', v !== view);
  });
}

function togglePasswordVisibility(inputId, btnEl) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const showing = input.type === 'text';
  input.type = showing ? 'password' : 'text';
  if (btnEl) btnEl.style.opacity = showing ? '0.8' : '1';
}

function openVerifyCodeStep(origin) {
  pendingAuth.origin = origin;
  const codeInput = document.getElementById('verify-code-input');
  if (codeInput) codeInput.value = '';
  showAuthView('verify');
}

function handleVerifyBack() {
  if (pendingAuth.origin === 'reset') {
    showAuthView('reset');
  } else if (pendingAuth.origin === 'recover') {
    showAuthView('recover');
  } else {
    showAuthView('register');
  }
}

function completeAuthAndRedirectToProfile({ email, handle, phone, name, message }) {
  if (email) store.user.email = email;
  if (phone) store.user.phone = phone;
  if (handle) {
    const normalized = handle.startsWith('@') ? handle : '@' + handle;
    store.user.handle = normalized;
    accounts[0].handle = normalized;
    store.posts.forEach(p => { p.authorHandle = normalized; });
  }
  if (name) {
    store.user.name = name;
    accounts[0].name = name;
  }

  store.isAuthenticated = true;
  store.settings.accountStatus = 'Ativa';
  saveStore();

  document.getElementById('screen-auth')?.classList.remove('active');
  document.getElementById('bottom-nav')?.classList.remove('hidden');

  go('home');
  if (message) openToast(message);
}

function handleLoginSubmit(e) {
  e.preventDefault();
  const email = document.getElementById('login-email')?.value.trim() || '';
  const password = document.getElementById('login-password')?.value.trim() || '';

  if (!email) {
    openToast('Digite seu e-mail.');
    return;
  }
  if (!password) {
    openToast('Digite sua senha.');
    return;
  }

  completeAuthAndRedirectToProfile({
    email,
    message: 'Bem-vindo de volta ao Koneat!'
  });
}

function handleGoogleAuth() {
  completeAuthAndRedirectToProfile({
    email: store.user.email || 'conta.google@koneat.app',
    name: store.user.name || 'Usuário Google',
    message: 'Entrou com o Google!'
  });
}

function handleRegisterSubmit(e) {
  e.preventDefault();
  const handle = document.getElementById('reg-handle')?.value.trim() || '';
  const email = document.getElementById('reg-email')?.value.trim() || '';
  const phone = document.getElementById('reg-phone')?.value.trim() || '';
  const password = document.getElementById('reg-password')?.value.trim() || '';

  if (!handle) {
    openToast('Crie um @usuário.');
    return;
  }
  if (!email) {
    openToast('Digite seu e-mail.');
    return;
  }
  if (password.length < 8) {
    openToast('A senha deve ter no mínimo 8 caracteres.');
    return;
  }

  pendingAuth.handle = handle;
  pendingAuth.email = email;
  pendingAuth.phone = phone;
  pendingAuth.password = password;

  openVerifyCodeStep('register');
  openToast('Código enviado para seu e-mail!');
}

function handleRecoverSubmit(e) {
  e.preventDefault();
  const contact = document.getElementById('rec-contact')?.value.trim() || '';

  if (!contact) {
    openToast('Informe seu e-mail ou número com DDD.');
    return;
  }

  if (contact.includes('@')) {
    pendingAuth.email = contact;
  } else {
    pendingAuth.phone = contact;
  }

  openVerifyCodeStep('recover');
  openToast('Código enviado para verificar seu acesso!');
}

function handleResetPasswordSubmit(e) {
  e.preventDefault();
  const newPass = document.getElementById('reset-new-password')?.value.trim() || '';
  const confirmPass = document.getElementById('reset-confirm-password')?.value.trim() || '';

  if (newPass.length < 8) {
    openToast('A nova senha deve ter no mínimo 8 caracteres.');
    return;
  }
  if (newPass !== confirmPass) {
    openToast('As senhas não coincidem.');
    return;
  }

  pendingAuth.password = newPass;

  openVerifyCodeStep('reset');
  openToast('Código enviado para confirmar a redefinição!');
}

function handleVerifyCodeSubmit(e) {
  e.preventDefault();
  const code = document.getElementById('verify-code-input')?.value.trim() || '';

  if (!code) {
    openToast('Digite o código recebido.');
    return;
  }

  let successMsg = 'Acesso verificado com sucesso!';
  if (pendingAuth.origin === 'register') successMsg = 'Conta criada com sucesso!';
  else if (pendingAuth.origin === 'reset') successMsg = 'Senha redefinida com sucesso!';

  completeAuthAndRedirectToProfile({
    handle: pendingAuth.handle,
    email: pendingAuth.email,
    phone: pendingAuth.phone,
    message: successMsg
  });
}

function handleResendCode() {
  openToast('Novo código reenviado!');
}

function logoutToAuth() {
  closeStoryViewer();
  CentralVideoController.pauseAllVideos();
  store.isAuthenticated = false;
  saveStore();
  showAuthView('login');
  openToast('Você saiu da conta.');
}

// ----------------------------------------------------------------------------
// INDEXEDDB
// ----------------------------------------------------------------------------
function openKoneatDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(DB_STORE)) {
        db.createObjectStore(DB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveMediaBlobToDB(id, blob) {
  const db = await openKoneatDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, 'readwrite');
    tx.objectStore(DB_STORE).put({ id, blob, createdAt: Date.now() });
    tx.oncomplete = () => {
      const url = URL.createObjectURL(blob);
      objectUrlCache.set(id, url);
      resolve(url);
    };
    tx.onerror = () => reject(tx.error);
  });
}

async function getMediaUrlFromDB(id) {
  if (!id) return null;
  if (objectUrlCache.has(id)) return objectUrlCache.get(id);
  try {
    const db = await openKoneatDB();
    return new Promise((resolve) => {
      const tx = db.transaction(DB_STORE, 'readonly');
      const req = tx.objectStore(DB_STORE).get(id);
      req.onsuccess = () => {
        if (req.result && req.result.blob) {
          const url = URL.createObjectURL(req.result.blob);
          objectUrlCache.set(id, url);
          resolve(url);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    });
  } catch (e) {
    return null;
  }
}

async function hydrateIndexedDBMedia() {
  const elements = document.querySelectorAll('[data-db-id]');
  for (const el of elements) {
    const dbId = el.getAttribute('data-db-id');
    if (!dbId) continue;
    const url = await getMediaUrlFromDB(dbId);
    if (url && el.src !== url) {
      el.src = url;
    }
  }
}

// ----------------------------------------------------------------------------
// NAVEGAÇÃO SPA PRINCIPAL
// ----------------------------------------------------------------------------
function go(n) {
  if (!store.isAuthenticated) {
    showAuthView('login');
    return;
  }

  closeStoryViewer();
  closeViralDecisionsSheet();

  const createScreen = document.getElementById('screen-create');
  if (n !== 'create') {
    previousScreen = n;
    isCreateFullscreen = false;
    createScreen?.classList.remove('fullscreen-create');
  }

  activeScreen = n;

  const isDarkScreen = (n === 'create' || n === 'reels');
  applyAdaptiveBottomNav(n, isDarkScreen);

  document.querySelectorAll('.screen').forEach(s => {
    s.classList.remove('active');
    s.style.opacity = '';
  });

  const target = document.getElementById('screen-' + n);
  if (target) {
    target.classList.add('active');
    target.scrollTop = 0;
  }

  CentralVideoController.pauseAllVideos();

  if (n === 'home') renderHome();
  if (n === 'search') renderSearch();
  if (n === 'reels') renderReels();
  if (n === 'profile') renderProfile();
}

function openCreateFromNavPlus(initialMode = 'POST') {
  closeStoryViewer();
  if (activeScreen !== 'create') {
    previousScreen = activeScreen;
  }
  isCreateFullscreen = false;
  document.getElementById('screen-create')?.classList.remove('fullscreen-create');
  clearSelectedMedia();
  go('create');
  setCreateMode(initialMode);
}

function openCreateFromProfileFirstPost() {
  if (activeScreen !== 'create') {
    previousScreen = activeScreen;
  }
  isCreateFullscreen = true;
  document.getElementById('screen-create')?.classList.add('fullscreen-create');
  clearSelectedMedia();
  go('create');
  setCreateMode('POST');
}

function closeCreateScreen() {
  clearSelectedMedia();
  const backTo = previousScreen && previousScreen !== 'create' ? previousScreen : 'profile';
  go(backTo);
}

function applyAdaptiveBottomNav(current, isDark) {
  const nav = document.getElementById('bottom-nav');
  const shell = document.getElementById('app-shell');
  if (!nav) return;

  if (shell) shell.style.backgroundColor = '#000000';

  if (isDark) {
    nav.classList.remove('theme-light');
    nav.classList.add('theme-dark');
  } else {
    nav.classList.remove('theme-dark');
    nav.classList.add('theme-light');
  }

  document.querySelectorAll('#bottom-nav button').forEach(b => b.classList.remove('on'));
  const activeBtn = document.getElementById('nav-' + current);
  if (activeBtn) activeBtn.classList.add('on');

  const fg = isDark ? '#ffffff' : '#000000';
  const bg = isDark ? '#000000' : '#ffffff';

  const iconHome = document.getElementById('icon-home');
  if (iconHome) {
    iconHome.setAttribute('stroke', fg);
    iconHome.setAttribute('fill', current === 'home' ? fg : 'none');
  }

  const iconReels = document.getElementById('icon-reels');
  if (iconReels) {
    if (current === 'reels') {
      iconReels.innerHTML = `
        <rect x="3" y="3" width="18" height="18" rx="5" fill="${fg}" stroke="${fg}" stroke-width="2"></rect>
        <polygon points="10 8.5 16 12 10 15.5 10 8.5" fill="${bg}" stroke="${bg}" stroke-width="1.5" stroke-linejoin="round"></polygon>
      `;
    } else {
      iconReels.innerHTML = `
        <rect x="3" y="3" width="18" height="18" rx="5" stroke="${fg}" stroke-width="2" fill="none"></rect>
        <polygon points="10 8.5 16 12 10 15.5 10 8.5" stroke="${fg}" stroke-width="1.9" stroke-linejoin="round" fill="none"></polygon>
      `;
    }
  }

  const iconCreate = document.getElementById('icon-create');
  if (iconCreate) {
    if (current === 'create') {
      iconCreate.innerHTML = `
        <rect x="3" y="3" width="18" height="18" rx="5" fill="${fg}" stroke="${fg}" stroke-width="2"></rect>
        <line x1="12" y1="8" x2="12" y2="16" stroke="${bg}" stroke-width="2.2" stroke-linecap="round"></line>
        <line x1="8" y1="12" x2="16" y2="12" stroke="${bg}" stroke-width="2.2" stroke-linecap="round"></line>
      `;
    } else {
      iconCreate.innerHTML = `
        <rect x="3" y="3" width="18" height="18" rx="5" stroke="${fg}" stroke-width="2" fill="none"></rect>
        <line x1="12" y1="8" x2="12" y2="16" stroke="${fg}" stroke-width="2" stroke-linecap="round"></line>
        <line x1="8" y1="12" x2="16" y2="12" stroke="${fg}" stroke-width="2" stroke-linecap="round"></line>
      `;
    }
  }

  const iconSearch = document.getElementById('icon-search');
  if (iconSearch) {
    iconSearch.setAttribute('stroke', fg);
    iconSearch.setAttribute('stroke-width', current === 'search' ? '2.4' : '2');
  }

  const profSvg = document.getElementById('icon-profile-svg');
  const profImg = document.getElementById('nav-profile-img');
  if (profSvg) profSvg.setAttribute('stroke', fg);

  if (store.user.avatar) {
    profSvg?.classList.add('hidden');
    if (profImg) {
      profImg.src = store.user.avatar;
      profImg.classList.remove('hidden');
    }
  } else {
    profImg?.classList.add('hidden');
    profSvg?.classList.remove('hidden');
  }
}

// ----------------------------------------------------------------------------
// PLAYER CENTRAL ÚNICO
// ----------------------------------------------------------------------------
const CentralVideoController = {
  observer: null,
  muted: true,

  init() {
    if (this.observer) this.observer.disconnect();
    this.observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        const video = entry.target;
        const isScreenVisible = video.closest('.screen')?.classList.contains('active');
        if (entry.isIntersecting && entry.intersectionRatio >= 0.65 && isScreenVisible) {
          if (video.dataset.userPaused !== 'true') {
            this.playOnlyThis(video);
          }
        } else if (!video.paused) {
          video.pause();
          this.updateBadge(video, false);
        }
      });
    }, { threshold: [0.25, 0.65, 0.9] });
  },

  register(videoEl) {
    if (!this.observer) this.init();
    videoEl.muted = this.muted;
    this.observer.observe(videoEl);
  },

  playOnlyThis(targetVideo) {
    document.querySelectorAll('video.koneat-video').forEach(v => {
      if (v !== targetVideo && !v.paused) {
        v.pause();
        this.updateBadge(v, false);
      }
    });
    targetVideo.play()
      .then(() => this.updateBadge(targetVideo, true))
      .catch(() => {
        targetVideo.muted = true;
        targetVideo.play().then(() => this.updateBadge(targetVideo, true)).catch(() => {});
      });
  },

  toggleManualPlay(videoEl) {
    if (!videoEl) return;
    if (videoEl.paused) {
      videoEl.dataset.userPaused = 'false';
      this.playOnlyThis(videoEl);
    } else {
      videoEl.dataset.userPaused = 'true';
      videoEl.pause();
      this.updateBadge(videoEl, false);
    }
  },

  toggleMute(e) {
    if (e) e.stopPropagation();
    this.muted = !this.muted;
    document.querySelectorAll('video.koneat-video').forEach(v => { v.muted = this.muted; });
    openToast(this.muted ? 'Áudio silenciado' : 'Áudio ativado');
  },

  updateBadge(videoEl, playing) {
    const badge = videoEl.parentElement?.querySelector('.play-badge');
    if (badge) badge.style.opacity = playing ? '0' : '1';
  },

  pauseAllVideos() {
    document.querySelectorAll('video.koneat-video').forEach(v => {
      if (!v.paused) v.pause();
      this.updateBadge(v, false);
    });
  }
};

// ----------------------------------------------------------------------------
// COMPONENTE STORY CIRCLE & HOME
// ----------------------------------------------------------------------------
function renderStoryCircleComponent() {
  const container = document.getElementById('stories-container');
  if (!container) return;

  const hasStories = store.stories.length > 0;
  const avatarInner = store.user.avatar
    ? `<img src="${store.user.avatar}" alt="seu story" class="w-full h-full object-cover rounded-full" />`
    : `<div class="w-full h-full rounded-full bg-[#E5E7EB]"></div>`;

  const circleAction = hasStories
    ? `openStoryViewer(0)`
    : `openStoryViewer(0, { placeholder: true })`;

  container.innerHTML = `
    <div class="flex flex-col items-center gap-1.5 shrink-0 w-[72px]">
      <div class="relative w-[66px] h-[66px] cursor-pointer" onclick="${circleAction}">
        <div class="w-full h-full rounded-full ${hasStories ? 'p-[2px] ring-2 ring-black' : ''}">
          ${avatarInner}
        </div>
        <button type="button" onclick="event.stopPropagation(); openCreateFromNavPlus('STORY');" aria-label="Criar Story"
          class="absolute bottom-0 right-0 w-[22px] h-[22px] rounded-full bg-black text-white border-2 border-white flex items-center justify-center font-bold text-sm leading-none shadow-xs">
          +
        </button>
      </div>
      <span class="text-[12px] text-[#262626] font-normal text-center leading-tight">seu story</span>
    </div>
  `;
}

function renderHome() {
  renderStoryCircleComponent();

  const feedEl = document.getElementById('feed-container');
  if (!feedEl) return;

  const posts = store.posts.filter(p => !store.blockedAuthors.includes(p.authorHandle));

  if (posts.length === 0) {
    feedEl.innerHTML = `
      <div class="flex-1 flex flex-col items-center justify-center px-6 pb-16 text-center">
        <p class="text-[15px] text-[#6B7280] leading-relaxed">
          Ainda não há postagens por aqui.
        </p>
      </div>
    `;
    return;
  }

  feedEl.innerHTML = posts.map(post => createPostCardHTML(post)).join('');

  hydrateIndexedDBMedia().then(() => {
    document.querySelectorAll('#screen-home video.koneat-video').forEach(v => CentralVideoController.register(v));
  });
}

// ----------------------------------------------------------------------------
// TELA PESQUISAR
// ----------------------------------------------------------------------------
function clearSearchInput() {
  const input = document.getElementById('search-screen-input');
  if (input) {
    input.value = '';
    input.focus();
  }
  renderSearch();
}

function renderSearch() {
  const container = document.getElementById('search-results-container');
  const input = document.getElementById('search-screen-input');
  const clearBtn = document.getElementById('search-clear-btn');
  if (!container) return;

  const query = (input?.value || '').trim().toLowerCase();
  if (clearBtn) {
    clearBtn.classList.toggle('hidden', query.length === 0);
  }

  const availablePosts = store.posts.filter(p => !store.blockedAuthors.includes(p.authorHandle));
  const results = query
    ? availablePosts.filter(p =>
        (p.caption || '').toLowerCase().includes(query) ||
        (p.authorHandle || '').toLowerCase().includes(query)
      )
    : [];

  if (results.length === 0) {
    container.innerHTML = `
      <div class="flex-1 flex flex-col items-center justify-center px-6 pb-20 text-center">
        <p class="text-[15px] text-[#6B7280] leading-relaxed">
          Ainda não tem resultados de pesquisas.
        </p>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="grid grid-cols-3 gap-0.5 pt-1">
      ${results.map(p => {
        const dbAttr = p.dbVideoId ? `data-db-id="${p.dbVideoId}"` : '';
        if (p.mediaType === 'video') {
          return `
            <div onclick="go('reels')" class="relative aspect-square bg-black overflow-hidden cursor-pointer">
              <video src="${p.mediaUrl || ''}" ${dbAttr} class="w-full h-full object-cover" muted playsinline></video>
              <span class="absolute top-1.5 right-1.5 text-white text-[10px] font-bold bg-black/60 px-1.5 py-0.5 rounded">▶</span>
            </div>
          `;
        }
        return `
          <div onclick="go('home')" class="relative aspect-square bg-zinc-100 overflow-hidden cursor-pointer">
            <img src="${p.mediaUrl || ''}" ${dbAttr} class="w-full h-full object-cover" alt="" />
          </div>
        `;
      }).join('')}
    </div>
  `;

  hydrateIndexedDBMedia();
}

function createPostCardHTML(post) {
  const isVideo = post.mediaType === 'video';
  const dbAttr = post.dbVideoId ? `data-db-id="${post.dbVideoId}"` : '';
  const displayHandle = post.authorHandle || '@usuario';

  const avatarHTML = store.user.avatar
    ? `<img src="${store.user.avatar}" class="w-8 h-8 rounded-full object-cover border border-zinc-200" alt="" />`
    : `<div class="w-8 h-8 rounded-full bg-[#E5E7EB] flex items-center justify-center text-zinc-500 text-xs font-bold">${displayHandle.replace('@', '').charAt(0).toUpperCase()}</div>`;

  const mediaHTML = isVideo
    ? `
      <div class="relative w-full aspect-[4/5] bg-black overflow-hidden cursor-pointer" onclick="CentralVideoController.toggleManualPlay(this.querySelector('video'))">
        <video class="koneat-video w-full h-full object-cover" src="${post.mediaUrl || ''}" ${dbAttr} loop playsinline muted data-user-paused="false"></video>
        <div class="play-badge pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-black/55 flex items-center justify-center opacity-0">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="#ffffff"><polygon points="8 5 19 12 8 19 8 5"></polygon></svg>
        </div>
        <button type="button" onclick="CentralVideoController.toggleMute(event)" class="absolute bottom-3 right-3 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center text-xs">🔇</button>
      </div>
    `
    : `
      <div class="relative w-full aspect-[4/5] bg-zinc-100 overflow-hidden" ondblclick="handleDoubleTapLike('${post.id}', this)">
        <img src="${post.mediaUrl || ''}" ${dbAttr} class="w-full h-full object-cover" alt="Post" />
      </div>
    `;

  return `
    <article class="border-b border-[#EFEFEF] pb-3.5 bg-white">
      <div class="px-4 py-2.5 flex items-center justify-between">
        <div class="flex items-center gap-2.5">
          ${avatarHTML}
          <div>
            <span class="text-[13px] font-bold text-black block leading-tight">${escapeHTML(displayHandle)}</span>
            <span class="text-[11px] text-zinc-400">${escapeHTML(post.timestamp)}</span>
          </div>
        </div>
        <button type="button" onclick="deletePost('${post.id}')" class="text-zinc-400 hover:text-red-500 text-xs px-2 py-1" title="Excluir">•••</button>
      </div>

      ${mediaHTML}

      <div class="px-4 pt-3 flex items-center justify-between">
        <div class="flex items-center gap-4">
          <button type="button" onclick="toggleLike('${post.id}')" class="flex items-center gap-1.5 active:opacity-75">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="${post.liked ? '#EF4444' : 'none'}" stroke="${post.liked ? '#EF4444' : '#000000'}" stroke-width="2">
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
            </svg>
            <span class="text-xs font-bold text-black">${post.likes}</span>
          </button>

          <button type="button" onclick="openCommentsModal('${post.id}')" class="flex items-center gap-1.5 active:opacity-75">
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="2">
              <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path>
            </svg>
            <span class="text-xs font-semibold text-black">${post.comments.length}</span>
          </button>
        </div>

        <button type="button" onclick="toggleSavePost('${post.id}')" class="active:opacity-75">
          <svg width="21" height="21" viewBox="0 0 24 24" fill="${post.saved ? '#000000' : 'none'}" stroke="#000000" stroke-width="2">
            <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>
          </svg>
        </button>
      </div>

      ${post.caption ? `
        <div class="px-4 pt-2">
          <p class="text-[13px] text-black leading-snug">
            <span class="font-bold mr-1">${escapeHTML(displayHandle)}</span>${escapeHTML(post.caption)}
          </p>
        </div>
      ` : ''}
    </article>
  `;
}

// ----------------------------------------------------------------------------
// TELA VIRAIS START
// ----------------------------------------------------------------------------
function toggleViralDecisionsSheet(e) {
  if (e) e.stopPropagation();
  const sheet = document.getElementById('viral-decisions-sheet');
  const backdrop = document.getElementById('viral-decisions-backdrop');
  if (!sheet || !backdrop) return;
  const isHidden = sheet.classList.contains('hidden');
  if (isHidden) {
    sheet.classList.remove('hidden');
    backdrop.classList.remove('hidden');
  } else {
    closeViralDecisionsSheet();
  }
}

function closeViralDecisionsSheet() {
  document.getElementById('viral-decisions-sheet')?.classList.add('hidden');
  document.getElementById('viral-decisions-backdrop')?.classList.add('hidden');
}

function getCurrentVisibleViralPost() {
  const videos = store.posts.filter(
    p => p.mediaType === 'video' &&
    !store.hiddenViralIds.includes(p.id) &&
    !store.blockedAuthors.includes(p.authorHandle)
  );
  if (!videos.length) return null;

  const container = document.getElementById('reels-feed');
  if (!container) return videos[0];
  const slides = Array.from(container.querySelectorAll('.reel-slide'));
  if (!slides.length) return videos[0];

  const cRect = container.getBoundingClientRect();
  let bestIdx = 0;
  let bestDist = Infinity;

  slides.forEach((slide, idx) => {
    const r = slide.getBoundingClientRect();
    const dist = Math.abs(r.top - cRect.top);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = idx;
    }
  });

  return videos[bestIdx] || videos[0];
}

function handleViralDecision(action) {
  closeViralDecisionsSheet();
  const currentPost = getCurrentVisibleViralPost();

  if (action === 'not-interested') {
    if (currentPost && !store.hiddenViralIds.includes(currentPost.id)) {
      store.hiddenViralIds.push(currentPost.id);
      saveStore();
      renderReels();
    }
    openToast('Marcado como: Não tenho interesse');
  } else if (action === 'report') {
    openToast('Denúncia enviada para análise do Koneat');
  } else if (action === 'block') {
    if (currentPost && currentPost.authorHandle && !store.blockedAuthors.includes(currentPost.authorHandle)) {
      store.blockedAuthors.push(currentPost.authorHandle);
      saveStore();
      renderReels();
    }
    openToast('Criador bloqueado');
  }
}

function renderReels() {
  const container = document.getElementById('reels-feed');
  if (!container) return;

  const videos = store.posts.filter(
    p => p.mediaType === 'video' &&
    !store.hiddenViralIds.includes(p.id) &&
    !store.blockedAuthors.includes(p.authorHandle)
  );

  if (videos.length === 0) {
    container.innerHTML = `
      <div class="w-full h-full flex items-center justify-center px-6 text-center">
        <p class="text-[14px] text-[#9CA3AF] font-normal">Vídeos virais aparecerão aqui</p>
      </div>
    `;
    return;
  }

  container.innerHTML = videos.map(post => {
    const dbAttr = post.dbVideoId ? `data-db-id="${post.dbVideoId}"` : '';
    return `
      <div class="reel-slide" ondblclick="handleDoubleTapLike('${post.id}', this)">
        <video class="koneat-video w-full h-full object-cover cursor-pointer" src="${post.mediaUrl || ''}" ${dbAttr} loop playsinline muted data-user-paused="false"
          onclick="CentralVideoController.toggleManualPlay(this)"></video>

        <div class="play-badge pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-14 h-14 rounded-full bg-black/55 flex items-center justify-center opacity-0">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="#ffffff"><polygon points="8 5 19 12 8 19 8 5"></polygon></svg>
        </div>

        <div class="absolute right-3 bottom-6 z-20 flex flex-col items-center gap-4">
          <button type="button" onclick="toggleLike('${post.id}')" class="flex flex-col items-center gap-1">
            <div class="w-10 h-10 rounded-full bg-black/50 flex items-center justify-center">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="${post.liked ? '#EF4444' : 'none'}" stroke="${post.liked ? '#EF4444' : '#ffffff'}" stroke-width="2">
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
              </svg>
            </div>
            <span class="text-[11px] font-bold text-white">${post.likes}</span>
          </button>

          <button type="button" onclick="openCommentsModal('${post.id}')" class="flex flex-col items-center gap-1">
            <div class="w-10 h-10 rounded-full bg-black/50 flex items-center justify-center">
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2">
                <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path>
              </svg>
            </div>
            <span class="text-[11px] font-bold text-white">${post.comments.length}</span>
          </button>
        </div>

        <div class="absolute left-4 right-16 bottom-6 z-20 pointer-events-none">
          <p class="text-xs font-bold text-white mb-1">${escapeHTML(post.authorHandle || '@usuario')}</p>
          <p class="text-xs text-zinc-200 line-clamp-2">${escapeHTML(post.caption || '')}</p>
        </div>
      </div>
    `;
  }).join('');

  hydrateIndexedDBMedia().then(() => {
    document.querySelectorAll('#screen-reels video.koneat-video').forEach(v => CentralVideoController.register(v));
  });
}

// ----------------------------------------------------------------------------
// TELA CRIAR
// ----------------------------------------------------------------------------
const createState = {
  mode: 'POST',
  mediaType: null,
  fileBlob: null,
  previewUrl: null,
  coverFit: false
};

function setCreateMode(mode) {
  createState.mode = mode;
  document.querySelectorAll('.create-mode-btn').forEach(btn => {
    if (btn.dataset.mode === mode) {
      btn.classList.add('text-white', 'border-white');
      btn.classList.remove('text-[#71717A]', 'border-transparent');
    } else {
      btn.classList.remove('text-white', 'border-white');
      btn.classList.add('text-[#71717A]', 'border-transparent');
    }
  });

  const hint = document.getElementById('create-center-hint');
  if (!hint) return;
  if (mode === 'STORY') hint.textContent = 'Adicione novos storys';
  else if (mode === 'VIRAL') hint.textContent = 'Adicione vídeos virais feed';
  else hint.textContent = 'Adicione imagens ou vídeos feed';
}

function togglePreviewAspect() {
  if (!createState.fileBlob) {
    triggerGalleryPicker();
    return;
  }
  createState.coverFit = !createState.coverFit;
  const imgEl = document.getElementById('create-preview-img');
  const vidEl = document.getElementById('create-preview-video');
  const clsAdd = createState.coverFit ? 'object-cover' : 'object-contain';
  const clsRem = createState.coverFit ? 'object-contain' : 'object-cover';
  imgEl?.classList.remove(clsRem);
  imgEl?.classList.add(clsAdd);
  vidEl?.classList.remove(clsRem);
  vidEl?.classList.add(clsAdd);
}

function triggerGalleryPicker() {
  const input = document.getElementById('media-file-input');
  if (!input) return;
  input.value = '';
  input.click();
}

function handleMediaFileSelect(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;

  const isVideo = file.type.startsWith('video/');
  const isImage = file.type.startsWith('image/');

  if (!isVideo && !isImage) {
    openToast('Selecione uma imagem ou vídeo válido.');
    return;
  }

  if (isVideo && file.size > MAX_VIDEO) {
    openToast('Vídeo excede o limite máximo de 50MB!');
    e.target.value = '';
    return;
  }

  clearSelectedMedia();

  createState.mediaType = isVideo ? 'video' : 'image';
  createState.fileBlob = file;
  createState.previewUrl = URL.createObjectURL(file);

  if (isVideo && createState.mode === 'POST') {
    setCreateMode('VIRAL');
  }

  document.getElementById('create-empty-canvas')?.classList.add('hidden');
  document.getElementById('create-selected-stage')?.classList.remove('hidden');

  const labelEl = document.getElementById('btn-publish-label');
  if (labelEl) labelEl.textContent = 'Publicar';

  const imgEl = document.getElementById('create-preview-img');
  const vidEl = document.getElementById('create-preview-video');

  if (isVideo) {
    imgEl?.classList.add('hidden');
    if (vidEl) {
      vidEl.src = createState.previewUrl;
      vidEl.classList.remove('hidden');
    }
  } else {
    vidEl?.classList.add('hidden');
    if (imgEl) {
      imgEl.src = createState.previewUrl;
      imgEl.classList.remove('hidden');
    }
  }
}

function clearSelectedMedia() {
  if (createState.previewUrl) {
    URL.revokeObjectURL(createState.previewUrl);
  }
  createState.mediaType = null;
  createState.fileBlob = null;
  createState.previewUrl = null;
  createState.coverFit = false;

  const captionInput = document.getElementById('create-caption');
  if (captionInput) captionInput.value = '';

  document.getElementById('create-empty-canvas')?.classList.remove('hidden');
  document.getElementById('create-selected-stage')?.classList.add('hidden');

  const btn = document.getElementById('btn-publish');
  if (btn) {
    btn.classList.remove('is-active');
  }

  const labelEl = document.getElementById('btn-publish-label');
  if (labelEl) labelEl.textContent = 'Avançar';

  const imgEl = document.getElementById('create-preview-img');
  const vidEl = document.getElementById('create-preview-video');
  if (imgEl) {
    imgEl.src = '';
    imgEl.classList.add('hidden');
  }
  if (vidEl) {
    vidEl.pause();
    vidEl.src = '';
    vidEl.classList.add('hidden');
  }
}

function handleCreateNextStep() {
  const btn = document.getElementById('btn-publish');
  if (btn) {
    btn.classList.add('is-active');
  }

  if (!createState.fileBlob || !createState.mediaType) {
    triggerGalleryPicker();
    return;
  }
  publishContent();
}

async function publishContent() {
  if (!createState.fileBlob || !createState.mediaType) {
    triggerGalleryPicker();
    return;
  }

  const caption = document.getElementById('create-caption')?.value.trim() || '';
  const btn = document.getElementById('btn-publish');
  if (btn) btn.disabled = true;

  try {
    const dbId = 'media-' + Date.now();
    const blobUrl = await saveMediaBlobToDB(dbId, createState.fileBlob);

    if (createState.mode === 'STORY') {
      store.stories.push({
        id: 'st-' + Date.now(),
        createdAt: Date.now(),
        timeLabel: 'Agora',
        mediaType: createState.mediaType,
        mediaUrl: blobUrl,
        dbVideoId: dbId,
        caption,
        views: 0,
        liked: false
      });
      saveStore();
      openToast('Publicado no seu story!');
      closeCreateScreen();
      go('home');
    } else {
      const newPost = {
        id: 'post-' + Date.now(),
        authorHandle: store.user.handle || '@usuario',
        mode: createState.mode,
        mediaType: createState.mediaType,
        mediaUrl: blobUrl,
        dbVideoId: dbId,
        caption,
        likes: 0,
        liked: false,
        saved: false,
        timestamp: 'Agora',
        comments: []
      };
      store.posts.unshift(newPost);
      saveStore();
      openToast('Publicado com sucesso!');

      const dest = (createState.mode === 'VIRAL' || createState.mediaType === 'video') ? 'reels' : 'home';
      closeCreateScreen();
      go(dest);
    }
  } catch (err) {
    openToast('Erro ao salvar arquivo no IndexedDB.');
  } finally {
    if (btn) btn.disabled = false;
  }
}

// ----------------------------------------------------------------------------
// PERFIL + EDITAR PERFIL + COMPARTILHAR
// ----------------------------------------------------------------------------
function setProfileTab(tab) {
  profileTab = tab;
  ['todos', 'reposts', 'marcacoes'].forEach(t => {
    const btn = document.getElementById('ptab-' + t);
    if (!btn) return;
    if (t === tab) {
      btn.classList.add('border-black', 'text-black');
      btn.classList.remove('border-transparent', 'text-[#8E8E93]');
    } else {
      btn.classList.remove('border-black', 'text-black');
      btn.classList.add('border-transparent', 'text-[#8E8E93]');
    }
  });
  renderProfile();
}

function renderProfile() {
  const headerHandle = document.getElementById('profile-header-handle');
  const nameEl = document.getElementById('profile-name-display');
  const bioEl = document.getElementById('profile-bio-display');
  const customImg = document.getElementById('profile-custom-img');
  const silhouette = document.getElementById('profile-default-silhouette');

  const hasHandle = Boolean(store.user.handle && store.user.handle.trim());
  if (headerHandle) {
    headerHandle.textContent = hasHandle ? store.user.handle : '@usuario';
    headerHandle.classList.toggle('opacity-0', !hasHandle);
  }

  if (nameEl) {
    if (store.user.name && store.user.name.trim()) {
      nameEl.textContent = store.user.name;
      nameEl.classList.remove('hidden');
    } else {
      nameEl.textContent = '';
      nameEl.classList.add('hidden');
    }
  }

  if (bioEl) {
    if (store.user.bio && store.user.bio.trim()) {
      bioEl.textContent = store.user.bio;
      bioEl.classList.remove('hidden');
    } else {
      bioEl.textContent = '';
      bioEl.classList.add('hidden');
    }
  }

  if (store.user.avatar) {
    silhouette?.classList.add('hidden');
    if (customImg) {
      customImg.src = store.user.avatar;
      customImg.classList.remove('hidden');
    }
  } else {
    customImg?.classList.add('hidden');
    silhouette?.classList.remove('hidden');
  }

  applyAdaptiveBottomNav(activeScreen, false);

  const postsCountEl = document.getElementById('stat-posts-count');
  const followersCountEl = document.getElementById('stat-followers-count');
  const followingCountEl = document.getElementById('stat-following-count');

  if (postsCountEl) postsCountEl.textContent = String(store.posts.length);
  if (followersCountEl) followersCountEl.textContent = String(store.user.followers || 0);
  if (followingCountEl) followingCountEl.textContent = String(store.user.following || 0);

  const area = document.getElementById('profile-content-area');
  if (!area) return;

  if (profileTab === 'todos') {
    if (store.posts.length === 0) {
      area.innerHTML = `
        <div class="flex-1 flex flex-col items-center justify-center px-6 py-12 text-center">
          <div class="mb-3 text-[#71717A]" aria-hidden="true">
            <svg width="46" height="36" viewBox="0 0 48 36" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="19" cy="11" r="6"></circle>
              <path d="M6 31c0-6.8 5.8-11 13-11s13 4.2 13 11"></path>
              <path d="M29 6.2a6 6 0 0 1 0 9.6"></path>
              <path d="M35 20.5c4.2 1.3 7 4.6 7 10.5"></path>
            </svg>
          </div>
          <p class="text-[12.5px] text-[#6B7280] font-normal leading-snug max-w-[230px] mb-4">
            Compartilhe seu primeiro momento com o Koneat
          </p>
          <button
            type="button"
            onclick="openCreateFromProfileFirstPost()"
            class="bg-[#EFEFEF] hover:bg-[#E4E4E7] active:bg-zinc-300 text-black font-bold text-[13.5px] px-6 py-2.5 rounded-full transition-colors"
          >
            Crie seu primeiro post
          </button>
        </div>
      `;
    } else {
      area.innerHTML = `
        <div class="grid grid-cols-3 gap-0.5 pt-0.5">
          ${store.posts.map(p => {
            const dbAttr = p.dbVideoId ? `data-db-id="${p.dbVideoId}"` : '';
            if (p.mediaType === 'video') {
              return `
                <div onclick="go('reels')" class="relative aspect-square bg-black overflow-hidden cursor-pointer">
                  <video src="${p.mediaUrl || ''}" ${dbAttr} class="w-full h-full object-cover" muted playsinline></video>
                  <span class="absolute top-1.5 right-1.5 text-white text-[10px] font-bold bg-black/60 px-1.5 py-0.5 rounded">▶</span>
                </div>
              `;
            }
            return `
              <div onclick="go('home')" class="relative aspect-square bg-zinc-100 overflow-hidden cursor-pointer">
                <img src="${p.mediaUrl || ''}" ${dbAttr} class="w-full h-full object-cover" alt="" />
              </div>
            `;
          }).join('')}
        </div>
      `;
      hydrateIndexedDBMedia();
    }
  } else if (profileTab === 'reposts') {
    const reposts = store.posts.filter(p => p.saved);
    if (reposts.length === 0) {
      area.innerHTML = `<div class="flex-1 flex items-center justify-center py-16 text-sm text-[#8E8E93]">Nenhum repost ainda.</div>`;
    } else {
      area.innerHTML = `<div class="grid grid-cols-3 gap-0.5 pt-0.5">${reposts.map(p => `
        <div onclick="go('home')" class="aspect-square bg-zinc-100 overflow-hidden cursor-pointer">
          <img src="${p.mediaUrl || ''}" class="w-full h-full object-cover" alt="" />
        </div>
      `).join('')}</div>`;
    }
  } else {
    area.innerHTML = `<div class="flex-1 flex items-center justify-center py-16 text-sm text-[#8E8E93]">Nenhuma marcação ainda.</div>`;
  }
}

function triggerAvatarUpload() {
  const input = document.getElementById('avatar-file-input');
  if (!input) return;
  input.value = '';
  input.click();
}

function handleAvatarFileChange(e) {
  const file = e.target.files && e.target.files[0];
  if (!file || !file.type.startsWith('image/')) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    const dataUrl = ev.target.result;
    store.user.avatar = dataUrl;
    saveStore();
    syncEditProfileAvatarPreview(dataUrl);
    renderProfile();
    renderStoryCircleComponent();
    openToast('Foto de perfil atualizada!');
  };
  reader.readAsDataURL(file);
}

function syncEditProfileAvatarPreview(dataUrl) {
  const preview = document.getElementById('edit-avatar-preview');
  const silhouette = document.getElementById('edit-avatar-silhouette');
  if (dataUrl) {
    silhouette?.classList.add('hidden');
    if (preview) {
      preview.src = dataUrl;
      preview.classList.remove('hidden');
    }
  } else {
    preview?.classList.add('hidden');
    silhouette?.classList.remove('hidden');
  }
}

function updateEditFieldCounters() {
  const cContact = document.getElementById('edit-count-contact');
  const cLink = document.getElementById('edit-count-link');
  const cLocation = document.getElementById('edit-count-location');

  if (cContact) cContact.textContent = store.user.phone && store.user.phone.trim() ? '1' : '0';
  if (cLink) cLink.textContent = store.user.linkUrl && store.user.linkUrl.trim() ? '1' : '0';
  if (cLocation) cLocation.textContent = store.user.location && store.user.location.trim() ? '1' : '0';
}

function openEditProfileModal() {
  document.getElementById('input-edit-name').value = store.user.name || '';
  document.getElementById('input-edit-handle').value = store.user.handle || '';
  document.getElementById('input-edit-bio').value = store.user.bio || '';
  document.getElementById('input-edit-birth').value = store.user.birth || '';
  document.getElementById('input-edit-gender').value = store.user.gender || '';
  syncEditProfileAvatarPreview(store.user.avatar || '');
  updateEditFieldCounters();
  document.getElementById('edit-profile-modal')?.classList.remove('hidden');
}

function closeEditProfileModal() {
  closeEditFieldSheet();
  document.getElementById('edit-profile-modal')?.classList.add('hidden');
}

function saveEditedProfile() {
  const nameVal = document.getElementById('input-edit-name')?.value.trim() || '';
  let handleVal = document.getElementById('input-edit-handle')?.value.trim() || '';
  const bioVal = document.getElementById('input-edit-bio')?.value.trim() || '';
  const birthVal = document.getElementById('input-edit-birth')?.value.trim() || '';
  const genderVal = document.getElementById('input-edit-gender')?.value.trim() || '';

  if (handleVal && !handleVal.startsWith('@')) {
    handleVal = '@' + handleVal;
  }

  store.user.name = nameVal;
  store.user.handle = handleVal;
  store.user.bio = bioVal;
  store.user.birth = birthVal;
  store.user.gender = genderVal;

  accounts[0].handle = handleVal || '@usuário';
  accounts[0].name = nameVal;

  if (handleVal) {
    store.posts.forEach(p => { p.authorHandle = handleVal; });
  }

  saveStore();
  renderProfile();
  renderAccountSlots();
  closeEditProfileModal();
  openToast('Perfil salvo!');
}

function openEditFieldSheet(field) {
  activeEditFieldSheet = field;
  const titleEl = document.getElementById('edit-field-sheet-title');
  const pContact = document.getElementById('sheet-panel-contact');
  const pLink = document.getElementById('sheet-panel-link');
  const pLocation = document.getElementById('sheet-panel-location');

  pContact?.classList.add('hidden');
  pLink?.classList.add('hidden');
  pLocation?.classList.add('hidden');

  if (field === 'contact') {
    if (titleEl) titleEl.textContent = 'Contato';
    document.getElementById('input-sheet-contact').value = store.user.phone || '';
    pContact?.classList.remove('hidden');
  } else if (field === 'link') {
    if (titleEl) titleEl.textContent = 'Link';
    document.getElementById('input-sheet-link-url').value = store.user.linkUrl || '';
    document.getElementById('input-sheet-link-title').value = store.user.linkTitle || '';
    pLink?.classList.remove('hidden');
  } else if (field === 'location') {
    if (titleEl) titleEl.textContent = 'Localização';
    document.getElementById('input-sheet-location').value = store.user.location || '';
    pLocation?.classList.remove('hidden');
  }

  document.getElementById('edit-field-sheet-backdrop')?.classList.remove('hidden');
}

function closeEditFieldSheet() {
  activeEditFieldSheet = null;
  document.getElementById('edit-field-sheet-backdrop')?.classList.add('hidden');
}

function confirmEditFieldSheet() {
  if (activeEditFieldSheet === 'contact') {
    store.user.phone = document.getElementById('input-sheet-contact')?.value.trim() || '';
  } else if (activeEditFieldSheet === 'link') {
    store.user.linkUrl = document.getElementById('input-sheet-link-url')?.value.trim() || '';
    store.user.linkTitle = document.getElementById('input-sheet-link-title')?.value.trim() || '';
  } else if (activeEditFieldSheet === 'location') {
    store.user.location = document.getElementById('input-sheet-location')?.value.trim() || '';
  }

  saveStore();
  updateEditFieldCounters();
  closeEditFieldSheet();
  openToast('Informação salva!');
}

function getProfileShareUrl() {
  return 'microprojeto.github.io';
}

function openShareSheet() {
  const url = getProfileShareUrl();
  const urlEl = document.getElementById('share-profile-url');
  if (urlEl) urlEl.textContent = url;
  document.getElementById('share-sheet-backdrop')?.classList.remove('hidden');
}

function closeShareSheet() {
  document.getElementById('share-sheet-backdrop')?.classList.add('hidden');
}

function copyShareLink() {
  const link = getProfileShareUrl();
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(link).catch(() => {});
  }
  closeShareSheet();
  openToast('Link copiado!');
}

function shareViaApp(appName) {
  const link = getProfileShareUrl();
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(link).catch(() => {});
  }
  closeShareSheet();
  openToast(`Link pronto para compartilhar no ${appName}`);
}

function openQrCodePreview() {
  closeShareSheet();
  const qrText = document.getElementById('qr-handle-text');
  if (qrText) qrText.textContent = getProfileShareUrl();
  document.getElementById('qr-modal')?.classList.remove('hidden');
}

// ----------------------------------------------------------------------------
// MÓDULO DE CONFIGURAÇÕES COMPLETO (KONEAT / SYSTENDANCE)
// ----------------------------------------------------------------------------
function syncSettingsFromStore() {
  const handle = store.user.handle || '@usuário';
  const ccUsername = document.getElementById('ccUsername');
  const ccName = document.getElementById('ccName');
  const ccStatus = document.getElementById('ccStatus');
  const ccBirth = document.getElementById('ccBirth');
  const ccGender = document.getElementById('ccGender');

  if (ccUsername) ccUsername.textContent = handle;
  if (ccName) ccName.textContent = store.user.name || '';
  if (ccStatus) ccStatus.textContent = store.settings.accountStatus || 'Ativa';
  if (ccBirth) ccBirth.textContent = store.user.birth || '';
  if (ccGender) ccGender.textContent = store.user.gender || '';

  const actPosts = document.getElementById('act-posts');
  const actStories = document.getElementById('act-stories');
  const actVirais = document.getElementById('act-virais');
  const actCurtidas = document.getElementById('act-curtidas');
  const actComentarios = document.getElementById('act-comentarios');
  const actReposts = document.getElementById('act-reposts');

  const totalVideos = store.posts.filter(p => p.mediaType === 'video').length;
  const totalLikes = store.posts.reduce((acc, p) => acc + (p.likes || 0), 0);
  const totalComments = store.posts.reduce((acc, p) => acc + ((p.comments && p.comments.length) || 0), 0);
  const totalReposts = store.posts.filter(p => p.saved).length;

  if (actPosts) actPosts.textContent = String(store.posts.length);
  if (actStories) actStories.textContent = String(store.stories.length);
  if (actVirais) actVirais.textContent = String(totalVideos);
  if (actCurtidas) actCurtidas.textContent = String(totalLikes);
  if (actComentarios) actComentarios.textContent = String(totalComments);
  if (actReposts) actReposts.textContent = String(totalReposts);

  const blockedMsg = document.getElementById('cfgBlockedListMsg');
  if (blockedMsg) {
    blockedMsg.textContent = store.blockedAuthors.length > 0
      ? `Contas bloqueadas: ${store.blockedAuthors.join(', ')}`
      : 'Ainda não há contas bloqueadas ou restritas';
  }

  accounts[0].handle = handle;
  accounts[0].name = store.user.name || '';
  renderAccountSlots();
}

function openSettingsModal(origin = 'profile') {
  settingsOrigin = 'profile';
  if (origin === 'edit-profile') {
    closeEditProfileModal();
  }
  syncSettingsFromStore();
  goSettingsScreen('config');
  document.getElementById('settings-modal')?.classList.remove('hidden');
}

function closeSettingsModal() {
  closeDeleteSheet();
  document.getElementById('settings-modal')?.classList.add('hidden');
  document.getElementById('edit-profile-modal')?.classList.add('hidden');
  settingsOrigin = 'profile';
  go('profile');
}

function goSettingsScreen(screenId) {
  document.querySelectorAll('#settings-modal .cfg-screen').forEach(s => s.classList.remove('active'));
  const target = document.getElementById('cfg-screen-' + screenId);
  if (target) target.classList.add('active');
  if (screenId === 'mudar-conta' || screenId === 'config' || screenId === 'central-contas') {
    syncSettingsFromStore();
  }
}

function renderAccountSlots() {
  const container = document.getElementById('accountSlotsList');
  if (!container) return;

  const activeAcc = accounts.find(a => a.id === activeAccountId) || accounts[0];
  const subtitleEl = document.getElementById('subtitleActiveAccount');
  const ccUsernameEl = document.getElementById('ccUsername');
  if (subtitleEl) subtitleEl.textContent = activeAcc.handle;
  if (ccUsernameEl) ccUsernameEl.textContent = activeAcc.handle;

  container.innerHTML = accounts.slice(0, MAX_ACCOUNTS).map(acc => {
    const isActive = acc.id === activeAccountId;
    return `
      <div class="cfg-account-slot-row ${isActive ? 'active' : ''}" onclick="selectAccountSlot(${acc.id})">
        <div class="cfg-account-slot-left">
          <div class="cfg-account-slot-avatar" aria-hidden="true">
            <svg width="66" height="66" viewBox="0 0 100 100" fill="none">
              <circle cx="50" cy="40" r="15" fill="#7c7d82"></circle>
              <path d="M12 100C13 74 28 61 50 61C72 61 87 74 88 100Z" fill="#7c7d82"></path>
            </svg>
          </div>
          <span class="cfg-account-slot-handle">${escapeHTML(acc.handle)}</span>
        </div>
        <div class="cfg-account-radio" aria-hidden="true"></div>
      </div>
    `;
  }).join('');
}

function selectAccountSlot(id) {
  if (accounts.length > MAX_ACCOUNTS) return;
  const chosen = accounts.find(a => a.id === id);
  if (!chosen) return;
  activeAccountId = chosen.id;
  if (chosen.id === 1 && store.user.handle) {
    chosen.handle = store.user.handle;
  } else {
    store.user.handle = chosen.handle;
    saveStore();
  }
  renderAccountSlots();
  renderProfile();
  settingsToast('Conta selecionada: ' + chosen.handle);
}

function saveNotifications() {
  const enabledCount = document.querySelectorAll('#settings-modal .notif-toggle:checked').length;
  store.settings.notifications = enabledCount > 0;
  saveStore();
  const sub = document.getElementById('statusNotifText');
  if (sub) {
    sub.textContent = enabledCount > 0 ? 'Ativadas' : 'Desativadas';
    sub.style.display = 'block';
  }
  settingsToast('Notificações salvas');
}

function choosePrivacyCard(el) {
  document.querySelectorAll('#cfg-screen-privacidade-conta .cfg-choice-card-item').forEach(item => {
    item.classList.remove('selected');
  });
  el.classList.add('selected');
  selectedPrivacy = el.dataset.privacy;
}

function savePrivacy() {
  const isPrivate = selectedPrivacy === 'Conta privada';
  store.settings.privateAccount = isPrivate;
  store.settings.accountStatus = isPrivate ? 'Privada' : 'Pública';
  saveStore();

  const sub = document.getElementById('statusPrivText');
  if (sub) {
    sub.textContent = selectedPrivacy;
    sub.style.display = 'block';
  }
  const ccStatus = document.getElementById('ccStatus');
  if (ccStatus) {
    ccStatus.textContent = isPrivate ? 'Privada' : 'Pública';
  }
  settingsToast('Alterações salvas');
}

function chooseLangCard(el) {
  document.querySelectorAll('#cfg-screen-idiomas .cfg-choice-card-item').forEach(item => {
    item.classList.remove('selected');
  });
  el.classList.add('selected');
  selectedLanguage = el.dataset.lang;
}

function saveLanguage() {
  store.settings.language = selectedLanguage;
  saveStore();
  const sub = document.getElementById('subtitleIdioma');
  if (sub) {
    sub.textContent = selectedLanguage;
    sub.style.display = 'block';
  }
  settingsToast('Idioma salvo: ' + selectedLanguage);
}

function clearMetric(elementId, label) {
  const el = document.getElementById(elementId);
  if (el) el.textContent = '0';
  settingsToast(label + ' zerado');
}

function switchBlockTab(e, tabId) {
  document.querySelectorAll('#cfg-screen-bloqueios .cfg-tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('#cfg-screen-bloqueios .cfg-tab-panel').forEach(p => p.classList.remove('active'));
  e.currentTarget.classList.add('active');
  document.getElementById(tabId)?.classList.add('active');
}

function openAccountSheet(mode) {
  accountSheetMode = mode;
  const titleEl = document.getElementById('sheetAccountTitle');
  const descEl = document.getElementById('sheetAccountDesc');
  const btnEl = document.getElementById('btnConfirmAccountAction');

  if (mode === 'deactivate') {
    if (titleEl) titleEl.textContent = 'Desativar conta';
    if (descEl) descEl.textContent = 'Para sua segurança, digite sua senha de acesso para confirmar a desativação temporária da conta.';
    if (btnEl) btnEl.textContent = 'Confirmar desativação';
  } else {
    if (titleEl) titleEl.textContent = 'Excluir conta';
    if (descEl) descEl.textContent = 'Para sua segurança, digite sua senha de acesso para confirmar a exclusão definitiva da conta.';
    if (btnEl) btnEl.textContent = 'Confirmar exclusão';
  }

  const pwdInput = document.getElementById('deletePasswordInput');
  if (pwdInput) pwdInput.value = '';
  document.getElementById('sheetDelete')?.classList.add('show');
}

function closeDeleteSheet() {
  document.getElementById('sheetDelete')?.classList.remove('show');
  const pwdInput = document.getElementById('deletePasswordInput');
  if (pwdInput) pwdInput.value = '';
}

function confirmAccountAction() {
  const pass = document.getElementById('deletePasswordInput')?.value.trim() || '';
  if (!pass) {
    settingsToast('Digite sua senha para confirmar');
    return;
  }

  const isDeactivate = accountSheetMode === 'deactivate';
  store.settings.accountStatus = isDeactivate ? 'Desativada temporariamente' : 'Exclusão solicitada';
  saveStore();
  closeDeleteSheet();
  settingsToast(isDeactivate ? 'Conta desativada temporariamente' : 'Solicitação de exclusão enviada');

  setTimeout(() => {
    document.getElementById('settings-modal')?.classList.add('hidden');
    logoutToAuth();
  }, 500);
}

function selectSupportTopic(el) {
  document.querySelectorAll('#cfg-screen-ajuda .cfg-support-option-card').forEach(card => {
    card.classList.remove('selected');
  });
  el.classList.add('selected');
  selectedSupportTopic = el.dataset.topic;
}

function updateSupportCounter() {
  const textarea = document.getElementById('supportMessageInput');
  const counter = document.getElementById('supportCharCount');
  if (textarea && counter) {
    counter.textContent = `${textarea.value.length}/500`;
  }
}

function submitSupport() {
  const msg = document.getElementById('supportMessageInput')?.value.trim() || '';
  if (!selectedSupportTopic) {
    settingsToast('Selecione um assunto');
    return;
  }
  if (!msg) {
    settingsToast('Descreva seu problema');
    return;
  }
  const textarea = document.getElementById('supportMessageInput');
  if (textarea) textarea.value = '';
  updateSupportCounter();
  settingsToast('Solicitação enviada ao suporte');
}

function handleSettingsLogout() {
  settingsToast('Sessão encerrada');
  setTimeout(() => {
    document.getElementById('settings-modal')?.classList.add('hidden');
    logoutToAuth();
  }, 350);
}

function settingsToast(msg) {
  const el = document.getElementById('miniToast');
  if (!el) {
    openToast(msg);
    return;
  }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(window._cfgToastTimer);
  window._cfgToastTimer = setTimeout(() => el.classList.remove('show'), 1800);
}

// ----------------------------------------------------------------------------
// INTERAÇÕES: CURTIR, DUPLO TOQUE, COMENTAR, SALVAR, DELETAR
// ----------------------------------------------------------------------------
function toggleLike(postId) {
  const post = store.posts.find(p => p.id === postId);
  if (!post) return;
  post.liked = !post.liked;
  post.likes += post.liked ? 1 : -1;
  if (post.likes < 0) post.likes = 0;
  saveStore();
  if (activeScreen === 'home') renderHome();
  if (activeScreen === 'reels') renderReels();
}

function handleDoubleTapLike(postId, containerEl) {
  const post = store.posts.find(p => p.id === postId);
  if (!post) return;
  if (!post.liked) {
    post.liked = true;
    post.likes += 1;
    saveStore();
  }
  const heart = document.createElement('div');
  heart.className = 'heart-burst';
  heart.innerHTML = `<svg width="78" height="78" viewBox="0 0 24 24" fill="#ffffff"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>`;
  containerEl.appendChild(heart);
  setTimeout(() => heart.remove(), 700);

  if (activeScreen === 'home') renderHome();
  if (activeScreen === 'reels') renderReels();
}

function toggleSavePost(postId) {
  const post = store.posts.find(p => p.id === postId);
  if (!post) return;
  post.saved = !post.saved;
  saveStore();
  openToast(post.saved ? 'Salvo nos reposts!' : 'Removido dos reposts');
  if (activeScreen === 'home') renderHome();
}

function deletePost(postId) {
  store.posts = store.posts.filter(p => p.id !== postId);
  saveStore();
  openToast('Post excluído');
  if (activeScreen === 'home') renderHome();
  if (activeScreen === 'reels') renderReels();
  if (activeScreen === 'profile') renderProfile();
}

function openCommentsModal(postId) {
  currentCommentPostId = postId;
  renderCommentsList();
  document.getElementById('comments-modal')?.classList.remove('hidden');
  document.getElementById('comment-input')?.focus();
}

function closeCommentsModal() {
  currentCommentPostId = null;
  document.getElementById('comments-modal')?.classList.add('hidden');
}

function renderCommentsList() {
  const listEl = document.getElementById('comments-list');
  const post = store.posts.find(p => p.id === currentCommentPostId);
  if (!listEl || !post) return;

  if (!post.comments || post.comments.length === 0) {
    listEl.innerHTML = `<p class="text-center text-xs text-zinc-400 py-8">Nenhum comentário ainda. Seja o primeiro!</p>`;
    return;
  }

  listEl.innerHTML = post.comments.map(c => `
    <div class="flex items-start gap-2.5 text-xs">
      <div class="w-7 h-7 rounded-full bg-zinc-200 flex items-center justify-center font-bold text-[10px] shrink-0">
        ${escapeHTML((c.author || '@usuario').replace('@', '').charAt(0).toUpperCase())}
      </div>
      <div class="flex-1">
        <span class="font-bold mr-1.5">${escapeHTML(c.author || '@usuario')}</span>
        <span class="text-zinc-700">${escapeHTML(c.text)}</span>
        <span class="block text-[10px] text-zinc-400 mt-0.5">${escapeHTML(c.time || 'Agora')}</span>
      </div>
    </div>
  `).join('');
}

function submitComment(e) {
  e.preventDefault();
  const input = document.getElementById('comment-input');
  const text = input?.value.trim();
  if (!text || !currentCommentPostId) return;

  const post = store.posts.find(p => p.id === currentCommentPostId);
  if (!post) return;

  post.comments.push({
    id: 'c-' + Date.now(),
    author: store.user.handle || '@usuario',
    text,
    time: 'Agora'
  });

  saveStore();
  input.value = '';
  renderCommentsList();
  if (activeScreen === 'home') renderHome();
  if (activeScreen === 'reels') renderReels();
}

// ----------------------------------------------------------------------------
// STORY VIEWER (TELA CHEIA ESCURA)
// ----------------------------------------------------------------------------
function renderStoryViewerHeaderAvatar() {
  const imgEl = document.getElementById('story-header-avatar-img');
  const svgEl = document.getElementById('story-header-avatar-svg');
  if (store.user.avatar) {
    svgEl?.classList.add('hidden');
    if (imgEl) {
      imgEl.src = store.user.avatar;
      imgEl.classList.remove('hidden');
    }
  } else {
    imgEl?.classList.add('hidden');
    svgEl?.classList.remove('hidden');
  }
}

function getStoryDisplayName() {
  if (store.user.name && store.user.name.trim()) return store.user.name.trim();
  if (store.user.handle && store.user.handle.trim()) return store.user.handle.trim();
  return 'Koneat';
}

function getCurrentStoryObj() {
  if (storyViewerState.isPlaceholder) {
    return {
      id: 'placeholder-story',
      timeLabel: 'Há 19h',
      mediaType: 'image',
      mediaUrl: store.user.avatar || '',
      dbVideoId: null,
      caption: '',
      views: 0,
      liked: false
    };
  }
  return store.stories[storyViewerState.currentIndex] || null;
}

function buildStoryProgressSegments(total, activeIdx) {
  const wrap = document.getElementById('story-progress-segments');
  if (!wrap) return;
  const count = Math.max(1, total);
  wrap.innerHTML = Array.from({ length: count }, (_, idx) => {
    const initialWidth = idx < activeIdx ? '100%' : '0%';
    return `
      <div class="story-progress-track">
        <div id="story-seg-${idx}" class="story-progress-fill" style="width: ${initialWidth};"></div>
      </div>
    `;
  }).join('');
}

function syncStoryReactionBar(story) {
  const viewsEl = document.getElementById('story-views-count');
  const likeIcon = document.getElementById('story-like-icon');
  if (viewsEl) viewsEl.textContent = String(story?.views ?? 0);
  if (likeIcon) {
    const liked = Boolean(story?.liked);
    likeIcon.setAttribute('fill', liked ? '#EF4444' : 'none');
    likeIcon.setAttribute('stroke', liked ? '#EF4444' : '#ffffff');
  }
}

function stopStoryTimer() {
  if (storyViewerState.rafId) {
    cancelAnimationFrame(storyViewerState.rafId);
    storyViewerState.rafId = null;
  }
}

function startStoryTimer() {
  stopStoryTimer();
  storyViewerState.paused = false;
  storyViewerState.lastTick = performance.now();

  const step = (now) => {
    if (!storyViewerState.isOpen) return;
    if (!storyViewerState.paused) {
      storyViewerState.elapsedMs += (now - storyViewerState.lastTick);
      const pct = Math.min(100, (storyViewerState.elapsedMs / STORY_DURATION_MS) * 100);
      const fillEl = document.getElementById(`story-seg-${storyViewerState.currentIndex}`);
      if (fillEl) fillEl.style.width = `${pct}%`;

      if (storyViewerState.elapsedMs >= STORY_DURATION_MS) {
        nextStorySlide();
        return;
      }
    }
    storyViewerState.lastTick = now;
    storyViewerState.rafId = requestAnimationFrame(step);
  };

  storyViewerState.rafId = requestAnimationFrame(step);
}

function pauseStoryProgress() {
  storyViewerState.paused = true;
  const vid = document.getElementById('story-view-video');
  if (vid && !vid.classList.contains('hidden') && !vid.paused) {
    vid.pause();
  }
}

function resumeStoryProgress() {
  if (!storyViewerState.isOpen) return;
  storyViewerState.lastTick = performance.now();
  storyViewerState.paused = false;
  const vid = document.getElementById('story-view-video');
  if (vid && !vid.classList.contains('hidden') && vid.paused) {
    vid.play().catch(() => {});
  }
}

async function openStoryViewer(index = 0, opts = {}) {
  CentralVideoController.pauseAllVideos();

  const isPlaceholder = Boolean(opts.placeholder) || store.stories.length === 0;
  storyViewerState.isPlaceholder = isPlaceholder;
  storyViewerState.isOpen = true;
  storyViewerState.currentIndex = isPlaceholder ? 0 : Math.max(0, Math.min(index, store.stories.length - 1));
  storyViewerState.elapsedMs = 0;

  document.getElementById('story-viewer')?.classList.remove('hidden');
  renderStoryViewerHeaderAvatar();
  await renderActiveStorySlide();
  startStoryTimer();
}

async function renderActiveStorySlide() {
  const story = getCurrentStoryObj();
  if (!story) {
    closeStoryViewer();
    return;
  }

  storyViewerState.elapsedMs = 0;
  buildStoryProgressSegments(storyViewerState.isPlaceholder ? 1 : store.stories.length, storyViewerState.currentIndex);

  const userEl = document.getElementById('story-view-user');
  const timeEl = document.getElementById('story-view-time');
  if (userEl) userEl.textContent = getStoryDisplayName();
  if (timeEl) timeEl.textContent = story.timeLabel || 'Há 19h';

  const imgEl = document.getElementById('story-view-img');
  const vidEl = document.getElementById('story-view-video');
  const capWrap = document.getElementById('story-caption-overlay');
  const capText = document.getElementById('story-view-caption');

  let mediaSrc = story.mediaUrl || '';
  if (story.dbVideoId) {
    const dbUrl = await getMediaUrlFromDB(story.dbVideoId);
    if (dbUrl) mediaSrc = dbUrl;
  }

  if (vidEl) {
    vidEl.pause();
    vidEl.removeAttribute('src');
    vidEl.load();
  }

  if (story.mediaType === 'video' && mediaSrc) {
    imgEl?.classList.add('hidden');
    if (vidEl) {
      vidEl.src = mediaSrc;
      vidEl.muted = CentralVideoController.muted;
      vidEl.classList.remove('hidden');
      vidEl.play().catch(() => {});
    }
  } else {
    vidEl?.classList.add('hidden');
    if (imgEl) {
      if (mediaSrc) {
        imgEl.src = mediaSrc;
        imgEl.classList.remove('hidden');
      } else {
        imgEl.removeAttribute('src');
        imgEl.classList.add('hidden');
      }
    }
  }

  if (capWrap && capText) {
    if (story.caption && story.caption.trim()) {
      capText.textContent = story.caption.trim();
      capWrap.classList.remove('hidden');
    } else {
      capText.textContent = '';
      capWrap.classList.add('hidden');
    }
  }

  syncStoryReactionBar(story);
}

function nextStorySlide() {
  if (!storyViewerState.isOpen) return;
  if (storyViewerState.isPlaceholder || storyViewerState.currentIndex + 1 >= store.stories.length) {
    closeStoryViewer();
    return;
  }
  storyViewerState.currentIndex += 1;
  renderActiveStorySlide().then(() => startStoryTimer());
}

function prevStorySlide() {
  if (!storyViewerState.isOpen) return;
  if (storyViewerState.currentIndex > 0) {
    storyViewerState.currentIndex -= 1;
    renderActiveStorySlide().then(() => startStoryTimer());
  } else {
    storyViewerState.elapsedMs = 0;
    const fillEl = document.getElementById('story-seg-0');
    if (fillEl) fillEl.style.width = '0%';
    startStoryTimer();
  }
}

function closeStoryViewer() {
  stopStoryTimer();
  storyViewerState.isOpen = false;
  storyViewerState.paused = false;
  const vidEl = document.getElementById('story-view-video');
  if (vidEl) {
    vidEl.pause();
    vidEl.removeAttribute('src');
    vidEl.load();
  }
  document.getElementById('story-viewer')?.classList.add('hidden');
}

function openStoryCreatorFromViewer() {
  closeStoryViewer();
  openCreateFromNavPlus('STORY');
}

function deleteCurrentStory() {
  if (storyViewerState.isPlaceholder || store.stories.length === 0) {
    closeStoryViewer();
    openToast('Nenhum story ativo para excluir');
    return;
  }

  store.stories.splice(storyViewerState.currentIndex, 1);
  saveStore();
  renderStoryCircleComponent();
  openToast('Story excluído');

  if (store.stories.length === 0) {
    closeStoryViewer();
  } else {
    if (storyViewerState.currentIndex >= store.stories.length) {
      storyViewerState.currentIndex = store.stories.length - 1;
    }
    renderActiveStorySlide().then(() => startStoryTimer());
  }
}

function toggleStoryLike() {
  const story = getCurrentStoryObj();
  if (!story) return;
  story.liked = !story.liked;
  if (!storyViewerState.isPlaceholder) {
    saveStore();
  }
  syncStoryReactionBar(story);
  openToast(story.liked ? 'Você curtiu o story!' : 'Curtida removida');
}

function submitStoryReply(e) {
  e.preventDefault();
  const input = document.getElementById('story-reply-input');
  const text = input?.value.trim() || '';
  if (!text) {
    openToast('Digite uma reação para enviar');
    return;
  }
  if (input) input.value = '';
  resumeStoryProgress();
  openToast('Reação enviada ao story!');
}

// ----------------------------------------------------------------------------
// UTILITÁRIOS
// ----------------------------------------------------------------------------
let toastTimer = null;
function openToast(msg) {
  const box = document.getElementById('toast-box');
  const txt = document.getElementById('toast-text');
  if (!box || !txt) return;
  txt.textContent = msg;
  box.style.opacity = '1';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    box.style.opacity = '0';
  }, 2400);
}

function escapeHTML(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ----------------------------------------------------------------------------
// INICIALIZAÇÃO
// ----------------------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  CentralVideoController.init();
  renderAccountSlots();
  updateSupportCounter();

  if (!store.isAuthenticated) {
    showAuthView('login');
  } else {
    document.getElementById('screen-auth')?.classList.remove('active');
    document.getElementById('bottom-nav')?.classList.remove('hidden');
    go('home');
  }
});
