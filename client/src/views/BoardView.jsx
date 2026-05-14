/**
 * BoardView.jsx — The shared board display shown on the Android tablet.
 *
 * LEARNING NOTE — Spectator vs Player in boardgame.io:
 * A boardgame.io client with NO `playerID` is a spectator. It:
 *   - Receives `G` filtered through `playerView` with playerID=null
 *   - Cannot call moves (the server rejects them)
 *   - Stays in sync with the live game state automatically
 *
 * This makes the tablet the perfect shared display: it sees everything that
 * should be public (community cards, pot, player chip counts) but none of the
 * private hand data.
 *
 * LEARNING NOTE — boardgame.io Client():
 * `Client({ game, multiplayer })` returns a React component. When rendered, it
 * connects to the server via Socket.io and keeps its local state in sync.
 * The component receives `{ G, ctx, moves, events, playerID, matchID }` as props.
 */

import React from 'react';
import { Client } from 'boardgame.io/react';
import { SocketIO } from 'boardgame.io/multiplayer';
import { Poker } from '../games/poker.js';
import Card from '../components/Card.jsx';
import ChipStack from '../components/ChipStack.jsx';

// Derive the server URL from the current page's origin.
// In production on the tablet, both the server and client are on the same
// origin (same IP, same port), so this correctly points to the right server.
const server = `${window.location.protocol}//${window.location.hostname}:${window.location.port || 8000}`;

/**
 * The inner board component — receives live game state as props from
 * boardgame.io's Client wrapper.
 */
function BoardDisplay({ G, ctx, matchID }) {
    if (!G) {
        return <div style={styles.loading}>Connecting to game...</div>;
    }

    const players = Object.entries(G.players || {});

    return (
        <div style={styles.container}>
            {/* Header */}
            <div style={styles.header}>
                <span style={styles.phaseBadge}>{G.phase?.toUpperCase()}</span>
                <span style={styles.matchId}>Match {matchID}</span>
                <span style={styles.pot}>Pot: <strong>{G.pot}</strong> chips</span>
            </div>

            {/* Community Cards */}
            <div style={styles.communitySection}>
                <p style={styles.sectionLabel}>Community Cards</p>
                <div style={styles.communityCards}>
                    {[0, 1, 2, 3, 4].map(i => (
                        <Card key={i} card={G.communityCards?.[i] || null} size="lg" faceDown={!G.communityCards?.[i]} />
                    ))}
                </div>
            </div>

            {/* Winner banner */}
            {G.winnerMessage && (
                <div style={styles.winnerBanner}>{G.winnerMessage}</div>
            )}

            {/* Player ring */}
            <div style={styles.playerRing}>
                {players.map(([id, player]) => (
                    <div
                        key={id}
                        style={{
                            ...styles.playerBadge,
                            ...(ctx.currentPlayer === id ? styles.activePlayer : {}),
                            ...(player.folded ? styles.foldedPlayer : {}),
                        }}
                    >
                        <div style={styles.playerName}>
                            {player.folded ? '✗ ' : ctx.currentPlayer === id ? '▶ ' : ''}
                            Player {id}
                        </div>
                        <ChipStack amount={player.chips} />
                        {player.currentBet > 0 && (
                            <div style={styles.betAmount}>Bet: {player.currentBet}</div>
                        )}
                        {player.isAllIn && <div style={styles.allInBadge}>ALL IN</div>}
                        {/* Hands are hidden from board spectator — shown as face-down cards */}
                        <div style={styles.boardHand}>
                            <Card card={null} size="sm" faceDown />
                            <Card card={null} size="sm" faceDown />
                        </div>
                    </div>
                ))}
            </div>

            {/* Game over */}
            {ctx.gameover && (
                <div style={styles.gameoverBanner}>
                    🏆 Game Over! Player {ctx.gameover.winner} wins!
                </div>
            )}
        </div>
    );
}

// Wrap with boardgame.io Client to get live state injection.
// No playerID = spectator mode.
const BoardClient = Client({
    game: Poker,
    board: BoardDisplay,
    multiplayer: SocketIO({ server }),
    debug: false, // disable the boardgame.io debug panel on the board
});

export default function BoardView({ matchID }) {
    return <BoardClient matchID={matchID} />;
}

const styles = {
    container: {
        minHeight: '100vh',
        background: '#0d4a2a',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '1.5rem',
        gap: '1.5rem',
        color: '#eee',
    },
    loading: { color: '#8899aa', marginTop: '4rem', fontSize: '1.2rem' },
    header: {
        display: 'flex',
        gap: '1.5rem',
        alignItems: 'center',
        width: '100%',
        maxWidth: '900px',
        justifyContent: 'center',
    },
    phaseBadge: {
        background: '#1a5c38',
        padding: '0.3rem 0.8rem',
        borderRadius: '1rem',
        fontSize: '0.85rem',
        letterSpacing: '0.1em',
        color: '#a8f0c6',
    },
    matchId: { color: '#556', fontSize: '0.8rem' },
    pot: { fontSize: '1.2rem', color: '#e2b96f' },
    communitySection: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' },
    sectionLabel: { color: '#8a9', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.1em' },
    communityCards: { display: 'flex', gap: '0.75rem' },
    winnerBanner: {
        background: '#e2b96f',
        color: '#1a1a2e',
        padding: '0.75rem 2rem',
        borderRadius: '0.75rem',
        fontWeight: 700,
        fontSize: '1.1rem',
    },
    playerRing: {
        display: 'flex',
        flexWrap: 'wrap',
        gap: '1rem',
        justifyContent: 'center',
        width: '100%',
        maxWidth: '900px',
    },
    playerBadge: {
        background: 'rgba(255,255,255,0.07)',
        border: '2px solid transparent',
        borderRadius: '0.75rem',
        padding: '0.75rem 1rem',
        minWidth: '130px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '0.4rem',
    },
    activePlayer: {
        border: '2px solid #e2b96f',
        background: 'rgba(226,185,111,0.1)',
    },
    foldedPlayer: { opacity: 0.4 },
    playerName: { fontWeight: 600, fontSize: '0.95rem' },
    betAmount: { color: '#e2b96f', fontSize: '0.8rem' },
    allInBadge: {
        background: '#c0392b',
        borderRadius: '0.3rem',
        padding: '0.1rem 0.4rem',
        fontSize: '0.7rem',
        fontWeight: 700,
    },
    boardHand: { display: 'flex', gap: '0.25rem', marginTop: '0.25rem' },
    gameoverBanner: {
        background: '#e2b96f',
        color: '#1a1a2e',
        padding: '1rem 2rem',
        borderRadius: '0.75rem',
        fontWeight: 800,
        fontSize: '1.4rem',
        textAlign: 'center',
    },
};
