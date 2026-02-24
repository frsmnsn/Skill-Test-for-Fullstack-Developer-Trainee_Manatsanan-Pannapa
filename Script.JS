// ───── STORAGE HELPERS ─────
function storageGet(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}
function storageSet(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
}

// ───── STATE ─────
let tasks = storageGet('tasks', []);
let categories = storageGet('categories', [
  { id: 'cat-1', name: 'งานเรียน', color: '#3b82f6' },
  { id: 'cat-2', name: 'ส่วนตัว', color: '#a855f7' },
]);
let currentFilter = 'all';
let currentCategory = 'all';
let editingId = null;
let selectedColor = '#f97316';
let isSaving = false;

// ───── SAVE ─────
function save() {
  storageSet('tasks', tasks);
  storageSet('categories', categories);
}

// ───── DATE HELPERS ─────
function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
}

function isOverdue(dateStr) {
  if (!dateStr) return false;
  const d = new Date(dateStr + 'T00:00:00');
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return d < today;
}

function todayStr() {
  return new Date().toLocaleDateString('th-TH', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  });
}

// ───── GET CATEGORY ─────
function getCat(id) {
  return categories.find(c => c.id === id);
}

// ───── ESCAPE HTML (ป้องกัน XSS) ─────
function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ───── TOAST ─────
function showToast(msg) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2500);
}

// ───── RENDER CATEGORIES (sidebar) ─────
function renderCategories() {
  const list = document.getElementById('category-list');
  const sel = document.getElementById('filterCategory');
  const taskSel = document.getElementById('taskCategory');

  // นับจำนวนงานในแต่ละหมวดหมู่
  const count = {};
  categories.forEach(c => {
    count[c.id] = tasks.filter(t => t.categoryId === c.id).length;
  });

  list.innerHTML = categories.map(c => `
    <button class="cat-item ${currentCategory === c.id ? 'active' : ''}" data-catid="${c.id}">
      <span class="cat-dot" style="background:${c.color}"></span>
      ${escHtml(c.name)}
      <span class="badge">${count[c.id] || 0}</span>
      <button class="cat-delete" data-deletecatid="${c.id}" title="ลบหมวดหมู่">✕</button>
    </button>
  `).join('');

  // อัปเดต dropdown filter — รีเซ็ตถ้า category ที่เลือกอยู่ถูกลบไปแล้ว
  const prevCatFilter = sel.value;
  sel.innerHTML = '<option value="all">หมวดหมู่ทั้งหมด</option>' +
    categories.map(c => `<option value="${c.id}">${escHtml(c.name)}</option>`).join('');
  if (categories.find(c => c.id === prevCatFilter)) sel.value = prevCatFilter;
  else sel.value = 'all';

  // อัปเดต dropdown ใน modal เพิ่มงาน
  const prevTask = taskSel.value;
  taskSel.innerHTML = '<option value="">ไม่มีหมวดหมู่</option>' +
    categories.map(c => `<option value="${c.id}">${escHtml(c.name)}</option>`).join('');
  if (categories.find(c => c.id === prevTask)) taskSel.value = prevTask;
}

// ───── RENDER TASKS ─────
function renderTasks() {
  const search = document.getElementById('searchInput').value.toLowerCase();
  const sortBy = document.getElementById('sortBy').value;
  const catFilter = document.getElementById('filterCategory').value;

  let filtered = tasks.filter(t => {
    const matchFilter = currentFilter === 'all' || t.status === currentFilter;
    const matchCat = currentCategory === 'all'
      ? (catFilter === 'all' || t.categoryId === catFilter)
      : t.categoryId === currentCategory;
    const matchSearch =
      t.title.toLowerCase().includes(search) ||
      (t.desc || '').toLowerCase().includes(search);
    return matchFilter && matchCat && matchSearch;
  });

  // เรียงลำดับ
  if (sortBy === 'deadline') {
    filtered.sort((a, b) => {
      if (!a.deadline && !b.deadline) return 0;
      if (!a.deadline) return 1;
      if (!b.deadline) return -1;
      return new Date(a.deadline) - new Date(b.deadline);
    });
  } else if (sortBy === 'name') {
    filtered.sort((a, b) => a.title.localeCompare(b.title, 'th'));
  } else {
    filtered.sort((a, b) => b.createdAt - a.createdAt);
  }

  const list = document.getElementById('taskList');

  // แสดง empty state ถ้าไม่มีงาน
  if (filtered.length === 0) {
    list.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">✦</div>
        <p>${tasks.length === 0 ? 'ยังไม่มีงาน กดปุ่ม + เพิ่มงาน เพื่อเริ่มต้น' : 'ไม่พบงานที่ตรงกับเงื่อนไข'}</p>
      </div>`;
    return;
  }

  const statusLabel = {
    pending: 'รอดำเนินการ',
    inprogress: 'กำลังทำ',
    done: 'เสร็จแล้ว'
  };

  list.innerHTML = filtered.map(t => {
    const cat = getCat(t.categoryId);
    const over = isOverdue(t.deadline) && t.status !== 'done';
    return `
    <div class="task-card ${t.status === 'done' ? 'done-card' : ''}" data-id="${t.id}">
      <div class="task-check ${t.status === 'done' ? 'checked' : ''}" data-checkid="${t.id}">
        ${t.status === 'done' ? '✓' : ''}
      </div>
      <div class="task-body">
        <div class="task-title ${t.status === 'done' ? 'strikethrough' : ''}">${escHtml(t.title)}</div>
        ${t.desc ? `<div class="task-desc">${escHtml(t.desc)}</div>` : ''}
        <div class="task-meta">
          ${cat ? `<span class="tag tag-cat" style="background:${cat.color}22;color:${cat.color}">${escHtml(cat.name)}</span>` : ''}
          <span class="status-tag status-${t.status}">${statusLabel[t.status]}</span>
          ${t.deadline ? `<span class="deadline-tag ${over ? 'overdue' : ''}">⏰ ${formatDate(t.deadline)}${over ? ' (เกินกำหนด)' : ''}</span>` : ''}
        </div>
      </div>
      <div class="task-actions">
        <button class="icon-btn" data-editid="${t.id}" title="แก้ไข">✎</button>
        <button class="icon-btn danger" data-deleteid="${t.id}" title="ลบ">✕</button>
      </div>
    </div>`;
  }).join('');
}

// ───── STATS ─────
function renderStats() {
  const all = tasks.length;
  const pending = tasks.filter(t => t.status === 'pending').length;
  const inprogress = tasks.filter(t => t.status === 'inprogress').length;
  const done = tasks.filter(t => t.status === 'done').length;

  document.getElementById('stat-all').textContent = all;
  document.getElementById('stat-pending').textContent = pending;
  document.getElementById('stat-inprogress').textContent = inprogress;
  document.getElementById('stat-done').textContent = done;

  document.getElementById('badge-all').textContent = all;
  document.getElementById('badge-pending').textContent = pending;
  document.getElementById('badge-inprogress').textContent = inprogress;
  document.getElementById('badge-done').textContent = done;

  const pct = all === 0 ? 0 : Math.round((done / all) * 100);
  document.getElementById('progress-pct').textContent = pct + '%';
  document.getElementById('progress-fill').style.width = pct + '%';
}

// ───── RENDER ALL ─────
function render() {
  renderCategories();
  renderTasks();
  renderStats();
}

// ───── MODAL HELPERS ─────
function openModal(task = null) {
  editingId = task ? task.id : null;
  isSaving = false;
  document.getElementById('modal-title').textContent = task ? 'แก้ไขงาน' : 'เพิ่มงานใหม่';
  document.getElementById('taskTitle').value = task ? task.title : '';
  document.getElementById('taskDesc').value = task ? (task.desc || '') : '';
  document.getElementById('taskCategory').value = task ? (task.categoryId || '') : '';
  document.getElementById('taskStatus').value = task ? task.status : 'pending';
  document.getElementById('taskDeadline').value = task ? (task.deadline || '') : '';
  document.getElementById('modalOverlay').classList.add('open');
  setTimeout(() => document.getElementById('taskTitle').focus(), 50);
}

function closeModal() {
  document.getElementById('modalOverlay').classList.remove('open');
  editingId = null;
  isSaving = false;
}

function openCatModal() {
  document.getElementById('catModalOverlay').classList.add('open');
  setTimeout(() => document.getElementById('catName').focus(), 50);
}

function closeCatModal() {
  document.getElementById('catModalOverlay').classList.remove('open');
  document.getElementById('catName').value = '';
}

// ───── SAVE TASK ─────
function saveTask() {
  if (isSaving) return; // ป้องกัน double submit
  const titleEl = document.getElementById('taskTitle');
  const title = titleEl.value.trim();

  if (!title) {
    titleEl.focus();
    titleEl.style.borderColor = '#ef4444';
    setTimeout(() => titleEl.style.borderColor = '', 1500);
    return;
  }

  isSaving = true;

  const taskData = {
    title,
    desc: document.getElementById('taskDesc').value.trim(),
    categoryId: document.getElementById('taskCategory').value || null,
    status: document.getElementById('taskStatus').value,
    deadline: document.getElementById('taskDeadline').value || null,
  };

  if (editingId) {
    tasks = tasks.map(t => t.id === editingId ? { ...t, ...taskData } : t);
    showToast('✅ แก้ไขงานสำเร็จ');
  } else {
    tasks.push({ ...taskData, id: 'task-' + Date.now(), createdAt: Date.now() });
    showToast('✅ เพิ่มงานสำเร็จ');
  }

  save();
  render();
  closeModal();
}

// ───── TOGGLE DONE ─────
function toggleDone(id) {
  tasks = tasks.map(t => {
    if (t.id !== id) return t;
    return { ...t, status: t.status === 'done' ? 'pending' : 'done' };
  });
  save();
  render();
}

// ───── DELETE TASK ─────
function deleteTask(id) {
  tasks = tasks.filter(t => t.id !== id);
  save();
  render();
  showToast('🗑️ ลบงานแล้ว');
}

// ───── SAVE CATEGORY ─────
function saveCategory() {
  const name = document.getElementById('catName').value.trim();
  if (!name) { document.getElementById('catName').focus(); return; }
  categories.push({ id: 'cat-' + Date.now(), name, color: selectedColor });
  save();
  render();
  closeCatModal();
  showToast('✅ เพิ่มหมวดหมู่สำเร็จ');
}

// ───── DELETE CATEGORY ─────
function deleteCategory(id) {
  categories = categories.filter(c => c.id !== id);
  tasks = tasks.map(t => t.categoryId === id ? { ...t, categoryId: null } : t);
  if (currentCategory === id) currentCategory = 'all';
  save();
  render();
  showToast('🗑️ ลบหมวดหมู่แล้ว');
}

// ───── EVENT LISTENERS ─────

// ปุ่มเปิด/ปิด modal งาน
document.getElementById('openModalBtn').addEventListener('click', () => openModal());
document.getElementById('closeModalBtn').addEventListener('click', closeModal);
document.getElementById('cancelBtn').addEventListener('click', closeModal);
document.getElementById('saveTaskBtn').addEventListener('click', saveTask);

// ปุ่มเปิด/ปิด modal หมวดหมู่
document.getElementById('addCategoryBtn').addEventListener('click', openCatModal);
document.getElementById('closeCatModalBtn').addEventListener('click', closeCatModal);
document.getElementById('cancelCatBtn').addEventListener('click', closeCatModal);
document.getElementById('saveCatBtn').addEventListener('click', saveCategory);

// ค้นหา / filter / sort
document.getElementById('searchInput').addEventListener('input', renderTasks);
document.getElementById('filterCategory').addEventListener('change', renderTasks);
document.getElementById('sortBy').addEventListener('change', renderTasks);

// ปิด modal เมื่อคลิก overlay ด้านนอก
document.getElementById('modalOverlay').addEventListener('click', e => {
  if (e.target === e.currentTarget) closeModal();
});
document.getElementById('catModalOverlay').addEventListener('click', e => {
  if (e.target === e.currentTarget) closeCatModal();
});

// keyboard shortcuts
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeModal(); closeCatModal(); }
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    if (document.getElementById('modalOverlay').classList.contains('open')) saveTask();
    if (document.getElementById('catModalOverlay').classList.contains('open')) saveCategory();
  }
});

// nav filter (ทั้งหมด / รอดำเนินการ / กำลังทำ / เสร็จแล้ว)
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = btn.dataset.filter;
    currentCategory = 'all';
    document.querySelectorAll('.cat-item').forEach(b => b.classList.remove('active'));
    render();
  });
});

// คลิก category ใน sidebar (event delegation)
document.getElementById('category-list').addEventListener('click', e => {
  const delBtn = e.target.closest('[data-deletecatid]');
  if (delBtn) {
    e.stopPropagation();
    if (confirm('ลบหมวดหมู่นี้? งานในหมวดหมู่นี้จะยังอยู่ แต่จะไม่มีหมวดหมู่')) {
      deleteCategory(delBtn.dataset.deletecatid);
    }
    return;
  }
  const catBtn = e.target.closest('[data-catid]');
  if (catBtn) {
    document.querySelectorAll('.cat-item').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    catBtn.classList.add('active');
    currentCategory = catBtn.dataset.catid;
    currentFilter = 'all';
    render();
  }
});

// คลิก task (check / edit / delete) — event delegation
document.getElementById('taskList').addEventListener('click', e => {
  const checkBtn = e.target.closest('[data-checkid]');
  if (checkBtn) { toggleDone(checkBtn.dataset.checkid); return; }

  const editBtn = e.target.closest('[data-editid]');
  if (editBtn) {
    const t = tasks.find(x => x.id === editBtn.dataset.editid);
    if (t) openModal(t);
    return;
  }

  const delBtn = e.target.closest('[data-deleteid]');
  if (delBtn) {
    if (confirm('ลบงานนี้?')) deleteTask(delBtn.dataset.deleteid);
  }
});

// color picker ใน modal หมวดหมู่
document.getElementById('colorPicker').addEventListener('click', e => {
  const opt = e.target.closest('.color-opt');
  if (!opt) return;
  document.querySelectorAll('.color-opt').forEach(o => o.classList.remove('selected'));
  opt.classList.add('selected');
  selectedColor = opt.dataset.color;
});

// ───── INIT ─────
document.getElementById('page-date').textContent = todayStr();
render();