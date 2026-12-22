(() => {
  const $ = (id) => document.getElementById(id);
  const keys = {history:'nova_history_v2', users:'nova_local_users_v2', session:'nova_session_v2', accent:'nova_accent_v2', theme:'nova_theme_v2'};
  let authMode = 'login';

  function read(key, fallback) {
    try { const value = localStorage.getItem(key); return value ? JSON.parse(value) : fallback; }
    catch { return fallback; }
  }
  function write(key, value) { localStorage.setItem(key, JSON.stringify(value)); }
  function setStatus(message) { $('statusText').textContent = message; }

  function showView(name) {
    ['homeView','historyView','settingsView'].forEach(id => $(id).classList.add('hidden'));
    $(name).classList.remove('hidden');
    if (name === 'historyView') renderHistory();
    if (name === 'homeView') renderRecent();
    if (name === 'settingsView') updateAccountUI();
  }

  function isUrl(text) {
    return /^(https?:\/\/)/i.test(text) || /^localhost(:\d+)?([/?#].*)?$/i.test(text) || /^[\w-]+(\.[\w-]+)+(\/.*)?$/i.test(text);
  }
  function navigate(raw) {
    const value = raw.trim();
    if (!value) return;
    let url, label;
    if (isUrl(value)) {
      url = /^https?:\/\//i.test(value) ? value : 'https://' + value;
      label = value;
    } else {
      url = 'https://www.google.com/search?q=' + encodeURIComponent(value);
      label = value;
    }
    const items = read(keys.history, []);
    items.unshift({label, url, time:Date.now()});
    write(keys.history, items.slice(0,200));
    setStatus('Открываю: ' + label);
    renderRecent();
    // Opening a new tab directly from the submit event is the most reliable way to avoid popup blocking.
    const tab = window.open(url, '_blank', 'noopener');
    if (!tab) setStatus('Всплывающее окно заблокировано — разреши открытие вкладок.');
  }

  function addHistoryItem(item, container, withDelete) {
    const row = document.createElement('div'); row.className = 'history-item';
    const info = document.createElement('div');
    const title = document.createElement('strong'); title.textContent = item.label;
    const date = document.createElement('small'); date.textContent = new Date(item.time).toLocaleString('ru-RU');
    info.append(title,date);
    const open = document.createElement('button'); open.textContent = 'Открыть'; open.addEventListener('click', () => window.open(item.url,'_blank','noopener'));
    row.append(info,open);
    if (withDelete) {
      const del = document.createElement('button'); del.textContent = '×'; del.title='Удалить'; del.addEventListener('click', () => {
        const all = read(keys.history,[]).filter(x => x.time !== item.time);
        write(keys.history,all); renderHistory(); renderRecent();
      }); row.append(del);
    }
    container.append(row);
  }
  function renderRecent() {
    const container = $('recentList'); container.replaceChildren();
    const items = read(keys.history,[]).slice(0,4);
    if (!items.length) { const p=document.createElement('p'); p.className='muted'; p.textContent='История пока пуста'; container.append(p); return; }
    items.forEach(item => addHistoryItem(item,container,false));
  }
  function renderHistory() {
    const container = $('historyList'); container.replaceChildren();
    const items = read(keys.history,[]);
    if (!items.length) { const p=document.createElement('p'); p.className='muted'; p.textContent='История пока пуста'; container.append(p); return; }
    items.forEach(item => addHistoryItem(item,container,true));
  }
  function setAuthMode(mode) {
    authMode = mode;
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active',t.dataset.mode===mode));
    $('authTitle').textContent = mode === 'login' ? 'С возвращением' : 'Создать NOVA ID';
    $('authDescription').textContent = mode === 'login' ? 'Войди в локальный профиль на этом устройстве.' : 'Создай локальный профиль на этом устройстве.';
    $('authSubmit').textContent = mode === 'login' ? 'Войти' : 'Создать аккаунт';
    $('password').autocomplete = mode === 'login' ? 'current-password' : 'new-password';
    $('authMessage').textContent = '';
  }
  async function hashPassword(password) {
    const data = new TextEncoder().encode(password);
    const digest = await crypto.subtle.digest('SHA-256',data);
    return Array.from(new Uint8Array(digest)).map(b=>b.toString(16).padStart(2,'0')).join('');
  }
  function currentUser() { return read(keys.session,null); }
  function updateAccountUI() {
    const user = currentUser();
    $('accountButton').textContent = user ? user.username : 'Аккаунт';
    $('settingsAccount').textContent = user ? 'Ты вошёл как ' + user.username + '.' : 'Ты не вошёл в аккаунт.';
    $('logoutButton').classList.toggle('hidden',!user);
  }
  function openAccount() { updateAccountUI(); $('accountModal').classList.remove('hidden'); setAuthMode(currentUser() ? 'login' : 'register'); }
  function closeModal(id) { $(id).classList.add('hidden'); }

  $('searchForm').addEventListener('submit',e=>{e.preventDefault();navigate($('addressInput').value);});
  $('toolbarForm').addEventListener('submit',e=>{e.preventDefault();navigate($('toolbarAddress').value);});
  document.querySelectorAll('.quick-links button').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.url)));
  $('homeButton').addEventListener('click',e=>{e.preventDefault();showView('homeView');});
  $('historyButton').addEventListener('click',()=>showView('historyView'));
  $('settingsButton').addEventListener('click',()=>showView('settingsView'));
  $('clearHistory').addEventListener('click',()=>{if(confirm('Удалить всю историю поиска?')){write(keys.history,[]);renderHistory();renderRecent();}});
  $('clearHomeHistory').addEventListener('click',()=>{if(confirm('Удалить всю историю поиска?')){write(keys.history,[]);renderRecent();}});
  $('accountButton').addEventListener('click',openAccount);
  $('settingsAccountButton').addEventListener('click',openAccount);
  document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>closeModal(b.dataset.close)));
  document.querySelectorAll('.tab').forEach(b=>b.addEventListener('click',()=>setAuthMode(b.dataset.mode)));
  $('authForm').addEventListener('submit',async e=>{
    e.preventDefault();
    const username=$('username').value.trim(), password=$('password').value;
    if(username.length<3 || password.length<6){$('authMessage').textContent='Имя: минимум 3 символа, пароль: минимум 6.';return;}
    const users=read(keys.users,{});
    const id=username.toLowerCase();
    try {
      const hash=await hashPassword(password);
      if(authMode==='register'){
        if(users[id]){$('authMessage').textContent='Это имя уже занято на этом устройстве.';return;}
        users[id]={username,hash}; write(keys.users,users); write(keys.session,{username});
        $('authMessage').textContent='Профиль создан!';
      } else {
        if(!users[id] || users[id].hash!==hash){$('authMessage').textContent='Неверное имя пользователя или пароль.';return;}
        write(keys.session,{username:users[id].username}); $('authMessage').textContent='Вход выполнен!';
      }
      updateAccountUI(); setStatus('Аккаунт: '+username);
      setTimeout(()=>closeModal('accountModal'),450);
    } catch { $('authMessage').textContent='Не удалось создать профиль в этом браузере.'; }
  });
  $('logoutButton').addEventListener('click',()=>{localStorage.removeItem(keys.session);updateAccountUI();$('authMessage').textContent='Ты вышел из аккаунта.';});
  document.querySelectorAll('.swatch').forEach(b=>b.addEventListener('click',()=>{
    const color=b.dataset.accent; document.documentElement.style.setProperty('--accent',color); localStorage.setItem(keys.accent,color); setStatus('Цвет оформления изменён');
  }));
  document.querySelectorAll('.theme-choice').forEach(b=>b.addEventListener('click',()=>{
    document.body.dataset.theme=b.dataset.theme; localStorage.setItem(keys.theme,b.dataset.theme); setStatus('Тема: '+b.textContent);
  }));
  const savedAccent=localStorage.getItem(keys.accent); if(savedAccent)document.documentElement.style.setProperty('--accent',savedAccent);
  const savedTheme=localStorage.getItem(keys.theme); if(savedTheme)document.body.dataset.theme=savedTheme;
  renderRecent(); updateAccountUI();
})();