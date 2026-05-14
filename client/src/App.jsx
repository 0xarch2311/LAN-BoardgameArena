/**
 * App.jsx — Top-level router.
 *
 * LEARNING NOTE — URL Parameter Routing:
 * Rather than a full router library (React Router), we read URL search params
 * directly. This keeps the bundle small and makes the URL the single source
 * of truth for which view to show.
 *
 * URL shapes:
 *   /                                          → GameSelectView  (landing)
 *   /?view=lobby&matchID=XXXX                  → LobbyView       (host waiting room)
 *   /?role=board&matchID=XXXX&playerID=board   → BoardView       (tablet display)
 *   /?role=player&matchID=XXXX&playerID=0      → PlayerView      (phone)
 *
 * The `role` param is set by the QR code the host generates. Players scan it
 * and land directly on PlayerView pre-configured for the right match.
 */

import React, { useEffect, useState } from 'react';
import GameSelectView from './views/GameSelectView.jsx';
import LobbyView from './views/LobbyView.jsx';
import BoardView from './views/BoardView.jsx';
import PlayerView from './views/PlayerView.jsx';
import AdminView from './views/AdminView.jsx';

export default function App() {
    const params = new URLSearchParams(window.location.search);
    const role = params.get('role');
    const view = params.get('view');
    const matchID = params.get('matchID');
    const playerID = params.get('playerID');
    const gameName = params.get('game') || 'poker';

    // Board display on the tablet (spectator — no playerID means read-only)
    if (role === 'board' && matchID) {
        return <BoardView matchID={matchID} gameName={gameName} />;
    }

    // Player view on a phone
    if (role === 'player' && matchID && playerID) {
        return <PlayerView matchID={matchID} playerID={playerID} gameName={gameName} />;
    }

    // Phone scanned the QR but has no seat yet — show seat picker
    if (role === 'player' && matchID && !playerID) {
        return <JoinView matchID={matchID} gameName={gameName} />;
    }

    // Super-admin panel
    if (view === 'admin') {
        return <AdminView />;
    }

    // Host waiting room (after creating a match)
    if (view === 'lobby' && matchID) {
        return <LobbyView matchID={matchID} gameName={gameName} />;
    }

    // Default: game selection landing page
    return <GameSelectView />;
}

// ---------------------------------------------------------------------------
// Inline seat-picker shown when a phone scans the QR (no playerID yet)
// ---------------------------------------------------------------------------
function JoinView({ matchID, gameName }) {
    const [players, setPlayers] = useState([]);
    const [name, setName] = useState('');
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        fetch(`/games/${gameName}/${matchID}`)
            .then(r => r.json())
            .then(m => setPlayers(m.players || []))
            .catch(() => { });
    }, [matchID, gameName]);

    async function handleJoin() {
        if (!name.trim()) return;
        const seat = players.find(p => !p.name);
        if (!seat) return alert('No seats available right now.');
        setLoading(true);
        const res = await fetch(`/games/${gameName}/${matchID}/join`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerID: seat.id, playerName: name.trim() }),
        });
        if (!res.ok) { setLoading(false); return alert('Could not join. Try again.'); }
        const { playerCredentials } = await res.json();
        localStorage.setItem(`creds_${matchID}_${seat.id}`, playerCredentials);
        window.location.href = `/?role=player&matchID=${matchID}&playerID=${seat.id}&game=${gameName}`;
    }

    const taken = players.filter(p => p.name).length;
    const total = players.length;

    return (
        <div style={joinStyles.page}>
            <h1 style={joinStyles.title}>Join Game</h1>
            <p style={joinStyles.sub}>{gameName.toUpperCase()} · Match <strong style={{ color: '#e2b96f' }}>{matchID}</strong></p>
            <p style={joinStyles.seats}>{taken}/{total} seats taken</p>
            <input
                style={joinStyles.input}
                placeholder="Enter your name"
                value={name}
                onChange={e => setName(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleJoin()}
                autoFocus
            />
            <button style={joinStyles.btn} onClick={handleJoin} disabled={loading || !name.trim()}>
                {loading ? 'Joining…' : '🃏 Join Game'}
            </button>
        </div>
    );
}

const joinStyles = {
    page: {
        minHeight: '100vh', display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', gap: '1rem',
        background: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)',
        padding: '2rem',
    },
    title: { fontSize: '2rem', color: '#e2b96f', margin: 0 },
    sub: { color: '#8899aa', margin: 0 },
    seats: { color: '#aab', fontSize: '0.9rem' },
    input: {
        padding: '0.8rem 1.2rem', borderRadius: '0.5rem', border: '1px solid #334',
        background: '#1a1a2e', color: '#eee', fontSize: '1.1rem', width: '260px',
    },
    btn: {
        padding: '0.8rem 2rem', borderRadius: '0.5rem', border: 'none',
        background: '#e2b96f', color: '#1a1a2e', fontWeight: 700,
        fontSize: '1.1rem', cursor: 'pointer',
    },
};
