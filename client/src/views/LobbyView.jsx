import React, { useCallback, useEffect, useState } from 'react';
import QRCodeDisplay from '../components/QRCodeDisplay.jsx';
import { AppShell, Badge, Button, Panel } from '../ui/components.jsx';

export default function LobbyView({ matchID, gameName }) {
    const [players, setPlayers] = useState([]);
    const [hostInfo, setHostInfo] = useState(null);
    const [playerName, setPlayerName] = useState('');
    const [joined, setJoined] = useState(false);
    const [mySeat, setMySeat] = useState(null);
    const [numPlayers, setNumPlayers] = useState(null);

    const adminToken = localStorage.getItem(`admin_${matchID}`);
    const isAdmin = Boolean(adminToken);

    useEffect(() => {
        fetch('/hostinfo')
            .then(r => r.json())
            .then(info => {
                const port = window.location.port || (window.location.protocol === 'https:' ? '443' : '80');
                setHostInfo({ origin: `${window.location.protocol}//${info.ip}:${port}` });
            })
            .catch(() => setHostInfo({ origin: window.location.origin }));
    }, []);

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

    function handleLaunchBoard() {
        window.open(`/?role=board&matchID=${matchID}&game=${gameName}`, '_blank');
    }

    function handlePlayAsPlayer() {
        window.location.href = `/?role=player&matchID=${matchID}&playerID=${mySeat}&game=${gameName}`;
    }

    async function handleKick(playerID) {
        if (!window.confirm(`Remove player from seat ${playerID}?`)) return;
        const res = await fetch(`/admin/matches/${gameName}/${matchID}/kick/${playerID}`, {
            method: 'POST',
            headers: { 'X-Admin-Token': adminToken },
        });
        if (res.ok) refreshMatch();
        else alert('Kick failed.');
    }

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
    const playerUrl = hostInfo
        ? `${hostInfo.origin}/?role=player&matchID=${matchID}&game=${gameName}`
        : null;

    return (
        <AppShell>
            <header className="app-header">
                <div>
                    <h1 className="app-title">Game Lobby</h1>
                    <p className="app-subtitle">{gameName.toUpperCase()} - Match {matchID}</p>
                </div>
                <div className="row">
                    <Badge variant="gold">{joinedPlayers.length}/{numPlayers || players.length} seated</Badge>
                    {isAdmin && <Badge>Admin</Badge>}
                </div>
            </header>

            <div className="grid">
                <Panel>
                    <div className="qr-box">
                        <Badge>Players scan to join</Badge>
                        {playerUrl && <QRCodeDisplay url={playerUrl} size={210} />}
                        <p className="dim" style={{ textAlign: 'center', wordBreak: 'break-all' }}>{playerUrl}</p>
                    </div>
                </Panel>

                <Panel>
                    <div className="stack">
                        <div className="row row--between">
                            <h2 style={{ margin: 0 }}>Seats</h2>
                            <Badge>{joinedPlayers.length}/{numPlayers || players.length}</Badge>
                        </div>
                        {players.map(p => (
                            <div className="row row--between" key={p.id}>
                                <span className="dim">Seat {p.id}</span>
                                <strong>{p.name || 'Waiting...'}</strong>
                                {isAdmin && p.name && String(p.id) !== String(mySeat) && (
                                    <Button variant="danger" onClick={() => handleKick(p.id)}>Kick</Button>
                                )}
                            </div>
                        ))}
                    </div>
                </Panel>
            </div>

            <Panel>
                {!joined ? (
                    <div className="row row--between">
                        <input
                            className="field"
                            style={{ maxWidth: 320 }}
                            placeholder="Host player name"
                            value={playerName}
                            onChange={e => setPlayerName(e.target.value)}
                            onKeyDown={e => e.key === 'Enter' && handleJoin()}
                        />
                        <Button variant="primary" onClick={handleJoin}>Join a seat</Button>
                    </div>
                ) : (
                    <div className="row row--between">
                        <Button variant="secondary" onClick={handleLaunchBoard}>Open board display</Button>
                        <Button variant="primary" onClick={handlePlayAsPlayer}>Play as seat {mySeat}</Button>
                        {isAdmin && <Button variant="danger" onClick={handleDeleteRoom}>Delete room</Button>}
                    </div>
                )}
            </Panel>
        </AppShell>
    );
}
