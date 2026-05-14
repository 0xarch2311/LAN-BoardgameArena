/**
 * LobbyView.jsx — The host's waiting room.
 *
 * The host sees:
 *   1. The match code (players can type it manually)
 *   2. A QR code linking directly to the PlayerView URL
 *   3. A live list of players who have joined
 *   4. A "Start Game" button (enabled when enough players have joined)
 *
 * LEARNING NOTE — Polling vs WebSocket for lobby updates:
 * boardgame.io's lobby system exposes REST endpoints, not WebSockets, for
 * match/player metadata. So we poll GET /games/{game}/{matchID} every 2 seconds
 * to see who has joined. This is acceptable here because:
 *   - Lobby updates are infrequent and low-stakes
 *   - The overhead of polling every 2s for <10 players is negligible
 *   - Once the game starts, we switch to WebSocket-based real-time state
 */

import React, { useEffect, useState, useCallback } from 'react';
import QRCodeDisplay from '../components/QRCodeDisplay.jsx';

export default function LobbyView({ matchID, gameName }) {
    const [players, setPlayers] = useState([]);
    const [hostInfo, setHostInfo] = useState(null);
    const [playerName, setPlayerName] = useState('');
    const [joined, setJoined] = useState(false);
    const [mySeat, setMySeat] = useState(null);
    const [numPlayers, setNumPlayers] = useState(null);

    // Admin: token is set if the current browser created this match
    const adminToken = localStorage.getItem(`admin_${matchID}`);
    const isAdmin = !!adminToken;

    // Fetch the PC's LAN IP from the server, but keep the current port
    // so the QR URL works in both dev (Vite port) and production (8000).
    useEffect(() => {
        fetch('/hostinfo')
            .then(r => r.json())
            .then(info => {
                const port = window.location.port || (window.location.protocol === 'https:' ? '443' : '80');
                setHostInfo({ origin: `${window.location.protocol}//${info.ip}:${port}` });
            })
            .catch(() => {
                setHostInfo({ origin: window.location.origin });
            });
    }, []);

    // Poll the match state every 2 seconds to refresh player list
    const refreshMatch = useCallback(() => {
        fetch(`/games/${gameName}/${matchID}`)
            .then(r => r.json())
            .then(match => {
                setPlayers(match.players || []);
                setNumPlayers(match.setupData?.numPlayers || match.players?.length || 0);
            })
            .catch(() => { });
    }, [gameName, matchID]);

    useEffect(() => {
        refreshMatch();
        const interval = setInterval(refreshMatch, 2000);
        return () => clearInterval(interval);
    }, [refreshMatch]);

    // Join the match as the host (taking an available seat)
    async function handleJoin() {
        if (!playerName.trim()) return;
        const availableSeat = players.find(p => !p.name);
        if (!availableSeat) return alert('No seats available.');
        const seatId = availableSeat.id;

        const res = await fetch(`/games/${gameName}/${matchID}/join`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerID: seatId, playerName: playerName.trim() }),
        });
        if (!res.ok) return alert('Could not join match.');
        const { playerCredentials } = await res.json();
        localStorage.setItem(`creds_${matchID}_${seatId}`, playerCredentials);
        setMySeat(seatId);
        setJoined(true);
    }

    // Board display joins as a spectator (no seat needed)
    function handleLaunchBoard() {
        const boardUrl = `/?role=board&matchID=${matchID}&game=${gameName}`;
        window.open(boardUrl, '_blank');
    }

    // Navigate yourself to the player view
    function handlePlayAsPlayer() {
        window.location.href = `/?role=player&matchID=${matchID}&playerID=${mySeat}&game=${gameName}`;
    }

    // ADMIN: kick a player off their seat
    async function handleKick(playerID) {
        if (!window.confirm(`Remove player from seat ${playerID}?`)) return;
        const res = await fetch(`/admin/matches/${gameName}/${matchID}/kick/${playerID}`, {
            method: 'POST',
            headers: { 'X-Admin-Token': adminToken },
        });
        if (res.ok) refreshMatch();
        else alert('Kick failed.');
    }

    // ADMIN: delete (wipe) this match and go back to game select
    async function handleDeleteRoom() {
        if (!window.confirm('Delete this room? All players will be disconnected.')) return;
        const res = await fetch(`/admin/matches/${gameName}/${matchID}`, {
            method: 'DELETE',
            headers: { 'X-Admin-Token': adminToken },
        });
        if (res.ok) {
            localStorage.removeItem(`admin_${matchID}`);
            window.location.href = '/';
        } else {
            alert('Delete failed.');
        }
    }

    const joinedPlayers = players.filter(p => p.name);
    // QR URL uses current origin — works in both dev (Vite port) and prod (8000)
    const playerUrl = hostInfo
        ? `${hostInfo.origin}/?role=player&matchID=${matchID}&game=${gameName}`
        : null;

    return (
        <div style={styles.container}>
            <h1 style={styles.title}>🎲 Game Lobby</h1>
            <p style={styles.subtitle}>{gameName.toUpperCase()} — Match <strong>{matchID}</strong></p>

            {/* QR code for players to scan */}
            {playerUrl && (
                <div style={styles.qrSection}>
                    <p style={styles.qrLabel}>Players: scan to join</p>
                    <QRCodeDisplay url={playerUrl} size={200} />
                    <p style={styles.qrUrl}>{playerUrl}</p>
                </div>
            )}

            {/* Player seat list */}
            <div style={styles.playerList}>
                <h3 style={styles.sectionTitle}>
                    Players ({joinedPlayers.length}/{numPlayers})
                    {isAdmin && <span style={styles.adminBadge}>👑 Admin</span>}
                </h3>
                {players.map(p => (
                    <div key={p.id} style={styles.playerItem}>
                        <span style={styles.seatNum}>Seat {p.id}</span>
                        <span style={p.name ? styles.playerName : styles.emptySeat}>
                            {p.name || 'Waiting...'}
                        </span>
                        {isAdmin && p.name && String(p.id) !== String(mySeat) && (
                            <button
                                style={styles.kickBtn}
                                onClick={() => handleKick(p.id)}
                                title="Remove player from seat"
                            >
                                🦵 Kick
                            </button>
                        )}
                    </div>
                ))}
            </div>

            {/* Host join section */}
            {!joined ? (
                <div style={styles.joinSection}>
                    <p style={styles.sectionTitle}>Join as host player:</p>
                    <input
                        style={styles.input}
                        placeholder="Your name"
                        value={playerName}
                        onChange={e => setPlayerName(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && handleJoin()}
                    />
                    <button style={styles.btnPrimary} onClick={handleJoin}>Join a Seat</button>
                </div>
            ) : (
                <div style={styles.actionSection}>
                    <button style={styles.btnSecondary} onClick={handleLaunchBoard}>
                        📺 Open Board Display (new tab)
                    </button>
                    <button style={styles.btnPrimary} onClick={handlePlayAsPlayer}>
                        🃏 Play (Seat {mySeat})
                    </button>
                    {isAdmin && (
                        <button style={styles.btnDanger} onClick={handleDeleteRoom}>
                            🗑️ Delete Room
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}

const styles = {
    container: {
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '2rem 1rem',
        gap: '1.5rem',
        background: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)',
    },
    title: { fontSize: '2rem', color: '#e2b96f', fontWeight: 800 },
    subtitle: { color: '#8899aa' },
    qrSection: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' },
    qrLabel: { color: '#ccc', fontSize: '0.9rem' },
    qrUrl: { color: '#556', fontSize: '0.7rem', wordBreak: 'break-all', maxWidth: '280px', textAlign: 'center' },
    playerList: { background: 'rgba(255,255,255,0.05)', borderRadius: '0.75rem', padding: '1rem 1.5rem', width: '100%', maxWidth: '400px' },
    sectionTitle: { color: '#aab', marginBottom: '0.75rem', fontSize: '0.9rem', textTransform: 'uppercase', letterSpacing: '0.05em' },
    playerItem: { display: 'flex', gap: '1rem', padding: '0.4rem 0', borderBottom: '1px solid rgba(255,255,255,0.05)' },
    seatNum: { color: '#556', width: '50px', fontSize: '0.85rem' },
    playerName: { color: '#e2b96f', fontWeight: 600, flex: 1 },
    adminBadge: { color: '#e2b96f', fontSize: '0.75rem', marginLeft: '0.75rem', opacity: 0.8 },
    kickBtn: {
        marginLeft: 'auto',
        padding: '0.15rem 0.5rem',
        borderRadius: '0.3rem',
        border: '1px solid #c0392b',
        background: 'transparent',
        color: '#e74c3c',
        fontSize: '0.75rem',
        cursor: 'pointer',
    },
    btnDanger: {
        padding: '0.7rem 1.5rem',
        borderRadius: '0.5rem',
        border: '1px solid #c0392b',
        background: 'transparent',
        color: '#e74c3c',
        fontSize: '1rem',
        cursor: 'pointer',
    },
    emptySeat: { color: '#445', fontStyle: 'italic', fontSize: '0.85rem' },
    joinSection: { display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' },
    actionSection: { display: 'flex', gap: '1rem', flexWrap: 'wrap', justifyContent: 'center' },
    input: {
        padding: '0.6rem 1rem',
        borderRadius: '0.5rem',
        border: '1px solid #334',
        background: '#1a1a2e',
        color: '#eee',
        fontSize: '1rem',
    },
    btnPrimary: {
        padding: '0.7rem 1.5rem',
        borderRadius: '0.5rem',
        border: 'none',
        background: '#e2b96f',
        color: '#1a1a2e',
        fontWeight: 700,
        fontSize: '1rem',
        cursor: 'pointer',
    },
    btnSecondary: {
        padding: '0.7rem 1.5rem',
        borderRadius: '0.5rem',
        border: '1px solid #556',
        background: 'transparent',
        color: '#ccc',
        fontSize: '1rem',
        cursor: 'pointer',
    },
};
