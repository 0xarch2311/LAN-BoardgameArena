import React from 'react';
import GameSelectView from './views/GameSelectView.jsx';
import LobbyView from './views/LobbyView.jsx';
import BoardView from './views/BoardView.jsx';
import PlayerView from './views/PlayerView.jsx';
import AdminView from './views/AdminView.jsx';
import JoinView from './views/JoinView.jsx';

export default function App() {
    const params = new URLSearchParams(window.location.search);
    const role = params.get('role');
    const view = params.get('view');
    const matchID = params.get('matchID');
    const playerID = params.get('playerID');
    const gameName = params.get('game') || 'poker';

    if (role === 'board' && matchID) {
        return <BoardView matchID={matchID} gameName={gameName} />;
    }

    if (role === 'player' && matchID && playerID) {
        return <PlayerView matchID={matchID} playerID={playerID} gameName={gameName} />;
    }

    if (role === 'player' && matchID && !playerID) {
        return <JoinView matchID={matchID} gameName={gameName} />;
    }

    if (view === 'admin') {
        return <AdminView />;
    }

    if (view === 'lobby' && matchID) {
        return <LobbyView matchID={matchID} gameName={gameName} />;
    }

    return <GameSelectView />;
}
