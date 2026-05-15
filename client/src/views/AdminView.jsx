import React, { useState } from 'react';
import { AppShell, Badge, Button, Panel } from '../ui/components.jsx';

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
        if (res.ok) setMatches(m => m.filter(x => x.matchID !== matchID));
        else alert('Delete failed.');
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
            <AppShell center>
                <Panel narrow>
                    <div className="stack">
                        <Badge>Super admin</Badge>
                        <div>
                            <h1 className="app-title">Admin Panel</h1>
                            <p className="app-subtitle">Enter the admin PIN shown in the server startup output.</p>
                        </div>
                        <input
                            className="field"
                            type="password"
                            placeholder="Admin PIN"
                            value={pin}
                            onChange={e => setPin(e.target.value)}
                            onKeyDown={e => e.key === 'Enter' && handleLogin()}
                            autoFocus
                        />
                        {error && <Badge variant="danger">{error}</Badge>}
                        <Button variant="primary" onClick={handleLogin} disabled={loading}>
                            {loading ? 'Checking...' : 'Enter'}
                        </Button>
                        <a className="muted" href="/">Back to games</a>
                    </div>
                </Panel>
            </AppShell>
        );
    }

    return (
        <AppShell>
            <header className="app-header">
                <div>
                    <h1 className="app-title">Admin Panel</h1>
                    <p className="app-subtitle">Manage active LAN matches</p>
                </div>
                <div className="row">
                    <Button variant="secondary" onClick={handleRefresh}>Refresh</Button>
                    <a className="muted" href="/">Games</a>
                </div>
            </header>

            <Panel>
                {matches.length === 0 ? (
                    <Badge>No active matches</Badge>
                ) : (
                    <div className="table-wrap">
                        <table className="admin-table">
                            <thead>
                                <tr>
                                    <th>Match ID</th>
                                    <th>Game</th>
                                    <th>Players</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {matches.map(match => (
                                    <tr key={match.matchID}>
                                        <td><code>{match.matchID}</code></td>
                                        <td>{match.gameName}</td>
                                        <td>
                                            {match.players.map(player => (
                                                <Badge key={player.id} variant={player.name ? 'gold' : 'default'}>
                                                    {player.name || `seat ${player.id}`}
                                                </Badge>
                                            ))}
                                        </td>
                                        <td>
                                            <div className="row">
                                                <a className="muted" href={`/?view=lobby&matchID=${match.matchID}&game=${match.gameName}`}>
                                                    Lobby
                                                </a>
                                                <Button
                                                    variant="danger"
                                                    onClick={() => handleDelete(match.gameName, match.matchID)}
                                                >
                                                    Delete
                                                </Button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Panel>
        </AppShell>
    );
}
