/* AgriKnow — front-end logic. All data lives in MySQL and is reached through the /api routes (server.js).
   Nothing sensitive is stored in the browser: login is a secure HttpOnly cookie that JavaScript cannot read. */
(async () => {
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ini = n => n.trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
const ago = t => { const m = (Date.now() - t) / 6e4; if (m < 1) return 'Just now'; if (m < 60) return Math.floor(m) + ' min ago'; const h = m / 60; if (h < 24) return Math.floor(h) + ' hours ago'; const d = Math.floor(h / 24); return d === 1 ? 'Yesterday' : d + ' days ago'; };
const fdate = t => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const pl = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
const page = document.body.dataset.page;
   (() => {
    const header = $('header'), nav = header && $('nav', header); if (!nav) return;
    nav.id = nav.id || 'mainNav';
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'burger'; b.setAttribute('aria-controls', nav.id);
    b.innerHTML = '<span></span><span></span><span></span>';
    header.insertBefore(b, nav);
    header.classList.add('has-burger');
    const set = open => {
        header.classList.toggle('menu-open', open);
        b.setAttribute('aria-expanded', String(open));
        b.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    };
    set(false);
    b.addEventListener('click', () => set(!header.classList.contains('menu-open')));
    nav.addEventListener('click', e => { if (e.target.closest('a')) set(false); });          // close after choosing a page
    document.addEventListener('click', e => { if (!header.contains(e.target)) set(false); }); // close when tapping elsewhere
    document.addEventListener('keydown', e => { if (e.key === 'Escape') set(false); });
    matchMedia('(min-width: 701px)').addEventListener('change', e => { if (e.matches) set(false); });
})();


/* icons come from icons.svg (Lucide set) */
const ico = (n, c = '') => `<svg class="icon ${c}" aria-hidden="true"><use href="icons.svg#${String(n).replace(/[^a-z]/g, '')}"></use></svg>`;
const typeIcon = { question: 'question', tip: 'tip', experience: 'posts' };
const typeLabel = { question: 'Question', tip: 'Tip', experience: 'Experience' };

/* round avatar: the farmer's photo if they have one, otherwise their initials */
const face = (cls, name, uid, ver) => `<div class="${cls}">${ver ? `<img src="/api/avatar/${Number(uid)}?v=${Number(ver)}" alt="">` : esc(ini(name))}</div>`;

/* shrink a chosen picture to a 256px square JPEG, so uploads stay small */
async function squarePhoto(file) {
    if (!/^image\//.test(file.type)) throw new Error('Choose a picture file.');
    if (file.size > 10 * 1024 * 1024) throw new Error('Choose a picture smaller than 10 MB.');
    let img;
    try { img = await createImageBitmap(file); } catch { throw new Error('That picture could not be opened. Try a JPG or PNG.'); }
    const side = Math.min(img.width, img.height), c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
    g.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 256, 256);
    return c.toDataURL('image/jpeg', 0.85);
}

/* ---------- server calls ---------- */
async function api(url, { method = 'GET', body } = {}) {
    const o = { method, credentials: 'same-origin', headers: { 'X-AK': '1' } };
    if (body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    let r, data = {};
    try { r = await fetch(url, o); } catch { throw new Error('Cannot reach the server. Is it running?'); }
    try { data = await r.json(); } catch { /* empty body */ }
    if (!r.ok) { const e = new Error(data.error || 'Something went wrong.'); e.status = r.status; throw e; }
    return data;
}

/* ---------- ui helpers ---------- */
function toast(msg) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.append(t); setTimeout(() => t.remove(), 2800); }
function dlg(html) {
    const d = document.createElement('dialog'); d.innerHTML = html; document.body.append(d); d.showModal();
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
    d.addEventListener('close', () => d.remove()); return d;
}
function bindPw(btn) { if (!btn) return; btn.addEventListener('click', () => { const i = btn.previousElementSibling, h = i.type === 'password'; i.type = h ? 'text' : 'password'; btn.textContent = h ? 'Hide' : 'Show'; }); }
const pwf = (id, auto) => `<div class="pw-wrap"><input id="${id}" type="password" required minlength="8" autocomplete="${auto}"><button type="button" aria-label="Show or hide password">Show</button></div>`;
const nextUrl = () => { const n = new URLSearchParams(location.search).get('next'); return /^[\w-]+\.html$/.test(n || '') ? n : 'community.html'; };
const busy = (form, on) => $$('button[type=submit], button:not([type])', form).forEach(b => b.disabled = on);

/* ---------- who is logged in ---------- */
let ME = null, ADMIN = null;
try {
    const d = await api('/api/me'); ME = d.user;
    if (d.admin) { ADMIN = typeof d.admin === 'object' ? d.admin : {}; ADMIN.name = ADMIN.name || ADMIN.username || 'Administrator'; }
} catch (e) { toast(e.message); }
const IS_ADMIN = !!ADMIN, IS_SUPER = !!ADMIN && ADMIN.role === 'super_admin';
const roleLabel = r => r === 'super_admin' ? 'Super admin' : 'Staff admin';
function requireLogin() { if (ME) return true; toast('Log in to do that.'); setTimeout(() => location.href = 'user.html?next=' + page + '.html', 700); return false; }

/* header nav reflects login state (farmer, administrator or visitor) */
(() => {
    const nav = $('header nav'), p = nav && $('a[href="profile.html"]', nav); if (!p) return;
    const admin = $('a[href="admin.html"]', nav), mk = (t, h) => Object.assign(document.createElement('a'), { textContent: t, href: h });
    if (ME) { const o = mk('Log out', '#'); o.onclick = async e => { e.preventDefault(); await api('/api/logout', { method: 'POST' }).catch(() => { }); location.href = 'home.html'; }; nav.insertBefore(o, admin); if (admin) admin.remove(); /* farmers must log out before the admin panel */ }
    else if (ADMIN) {
        /* an administrator browsing the site: show their name, link back to the dashboard, stay logged in */
        p.textContent = ADMIN.name; p.href = 'dash.html'; p.title = 'Back to the admin dashboard';
        if (admin) admin.remove();
        const o = mk('Log out', '#'); o.onclick = async e => { e.preventDefault(); await api('/api/admin/logout', { method: 'POST' }).catch(() => { }); location.href = 'home.html'; }; nav.append(o);
    }
    else { p.textContent = 'Log in'; p.href = 'user.html'; nav.insertBefore(mk('Sign up', 'signup.html'), admin); }
})();

/* "viewing as administrator" bar on every public page */
if (ADMIN && page !== 'admin' && page !== 'dash' && page !== 'forgot') {
    const bar = document.createElement('div'); bar.className = 'admin-bar';
    bar.innerHTML = `<span>${ico('users')} Viewing the website as <strong>${esc(ADMIN.name)}</strong> (${roleLabel(ADMIN.role)})</span><a href="dash.html">Back to dashboard</a>`;
    document.body.prepend(bar);
}

/* ---------- login / sign up ---------- */
if (page === 'login') {
    bindPw($('#togglePassword'));
    $('#loginForm').addEventListener('submit', async e => {
        e.preventDefault(); const m = $('#message'); m.textContent = ''; busy(e.target, true);
        try { await api('/api/login', { method: 'POST', body: { email: $('#email').value.trim(), password: $('#password').value } }); location.href = nextUrl(); }
        catch (err) { m.textContent = err.message; busy(e.target, false); }
    });
}
if (page === 'signup') {
    $$('.pw-wrap button').forEach(bindPw);
    $('#signupForm').addEventListener('submit', async e => {
        e.preventDefault(); const m = $('#message'); m.textContent = '';
        const pw = $('#password').value;
        if (pw.length < 8) return m.textContent = 'Use a password with at least 8 characters.';
        if (pw !== $('#confirm').value) return m.textContent = 'Passwords do not match.';
        busy(e.target, true);
        try { await api('/api/signup', { method: 'POST', body: { name: $('#name').value.trim(), email: $('#email').value.trim(), location: $('#location').value.trim(), password: pw, confirm: $('#confirm').value } }); location.href = 'community.html'; }
        catch (err) { m.textContent = err.message; busy(e.target, false); }
    });
}

/* ---------- forgot password ---------- */
if (page === 'forgot') {
    const kind = new URLSearchParams(location.search).get('for') === 'admin' ? 'admin' : 'user';
    const back = kind === 'admin' ? 'admin.html' : 'user.html';
    const ask = $('#forgotForm'), reset = $('#resetForm'), m = $('#message');
    let email = '';
    $('#backLogin').href = back;
    if (kind === 'admin') $('#fTitle').textContent = 'Reset admin password';
    $$('.pw-wrap button').forEach(bindPw);
    const send = () => api('/api/password/forgot', { method: 'POST', body: { kind, email } });
    ask.addEventListener('submit', async e => {
        e.preventDefault(); m.textContent = ''; email = $('#fEmail').value.trim(); busy(ask, true);
        try { await send(); ask.hidden = true; reset.hidden = false; $('#fHint').textContent = `If ${email} has an account, we sent it a 6-digit code. It works for 15 minutes.`; $('#fCode').focus(); }
        catch (err) { m.textContent = err.message; }
        busy(ask, false);
    });
    $('#resend').addEventListener('click', async () => { m.textContent = ''; try { await send(); toast('If the account exists, a new code is on its way.'); } catch (err) { m.textContent = err.message; } });
    reset.addEventListener('submit', async e => {
        e.preventDefault(); m.textContent = '';
        const pw = $('#fPw').value;
        if (pw.length < 8) return m.textContent = 'Use a password with at least 8 characters.';
        if (pw !== $('#fConfirm').value) return m.textContent = 'Passwords do not match.';
        busy(reset, true);
        try { await api('/api/password/reset', { method: 'POST', body: { kind, email, code: $('#fCode').value.trim(), password: pw, confirm: $('#fConfirm').value } }); toast('Password changed. You can log in now.'); setTimeout(() => location.href = back, 1500); }
        catch (err) { m.textContent = err.message; busy(reset, false); }
    });
}

/* ---------- learn ---------- */
if (page === 'info') {
    const box = $('#infoCards'), q = $('.search-box input');
    let all = [];
    try { all = (await api('/api/info')).articles; } catch (e) { box.innerHTML = `<p class="empty">${esc(e.message)}</p>`; }
    const draw = () => {
        const t = q.value.trim().toLowerCase(), list = all.filter(a => (a.title + ' ' + a.summary + ' ' + a.points.join(' ')).toLowerCase().includes(t));
        box.innerHTML = list.map(a => `<div class="info-card"><div class="info-icon">${ico(a.icon)}</div><h2>${esc(a.title)}</h2><p>${esc(a.summary)}</p><button class="read-btn" data-i="${all.indexOf(a)}">Read More</button></div>`).join('');
        $('#noRes').hidden = list.length > 0 || !all.length;
    };
    q.addEventListener('input', draw); $('.search-box button').addEventListener('click', draw);
    box.addEventListener('click', e => { const b = e.target.closest('.read-btn'); if (!b) return; const a = all[b.dataset.i];
        dlg(`<h2>${ico(a.icon)} ${esc(a.title)}</h2><p>${esc(a.summary)}</p><ul>${a.points.map(x => `<li>${esc(x)}</li>`).join('')}</ul><div class="dlg-actions"><a class="btn" href="community.html">Ask the community</a><button class="read-btn" data-close>Close</button></div>`); });
    draw();
}

/* ---------- community ---------- */
if (page === 'community') {
    const feed = $('#feed'), open = new Set(); let posts = [];
    const draw = () => {
        feed.innerHTML = posts.length ? posts.map(p => `<article class="post" data-id="${p.id}">
            <div class="post-header">${face('avatar', p.name, p.uid, p.photo)}<div><h3>${esc(p.name)}</h3><small>Rice Farmer • ${ago(p.time)} • ${typeLabel[p.type]}</small></div></div>
            <h2>${esc(p.title)}</h2><p>${esc(p.body)}</p>
            <div class="post-actions"><button data-act="help" class="${p.mine ? 'on' : ''}">${ico('thumb')} Helpful (${p.helpful})</button><button data-act="comments">${ico('comment')} Comment (${p.comments.length})</button>${ME && ME.id === p.uid ? `<button data-act="del" class="danger">${ico('trash')} Delete</button>` : ''}</div>
            <div class="comments" ${open.has(p.id) ? '' : 'hidden'}>${p.comments.map(c => `<div class="comment">${face('avatar small', c.name, c.uid, c.photo)}<div><strong>${esc(c.name)}</strong> <small>${ago(c.time)}</small><p>${esc(c.text)}</p></div></div>`).join('')}
            <div class="comment-form"><input placeholder="Write a comment..." maxlength="300"><button class="read-btn" data-act="send">Send</button></div></div></article>`).join('') : '<p class="empty">No posts yet. Be the first to share something.</p>';
    };
    const load = async () => { try { posts = (await api('/api/posts')).posts; draw(); } catch (e) { feed.innerHTML = `<p class="empty">${esc(e.message)}</p>`; } };
    const act = async fn => { try { await fn(); await load(); } catch (err) { toast(err.message); if (err.status === 401) setTimeout(() => location.href = 'user.html?next=community.html', 900); } };
    $('#postBtn').addEventListener('click', () => {
        if (!requireLogin()) return; const t = $('#postTitle'), b = $('#postBody');
        if (!t.value.trim() || !b.value.trim()) return toast('Add a title and a message first.');
        act(async () => { await api('/api/posts', { method: 'POST', body: { type: $('#postType').value, title: t.value.trim(), body: b.value.trim() } }); t.value = b.value = ''; toast('Posted!'); });
    });
    feed.addEventListener('click', e => {
        const b = e.target.closest('[data-act]'); if (!b) return; const el = b.closest('.post'), id = Number(el.dataset.id);
        if (b.dataset.act === 'comments') { open.has(id) ? open.delete(id) : open.add(id); return draw(); }
        if (!requireLogin()) return;
        if (b.dataset.act === 'help') act(() => api(`/api/posts/${id}/helpful`, { method: 'POST' }));
        if (b.dataset.act === 'del' && confirm('Delete this post?')) act(() => api(`/api/posts/${id}`, { method: 'DELETE' }));
        if (b.dataset.act === 'send') { const i = $('.comment-form input', el); if (!i.value.trim()) return; open.add(id); act(() => api(`/api/posts/${id}/comments`, { method: 'POST', body: { text: i.value.trim() } })); }
    });
    await load();
}

/* ---------- profile ---------- */
if (page === 'profile') {
    if (!ME && IS_ADMIN) location.href = 'dash.html';
    else if (!ME) location.href = 'user.html?next=profile.html';
    else {
        let mine = [];
        const draw = () => {
            $('#pAvatar').innerHTML = ME.photo ? `<img src="/api/avatar/${ME.id}?v=${ME.photo}" alt="Your profile picture">` : esc(ini(ME.name)); $('#pName').textContent = ME.name; $('#pLoc').textContent = ME.location || 'Add your location';
            $('#pBio').textContent = ME.bio || 'Add a short bio so other farmers know you.';
            $('#stPosts').textContent = mine.filter(p => p.type !== 'question').length; $('#stQs').textContent = mine.filter(p => p.type === 'question').length;
            $('#stHelp').textContent = mine.reduce((n, p) => n + p.helpful, 0);
            $('#myPosts').innerHTML = mine.length ? mine.map(p => `<div class="post"><h3>${esc(p.title)}</h3><p>${esc(p.body)}</p><small>Posted ${ago(p.time)} • ${typeLabel[p.type]}</small><div class="post-actions"><button class="danger" data-del="${p.id}">${ico('trash')} Delete</button></div></div>`).join('') : '<p class="empty">You haven\'t posted yet. <a href="community.html">Share something with the community.</a></p>';
        };
        const load = async () => { try { mine = (await api('/api/me/posts')).posts; } catch (e) { toast(e.message); } draw(); };
        $('#editBtn').addEventListener('click', () => {
            const d = dlg(`<h2>Edit profile</h2><form class="dlg-form"><label for="ePhoto">Profile picture</label><div class="photo-row">${face('avatar large', ME.name, ME.id, ME.photo)}<div><input id="ePhoto" type="file" accept="image/*"><button type="button" class="read-btn alt" id="eRemove" ${ME.photo ? '' : 'hidden'}>Remove picture</button></div></div><label>Name</label><input id="eName" required maxlength="100" value="${esc(ME.name)}"><label>Location</label><input id="eLoc" maxlength="150" value="${esc(ME.location)}"><label>Bio</label><textarea id="eBio" maxlength="500">${esc(ME.bio)}</textarea><div class="dlg-actions"><button type="button" class="read-btn alt" data-close>Cancel</button><button class="read-btn">Save changes</button></div></form>`);
            let photo;   // undefined = unchanged, '' = remove, otherwise the new picture
            const preview = $('.photo-row .avatar', d), file = $('#ePhoto', d), remove = $('#eRemove', d);
            file.addEventListener('change', async () => {
                if (!file.files[0]) return;
                try { photo = await squarePhoto(file.files[0]); preview.innerHTML = `<img src="${photo}" alt="">`; remove.hidden = false; }
                catch (err) { file.value = ''; toast(err.message); }
            });
            remove.addEventListener('click', () => { photo = ''; file.value = ''; preview.textContent = ini(ME.name); remove.hidden = true; });
            $('form', d).addEventListener('submit', async e => { e.preventDefault(); busy(e.target, true);
                try {
                    ME = (await api('/api/me', { method: 'PUT', body: { name: $('#eName', d).value.trim(), location: $('#eLoc', d).value.trim(), bio: $('#eBio', d).value.trim() } })).user;
                    if (photo) ME.photo = (await api('/api/me/photo', { method: 'PUT', body: { image: photo } })).photo;
                    else if (photo === '' && ME.photo) ME.photo = (await api('/api/me/photo', { method: 'DELETE' })).photo;
                    d.close(); draw(); toast('Profile saved');
                }
                catch (err) { toast(err.message); busy(e.target, false); } });
        });
        $('#myPosts').addEventListener('click', async e => { const b = e.target.closest('[data-del]'); if (!b || !confirm('Delete this post?')) return;
            try { await api(`/api/posts/${b.dataset.del}`, { method: 'DELETE' }); await load(); } catch (err) { toast(err.message); } });
        await load();
    }
}

/* ---------- admin login + dashboard ---------- */
if (page === 'admin' && IS_ADMIN) location.href = 'dash.html';   /* already logged in */
if (page === 'admin' && ME) {
    $('#adminForm').hidden = true; $('#applyBtn').hidden = true; $('#forgotLink').hidden = true;
    $('.login-subtitle').textContent = `You are logged in as ${ME.name}. Log out first to use the admin panel.`;
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'login-btn', textContent: 'Log out and continue' });
    b.onclick = async () => { try { await api('/api/logout', { method: 'POST' }); location.reload(); } catch (e) { toast(e.message); } };
    $('#adminForm').after(b);
}
if (page === 'admin' && !IS_ADMIN && !ME) {
    $$('.pw-wrap button').forEach(bindPw);
    $('#applyBtn').addEventListener('click', () => {
        const d = dlg(`<h2>${ico('users')} Request admin access</h2><p>An existing administrator will review your request. You can log in once it is approved.</p><form class="dlg-form"><label>Full name</label><input id="rN" required maxlength="100" autocomplete="name"><label>Username</label><input id="rU" required minlength="3" maxlength="30" autocomplete="username"><label>Email (for password reset)</label><input id="rE" type="email" required maxlength="190" autocomplete="email"><label>Password</label>${pwf('rP', 'new-password')}<label>Confirm password</label>${pwf('rC', 'new-password')}<label>Why do you need admin access?</label><textarea id="rR" required maxlength="300"></textarea><p id="rM" role="alert"></p><div class="dlg-actions"><button type="button" class="read-btn alt" data-close>Cancel</button><button class="read-btn">Send request</button></div></form>`);
        $$('.pw-wrap button', d).forEach(bindPw);
        $('form', d).addEventListener('submit', async e => { e.preventDefault(); const m = $('#rM', d); m.textContent = '';
            if (!/^[A-Za-z0-9_.-]{3,30}$/.test($('#rU', d).value.trim())) return m.textContent = 'Username: 3-30 letters, numbers, dot, dash or underscore.';
            if ($('#rP', d).value.length < 8) return m.textContent = 'Use a password with at least 8 characters.';
            if ($('#rP', d).value !== $('#rC', d).value) return m.textContent = 'Passwords do not match.';
            busy(e.target, true);
            try { await api('/api/admin/apply', { method: 'POST', body: { name: $('#rN', d).value.trim(), username: $('#rU', d).value.trim(), email: $('#rE', d).value.trim(), password: $('#rP', d).value, confirm: $('#rC', d).value, reason: $('#rR', d).value.trim() } }); d.close(); toast('Request sent. An administrator will review it.'); }
            catch (err) { m.textContent = err.message; busy(e.target, false); } });
    });
    $('#adminForm').addEventListener('submit', async e => { e.preventDefault(); const m = $('#message'); m.textContent = ''; busy(e.target, true);
        try { await api('/api/admin/login', { method: 'POST', body: { username: $('#aUser').value.trim(), password: $('#aPass').value } }); location.href = 'dash.html'; }
        catch (err) { m.textContent = err.message; busy(e.target, false); } });
}
if (page === 'dash') {
    if (!IS_ADMIN) location.href = 'admin.html';
    else {
        const st = { allF: false, allP: false, q: false };
        let data = { stats: {}, farmers: [], posts: [] }, reqs = [], adms = [];
        $('#adminName').textContent = ADMIN.name; $('#adminAvatar').textContent = ini(ADMIN.name); $('#adminWelcome').textContent = `Welcome back, ${ADMIN.name}!`; $('#adminRole').textContent = roleLabel(ADMIN.role);
        if (!IS_SUPER) $$('[data-super]').forEach(el => el.remove());   /* staff admins do not manage other admins */
        const draw = () => {
            const us = data.farmers, ps = data.posts;
            $('#stF').textContent = data.stats.farmers; $('#stP').textContent = data.stats.posts; $('#stQ').textContent = data.stats.questions; $('#stT').textContent = data.stats.tips;
            $('.admin-date').textContent = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
            $('#farmerRows').innerHTML = (st.allF ? us : us.slice(0, 4)).map(u => `<tr><td><div class="table-user">${face('table-avatar', u.name, u.id, u.photo)}<div><strong>${esc(u.name)}</strong><small>${esc(u.email)}</small></div></div></td><td>${esc(u.location || '—')}</td><td>${fdate(u.joined)}</td><td><span class="${u.status === 'active' ? 'status-active' : 'status-offline'}">${u.status === 'active' ? 'Active' : 'Suspended'}</span></td><td><button class="action-btn" data-act="user" data-id="${u.id}">View</button></td></tr>`).join('');
            const list = st.q ? ps.filter(p => p.type === 'question') : ps, shown = st.allP || st.q ? list : list.slice(0, 3);
            $('#postRows').innerHTML = shown.length ? shown.map(p => `<div class="admin-post"><div class="post-icon">${ico(typeIcon[p.type])}</div><div class="post-info"><h3>${esc(p.title)}</h3><p>${esc(p.name)} • ${typeLabel[p.type]}: ${esc(p.body.slice(0, 90))}${p.body.length > 90 ? '…' : ''}</p><small>Posted ${ago(p.time)}</small></div><button class="action-btn" data-act="post" data-id="${p.id}">Review</button></div>`).join('') : '<p class="empty">Nothing to review.</p>';
            if (IS_SUPER) {
            const pend = reqs.filter(r => r.status === 'pending');
            $('#reqBadge').textContent = pend.length; $('#reqBadge').hidden = !pend.length;
            $('#adminReqRows').innerHTML = pend.length ? pend.map(r => `<div class="admin-post"><div class="post-icon">${ico('users')}</div><div class="post-info"><h3>${esc(r.name)} <small>@${esc(r.username)}${r.email ? ' • ' + esc(r.email) : ''}</small></h3><p>${r.by ? 'Added by ' + esc(r.by) : 'Applied from the login page'}${r.reason ? ': ' + esc(r.reason.slice(0, 120)) : ''}</p><small>Requested ${ago(r.time)}</small></div><button class="action-btn" data-act="approve" data-id="${r.id}">Approve</button><button class="action-btn danger" data-act="reject" data-id="${r.id}">Reject</button></div>`).join('') : '<p class="empty">No pending admin requests.</p>';
            $('#adminRows').innerHTML = adms.map(a => `<tr><td><div class="table-user"><div class="table-avatar">${esc(ini(a.name))}</div><div><strong>${esc(a.name)}${a.me ? ' (you)' : ''}</strong><small>@${esc(a.username)}</small></div></div></td><td><span class="role-badge ${a.role}">${roleLabel(a.role)}</span></td><td>${fdate(a.created)}</td><td>${a.me ? '' : `<button class="action-btn" data-act="${a.role === 'super_admin' ? 'makestaff' : 'makesuper'}" data-id="${a.id}">${a.role === 'super_admin' ? 'Make staff' : 'Make super admin'}</button><button class="action-btn danger" data-act="rmadmin" data-id="${a.id}">Remove</button>`}</td></tr>`).join('');
            }
            $('#viewAllF').textContent = st.allF ? 'Show Less' : 'View All'; $('#viewAllP').textContent = st.allP ? 'Show Less' : 'Manage Posts';
        };
        const load = async () => {
            try { data = await api('/api/admin/overview'); } catch (e) { if (e.status === 401) location.href = 'admin.html'; else toast(e.message); return; }
            if (IS_SUPER) {
                try { reqs = (await api('/api/admin/requests')).requests; } catch { reqs = []; }
                try { adms = (await api('/api/admin/admins')).admins; } catch { adms = []; }
            }
            draw();
        };
        const go = id => $(id).scrollIntoView({ behavior: 'smooth' });
        const call = async (fn, msg) => { try { await fn(); await load(); if (msg) toast(msg); } catch (e) { toast(e.message); } };
        const acts = {
            myemail: () => {
                const d = dlg(`<h2>${ico('users')} Recovery email</h2><p>Password reset codes for your admin account are sent here.</p><form class="dlg-form"><label>Email</label><input id="mE" type="email" required maxlength="190" value="${esc(ADMIN.email || '')}"><label>Your current password</label>${pwf('mP', 'current-password')}<div class="dlg-actions"><button type="button" class="read-btn alt" data-close>Cancel</button><button class="read-btn">Save email</button></div></form>`);
                $$('.pw-wrap button', d).forEach(bindPw);
                $('form', d).addEventListener('submit', async e => { e.preventDefault();
                    try { ADMIN.email = (await api('/api/admin/email', { method: 'PUT', body: { email: $('#mE', d).value.trim(), password: $('#mP', d).value } })).email; d.close(); toast('Recovery email saved'); }
                    catch (err) { toast(err.message); } });
            },
            admins: () => go('#secAdmins'),
            addadmin: () => {
                const d = dlg(`<h2>${ico('users')} Add an administrator</h2><p>The new account is created as a request. An administrator must approve it before it can log in.</p><form class="dlg-form"><label>Full name</label><input id="nN" required maxlength="100"><label>Username</label><input id="nU" required minlength="3" maxlength="30" autocomplete="off"><label>Email (for password reset)</label><input id="nE" type="email" required maxlength="190" autocomplete="off"><label>Password</label>${pwf('nP', 'new-password')}<label>Confirm password</label>${pwf('nC', 'new-password')}<label>Note (optional)</label><input id="nR" maxlength="300"><div class="dlg-actions"><button type="button" class="read-btn alt" data-close>Cancel</button><button class="read-btn">Submit for approval</button></div></form>`);
                $$('.pw-wrap button', d).forEach(bindPw);
                $('form', d).addEventListener('submit', async e => { e.preventDefault();
                    if (!/^[A-Za-z0-9_.-]{3,30}$/.test($('#nU', d).value.trim())) return toast('Username: 3-30 letters, numbers, dot, dash or underscore.');
                    if ($('#nP', d).value.length < 8) return toast('Use a password with at least 8 characters.');
                    if ($('#nP', d).value !== $('#nC', d).value) return toast('Passwords do not match.');
                    try { await api('/api/admin/add', { method: 'POST', body: { name: $('#nN', d).value.trim(), username: $('#nU', d).value.trim(), email: $('#nE', d).value.trim(), password: $('#nP', d).value, confirm: $('#nC', d).value, reason: $('#nR', d).value.trim() } }); d.close(); await load(); toast('Waiting for approval'); go('#secAdmins'); }
                    catch (err) { toast(err.message); } });
            },
            approve: id => { const r = reqs.find(x => x.id === Number(id)); if (!r) return;
                const d = dlg(`<h2>Approve ${esc(r.name)}?</h2><p>They will be able to log in with the username <strong>@${esc(r.username)}</strong>. Choose their role:</p><form class="dlg-form"><select id="aRole"><option value="admin">Staff admin: manages farmers, posts and information</option><option value="super_admin">Super admin: can also manage other admins</option></select><div class="dlg-actions"><button type="button" class="read-btn alt" data-close>Cancel</button><button type="button" class="read-btn" id="ok">Approve</button></div></form>`);
                $('#ok', d).onclick = () => { const role = $('#aRole', d).value; d.close(); call(() => api(`/api/admin/requests/${r.id}/approve`, { method: 'POST', body: { role } }), 'Administrator approved'); }; },
            reject: id => { const r = reqs.find(x => x.id === Number(id)); if (r && confirm(`Reject the request from ${r.name}?`)) call(() => api(`/api/admin/requests/${r.id}/reject`, { method: 'POST' }), 'Request rejected'); },
            makesuper: id => { const a = adms.find(x => x.id === Number(id)); if (a && confirm(`Make ${a.name} a super admin? They will be able to manage all administrators.`)) call(() => api(`/api/admin/admins/${a.id}`, { method: 'PATCH', body: { role: 'super_admin' } }), 'Role updated'); },
            makestaff: id => { const a = adms.find(x => x.id === Number(id)); if (a && confirm(`Make ${a.name} a staff admin? They will lose access to admin management.`)) call(() => api(`/api/admin/admins/${a.id}`, { method: 'PATCH', body: { role: 'admin' } }), 'Role updated'); },
            rmadmin: id => { const a = adms.find(x => x.id === Number(id)); if (a && confirm(`Remove ${a.name} as an administrator? They will be logged out and lose access.`)) call(() => api(`/api/admin/admins/${a.id}`, { method: 'DELETE' }), 'Administrator removed'); },
            farmers: () => go('#secFarmers'), posts: () => { st.q = false; draw(); go('#secPosts'); },
            questions: () => { st.q = true; draw(); go('#secPosts'); toast('Showing questions only'); },
            addinfo: () => { const d = dlg(`<h2>${ico('book')} Add farming information</h2><form class="dlg-form"><label>Title</label><input id="iT" required maxlength="120"><label>Short summary</label><input id="iS" required maxlength="300"><label>Details (one tip per line)</label><textarea id="iB" required></textarea><div class="dlg-actions"><button type="button" class="read-btn alt" data-close>Cancel</button><button class="read-btn">Publish</button></div></form>`);
                $('form', d).addEventListener('submit', async e => { e.preventDefault();
                    await call(() => api('/api/admin/info', { method: 'POST', body: { title: $('#iT').value.trim(), summary: $('#iS').value.trim(), points: $('#iB').value.split('\n').map(s => s.trim()).filter(Boolean) } }), 'Published on the Learn page'); d.close(); }); },
            report: async () => {
                let r; try { r = (await api('/api/admin/report')).summary; } catch (e) { return toast(e.message); }
                dlg(`<h2>${ico('chart')} Activity report</h2><ul><li>${pl(r.farmers, 'farmer')} (${r.suspended} suspended)</li><li>${pl(r.posts, 'post')} (${pl(r.questions, 'question')}, ${pl(r.tips, 'tip')}, ${pl(r.experiences, 'experience')}), ${pl(r.comments, 'comment')}</li><li>${pl(r.helpful, 'helpful vote')}</li><li>${pl(r.unanswered, 'question')} with no answers yet</li><li>Most helpful post: ${r.topPost ? esc(r.topPost.title) + ' (' + pl(r.topPost.votes, 'vote') + ')' : 'none yet'}</li></ul><p class="report-note">Download the full report with the farmer list, every post and unanswered questions.</p><div class="export-row"><a class="btn with-icon" href="/api/admin/report.xlsx">${ico('sheet')} Excel (.xlsx)</a><a class="btn with-icon" href="/api/admin/report.pdf">${ico('pdf')} PDF</a></div><div class="dlg-actions"><button class="read-btn alt" data-close>Close</button></div>`); },
            logout: async e => { e.preventDefault(); await api('/api/admin/logout', { method: 'POST' }).catch(() => { }); location.href = 'admin.html'; },
            user: id => { const u = data.farmers.find(x => x.id === Number(id));
                const d = dlg(`<h2>${esc(u.name)}</h2><p>${esc(u.email)}<br>${esc(u.location || 'No location')}<br>Joined ${fdate(u.joined)} • ${u.posts} post(s)</p><div class="dlg-actions"><button class="read-btn alt" data-close>Close</button><button class="read-btn" id="tg">${u.status === 'active' ? 'Suspend' : 'Activate'}</button><button class="read-btn danger" id="rm">Remove</button></div>`);
                $('#tg', d).onclick = () => { d.close(); call(() => api(`/api/admin/farmers/${u.id}`, { method: 'PATCH', body: { status: u.status === 'active' ? 'suspended' : 'active' } })); };
                $('#rm', d).onclick = () => { if (confirm('Remove this farmer and their posts?')) { d.close(); call(() => api(`/api/admin/farmers/${u.id}`, { method: 'DELETE' })); } }; },
            post: id => { const p = data.posts.find(x => x.id === Number(id));
                const d = dlg(`<h2>${esc(p.title)}</h2><small>${esc(p.name)} • ${typeLabel[p.type]} • ${ago(p.time)}</small><p>${esc(p.body)}</p><p><small>${p.helpful} helpful • ${p.comments.length} comment(s)</small></p><div class="dlg-actions"><button class="read-btn alt" data-close>Keep</button><button class="read-btn danger" id="dp">Delete post</button></div>`);
                $('#dp', d).onclick = () => { d.close(); call(() => api(`/api/admin/posts/${p.id}`, { method: 'DELETE' }), 'Post deleted'); }; }
        };
        document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b || !acts[b.dataset.act]) return; if (b.dataset.act !== 'logout') e.preventDefault(); acts[b.dataset.act](b.dataset.act === 'logout' ? e : b.dataset.id); });
        $('#viewAllF').onclick = () => { st.allF = !st.allF; draw(); };
        $('#viewAllP').onclick = () => { st.allP = !st.allP; st.q = false; draw(); };
        await load();
        if (!ADMIN.email) toast('Add a recovery email so you can reset your password.');
    }
}
})();
