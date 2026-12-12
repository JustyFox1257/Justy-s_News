import { db, auth } from './firebase-init.js';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import {
  collection,
  getDocs,
  addDoc,
  doc,
  setDoc,
  serverTimestamp
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';

// Укажи свой email администратора (должен совпадать с ADMIN_EMAIL в js/admin.js)
export const ADMIN_EMAIL = 'pascal.water1257@gmail.com';

let currentUser = null;
let allGames = [];

// Элементы навигации и темы
const loginBtn = document.getElementById('login-btn');
const userMenu = document.getElementById('user-menu');
const userDisplayName = document.getElementById('user-display-name');
const logoutBtn = document.getElementById('logout-btn');
const navAdminItem = document.getElementById('nav-admin-item');
const themeToggleBtn = document.getElementById('theme-toggle');

// Модалка авторизации
const authModal = document.getElementById('auth-modal');
const modalClose = document.getElementById('modal-close');
const authTabs = document.querySelectorAll('.auth-tab');
const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');

// Каталог и фильтры
const gamesContainer = document.getElementById('games-container');
const searchInput = document.getElementById('search-input');
const genreFilter = document.getElementById('genre-filter');
const ageFilter = document.getElementById('age-filter');
const ratingFilter = document.getElementById('rating-filter');
const sortFilter = document.getElementById('sort-filter');
const resetFiltersBtn = document.getElementById('reset-filters');
const resultsCount = document.getElementById('results-count');

// Модалка запроса на изменение карточки
const requestEditModal = document.getElementById('request-edit-modal');
const requestEditForm = document.getElementById('request-edit-form');
const closeRequestModalBtn = document.getElementById('close-request-modal');
const cancelRequestBtn = document.getElementById('cancel-request-btn');
const reqGameIdInput = document.getElementById('req-game-id');
const reqGameTitleInput = document.getElementById('req-game-title');
const reqTitleInput = document.getElementById('req-title');
const reqGenreInput = document.getElementById('req-genre');
const reqRatingInput = document.getElementById('req-rating');
const reqAgeRatingSelect = document.getElementById('req-age-rating');
const reqCommentInput = document.getElementById('req-comment');

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

// Тема оформления
const savedTheme = localStorage.getItem('site-theme');
if (savedTheme === 'light') {
  document.body.classList.add('light-theme');
  if (themeToggleBtn) themeToggleBtn.textContent = 'Тёмная тема';
}

themeToggleBtn?.addEventListener('click', () => {
  const isLight = document.body.classList.toggle('light-theme');
  localStorage.setItem('site-theme', isLight ? 'light' : 'dark');
  if (themeToggleBtn) {
    themeToggleBtn.textContent = isLight ? 'Тёмная тема' : 'Светлая тема';
  }
});

// Модальное окно авторизации
function openAuthModal() {
  if (!authModal) return;
  authModal.classList.add('active');
  authModal.style.display = 'flex';
}

function closeAuthModal() {
  if (!authModal) return;
  authModal.classList.remove('active');
  authModal.style.display = 'none';
}

loginBtn?.addEventListener('click', openAuthModal);
modalClose?.addEventListener('click', closeAuthModal);
authModal?.addEventListener('click', (event) => {
  if (event.target === authModal) closeAuthModal();
});

authTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    const targetTab = tab.dataset.tab;
    authTabs.forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');

    document.querySelectorAll('.auth-form').forEach((form) => form.classList.remove('active'));
    if (targetTab === 'login') loginForm?.classList.add('active');
    if (targetTab === 'register') registerForm?.classList.add('active');
  });
});

loginForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const email = document.getElementById('login-email')?.value.trim() || '';
  const password = document.getElementById('login-password')?.value || '';

  try {
    await signInWithEmailAndPassword(auth, email, password);
    loginForm.reset();
    closeAuthModal();
  } catch (error) {
    alert(`Ошибка входа: ${error.message}`);
  }
});

registerForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const name = document.getElementById('register-name')?.value.trim() || 'Пользователь';
  const email = document.getElementById('register-email')?.value.trim() || '';
  const password = document.getElementById('register-password')?.value || '';

  try {
    const credential = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(credential.user, { displayName: name });
    await setDoc(
      doc(db, 'users', credential.user.uid),
      {
        email: credential.user.email,
        displayName: name,
        role: 'user'
      },
      { merge: true }
    );
    registerForm.reset();
    closeAuthModal();
  } catch (error) {
    alert(`Ошибка регистрации: ${error.message}`);
  }
});

logoutBtn?.addEventListener('click', async () => {
  try {
    await signOut(auth);
  } catch (error) {
    alert(`Ошибка выхода: ${error.message}`);
  }
});

function syncAdultFilterOptions() {
  const adultOption = ageFilter?.querySelector('.adult-only-option');
  if (adultOption) {
    adultOption.style.display = currentUser ? 'block' : 'none';
  }
  if (!currentUser && ageFilter?.value === '18+') {
    ageFilter.value = '';
  }
}

onAuthStateChanged(auth, (user) => {
  currentUser = user;

  const isAdmin = Boolean(
    user && user.email && user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );

  if (navAdminItem) {
    navAdminItem.style.display = isAdmin ? 'list-item' : 'none';
  }

  if (user) {
    if (loginBtn) loginBtn.style.display = 'none';
    if (userMenu) userMenu.style.display = 'flex';
    if (userDisplayName) {
      userDisplayName.textContent = user.displayName || user.email || 'Пользователь';
    }
  } else {
    if (loginBtn) loginBtn.style.display = 'inline-block';
    if (userMenu) userMenu.style.display = 'none';
    if (userDisplayName) userDisplayName.textContent = 'Пользователь';
  }

  syncAdultFilterOptions();
  applyFiltersAndSort();
});

// Кнопка «Подробнее» на карточках
document.addEventListener('click', (event) => {
  const btn = event.target.closest('.details-btn');
  if (!btn) return;

  const card = btn.closest('.game-card');
  const details = card?.querySelector('.details');
  if (!details) return;

  const isHidden = details.style.display === 'none' || !details.style.display;
  details.style.display = isHidden ? 'block' : 'none';
  btn.textContent = isHidden ? 'Скрыть' : 'Подробнее';
});

// Открытие модалки запроса на изменение карточки (только для вошедших)
function closeRequestModal() {
  if (!requestEditModal) return;
  requestEditModal.classList.remove('active');
  requestEditModal.style.display = 'none';
  requestEditForm?.reset();
}

closeRequestModalBtn?.addEventListener('click', closeRequestModal);
cancelRequestBtn?.addEventListener('click', closeRequestModal);
requestEditModal?.addEventListener('click', (event) => {
  if (event.target === requestEditModal) closeRequestModal();
});

document.addEventListener('click', (event) => {
  const reqBtn = event.target.closest('.request-edit-btn');
  if (!reqBtn) return;

  if (!currentUser) {
    alert('Войдите в аккаунт, чтобы отправить запрос на изменение карточки.');
    openAuthModal();
    return;
  }

  const gameId = reqBtn.dataset.id;
  const game = allGames.find((item) => item.id === gameId);
  if (!game) return;

  if (reqGameIdInput) reqGameIdInput.value = game.id;
  if (reqGameTitleInput) reqGameTitleInput.value = game.title || '';
  if (reqTitleInput) reqTitleInput.value = game.title || '';
  if (reqGenreInput) reqGenreInput.value = game.genre || '';
  if (reqRatingInput) reqRatingInput.value = String(game.rating ?? 0);
  if (reqAgeRatingSelect) reqAgeRatingSelect.value = game.ageRating || '12+';
  if (reqCommentInput) reqCommentInput.value = '';

  if (requestEditModal) {
    requestEditModal.classList.add('active');
    requestEditModal.style.display = 'flex';
  }
});

requestEditForm?.addEventListener('submit', async (event) => {
  event.preventDefault();

  if (!currentUser) {
    alert('Необходимо войти в аккаунт.');
    openAuthModal();
    return;
  }

  const gameId = reqGameIdInput?.value || '';
  const gameTitle = reqGameTitleInput?.value || '';
  const proposedTitle = reqTitleInput?.value.trim() || '';
  const proposedGenre = reqGenreInput?.value.trim() || '';
  const proposedRating = parseFloat(reqRatingInput?.value || '0');
  const proposedAgeRating = reqAgeRatingSelect?.value || '12+';
  const comment = reqCommentInput?.value.trim() || '';

  try {
    await addDoc(collection(db, 'editRequests'), {
      gameId,
      gameTitle,
      proposedTitle,
      proposedGenre,
      proposedRating,
      proposedAgeRating,
      comment,
      requestedByEmail: currentUser.email,
      requestedByUid: currentUser.uid,
      status: 'pending',
      createdAt: serverTimestamp()
    });

    closeRequestModal();
    alert('Запрос на изменение отправлен администратору!');
  } catch (error) {
    console.error('Ошибка отправки запроса:', error);
    alert(`Не удалось отправить запрос: ${error.message}`);
  }
});

// Рендер и фильтрация каталога (18+ скрыт без входа)
function renderGames(gamesList) {
  if (!gamesContainer) return;

  if (resultsCount) {
    resultsCount.textContent = `Найдено: ${gamesList.length}`;
  }

  if (!gamesList.length) {
    gamesContainer.innerHTML = '<p>Игры не найдены.</p>';
    return;
  }

  gamesContainer.innerHTML = gamesList
    .map((game) => {
      const id = escapeHtml(game.id);
      const title = escapeHtml(game.title || 'Без названия');
      const genre = escapeHtml(game.genre || 'Не указан');
      const ageRating = escapeHtml(game.ageRating || '12+');
      const rating = Number(game.rating ?? 0);
      const imageUrl = escapeHtml(game.imageUrl || '');
      const releaseDate = escapeHtml(game.releaseDate || '');

      const editActionHtml = currentUser
        ? `<button type="button" class="details-btn request-edit-btn" data-id="${id}">Предложить правку</button>`
        : `<button type="button" class="details-btn request-edit-btn" data-id="${id}">Войти для правки</button>`;

      return `
        <article class="game-card" data-id="${id}">
          ${imageUrl ? `<img src="${imageUrl}" alt="${title}" class="game-card__image">` : ''}
          <h3>${title}</h3>
          <p>Жанр: ${genre} • Возраст: <strong>${ageRating}</strong></p>
          <p>Рейтинг: ${rating} / 10</p>
          <div style="display: flex; gap: 8px; flex-wrap: wrap;">
            <button type="button" class="details-btn">Подробнее</button>
            ${editActionHtml}
          </div>
          <div class="details" style="display: none;">
            <p>Жанр: ${genre}</p>
            <p>Возрастной рейтинг: ${ageRating}</p>
            <p>Рейтинг: ${rating}</p>
            ${releaseDate ? `<p>Дата выхода: ${releaseDate}</p>` : ''}
          </div>
        </article>
      `;
    })
    .join('');
}

function applyFiltersAndSort() {
  if (!gamesContainer) return;

  const queryText = (searchInput?.value || '').trim().toLowerCase();
  const selectedGenre = (genreFilter?.value || '').trim().toLowerCase();
  const selectedAge = (ageFilter?.value || '').trim();
  const minRating = parseFloat(ratingFilter?.value || '0') || 0;
  const sortMode = sortFilter?.value || 'default';

  const filtered = allGames.filter((game) => {
    const ageRating = String(game.ageRating || '12+');

    // Жёстко скрываем 18+ для неавторизованных пользователей
    if (!currentUser && ageRating === '18+') {
      return false;
    }

    const title = (game.title || '').toLowerCase();
    const genre = (game.genre || '').toLowerCase();
    const rating = Number(game.rating ?? 0);

    const matchesSearch = !queryText || title.includes(queryText);
    const matchesGenre = !selectedGenre || genre === selectedGenre;
    const matchesAge = !selectedAge || ageRating === selectedAge;
    const matchesRating = rating >= minRating;

    return matchesSearch && matchesGenre && matchesAge && matchesRating;
  });

  if (sortMode === 'rating-desc') {
    filtered.sort((a, b) => Number(b.rating ?? 0) - Number(a.rating ?? 0));
  } else if (sortMode === 'rating-asc') {
    filtered.sort((a, b) => Number(a.rating ?? 0) - Number(b.rating ?? 0));
  } else if (sortMode === 'title-asc') {
    filtered.sort((a, b) => (a.title || '').localeCompare(b.title || '', 'ru'));
  } else if (sortMode === 'title-desc') {
    filtered.sort((a, b) => (b.title || '').localeCompare(a.title || '', 'ru'));
  }

  renderGames(filtered);
}

async function loadGames() {
  if (!gamesContainer) return;
  gamesContainer.innerHTML = '<p id="loading">Загрузка игр...</p>';

  try {
    const snapshot = await getDocs(collection(db, 'games'));
    allGames = snapshot.docs.map((item) => ({
      id: item.id,
      ...item.data()
    }));
    applyFiltersAndSort();
  } catch (error) {
    console.error('Ошибка загрузки игр:', error);
    gamesContainer.innerHTML = '<p>Не удалось загрузить игры из базы.</p>';
  }
}

searchInput?.addEventListener('input', applyFiltersAndSort);
genreFilter?.addEventListener('change', applyFiltersAndSort);
ageFilter?.addEventListener('change', applyFiltersAndSort);
ratingFilter?.addEventListener('input', applyFiltersAndSort);
sortFilter?.addEventListener('change', applyFiltersAndSort);

resetFiltersBtn?.addEventListener('click', () => {
  if (searchInput) searchInput.value = '';
  if (genreFilter) genreFilter.value = '';
  if (ageFilter) ageFilter.value = '';
  if (ratingFilter) ratingFilter.value = '';
  if (sortFilter) sortFilter.value = 'default';
  applyFiltersAndSort();
});

loadGames();