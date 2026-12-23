window.addEventListener('DOMContentLoaded', () => {
    const root = document.getElementById('group-members-root');
    if (!root || !window.GROUP_MEMBERS) return;
    const esc = window.Site.escapeHtml;

    const LEVELS = [
        { key: 'phd',      label: 'PhD students',      one: 'PhD student' },
        { key: 'master',   label: 'Master students',   one: 'Master student' },
        { key: 'bachelor', label: 'Bachelor students', one: 'Bachelor student' },
        { key: 'visitor',  label: 'Visitors',          one: 'visitor' },
    ];

    function nameLink(m) {
        return m.url ? window.Site.externalLink(m.url, esc(m.name)) : esc(m.name);
    }

    function memberCard(m) {
        const nameHtml = nameLink(m);
        const photoHtml = m.photo
            ? `<img class="member-photo" src="${esc(m.photo)}" alt="" width="96" height="96" loading="lazy">`
            : `<div class="member-photo-placeholder"><i class="fas fa-user"></i></div>`;
        const emailHtml = m.email
            ? `<span class="member-email"><i class="fas fa-envelope fa-xs" style="margin-right:4px;opacity:.6;"></i>${esc(m.email.replace('@', '[at]'))}</span>`
            : '';
        return `
        <div class="member-card">
            ${photoHtml}
            <div class="member-info">
                <span class="member-name">${nameHtml}</span>
                ${emailHtml}
            </div>
        </div>`;
    }

    // Levels without current members are left out.
    function section(label, members) {
        if (members.length === 0) return '';
        return `<h3>${label}</h3>
            <div class="member-cards">
                ${members.map(memberCard).join('\n')}
            </div>`;
    }

    const active = window.GROUP_MEMBERS.filter(m => m.status === 'active');
    const former = window.GROUP_MEMBERS.filter(m => m.status === 'former');

    let html = LEVELS.map(lvl => section(lvl.label, active.filter(m => m.level === lvl.key))).join('');

    // Former members: names and what they were here for, no cards
    if (former.length > 0) {
        const items = former.map(m => {
            const level = LEVELS.find(lvl => lvl.key === m.level);
            const details = [level && level.one, m.email].filter(Boolean).map(esc).join(', ');
            return `<li>${nameLink(m)}${details ? ` <span>(${details})</span>` : ''}</li>`;
        }).join('\n');
        html += `<h3>Former members</h3>
            <ul class="former-members">${items}</ul>`;
    }

    root.innerHTML = html;
});
