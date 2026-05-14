/**
 * GameSelectView.jsx — The landing page: a grid of available games.
 *
 * LEARNING NOTE — REST vs WebSocket:
 * We use a plain `fetch()` (HTTP GET) here instead of Socket.io to get the
 * game list. Why? Because:
 *   - The list of available games doesn't change in real time
 *   - We only need it once, at page load
 *   - REST (request/response) is simpler and more appropriate for
 *     infrequent, stateless queries
 *
 * WebSockets are reserved for data that changes constantly and needs to be
 * pushed to clients without them asking — i.e. live game state during a match.
 *
 * boardgame.io exposes a REST endpoint GET /games that returns the names of
 * all registered games. We use that here.
 */

import React, { useEffect, useState } from 'react';
import GameCard from '../components/GameCard.jsx';

// Static metadata for each game keyed by boardgame.io game name.
// When you add a new game, add an entry here.
const GAME_METADATA = {
    poker: {
        title: 'Poker',
        description: 'Texas Hold\'em — 2–10 players. Bet, bluff, and outplay your opponents.',
        minPlayers: 2,
        maxPlayers: 10,
        emoji: '🃏',
        color: '#16213e',
    },
    // Future games go here:
    // 'coup': { title: 'Coup', description: '...', ... },
};

export default function GameSelectView() {
    const [games, setGames] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [creating, setCreating] = useState(null); // gameName being created
    const [numPlayers, setNumPlayers] = useState(4);
    const [selectedGame, setSelectedGame] = useState(null);

    // Fetch registered games from the boardgame.io REST API
    useEffect(() => {
        fetch('/games')
            .then(res => {
                if (!res.ok) throw new Error(`Server returned ${res.status}`);
                return res.json();
            })
            .then(data => {
                // /games returns an array of game name strings
                setGames(data);
                setLoading(false);
            })
            .catch(err => {
                setError('Could not reach game server. Is it running?');
                setLoading(false);
            });
    }, []);

    /**
     * Create a match via the boardgame.io REST API.
     *
     * LEARNING NOTE — boardgame.io Lobby REST API:
     * POST /games/{gameName}/create  → creates a new match, returns { matchID }
     * GET  /games/{gameName}/{matchID} → returns match metadata
     * POST /games/{gameName}/{matchID}/join → assigns a player seat, returns { playerCredentials }
     *
     * After creating a match, we navigate to the LobbyView where the host waits
     * for players and shows the QR code.
     */
    async function handleCreateMatch(gameName) {
        setCreating(gameName);
        try {
            const res = await fetch(`/games/${gameName}/create`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ numPlayers }),
            });
            if (!res.ok) throw new Error(`Failed to create match: ${res.status}`);
            const { matchID } = await res.json();

            // Claim admin rights for this match immediately after creation.
            // The returned token is stored in localStorage and used in the Lobby
            // to show kick/delete controls.
            try {
                const adminRes = await fetch('/admin/claim', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ matchID, gameName }),
                });
                if (adminRes.ok) {
                    const { adminToken } = await adminRes.json();
                    localStorage.setItem(`admin_${matchID}`, adminToken);
                }
            } catch (_) { /* admin claim is best-effort */ }

            // Navigate to the lobby view for this match
            window.location.href = `/?view=lobby&matchID=${matchID}&game=${gameName}`;
        } catch (err) {
            alert(`Error creating match: ${err.message}`);
            setCreating(null);
        }
    }

    if (loading) {
        return (
            <div style={styles.container}>
                <div style={styles.spinner}>Connecting to server...</div>
            </div>
        );
    }

    if (error) {
        return (
            <div style={styles.container}>
                <div style={styles.error}>{error}</div>
            </div>
        );
    }

    return (
        <div style={styles.container}>
            <header style={styles.header}>
                <h1 style={styles.title}>🎲 Board Game Arena</h1>
                <p style={styles.subtitle}>LAN Edition — same room, no internet required</p>
            </header>

            {selectedGame ? (
                // Game configuration panel
                <div style={styles.configPanel}>
                    <h2 style={styles.configTitle}>
                        {GAME_METADATA[selectedGame]?.emoji} {GAME_METADATA[selectedGame]?.title || selectedGame}
                    </h2>
                    <label style={styles.label}>
                        Number of players:
                        <input
                            type="number"
                            min={GAME_METADATA[selectedGame]?.minPlayers || 2}
                            max={GAME_METADATA[selectedGame]?.maxPlayers || 10}
                            value={numPlayers}
                            onChange={e => setNumPlayers(Number(e.target.value))}
                            style={styles.input}
                        />
                    </label>
                    <div style={styles.buttonRow}>
                        <button style={styles.btnSecondary} onClick={() => setSelectedGame(null)}>
                            ← Back
                        </button>
                        <button
                            style={styles.btnPrimary}
                            onClick={() => handleCreateMatch(selectedGame)}
                            disabled={creating === selectedGame}
                        >
                            {creating === selectedGame ? 'Creating...' : 'Create Match'}
                        </button>
                    </div>
                </div>
            ) : (
                // Game grid
                <div style={styles.grid}>
                    {games.map(gameName => (
                        <GameCard
                            key={gameName}
                            gameName={gameName}
                            metadata={GAME_METADATA[gameName]}
                            onClick={() => setSelectedGame(gameName)}
                        />
                    ))}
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
        background: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)',
    },
    header: { textAlign: 'center', marginBottom: '2.5rem' },
    title: { fontSize: '2.2rem', fontWeight: 800, color: '#e2b96f', marginBottom: '0.5rem' },
    subtitle: { color: '#8899aa', fontSize: '1rem' },
    spinner: { color: '#8899aa', fontSize: '1.2rem', marginTop: '4rem' },
    error: { color: '#ff6b6b', fontSize: '1rem', marginTop: '4rem', textAlign: 'center' },
    grid: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
        gap: '1.5rem',
        width: '100%',
        maxWidth: '900px',
    },
    configPanel: {
        background: 'rgba(255,255,255,0.05)',
        borderRadius: '1rem',
        padding: '2rem',
        width: '100%',
        maxWidth: '400px',
        display: 'flex',
        flexDirection: 'column',
        gap: '1.5rem',
    },
    configTitle: { fontSize: '1.5rem', color: '#e2b96f' },
    label: { display: 'flex', flexDirection: 'column', gap: '0.5rem', color: '#ccc', fontSize: '0.95rem' },
    input: {
        marginTop: '0.3rem',
        padding: '0.6rem 0.8rem',
        borderRadius: '0.5rem',
        border: '1px solid #334',
        background: '#1a1a2e',
        color: '#eee',
        fontSize: '1.1rem',
        width: '100px',
    },
    buttonRow: { display: 'flex', gap: '1rem', justifyContent: 'flex-end' },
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
