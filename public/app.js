let records = [];
let selectedMonthLabel = null;
let selectedRecordId = null;

const formatYen = (val) => `¥${val.toLocaleString('ja-JP')}`;
const parseJST = (isoString) => {
    const d = new Date(isoString);
    return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
};

// ホーム画面表示時のための「現在の対象月」計算ロジック（JST）
function getCurrentTargetMonth() {
    const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Tokyo', year: 'numeric', month: 'numeric', day: 'numeric'
    });
    const parts = formatter.formatToParts(new Date());
    const p = {};
    parts.forEach(({ type, value }) => p[type] = value);
    let y = parseInt(p.year, 10);
    let m = parseInt(p.month, 10);
    let d = parseInt(p.day, 10);

    if (d >= 20) {
        m += 1;
        if (m > 12) { m = 1; y += 1; }
    }
    return `${y}年${m}月分`;
}

async function loadRecords() {
    try {
        const res = await fetch('/api/records');
        records = await res.json();

        // 常に最新データを反映するように各画面を再描画
        renderHome();
        if (selectedMonthLabel) renderMonthDetail(selectedMonthLabel);
        if (selectedRecordId) renderRecordDetail(selectedRecordId);
    } catch (e) {
        console.error("Failed to load records", e);
    }
}

function renderHome() {
    const currentMonth = getCurrentTargetMonth();
    document.getElementById('home-month-label').innerText = currentMonth;

    // 今月分のレコードを抽出
    const monthRecords = records.filter(r => r.targetMonthLabel === currentMonth);
    const sum = monthRecords.reduce((acc, curr) => acc + curr.amount, 0);
    document.getElementById('home-total').innerText = formatYen(sum);

    // 全体の最近の投稿から最大3件表示
    const recent = records.slice(0, 3);
    const ul = document.getElementById('home-recent-ul');
    ul.innerHTML = '';

    if (recent.length === 0) {
        ul.innerHTML = '<li style="justify-content: center; color: var(--text-muted); font-size: 14px;">記録がありません</li>';
    } else {
        recent.forEach(r => {
            const li = document.createElement('li');
            li.onclick = () => {
                selectedMonthLabel = r.targetMonthLabel;
                openRecordDetail(r.id);
            };
            li.innerHTML = `
                <div class="left">
                    <div class="date">${parseJST(r.createdAt)}</div>
                </div>
                <div class="right">
                    ${r.photoUrl ? '<span class="icon">📷</span>' : ''}
                    ${formatYen(r.amount)}
                </div>
            `;
            ul.appendChild(li);
        });
    }
}

function renderMonthList() {
    const map = {};
    records.forEach(r => {
        if (!map[r.targetMonthLabel]) {
            map[r.targetMonthLabel] = {
                total: 0,
                start: r.targetMonthStart,
                end: r.targetMonthEnd,
                sortKey: r.targetMonthStart.replace(/-/g, '')
            };
        }
        map[r.targetMonthLabel].total += r.amount;
    });

    const arr = Object.keys(map).map(label => ({ label, ...map[label] }));
    arr.sort((a, b) => b.sortKey.localeCompare(a.sortKey)); // 新しい月順

    const ul = document.getElementById('month-list-ul');
    ul.innerHTML = '';

    if (arr.length === 0) {
        ul.innerHTML = '<li style="justify-content: center; color: var(--text-muted); font-size: 14px;">記録がありません</li>';
        return;
    }

    arr.forEach(m => {
        // "2026-03-20" -> "3/20"
        const startParts = m.start.split('-');
        const endParts = m.end.split('-');
        const sx = `${parseInt(startParts[1])}/${parseInt(startParts[2])}`;
        const ex = `${parseInt(endParts[1])}/${parseInt(endParts[2])}`;

        const li = document.createElement('li');
        li.onclick = () => renderMonthDetail(m.label);
        li.innerHTML = `
            <div class="top-row">
                <span>${m.label}</span>
                <span>${formatYen(m.total)}</span>
            </div>
            <div class="bottom-row">
                （${sx}〜${ex}）
            </div>
        `;
        ul.appendChild(li);
    });
}

function renderMonthDetail(label) {
    selectedMonthLabel = label;
    document.getElementById('detail-month-title').innerText = label;

    const monthRecords = records.filter(r => r.targetMonthLabel === label);
    const sum = monthRecords.reduce((acc, curr) => acc + curr.amount, 0);
    document.getElementById('detail-month-total').innerText = formatYen(sum);

    const ul = document.getElementById('detail-record-ul');
    ul.innerHTML = '';

    if (monthRecords.length === 0) {
        ul.innerHTML = '<li style="justify-content: center; color: var(--text-muted); font-size: 14px;">記録がありません</li>';
    } else {
        monthRecords.forEach(r => {
            const li = document.createElement('li');
            li.onclick = () => openRecordDetail(r.id);
            li.innerHTML = `
                <div class="left">
                    <div class="date">${parseJST(r.createdAt)}</div>
                </div>
                <div class="right">
                    ${r.photoUrl ? '<span class="icon">📷</span>' : ''}
                    ${formatYen(r.amount)}
                </div>
            `;
            ul.appendChild(li);
        });
    }

    showScreen('month-detail');
}

function openRecordDetail(id) {
    selectedRecordId = id;
    renderRecordDetail(id);
    showScreen('record-detail');
}

function renderRecordDetail(id) {
    const r = records.find(x => x.id === id);
    if (!r) return;
    document.getElementById('rd-date').innerText = parseJST(r.createdAt);
    document.getElementById('rd-amount').innerText = formatYen(r.amount);

    const photoContainer = document.getElementById('rd-photo-container');
    if (r.photoUrl) {
        photoContainer.style.display = 'flex';
        photoContainer.innerHTML = `<img src="${r.photoUrl}" alt="写真">`;
    } else {
        photoContainer.style.display = 'none';
        photoContainer.innerHTML = '';
    }
}

function backFromRecordDetail() {
    if (selectedMonthLabel) {
        showScreen('month-detail');
    } else {
        showScreen('home'); // フォールバック
    }
}

function showScreen(id) {
    if (id === 'month-list') renderMonthList();
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(`screen-${id}`).classList.add('active');
    window.scrollTo(0, 0);
}

document.getElementById('btn-show-add').onclick = () => {
    document.getElementById('add-amount').value = '';
    document.getElementById('add-photo').value = '';
    showScreen('add');
};

document.getElementById('btn-show-month-list').onclick = () => {
    showScreen('month-list');
};

document.getElementById('btn-show-edit').onclick = () => {
    const r = records.find(x => x.id === selectedRecordId);
    if (!r) return;
    document.getElementById('edit-amount').value = r.amount;
    document.getElementById('edit-photo').value = '';
    showScreen('edit');
};

// ----------------- Data Mutations ----------------- //

async function submitAdd(e) {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.innerText = '保存中...';

    try {
        const formData = new FormData();
        formData.append('amount', document.getElementById('add-amount').value);
        const photoFile = document.getElementById('add-photo').files[0];
        if (photoFile) formData.append('photo', photoFile);

        await fetch('/api/records', { method: 'POST', body: formData });
        await loadRecords();
        showScreen('home');
    } catch (err) {
        alert("保存に失敗しました。");
    } finally {
        btn.disabled = false;
        btn.innerText = '保存';
    }
}

async function submitEdit(e) {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.innerText = '保存中...';

    try {
        const formData = new FormData();
        formData.append('amount', document.getElementById('edit-amount').value);
        const photoFile = document.getElementById('edit-photo').files[0];
        if (photoFile) formData.append('photo', photoFile);

        await fetch(`/api/records/${selectedRecordId}`, { method: 'PUT', body: formData });
        await loadRecords();
        showScreen('record-detail');
    } catch (err) {
        alert("修正に失敗しました。");
    } finally {
        btn.disabled = false;
        btn.innerText = '保存';
    }
}

function showDeleteConfirm() {
    document.getElementById('screen-delete-confirm').style.display = 'flex';
}

function hideDeleteConfirm() {
    document.getElementById('screen-delete-confirm').style.display = 'none';
}

async function executeDelete() {
    hideDeleteConfirm();
    try {
        await fetch(`/api/records/${selectedRecordId}`, { method: 'DELETE' });
        selectedRecordId = null;
        await loadRecords();
        backFromRecordDetail();
    } catch (e) {
        alert("削除に失敗しました。");
    }
}

// App Initialization
window.onload = loadRecords;
