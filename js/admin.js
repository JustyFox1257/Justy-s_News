import { db, auth } from './firebase-init.js';
import { onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import {
  collection,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  serverTimestamp
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';

// Должен совпадать с ADMIN_EMAIL в js/script.js
const ADMIN_EMAIL = 'pascal.water1257@gmail.com';

const adminContent = document.getElementById('admin-content');
const accessDenied = document.getElementById('access-denied');
const adminEmailEl = document.getElementById('admin-email');
const adminLogoutBtn = document.getElementById('admin-logout');

const statGames = document.getElementById('stat-games');
const statRequests = document.getElementById('stat-requests');
const statAvg = document.getElementById('stat-avg');

const addGameForm = document.getElementById('add-game-form');
const gamesBody = document.getElementById('admin-games-body');
const requestsBody = document.getElementById('requests-body');
const refreshBtn = document.getElementById('refresh-btn');
const exportCsvBtn = document.getElementById('export-csv');

// Модалка редактирования игры
const editModal = document.getElementById('edit-modal');
const editForm = document.getElementById('edit-form');
const editIdInput = document.getElementById('edit-id');
const editTitleInput = document.getElementById('edit-title');
const editGenreInput = document.getElementById('edit-genre');
const editRatingInput = document.getElementById('edit-rating');
const editAgeRatingSelect = document.getElementById('edit-ageRating');
const editImageUrlInput = document.getElementById('edit-imageUrl');
const cancelEditBtn = document.getElementById('cancel-edit');

let adminGames = [];
let editRequests = [];

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function updateStats(games, requests) {
  const count = games.length;
  if (statGames) statGames.textContent = String(count);

  const pendingCount = requests.filter((r) => (r.status || 'pending') === 'pending').length;
  if (statRequests) statRequests.textContent = String(pendingCount);

  if (statAvg) {
    if (!count) {
      statAvg.textContent = '0';
    } else {
      const sum = games.reduce((acc, item) => acc + (Number(item.rating) || 0), 0);
      statAvg.textContent = (sum / count).toFixed(1);
    }
  }
}

function renderAdminTable(games) {
  if (!gamesBody) return;

  if (!games.length) {
    gamesBody.innerHTML = '<tr><td colspan="6" style="text-align: center;">Игр пока нет</td></tr>';
    return;
  }

  gamesBody.innerHTML = games
    .map((game) => {
      const id = escapeHtml(game.id);
      const title = escapeHtml(game.title || 'Без названия');
      const genre = escapeHtml(game.genre || '—');
      const ageRating = escapeHtml(game.ageRating || '12+');
      const rating = Number(game.rating ?? 0);

      return `
        <tr>
          <td>${id}</td>
          <td>${title}</td>
          <td>${genre}</td>
          <td>${ageRating}</td>
          <td>${rating}</td>
          <td>
            <button type="button" class="edit-btn" data-id="${id}">Изменить</button>
            <button type="button" class="delete-btn" data-id="${id}">Удалить</button>
          </td>
        </tr>
      `;
    })
    .join('');
}

function renderRequestsTable(requests) {
  if (!requestsBody) return;

  if (!requests.length) {
    requestsBody.innerHTML = '<tr><td colspan="7" style="text-align: center;">Запросов пока нет</td></tr>';
    return;
  }

  requestsBody.innerHTML = requests
    .map((req) => {
      const id = escapeHtml(req.id);
      const originalTitle = escapeHtml(req.gameTitle || '—');
      const proposedSummary = escapeHtml(
        `${req.proposedTitle || ''} (${req.proposedGenre || '—'}, ★ ${req.proposedRating ?? 0})`
      );
      const ageRating = escapeHtml(req.proposedAgeRating || '12+');
      const author = escapeHtml(req.requestedByEmail || 'Пользователь');
      const comment = escapeHtml(req.comment || '—');
      const status = req.status || 'pending';

      const actionsHtml =
        status === 'pending'
          ? `
            <button type="button" class="edit-btn approve-req-btn" data-id="${id}">Применить</button>
            <button type="button" class="delete-btn reject-req-btn" data-id="${id}">Отклонить</button>
          `
          : `<span>${escapeHtml(status)}</span>`;

      return `
        <tr>
          <td>${originalTitle}</td>
          <td>${proposedSummary}</td>
          <td>${ageRating}</td>
          <td>${author}</td>
          <td>${comment}</td>
          <td>${escapeHtml(status)}</td>
          <td>${actionsHtml}</td>
        </tr>
      `;
    })
    .join('');
}

async function loadAdminData() {
  if (gamesBody) {
    gamesBody.innerHTML = '<tr><td colspan="6" style="text-align: center;">Загрузка...</td></tr>';
  }
  if (requestsBody) {
    requestsBody.innerHTML = '<tr><td colspan="7" style="text-align: center;">Загрузка запросов...</td></tr>';
  }

  try {
    const [gamesSnap, reqSnap] = await Promise.all([
      getDocs(collection(db, 'games')),
      getDocs(collection(db, 'editRequests'))
    ]);

    adminGames = gamesSnap.docs.map((item) => ({ id: item.id, ...item.data() }));
    editRequests = reqSnap.docs.map((item) => ({ id: item.id, ...item.data() }));

    updateStats(adminGames, editRequests);
    renderAdminTable(adminGames);
    renderRequestsTable(editRequests);
  } catch (error) {
    console.error('Ошибка загрузки данных админки:', error);
    if (gamesBody) {
      gamesBody.innerHTML = '<tr><td colspan="6" style="text-align: center;">Ошибка загрузки</td></tr>';
    }
  }
}

addGameForm?.addEventListener('submit', async (event) => {
  event.preventDefault();

  const title = document.getElementById('title')?.value.trim() || '';
  const genre = document.getElementById('genre')?.value.trim() || '';
  const rating = parseFloat(document.getElementById('rating')?.value || '0');
  const ageRating = document.getElementById('ageRating')?.value || '12+';
  const imageUrl = document.getElementById('imageUrl')?.value.trim() || '';
  const releaseDate = document.getElementById('releaseDate')?.value || '';

  if (!title || !genre || Number.isNaN(rating)) {
    alert('Заполните обязательные поля корректно.');
    return;
  }

  try {
    await addDoc(collection(db, 'games'), {
      title,
      genre,
      rating,
      ageRating,
      imageUrl,
      releaseDate,
      createdAt: serverTimestamp()
    });

    addGameForm.reset();
    await loadAdminData();
    alert('Игра добавлена!');
  } catch (error) {
    console.error('Ошибка добавления игры:', error);
    alert(`Не удалось добавить игру: ${error.message}`);
  }
});

gamesBody?.addEventListener('click', async (event) => {
  const editBtn = event.target.closest('.edit-btn');
  if (editBtn) {
    const gameId = editBtn.dataset.id;
    const game = adminGames.find((item) => item.id === gameId);
    if (!game) return;

    if (editIdInput) editIdInput.value = game.id;
    if (editTitleInput) editTitleInput.value = game.title || '';
    if (editGenreInput) editGenreInput.value = game.genre || '';
    if (editRatingInput) editRatingInput.value = String(game.rating ?? 0);
    if (editAgeRatingSelect) editAgeRatingSelect.value = game.ageRating || '12+';
    if (editImageUrlInput) editImageUrlInput.value = game.imageUrl || '';

    if (editModal) {
      editModal.classList.add('active');
      editModal.style.display = 'flex';
    }
    return;
  }

  const deleteBtn = event.target.closest('.delete-btn');
  if (deleteBtn) {
    const gameId = deleteBtn.dataset.id;
    if (!confirm('Удалить эту игру из базы?')) return;

    try {
      await deleteDoc(doc(db, 'games', gameId));
      await loadAdminData();
    } catch (error) {
      console.error('Ошибка удаления:', error);
      alert(`Не удалось удалить игру: ${error.message}`);
    }
  }
});

requestsBody?.addEventListener('click', async (event) => {
  const approveBtn = event.target.closest('.approve-req-btn');
  if (approveBtn) {
    const reqId = approveBtn.dataset.id;
    const reqItem = editRequests.find((r) => r.id === reqId);
    if (!reqItem) return;

    try {
      if (reqItem.gameId) {
        await updateDoc(doc(db, 'games', reqItem.gameId), {
          title: reqItem.proposedTitle,
          genre: reqItem.proposedGenre,
          rating: Number(reqItem.proposedRating ?? 0),
          ageRating: reqItem.proposedAgeRating || '12+'
        });
      }
      await updateDoc(doc(db, 'editRequests', reqId), { status: 'approved' });
      await loadAdminData();
    } catch (error) {
      console.error('Ошибка применения запроса:', error);
      alert(`Не удалось применить запрос: ${error.message}`);
    }
    return;
  }

  const rejectBtn = event.target.closest('.reject-req-btn');
  if (rejectBtn) {
    const reqId = rejectBtn.dataset.id;
    try {
      await updateDoc(doc(db, 'editRequests', reqId), { status: 'rejected' });
      await loadAdminData();
    } catch (error) {
      console.error('Ошибка отклонения запроса:', error);
      alert(`Не удалось отклонить запрос: ${error.message}`);
    }
  }
});

function closeEditModal() {
  if (editModal) {
    editModal.classList.remove('active');
    editModal.style.display = 'none';
  }
  editForm?.reset();
}

cancelEditBtn?.addEventListener('click', closeEditModal);
editModal?.addEventListener('click', (event) => {
  if (event.target === editModal) closeEditModal();
});

editForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const gameId = editIdInput?.value;
  if (!gameId) return;

  const title = editTitleInput?.value.trim() || '';
  const genre = editGenreInput?.value.trim() || '';
  const rating = parseFloat(editRatingInput?.value || '0');
  const ageRating = editAgeRatingSelect?.value || '12+';
  const imageUrl = editImageUrlInput?.value.trim() || '';

  try {
    await updateDoc(doc(db, 'games', gameId), {
      title,
      genre,
      rating,
      ageRating,
      imageUrl
    });

    closeEditModal();
    await loadAdminData();
  } catch (error) {
    console.error('Ошибка обновления игры:', error);
    alert(`Не удалось обновить игру: ${error.message}`);
  }
});

refreshBtn?.addEventListener('click', loadAdminData);

exportCsvBtn?.addEventListener('click', () => {
  const rows = [
    ['ID', 'Title', 'Genre', 'AgeRating', 'Rating', 'ImageUrl', 'ReleaseDate'],
    ...adminGames.map((g) => [
      g.id,
      g.title || '',
      g.genre || '',
      g.ageRating || '12+',
      g.rating ?? 0,
      g.imageUrl || '',
      g.releaseDate || ''
    ])
  ];

  const csvContent = rows
    .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(','))
    .join('\n');

  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'games.csv';
  link.click();
  URL.revokeObjectURL(url);
});

adminLogoutBtn?.addEventListener('click', async () => {
  try {
    await signOut(auth);
  } catch (error) {
    alert(`Ошибка выхода: ${error.message}`);
  }
});

onAuthStateChanged(auth, (user) => {
  const isAdmin = Boolean(
    user && user.email && user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );

  if (isAdmin) {
    if (adminEmailEl) adminEmailEl.textContent = user.email;
    if (adminContent) adminContent.style.display = 'block';
    if (accessDenied) accessDenied.style.display = 'none';
    loadAdminData();
  } else {
    if (adminEmailEl) adminEmailEl.textContent = '—';
    if (adminContent) adminContent.style.display = 'none';
    if (accessDenied) accessDenied.style.display = 'block';
  }
});