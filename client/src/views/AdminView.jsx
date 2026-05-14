/**
 * AdminView.jsx — Super-admin panel.
 *
 * Accessible at /?view=admin
 * Protected by the ADMIN_PIN printed in the server startup banner.
 *
 * Features:
 *  - List all active matches across all games
 *  - Delete any match
 *  - Link to each match's lobby
 */

import React, { useState } from 'react';

export default function AdminView() {
    const [pin, setPin] = useState('');
    const [authed, setAuthed] = useState(false);
    const [matches, setMatches] = useState([]);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    async function handleLogin() {
        setLoading(true);
        setError('');
        const res = await fetch('/admin/matches', {
            headers: { 'X-Admin-Pin': pin },
        });
        setLoading(false);
        if (!res.ok) {
            setError('Wrong PIN.');
            return;
        }
        const data = await res.json();
        setMatches(data.matches || []);
        setAuthed(true);
    }

    async function handleDelete(gameName, matchID) {
        if (!window.confirm(`Delete match ${matchID}? This cannot be undone.`)) return;
        const res = await fetch(`/admin/matches/${gameName}/${matchID}`, {
            method: 'DELETE',
            headers: { 'X-Admin-Pin': pin },
        });
        if (res.ok) {
            setMatches(m => m.filter(x => x.matchID !== matchID));
        } else {
            alert('Delete failed.');
        }
    }

    async function handleRefresh() {
        const res = await fetch('/admin/matches', {
            headers: { 'X-Admin-Pin': pin },
        });
        if (res.ok) {
            const data = await res.json();
            setMatches(data.matches || []);
        }
    }

    if (!authed) {
        return (
            <div style={s.page}>
                <h1 style={s.title}>🛡 Admin Panel</h1>
                <p style={s.sub}>Enter the admin PIN shown in the server startup output.</p>
                <input
                    type="password"
                    style={s.input}
                    placeholder="Admin PIN"
                    value={pin}
                    onChange={e => setPin(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleLogin()}
                    autoFocus
                />
                {error && <p style={s.err}>{error}</p>}
                <button style={s.btn} onClick={handleLogin} disabled={loading}>
                    {loading ? 'Checking…' : 'Enter'}
                </button>
                <a href="/" style={s.link}>← Back to games</a>
            </div>
        );
    }

    return (
        <div style={s.page}>
            <div style={s.header}>
                <h1 style={s.title}>🛡 Admin Panel</h1>
                <div style={s.headerActions}>
                    <button style={s.btnSm} onClick={handleRefresh}>↻ Refresh</button>
                    <a href="/" style={s.link}>← Games</a>
                </div>
            </div>

            {matches.length === 0 ? (
                <p style={s.empty}>No active matches. Create one from the games page.</p>
            ) : (
                <table style={s.table}>
                    <thead>
                        <tr>
                            <th style={s.th}>Match ID</th>
                            <th style={s.th}>Game</th>
                            <th style={s.th}>Players</th>
                            <th style={s.th}>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {matches.map(m => (
                            <tr key={m.matchID} style={s.tr}>
                                <td style={s.td}>
                                    <code style={s.code}>{m.matchID}</code>
                                </td>
                                <td style={s.td}>{m.gameName}</td>
                                <td style={s.td}>
                                    {m.players.map(p => (
                                        <span key={p.id} style={p.name ? s.player : s.empty_seat}>
                                            {p.name || `[seat ${p.id}]`}{' '}
                                        </span>
                                    ))}
                                </td>
                                <td style={s.td}>
                                    <a
                                        href={`/?view=lobby&matchID=${m.matchID}&game=${m.gameName}`}
                                        style={s.actionLink}
                                    >
                                        Lobby
                                    </a>
                                    <button
                                        style={s.deleteBtn}
                                        onClick={() => handleDelete(m.gameName, m.matchID)}
                                    >
                                        🗑 Delete
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
        </div>
    );
}

const s = {
    page: {
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '2rem 1rem',
        gap: '1.25rem',
        background: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)',
    },
    header: {
        display: 'flex',
        alignItems: 'center',
        gap: '1.5rem',
        width: '100%',
        maxWidth: '900px',
        justifyContent: 'space-between',
    },
    headerActions: { display: 'flex', gap: '0.75rem', alignItems: 'center' },
    title: { fontSize: '1.8rem', color: '#e2b96f', margin: 0 },
    sub: { color: '#8899aa', fontSize: '0.95rem' },
    input: {
        padding: '0.7rem 1.1rem',
        borderRadius: '0.5rem',
        border: '1px solid #334',
        background: '#1a1a2e',
        color: '#eee',
        fontSize: '1rem',
        width: '260px',
    },
    err: { color: '#e74c3c', margin: 0 },
    btn: {
        padding: '0.7rem 1.8rem',
        borderRadius: '0.5rem',
        border: 'none',
        background: '#e2b96f',
        color: '#1a1a2e',
        fontWeight: 700,
        fontSize: '1rem',
        cursor: 'pointer',
    },
    btnSm: {
        padding: '0.4rem 0.9rem',
        borderRadius: '0.4rem',
        border: '1px solid #445',
        background: 'transparent',
        color: '#aab',
        fontSize: '0.85rem',
        cursor: 'pointer',
    },
    link: { color: '#8899aa', fontSize: '0.9rem', textDecoration: 'none' },
    empty: { color: '#556', marginTop: '2rem' },
    table: {
        width: '100%',
        maxWidth: '900px',
        borderCollapse: 'collapse',
        background: 'rgba(255,255,255,0.04)',
        borderRadius: '0.75rem',
        overflow: 'hidden',
    },
    th: {
        padding: '0.75rem 1rem',
        color: '#778',
        fontWeight: 600,
        fontSize: '0.8rem',
        textTransform: 'uppercase',
        letterSpacing: '0.05em',
        textAlign: 'left',
        borderBottom: '1px solid rgba(255,255,255,0.06)',
    },
    tr: { borderBottom: '1px solid rgba(255,255,255,0.04)' },
    td: { padding: '0.75rem 1rem', color: '#ccc', fontSize: '0.9rem', verticalAlign: 'middle' },
    code: { fontFamily: 'monospace', color: '#e2b96f', fontSize: '0.85rem' },
    player: { color: '#e2b96f', marginRight: '0.3rem' },
    empty_seat: { color: '#445', marginRight: '0.3rem', fontSize: '0.8rem' },
    actionLink: {
        color: '#7ec8e3',
        textDecoration: 'none',
        marginRight: '0.75rem',
        fontSize: '0.85rem',
    },
    deleteBtn: {
        padding: '0.2rem 0.6rem',
        borderRadius: '0.3rem',
        border: '1px solid #c0392b',
        background: 'transparent',
        color: '#e74c3c',
        fontSize: '0.8rem',
        cursor: 'pointer',
    },
};
