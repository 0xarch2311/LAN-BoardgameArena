/**
 * PlayerView.jsx — The player's private hand view on their phone.
 *
 * LEARNING NOTE — playerID and state filtering in practice:
 * This client is created with a specific `playerID`. When the server sends
 * state, it runs `pokerPlayerView({ G, playerID })` — which strips all
 * opponent hands — before sending over the WebSocket.
 *
 * So when this component renders `G.players`, opponents have `hand: []`.
 * The player only ever sees their own 2 cards — not because we hide them
 * in CSS, but because the server never sends the data at all.
 *
 * LEARNING NOTE — Optimistic updates and `client: false`:
 * When a player calls `moves.fold()`, boardgame.io executes it locally first
 * for an instant UI update, then sends it to the server for authoritative
 * confirmation. If the server disagrees (invalid move), it sends back the
 * correct state and the UI snaps back.
 *
 * Moves marked `client: false` (like dealing cards in onBegin) skip the
 * local execution and wait for the server result — because the client
 * doesn't have the full deck to run those moves locally.
 */

import React, { useState } from 'react';
import { Client } from 'boardgame.io/react';
import { SocketIO } from 'boardgame.io/multiplayer';
import { Poker } from '../games/poker.js';
import Card from '../components/Card.jsx';
import ChipStack from '../components/ChipStack.jsx';

const server = `${window.location.protocol}//${window.location.hostname}:${window.location.port || 8000}`;

function PlayerBoard({ G, ctx, moves, playerID, matchID }) {
    const [raiseAmount, setRaiseAmount] = useState(20);

    if (!G) return <div style={styles.loading}>Connecting...</div>;

    const me = G.players?.[playerID];
    if (!me) return <div style={styles.loading}>Waiting for game to start...</div>;

    const isMyTurn = ctx.currentPlayer === playerID;
    const canCheck = isMyTurn && !me.folded && (me.totalBetThisRound >= G.currentBet);
    const canCall = isMyTurn && !me.folded && G.currentBet > me.totalBetThisRound;
    const canBet = isMyTurn && !me.folded && G.currentBet === 0;
    const canRaise = isMyTurn && !me.folded && G.currentBet > 0;
    const canFold = isMyTurn && !me.folded;

    const callAmount = Math.min(G.currentBet - me.totalBetThisRound, me.chips);

    return (
        <div style={styles.container}>
            {/* Status bar */}
            <div style={styles.statusBar}>
                <span style={styles.phase}>{G.phase}</span>
                <span style={styles.pot}>Pot: {G.pot}</span>
                <span style={isMyTurn ? styles.myTurn : styles.waiting}>
                    {isMyTurn ? '⭐ Your Turn' : 'Waiting...'}
                </span>
            </div>

            {/* My chips */}
            <div style={styles.chipsRow}>
                <ChipStack amount={me.chips} large />
                {me.currentBet > 0 && (
                    <span style={styles.betInfo}>Bet: {me.currentBet}</span>
                )}
                {me.isAllIn && <span style={styles.allIn}>ALL IN</span>}
            </div>

            {/* My hand */}
            <div style={styles.handSection}>
                <p style={styles.handLabel}>{me.folded ? 'FOLDED' : 'Your Hand'}</p>
                <div style={styles.hand}>
                    {me.hand.length > 0 ? (
                        me.hand.map((card, i) => (
                            <Card key={i} card={card} size="lg" faceDown={me.folded} />
                        ))
                    ) : (
                        <>
                            <Card card={null} size="lg" faceDown />
                            <Card card={null} size="lg" faceDown />
                        </>
                    )}
                </div>
            </div>

            {/* Community cards (mini) */}
            {G.communityCards?.length > 0 && (
                <div style={styles.communitySection}>
                    <p style={styles.handLabel}>Board</p>
                    <div style={styles.community}>
                        {G.communityCards.map((card, i) => (
                            <Card key={i} card={card} size="sm" />
                        ))}
                    </div>
                </div>
            )}

            {/* Winner message */}
            {G.winnerMessage && (
                <div style={styles.winnerMsg}>{G.winnerMessage}</div>
            )}

            {/* Action buttons */}
            {isMyTurn && !me.folded && (
                <div style={styles.actions}>
                    {canFold && (
                        <button style={styles.btnFold} onClick={() => moves.fold()}>
                            Fold
                        </button>
                    )}
                    {canCheck && (
                        <button style={styles.btnCheck} onClick={() => moves.check()}>
                            Check
                        </button>
                    )}
                    {canCall && (
                        <button style={styles.btnCall} onClick={() => moves.call()}>
                            Call {callAmount}
                        </button>
                    )}
                    {canBet && (
                        <div style={styles.raiseRow}>
                            <input
                                type="number"
                                min={20}
                                max={me.chips}
                                step={10}
                                value={raiseAmount}
                                onChange={e => setRaiseAmount(Number(e.target.value))}
                                style={styles.raiseInput}
                            />
                            <button style={styles.btnRaise} onClick={() => moves.bet(raiseAmount)}>
                                Bet {raiseAmount}
                            </button>
                        </div>
                    )}
                    {canRaise && (
                        <div style={styles.raiseRow}>
                            <input
                                type="number"
                                min={20}
                                max={me.chips}
                                step={10}
                                value={raiseAmount}
                                onChange={e => setRaiseAmount(Number(e.target.value))}
                                style={styles.raiseInput}
                            />
                            <button style={styles.btnRaise} onClick={() => moves.raise(raiseAmount)}>
                                Raise +{raiseAmount}
                            </button>
                        </div>
                    )}
                </div>
            )}

            {/* Other players (public info only) */}
            <div style={styles.othersSection}>
                <p style={styles.handLabel}>Other Players</p>
                <div style={styles.others}>
                    {Object.entries(G.players)
                        .filter(([id]) => id !== playerID)
                        .map(([id, player]) => (
                            <div key={id} style={{
                                ...styles.otherPlayer,
                                ...(ctx.currentPlayer === id ? styles.otherActive : {}),
                                ...(player.folded ? styles.otherFolded : {}),
                            }}>
                                <span style={styles.otherName}>P{id}</span>
                                <span style={styles.otherChips}>{player.chips} ♟</span>
                                {player.currentBet > 0 && (
                                    <span style={styles.otherBet}>+{player.currentBet}</span>
                                )}
                                {player.folded && <span style={styles.otherFoldBadge}>✗</span>}
                            </div>
                        ))}
                </div>
            </div>

            {/* Game over */}
            {ctx.gameover && (
                <div style={styles.gameover}>
                    {ctx.gameover.winner === playerID
                        ? '🏆 You win!'
                        : `Player ${ctx.gameover.winner} wins.`}
                </div>
            )}
        </div>
    );
}

// Build the boardgame.io client with the player's assigned ID
function makeClient(playerID) {
    return Client({
        game: Poker,
        board: PlayerBoard,
        multiplayer: SocketIO({ server }),
        debug: false,
    });
}

export default function PlayerView({ matchID, playerID }) {
    // Retrieve stored credentials (set during lobby join)
    const credentials = localStorage.getItem(`creds_${matchID}_${playerID}`);
    const PlayerClient = React.useMemo(() => makeClient(playerID), [playerID]);
    return (
        <PlayerClient
            matchID={matchID}
            playerID={playerID}
            credentials={credentials}
        />
    );
}

const styles = {
    container: {
        minHeight: '100vh',
        background: '#0d1b2a',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '1rem',
        gap: '1rem',
        color: '#eee',
    },
    loading: { color: '#8899aa', marginTop: '4rem', fontSize: '1.1rem' },
    statusBar: {
        display: 'flex',
        gap: '1rem',
        alignItems: 'center',
        justifyContent: 'space-between',
        width: '100%',
        background: 'rgba(255,255,255,0.05)',
        borderRadius: '0.5rem',
        padding: '0.5rem 1rem',
        fontSize: '0.85rem',
    },
    phase: { color: '#8a9', textTransform: 'uppercase', letterSpacing: '0.05em' },
    pot: { color: '#e2b96f', fontWeight: 600 },
    myTurn: { color: '#7dff9e', fontWeight: 700 },
    waiting: { color: '#556' },
    chipsRow: { display: 'flex', gap: '1rem', alignItems: 'center' },
    betInfo: { color: '#e2b96f', fontSize: '0.9rem' },
    allIn: { background: '#c0392b', borderRadius: '0.3rem', padding: '0.2rem 0.5rem', fontSize: '0.75rem', fontWeight: 700 },
    handSection: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' },
    handLabel: { color: '#8a9', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.1em' },
    hand: { display: 'flex', gap: '0.75rem' },
    communitySection: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.4rem' },
    community: { display: 'flex', gap: '0.4rem' },
    winnerMsg: {
        background: '#e2b96f',
        color: '#1a1a2e',
        padding: '0.5rem 1.5rem',
        borderRadius: '0.5rem',
        fontWeight: 700,
    },
    actions: {
        display: 'flex',
        flexWrap: 'wrap',
        gap: '0.75rem',
        justifyContent: 'center',
        width: '100%',
    },
    raiseRow: { display: 'flex', gap: '0.5rem', alignItems: 'center' },
    raiseInput: {
        width: '70px',
        padding: '0.5rem',
        borderRadius: '0.4rem',
        border: '1px solid #334',
        background: '#1a1a2e',
        color: '#eee',
        fontSize: '0.95rem',
        textAlign: 'center',
    },
    btnFold: { padding: '0.7rem 1.2rem', borderRadius: '0.5rem', border: 'none', background: '#7f1d1d', color: '#fca5a5', fontWeight: 700, cursor: 'pointer', fontSize: '1rem' },
    btnCheck: { padding: '0.7rem 1.2rem', borderRadius: '0.5rem', border: 'none', background: '#1e3a5f', color: '#93c5fd', fontWeight: 700, cursor: 'pointer', fontSize: '1rem' },
    btnCall: { padding: '0.7rem 1.2rem', borderRadius: '0.5rem', border: 'none', background: '#14532d', color: '#86efac', fontWeight: 700, cursor: 'pointer', fontSize: '1rem' },
    btnRaise: { padding: '0.7rem 1.2rem', borderRadius: '0.5rem', border: 'none', background: '#78350f', color: '#fcd34d', fontWeight: 700, cursor: 'pointer', fontSize: '1rem' },
    othersSection: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.4rem', width: '100%' },
    others: { display: 'flex', flexWrap: 'wrap', gap: '0.5rem', justifyContent: 'center' },
    otherPlayer: {
        background: 'rgba(255,255,255,0.05)',
        borderRadius: '0.5rem',
        padding: '0.4rem 0.75rem',
        display: 'flex',
        gap: '0.5rem',
        alignItems: 'center',
        fontSize: '0.85rem',
        border: '1px solid transparent',
    },
    otherActive: { border: '1px solid #e2b96f' },
    otherFolded: { opacity: 0.35 },
    otherName: { fontWeight: 600 },
    otherChips: { color: '#aaa' },
    otherBet: { color: '#e2b96f' },
    otherFoldBadge: { color: '#f87171' },
    gameover: {
        background: '#e2b96f',
        color: '#1a1a2e',
        padding: '1rem 2rem',
        borderRadius: '0.75rem',
        fontWeight: 800,
        fontSize: '1.3rem',
        textAlign: 'center',
    },
};
