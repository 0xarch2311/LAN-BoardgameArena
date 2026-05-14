/**
 * GameCard.jsx — A card in the game selection grid.
 *
 * Props:
 *   gameName — boardgame.io registered name (e.g. 'poker')
 *   metadata — { title, description, minPlayers, maxPlayers, emoji, color }
 *   onClick  — called when the card is clicked
 */

import React from 'react';

export default function GameCard({ gameName, metadata, onClick }) {
    const title = metadata?.title || gameName;
    const description = metadata?.description || '';
    const emoji = metadata?.emoji || '🎲';
    const min = metadata?.minPlayers || 2;
    const max = metadata?.maxPlayers || 8;
    const bg = metadata?.color || '#1a1a2e';

    return (
        <button style={{ ...styles.card, background: bg }} onClick={onClick}>
            <div style={styles.emoji}>{emoji}</div>
            <div style={styles.title}>{title}</div>
            <div style={styles.description}>{description}</div>
            <div style={styles.players}>{min}–{max} players</div>
        </button>
    );
}

const styles = {
    card: {
        border: '1px solid rgba(255,255,255,0.1)',
        borderRadius: '1rem',
        padding: '1.5rem',
        cursor: 'pointer',
        textAlign: 'left',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.5rem',
        transition: 'transform 0.1s, border-color 0.1s',
        color: '#eee',
    },
    emoji: { fontSize: '2.5rem' },
    title: { fontSize: '1.3rem', fontWeight: 700, color: '#e2b96f' },
    description: { fontSize: '0.85rem', color: '#8899aa', lineHeight: 1.5 },
    players: { fontSize: '0.75rem', color: '#556', marginTop: '0.25rem' },
};
