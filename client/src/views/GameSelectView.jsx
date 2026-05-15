import React, { useEffect, useState } from 'react';
import GameCard from '../components/GameCard.jsx';
import { AppShell, Badge, Button, Panel } from '../ui/components.jsx';

const GAME_METADATA = {
    poker: {
        title: 'Poker',
        description: 'Texas Hold\'em for the room: one shared tablet board, private phone controls.',
        minPlayers: 2,
        maxPlayers: 10,
    },
};

export default function GameSelectView() {
    const [games, setGames] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [creating, setCreating] = useState(null);
    const [numPlayers, setNumPlayers] = useState(4);
    const [selectedGame, setSelectedGame] = useState(null);

    useEffect(() => {
        fetch('/games')
            .then(res => {
                if (!res.ok) throw new Error(`Server returned ${res.status}`);
                return res.json();
            })
            .then(data => {
                setGames(data);
                setLoading(false);
            })
            .catch(() => {
                setError('Could not reach game server. Is it running?');
                setLoading(false);
            });
    }, []);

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
            } catch (_) { }

            window.location.href = `/?view=lobby&matchID=${matchID}&game=${gameName}`;
        } catch (err) {
            alert(`Error creating match: ${err.message}`);
            setCreating(null);
        }
    }

    if (loading) {
        return <AppShell center><Badge>Connecting to server...</Badge></AppShell>;
    }

    if (error) {
        return <AppShell center><Badge variant="danger">{error}</Badge></AppShell>;
    }

    return (
        <AppShell>
            <header className="app-header app-header--center">
                <div>
                    <h1 className="app-title">Board Game Arena</h1>
                    <p className="app-subtitle">LAN Edition - same room, no internet required</p>
                </div>
            </header>

            {selectedGame ? (
                <Panel narrow>
                    <div className="stack">
                        <Badge variant="gold">{selectedGame}</Badge>
                        <h2 style={{ margin: 0 }}>{GAME_METADATA[selectedGame]?.title || selectedGame}</h2>
                        <label className="stack" style={{ gap: 8 }}>
                            <span className="muted">Number of players</span>
                            <input
                                className="field"
                                type="number"
                                min={GAME_METADATA[selectedGame]?.minPlayers || 2}
                                max={GAME_METADATA[selectedGame]?.maxPlayers || 10}
                                value={numPlayers}
                                onChange={e => setNumPlayers(Number(e.target.value))}
                            />
                        </label>
                        <div className="row row--between">
                            <Button variant="secondary" onClick={() => setSelectedGame(null)}>Back</Button>
                            <Button
                                variant="primary"
                                onClick={() => handleCreateMatch(selectedGame)}
                                disabled={creating === selectedGame}
                            >
                                {creating === selectedGame ? 'Creating...' : 'Create match'}
                            </Button>
                        </div>
                    </div>
                </Panel>
            ) : (
                <div className="grid">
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
        </AppShell>
    );
}
