import React from 'react';
import { Badge } from '../ui/components.jsx';

export default function GameCard({ gameName, metadata, onClick }) {
    const title = metadata?.title || gameName;
    const description = metadata?.description || '';
    const min = metadata?.minPlayers || 2;
    const max = metadata?.maxPlayers || 8;

    return (
        <button className="game-card" onClick={onClick}>
            <Badge variant="gold">{gameName}</Badge>
            <strong style={{ fontSize: 26 }}>{title}</strong>
            <span className="muted">{description}</span>
            <span className="dim">{min}-{max} players</span>
        </button>
    );
}
