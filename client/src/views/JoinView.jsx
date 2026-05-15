import React, { useEffect, useState } from 'react';
import { AppShell, Badge, Button, Panel } from '../ui/components.jsx';

export default function JoinView({ matchID, gameName }) {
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
        if (!res.ok) {
            setLoading(false);
            return alert('Could not join. Try again.');
        }

        const { playerCredentials } = await res.json();
        localStorage.setItem(`creds_${matchID}_${seat.id}`, playerCredentials);
        window.location.href = `/?role=player&matchID=${matchID}&playerID=${seat.id}&game=${gameName}`;
    }

    const taken = players.filter(p => p.name).length;
    const total = players.length;

    return (
        <AppShell center>
            <Panel narrow>
                <div className="stack">
                    <Badge variant="gold">{gameName.toUpperCase()} match {matchID}</Badge>
                    <div>
                        <h1 className="app-title">Join game</h1>
                        <p className="app-subtitle">{taken}/{total} seats taken</p>
                    </div>
                    <input
                        className="field"
                        placeholder="Enter your name"
                        value={name}
                        onChange={e => setName(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && handleJoin()}
                        autoFocus
                    />
                    <Button variant="primary" onClick={handleJoin} disabled={loading || !name.trim()}>
                        {loading ? 'Joining...' : 'Join game'}
                    </Button>
                </div>
            </Panel>
        </AppShell>
    );
}
